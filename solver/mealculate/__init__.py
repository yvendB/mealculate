"""Mealculate solver -- phase 0 prototype.

Given what is left of today's calorie budget and what is actually in the
cupboard, propose meals in amounts a person can serve: whole tins, whole
pieces, sensible gram steps.
"""

from . import barcode, openfoodfacts
from .habits import RECENT_DAYS, EatenMeal, RankedMeal, SavedFood, SavedMeal, food_key, habit, rank_saved
from .model import (
    Budget,
    MassGrid,
    Meal,
    Nutrition,
    PackGrid,
    Portion,
    Product,
    Suggestion,
    format_packs,
    plausibility_problems,
)
from .pantry import PantryError, check_pantry, load_pantry
from .scoring import DEFAULT_WEIGHTS, Weights, score
from .search import SolveResult, solve

__all__ = [
    "Budget",
    "barcode",
    "openfoodfacts",
    "DEFAULT_WEIGHTS",
    "EatenMeal",
    "MassGrid",
    "Meal",
    "Nutrition",
    "PackGrid",
    "PantryError",
    "Portion",
    "Product",
    "RECENT_DAYS",
    "RankedMeal",
    "SavedFood",
    "SavedMeal",
    "SolveResult",
    "Suggestion",
    "Weights",
    "check_pantry",
    "food_key",
    "format_packs",
    "habit",
    "load_pantry",
    "plausibility_problems",
    "rank_saved",
    "score",
    "solve",
]
