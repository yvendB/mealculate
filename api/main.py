"""HTTP interface to the solver.

This file only translates: JSON in, solver call, JSON out. Everything about
which meal is a good one stays in the solver package.

    python -m uvicorn main:app --reload
"""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI
from pydantic import BaseModel, Field

from whatfits import Budget, Meal, Product, Suggestion, load_pantry, solve

PANTRY_FILE = Path(__file__).resolve().parent.parent / "solver" / "data" / "pantry.json"

app = FastAPI(title="WhatFits API")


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


def get_pantry() -> list[Product]:
    """Read on every request, so edits to the file show up without a restart.

    A dependency rather than a plain call so the tests can swap in their own
    pantry, and so a database can take its place later.
    """
    return load_pantry(PANTRY_FILE)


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
def suggest(
    request: SuggestionRequest,
    pantry: Annotated[list[Product], Depends(get_pantry)],
) -> SuggestionResponse:
    budget = Budget(
        kcal=request.kcal,
        carbs_g=request.carbs_g,
        protein_g=request.protein_g,
        fat_g=request.fat_g,
    )
    result = solve(pantry, budget, request.meal)
    return SuggestionResponse(suggestions=[to_out(s) for s in result.suggestions])
