"""Meals the user likes: the ones saved as a meal, and what was eaten lately.

People are creatures of habit and often eat the same thing for breakfast. So a meal
that was eaten recently moves up in the suggestions. The more often and the more
recently it was eaten, the more it moves up.

Foods are compared by name, because that is all the diary knows about them. A copy
in there stays the same when a product is changed or deleted.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable, Sequence
from dataclasses import dataclass, replace
from math import floor, log2

from .model import Budget, Meal, Nutrition
from .scoring import DEFAULT_WEIGHTS, Weights, fit_cost

RECENT_DAYS = 28
"""After this many days a meal is forgotten."""

MOST = 2.0
"""A habit does not count more than this, or nothing new would ever come up."""


MOST_OF_THE_PLATE = 0.7
"""So much of what was eaten has to be the same foods."""

SIZES = (1, 0.5, 0.75, 1.25, 1.5, 1.75, 2)
"""A saved meal can be larger or smaller, because it seldom fits the budget as it is."""


def food_key(name: str) -> str:
    return " ".join(name.casefold().split())


@dataclass(frozen=True)
class EatenMeal:
    foods: frozenset[str]
    """The names, from `food_key`."""

    days_ago: int


@dataclass(frozen=True)
class SavedFood:
    name: str
    nutrition: Nutrition
    """Of the whole amount, not per 100 g."""

    grams: float | None = None
    step_g: float | None = None
    """None if only the calories are known. Then the amount cannot be changed."""

    def resized(self, size: float) -> SavedFood:
        """About `size` times as much, in whole steps: there is no 1.3rd egg."""
        if self.grams is None or self.step_g is None:
            return self
        steps = floor(self.grams * (size - 1) / self.step_g + 0.5)
        grams = self.grams + steps * self.step_g
        if grams == self.grams or grams <= 0:
            return self
        # `scaled` reads the values as per 100 g.
        return replace(self, grams=grams, nutrition=self.nutrition.scaled(100 * grams / self.grams))


@dataclass(frozen=True)
class SavedMeal:
    """A meal the user put together."""

    id: int
    meal: Meal
    """What it was saved for."""

    foods: tuple[SavedFood, ...]

    @property
    def names(self) -> frozenset[str]:
        return frozenset(food_key(food.name) for food in self.foods)


@dataclass(frozen=True)
class RankedMeal:
    meal: SavedMeal
    foods: tuple[SavedFood, ...]
    """In the amounts that fit best, in the same order."""

    totals: Nutrition
    score: float
    habit: float


def habit(foods: Collection[str], eaten: Iterable[EatenMeal]) -> float:
    """How used the user is to eating these foods together, from 0 to `MOST`.

    Having eaten exactly this today is 1, and it fades to 0 over `RECENT_DAYS`. If
    there was a bit more on the plate it counts a bit less: pancakes with a coffee are
    still pancakes, but the banana in them alone is not.
    """
    foods = set(foods)
    total = 0.0
    for meal in eaten:
        if not foods <= meal.foods:
            continue
        share = len(foods) / len(meal.foods)
        if share >= MOST_OF_THE_PLATE:
            total += share * max(1 - max(meal.days_ago, 0) / RECENT_DAYS, 0)
    return min(total, MOST)


def rank_saved(
    meals: Sequence[SavedMeal],
    budget: Budget,
    meal: Meal,
    *,
    eaten: Sequence[EatenMeal] = (),
    weights: Weights = DEFAULT_WEIGHTS,
) -> list[RankedMeal]:
    """The saved meals that fit the budget, best first. The scores can be compared with
    those of `solve`. However many foods it has, a saved meal costs as much as one.

    `eaten` is what was eaten at this meal of the day. So pancakes that were saved for
    breakfast also come up for dinner once they were eaten there."""
    ranked = []
    for saved in meals:
        used_to = habit(saved.names, eaten)
        if not (used_to or saved.meal == meal):
            continue
        fixed = weights.component - weights.saved_bonus - used_to * weights.habit
        fitting = []
        for size in SIZES:
            foods = tuple(food.resized(size) for food in saved.foods)
            totals = sum((food.nutrition for food in foods), Nutrition())
            if budget.accepts(totals.kcal):
                cost = fit_cost(
                    totals.kcal, totals.carbs_g, totals.protein_g, totals.fat_g, budget, weights
                )
                score = fixed + cost + abs(log2(size)) * weights.resized
                fitting.append(RankedMeal(saved, foods, totals, score, used_to))
        if fitting:
            ranked.append(min(fitting, key=lambda one: one.score))
    return sorted(ranked, key=lambda one: one.score)
