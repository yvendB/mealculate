"""Meals the user has put together and saved, like pancakes from bananas, eggs and
protein powder. When they are suggested is decided in main.py and in the solver."""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints, model_validator

import database
import mealculate
from database import Database, Row
from diary import Food
from sessions import CurrentAccount
from mealculate import (
    RECENT_DAYS,
    EatenMeal,
    Meal,
    Nutrition,
    SavedMeal,
    food_key,
    format_packs,
)

router = APIRouter(prefix="/api")


class Pack(BaseModel):
    pack_g: float = Field(gt=0, le=5000)
    unit: str = Field(min_length=1, max_length=100)


class SavedFood(Food):
    """With what the page needs to change the amount. None if only the calories are known."""

    grams: float | None = Field(default=None, gt=0, le=5000)
    # The size of one step, and the pack for food that is counted instead of weighed.
    step_g: float | None = Field(default=None, gt=0, le=5000)
    pack: Pack | None = None

    @model_validator(mode="after")
    def check(self) -> SavedFood:
        if (self.grams is None) != (self.step_g is None):
            raise ValueError("The amount and its steps belong together.")
        return self


class SavedMealIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    meal: Meal
    foods: list[SavedFood] = Field(min_length=1, max_length=20)


class SavedMealOut(SavedMealIn):
    id: int


def to_solver(meal: SavedMealOut) -> SavedMeal:
    """A macro that is not known counts as 0, as everywhere else."""
    foods = tuple(
        mealculate.SavedFood(
            food.name,
            Nutrition(food.kcal, food.carbs_g or 0, food.protein_g or 0, food.fat_g or 0),
            food.grams,
            food.step_g,
        )
        for food in meal.foods
    )
    return SavedMeal(meal.id, meal.meal, foods)


def resized(food: SavedFood, to: mealculate.SavedFood) -> SavedFood:
    """The food in the amount the solver has chosen."""
    if to.grams is None or to.grams == food.grams:
        return food
    amount = f"{to.grams:.0f} g"
    if food.pack:
        count = round(to.grams / food.pack.pack_g, 3)
        amount = f"{format_packs(count, food.pack.unit)} ({amount})"
    values = {"kcal": to.nutrition.kcal}
    for macro in ("carbs_g", "protein_g", "fat_g"):
        # What is not known stays unknown.
        values[macro] = None if getattr(food, macro) is None else getattr(to.nutrition, macro)
    return food.model_copy(update={**values, "grams": to.grams, "amount": amount})


def eaten_lately(db: Database, account_id: int, meal: Meal) -> list[EatenMeal]:
    """What was on the plate at this meal of the day. The date of the server is close
    enough here, wherever the user is."""
    today = date.today()
    return [
        EatenMeal(frozenset(map(food_key, row["foods"])), (today - row["day"]).days)
        for row in database.recent_meals(db, account_id, meal.value, RECENT_DAYS)
    ]


def available(
    db: Database, account_id: int, products: list[Row], wanted: list[int]
) -> dict[int, SavedMealOut]:
    """The saved meals that can be made now and contain all wanted products, by ID."""
    in_stock = {food_key(row["name"]) for row in products if row["in_stock"]}
    # A food that never was in the pantry may still be there.
    run_out = {food_key(row["name"]) for row in products} - in_stock
    names = {row["id"]: food_key(row["name"]) for row in products}
    if not names.keys() >= set(wanted):
        return {}
    needed = {names[product_id] for product_id in wanted}

    meals = [SavedMealOut(**row) for row in database.saved_meals(db, account_id)]
    foods = {meal.id: {food_key(food.name) for food in meal.foods} for meal in meals}
    return {
        meal.id: meal
        for meal in meals
        if needed <= foods[meal.id] and not run_out & foods[meal.id]
    }


@router.get("/meals")
def list_meals(account: CurrentAccount, db: Database) -> list[SavedMealOut]:
    return database.saved_meals(db, account["id"])


@router.post("/meals", status_code=201)
def save_meal(meal: SavedMealIn, account: CurrentAccount, db: Database) -> SavedMealOut:
    """Replaces the meal with the same name, if there is one."""
    return database.save_meal(db, account["id"], meal.model_dump(mode="json"))


@router.delete("/meals/{meal_id}", status_code=204)
def remove_meal(meal_id: int, account: CurrentAccount, db: Database) -> None:
    if not database.delete_saved_meal(db, account["id"], meal_id):
        raise HTTPException(404, "This meal no longer exists.")
