"""HTTP interface to the solver.

This file only translates: JSON in, solver call, JSON out. Everything about
which meal is a good one stays in the solver package. The pantry is in
products.py, the tracker is in diary.py, saved meals are in meals.py, signing in is in accounts.py,
google_sign_in.py and sessions.py, the privacy policy is in legal.py, and all SQL is
in database.py.

    python -m uvicorn main:app --reload
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import accounts
import database
import diary
import google_sign_in
import legal
import meals
import products
from database import Database
from sessions import CurrentAccount
from mealculate import (
    Budget,
    MassGrid,
    Meal,
    PackGrid,
    Portion,
    RankedMeal,
    Suggestion,
    food_key,
    rank_saved,
    solve,
)

WEB_PAGE = Path(__file__).resolve().parent.parent / "web" / "dist"


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Runs once when the API starts, and after the yield when it stops."""
    with database.pool:
        # Without a database this stops the start with an error.
        database.pool.wait(timeout=10)
        with database.pool.connection() as db:
            database.migrate(db)
        yield


app = FastAPI(title="Mealculate API", lifespan=lifespan)
app.include_router(accounts.router)
app.include_router(google_sign_in.router)
app.include_router(products.router)
app.include_router(diary.router)
app.include_router(meals.router)
app.include_router(legal.router)


# What the browser sends. FastAPI rejects anything outside these limits with a
# 422 before our own code runs.
class SuggestionRequest(BaseModel):
    kcal: float = Field(gt=0, le=5000)
    carbs_g: float | None = Field(default=None, ge=0, le=1000)
    protein_g: float | None = Field(default=None, ge=0, le=1000)
    fat_g: float | None = Field(default=None, ge=0, le=1000)
    meal: Meal = Meal.DINNER
    # Every suggestion has to contain these. A suggestion has up to 3 products.
    product_ids: list[int] = Field(default=[], max_length=3)


# What the browser gets back.
class ItemOut(BaseModel):
    # A food of a saved meal is no product, and has an ID of its own.
    product_id: str
    name: str
    amount: str
    # What the page needs to change the amount: the size of one step, and the pack
    # for food that is counted instead of weighed. Like the macros, it can be unknown
    # for a food of a saved meal.
    grams: float | None
    step_g: float | None
    pack: meals.Pack | None
    kcal: float
    carbs_g: float | None
    protein_g: float | None
    fat_g: float | None
    finishes_open_pack: bool = False
    leftover_g: float = 0


class SuggestionOut(BaseModel):
    # Only a saved meal has one.
    name: str | None = None
    eaten_recently: bool
    kcal: float
    carbs_g: float
    protein_g: float
    fat_g: float
    items: list[ItemOut]


class SuggestionResponse(BaseModel):
    suggestions: list[SuggestionOut]


def step_and_pack(grid: PackGrid | MassGrid) -> tuple[float, meals.Pack | None]:
    if isinstance(grid, MassGrid):
        return grid.step_g, None
    return grid.fraction * grid.pack_g, meals.Pack(pack_g=grid.pack_g, unit=grid.unit)


def item_out(portion: Portion) -> ItemOut:
    step_g, pack = step_and_pack(portion.product.grid)
    return ItemOut(
        product_id=portion.product.id,
        name=portion.product.name,
        amount=portion.label,
        grams=portion.grams,
        step_g=step_g,
        pack=pack,
        kcal=portion.nutrition.kcal,
        carbs_g=portion.nutrition.carbs_g,
        protein_g=portion.nutrition.protein_g,
        fat_g=portion.nutrition.fat_g,
        finishes_open_pack=portion.packaging.finishes_open_pack,
        leftover_g=portion.packaging.leftover_g,
    )


# How much of a habit a meal has to be to say that it was eaten recently: eating it once
# is enough for about three weeks.
RECENTLY = 0.25
MOST_SUGGESTIONS = 5


def to_out(suggestion: Suggestion) -> SuggestionOut:
    portions = sorted(suggestion.portions, key=lambda p: -p.nutrition.kcal)
    return SuggestionOut(
        eaten_recently=suggestion.habit >= RECENTLY,
        kcal=suggestion.totals.kcal,
        carbs_g=suggestion.totals.carbs_g,
        protein_g=suggestion.totals.protein_g,
        fat_g=suggestion.totals.fat_g,
        items=[item_out(portion) for portion in portions],
    )


def saved_out(meal: meals.SavedMealOut, ranked: RankedMeal) -> SuggestionOut:
    totals = ranked.totals
    return SuggestionOut(
        name=meal.name,
        eaten_recently=ranked.habit >= RECENTLY,
        kcal=totals.kcal,
        carbs_g=totals.carbs_g,
        protein_g=totals.protein_g,
        fat_g=totals.fat_g,
        items=[
            ItemOut(product_id=f"meal-{meal.id}-{number}", **meals.resized(food, to).model_dump())
            for number, (food, to) in enumerate(zip(meal.foods, ranked.foods))
        ],
    )


# A plain `def`, not `async def`: the solver is CPU work, so FastAPI should run
# it in a worker thread instead of blocking the event loop.
@app.post("/api/suggestions")
def suggest(
    request: SuggestionRequest, account: CurrentAccount, db: Database
) -> SuggestionResponse:
    rows = database.all_products(db, account["id"])
    pantry = [products.to_solver(row) for row in rows if row["in_stock"]]
    budget = Budget(
        kcal=request.kcal,
        carbs_g=request.carbs_g,
        protein_g=request.protein_g,
        fat_g=request.fat_g,
    )
    required = {str(product_id) for product_id in request.product_ids}
    eaten = meals.eaten_lately(db, account["id"], request.meal)
    combinations = solve(
        pantry, budget, request.meal, required=required, eaten=eaten, top_k=MOST_SUGGESTIONS
    ).suggestions

    # The meals the user has saved compete with those.
    available = meals.available(db, account["id"], rows, request.product_ids)
    saved = rank_saved(
        [meals.to_solver(meal) for meal in available.values()], budget, request.meal, eaten=eaten
    )
    # The user's own amounts are better than others for the same foods.
    own = {one.meal.names for one in saved}
    ranked = [(one.score, saved_out(available[one.meal.id], one)) for one in saved] + [
        (one.score, to_out(one))
        for one in combinations
        if frozenset(food_key(portion.product.name) for portion in one.portions) not in own
    ]
    ranked.sort(key=lambda pair: pair[0])
    return SuggestionResponse(suggestions=[out for _, out in ranked[:MOST_SUGGESTIONS]])


# In the Docker image the page is already built and served from here. During
# development Vite serves it. This has to come last, because it answers every
# path that no endpoint above has taken.
if WEB_PAGE.is_dir():
    app.mount("/", StaticFiles(directory=WEB_PAGE, html=True))
