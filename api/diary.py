"""The tracker: a daily goal, what was eaten on a day, and the sport of that day.

Nothing is added up here. The page gets the goal and the lists, and works out
what is left (web/src/budget.ts).
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

import database
from database import Database, Row
from sessions import CurrentAccount
from mealculate import Meal

router = APIRouter(prefix="/api")

# Before migration 004 a whole meal was one entry, so old names can be long.
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


# The limits are those of a suggestion request in main.py, because what is left
# of the goal becomes the next request.
class Goal(BaseModel):
    kcal: float = Field(gt=0, le=5000)
    carbs_g: float | None = Field(default=None, ge=0, le=1000)
    protein_g: float | None = Field(default=None, ge=0, le=1000)
    fat_g: float | None = Field(default=None, ge=0, le=1000)


class Body(BaseModel):
    """What was last typed into the calculator for the goal. Someone who has only
    tracked an activity has given nothing but the weight."""

    weight_kg: float = Field(ge=30, le=300)
    height_cm: float | None = Field(default=None, ge=120, le=230)
    age: float | None = Field(default=None, ge=1, le=120)
    sex: Literal["female", "male"] | None = None
    # How active the days are without sport. The factors are in web/src/calories.ts.
    activity: Literal["sitting", "walking", "standing", "physical"] | None = None
    direction: Literal["lose", "keep", "gain"] | None = None
    kg_per_week: float | None = Field(default=None, ge=0, le=5)


class Food(BaseModel):
    name: Name
    amount: str = Field(default="", max_length=200)
    kcal: float = Field(ge=0, le=20000)
    carbs_g: float | None = Field(default=None, ge=0, le=2000)
    protein_g: float | None = Field(default=None, ge=0, le=2000)
    fat_g: float | None = Field(default=None, ge=0, le=2000)


class MealIn(BaseModel):
    """What was eaten together. Each food becomes an entry."""

    # The browser says which day it is, because the server is in another time zone.
    day: date
    meal: Meal
    foods: list[Food] = Field(min_length=1, max_length=20)


class EntryOut(Food):
    id: int
    day: date
    meal: Meal


class ActivityIn(BaseModel):
    day: date
    # The page knows the sports and their names (web/src/sports.ts).
    kind: str = Field(min_length=1, max_length=40)
    intensity: Literal["light", "moderate", "vigorous"]
    minutes: float = Field(gt=0, le=1440)
    kcal: float = Field(ge=0, le=20000)


class ActivityOut(ActivityIn):
    id: int


class DayOut(BaseModel):
    goal: Goal | None
    next_goal: Goal | None
    body: Body | None
    entries: list[EntryOut]
    activities: list[ActivityOut]
    # To add the same again. Every sport only once.
    recent_activities: list[ActivityOut]


def goal_of(account: Row, day: date) -> Goal | None:
    """The goal that counts on this day."""
    if account["next_goal_day"] is not None and account["next_goal_day"] <= day:
        return stored_goal(account, "next_goal")
    return stored_goal(account, "goal")


def next_goal_of(account: Row, day: date) -> Goal | None:
    """A goal that only starts after this day."""
    if account["next_goal_day"] is None or account["next_goal_day"] <= day:
        return None
    return stored_goal(account, "next_goal")


def stored_goal(account: Row, prefix: str) -> Goal | None:
    if account[f"{prefix}_kcal"] is None:
        return None
    return Goal(**{name: account[f"{prefix}_{name}"] for name in Goal.model_fields})


def body_of(account: Row) -> Body | None:
    if account["body_weight_kg"] is None:
        return None
    return Body(**{name: account[f"body_{name}"] for name in Body.model_fields})


@router.put("/goal")
def set_goal(goal: Goal, account: CurrentAccount, db: Database) -> Goal:
    database.set_goal(db, account["id"], goal.model_dump())
    return goal


@router.put("/goal/from/{day}")
def set_next_goal(day: date, goal: Goal, account: CurrentAccount, db: Database) -> Goal:
    """The goal until then stays the way it is."""
    until_then = goal_of(account, day - timedelta(days=1))
    if until_then is not None:
        # This may be the last next goal, whose place is needed now.
        database.set_goal(db, account["id"], until_then.model_dump())
    database.set_next_goal(db, account["id"], day, goal.model_dump())
    return goal


@router.put("/body")
def set_body(body: Body, account: CurrentAccount, db: Database) -> Body:
    database.set_body(db, account["id"], body.model_dump())
    return body


@router.get("/days/{day}")
def get_day(day: date, account: CurrentAccount, db: Database) -> DayOut:
    return DayOut(
        goal=goal_of(account, day),
        next_goal=next_goal_of(account, day),
        body=body_of(account),
        entries=database.entries_of_day(db, account["id"], day),
        activities=database.activities_of_day(db, account["id"], day),
        recent_activities=database.recent_activities(db, account["id"], day),
    )


@router.delete("/days/{day}/{meal}", status_code=204)
def remove_meal(day: date, meal: Meal, account: CurrentAccount, db: Database) -> None:
    database.delete_meal(db, account["id"], day, meal.value)


@router.post("/entries", status_code=201)
def add_entries(eaten: MealIn, account: CurrentAccount, db: Database) -> list[EntryOut]:
    # All in the transaction of this request, so a meal is never saved in part.
    return [
        database.insert_entry(db, account["id"], eaten.day, eaten.meal.value, food.model_dump())
        for food in eaten.foods
    ]


@router.delete("/entries/{entry_id}", status_code=204)
def remove_entry(entry_id: int, account: CurrentAccount, db: Database) -> None:
    if not database.delete_entry(db, account["id"], entry_id):
        raise HTTPException(404, "This entry no longer exists.")


@router.post("/activities", status_code=201)
def add_activity(activity: ActivityIn, account: CurrentAccount, db: Database) -> ActivityOut:
    return database.insert_activity(db, account["id"], activity.model_dump())


@router.put("/activities/{activity_id}")
def change_activity(
    activity_id: int, activity: ActivityIn, account: CurrentAccount, db: Database
) -> ActivityOut:
    changed = database.change_activity(db, account["id"], activity_id, activity.model_dump())
    if changed is None:
        raise HTTPException(404, "This entry no longer exists.")
    return changed


@router.delete("/activities/{activity_id}", status_code=204)
def remove_activity(activity_id: int, account: CurrentAccount, db: Database) -> None:
    if not database.delete_activity(db, account["id"], activity_id):
        raise HTTPException(404, "This entry no longer exists.")
