"""HTTP interface to the solver.

This file only translates: JSON in, solver call, JSON out. Everything about
which meal is a good one stays in the solver package. The pantry is in
products.py, the tracker is in diary.py, signing in is in accounts.py,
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
import products
from database import Database
from sessions import CurrentAccount
from mealculate import Budget, MassGrid, Meal, PackGrid, Portion, Suggestion, solve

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
class PackOut(BaseModel):
    pack_g: float
    unit: str


class ItemOut(BaseModel):
    product_id: str
    name: str
    amount: str
    grams: float
    # What the page needs to change the amount: the size of one step, and the pack
    # for food that is counted instead of weighed.
    step_g: float
    pack: PackOut | None
    kcal: float
    carbs_g: float
    protein_g: float
    fat_g: float
    finishes_open_pack: bool
    leftover_g: float


class SuggestionOut(BaseModel):
    kcal: float
    carbs_g: float
    protein_g: float
    fat_g: float
    items: list[ItemOut]


class SuggestionResponse(BaseModel):
    suggestions: list[SuggestionOut]


def step_and_pack(grid: PackGrid | MassGrid) -> tuple[float, PackOut | None]:
    if isinstance(grid, MassGrid):
        return grid.step_g, None
    return grid.fraction * grid.pack_g, PackOut(pack_g=grid.pack_g, unit=grid.unit)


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


def to_out(suggestion: Suggestion) -> SuggestionOut:
    portions = sorted(suggestion.portions, key=lambda p: -p.nutrition.kcal)
    return SuggestionOut(
        kcal=suggestion.totals.kcal,
        carbs_g=suggestion.totals.carbs_g,
        protein_g=suggestion.totals.protein_g,
        fat_g=suggestion.totals.fat_g,
        items=[item_out(portion) for portion in portions],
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
    result = solve(pantry, budget, request.meal, required=required)
    return SuggestionResponse(suggestions=[to_out(s) for s in result.suggestions])


# In the Docker image the page is already built and served from here. During
# development Vite serves it. This has to come last, because it answers every
# path that no endpoint above has taken.
if WEB_PAGE.is_dir():
    app.mount("/", StaticFiles(directory=WEB_PAGE, html=True))
