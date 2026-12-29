"""HTTP interface to the solver.

This file only translates: JSON in, solver call, JSON out. Everything about
which meal is a good one stays in the solver package. The pantry is in
products.py, its SQL in database.py.

    python -m uvicorn main:app --reload
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from psycopg import Connection
from pydantic import BaseModel, Field

import database
import products
from database import Database, Row
from whatfits import Budget, Meal, Suggestion, load_pantry, solve

ROOT = Path(__file__).resolve().parent.parent
EXAMPLE_PANTRY = ROOT / "solver" / "data" / "pantry.json"
WEB_PAGE = ROOT / "web" / "dist"


def prepare(db: Connection[Row]) -> None:
    """The very first start creates the table and fills in the example pantry."""
    if database.create_tables(db):
        for product in load_pantry(EXAMPLE_PANTRY):
            database.insert_product(db, products.to_row(products.from_solver(product)))


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Runs once when the API starts, and after the yield when it stops."""
    with database.pool:
        # Without a database this stops the start with an error.
        database.pool.wait(timeout=10)
        with database.pool.connection() as db:
            prepare(db)
        yield


app = FastAPI(title="WhatFits API", lifespan=lifespan)
app.include_router(products.router)


# What the browser sends. FastAPI rejects anything outside these limits with a
# 422 before our own code runs.
class SuggestionRequest(BaseModel):
    kcal: float = Field(gt=0, le=5000)
    carbs_g: float | None = Field(default=None, ge=0, le=1000)
    protein_g: float | None = Field(default=None, ge=0, le=1000)
    fat_g: float | None = Field(default=None, ge=0, le=1000)
    meal: Meal = Meal.DINNER


# What the browser gets back.
class ItemOut(BaseModel):
    product_id: str
    name: str
    amount: str
    kcal: float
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


def to_out(suggestion: Suggestion) -> SuggestionOut:
    portions = sorted(suggestion.portions, key=lambda p: -p.nutrition.kcal)
    return SuggestionOut(
        kcal=suggestion.totals.kcal,
        carbs_g=suggestion.totals.carbs_g,
        protein_g=suggestion.totals.protein_g,
        fat_g=suggestion.totals.fat_g,
        items=[
            ItemOut(
                product_id=p.product.id,
                name=p.product.name,
                amount=p.label,
                kcal=p.nutrition.kcal,
                finishes_open_pack=p.packaging.finishes_open_pack,
                leftover_g=p.packaging.leftover_g,
            )
            for p in portions
        ],
    )


# A plain `def`, not `async def`: the solver is CPU work, so FastAPI should run
# it in a worker thread instead of blocking the event loop.
@app.post("/api/suggestions")
def suggest(request: SuggestionRequest, db: Database) -> SuggestionResponse:
    pantry = [products.to_solver(row) for row in database.all_products(db) if row["in_stock"]]
    budget = Budget(
        kcal=request.kcal,
        carbs_g=request.carbs_g,
        protein_g=request.protein_g,
        fat_g=request.fat_g,
    )
    result = solve(pantry, budget, request.meal)
    return SuggestionResponse(suggestions=[to_out(s) for s in result.suggestions])


# In the Docker image the page is already built and served from here. During
# development Vite serves it. This has to come last, because it answers every
# path that no endpoint above has taken.
if WEB_PAGE.is_dir():
    app.mount("/", StaticFiles(directory=WEB_PAGE, html=True))
