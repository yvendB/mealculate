"""The tracker: a daily goal, and what was eaten on a day.

Nothing is added up here. The page gets the goal and the entries, and works out
what is left (web/src/budget.ts).
"""

from __future__ import annotations

from datetime import date
from typing import Annotated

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


class DayOut(BaseModel):
    goal: Goal | None
    entries: list[EntryOut]


def goal_of(account: Row) -> Goal | None:
    if account["goal_kcal"] is None:
        return None
    return Goal(**{name: account[f"goal_{name}"] for name in Goal.model_fields})


@router.put("/goal")
def set_goal(goal: Goal, account: CurrentAccount, db: Database) -> Goal:
    database.set_goal(db, account["id"], goal.model_dump())
    return goal


@router.get("/days/{day}")
def get_day(day: date, account: CurrentAccount, db: Database) -> DayOut:
    return DayOut(goal=goal_of(account), entries=database.entries_of_day(db, account["id"], day))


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
