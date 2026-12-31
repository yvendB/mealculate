"""Saved meals, and moving up what was eaten lately."""

from __future__ import annotations

import pytest

from conftest import make_product
from mealculate import (
    Budget,
    EatenMeal,
    MassGrid,
    Meal,
    Nutrition,
    SavedFood,
    SavedMeal,
    food_key,
    habit,
    rank_saved,
    solve,
)

LUNCH = Meal.LUNCH
PANCAKES = frozenset({"banana", "eggs", "protein powder"})


def saved(number, kcal, names=PANCAKES, meal=LUNCH):
    """A meal whose amounts cannot be changed."""
    foods = [SavedFood(name, Nutrition(kcal=kcal / len(names))) for name in sorted(names)]
    return SavedMeal(number, meal, tuple(foods))


def test_a_habit_fades_and_has_a_limit():
    today, last_week, long_ago = (EatenMeal(PANCAKES, days) for days in (0, 7, 40))
    assert habit(PANCAKES, [today]) == 1
    assert habit(PANCAKES, [last_week]) == pytest.approx(0.75)
    assert habit(PANCAKES, [long_ago]) == 0
    assert habit(PANCAKES, [today] * 5) == 2


def test_a_part_of_a_meal_counts_less_and_other_food_not_at_all():
    eaten = [EatenMeal(PANCAKES | {"coffee"}, 0)]
    assert habit(PANCAKES, eaten) == pytest.approx(0.75)
    assert habit({"banana", "eggs"}, eaten) == 0
    assert habit(PANCAKES | {"quark"}, eaten) == 0


def test_what_was_eaten_lately_is_suggested_first():
    grid = MassGrid(step_g=10, min_g=100, max_g=100)
    # Skyr is the better match.
    pantry = [make_product("skyr", kcal=300, grid=grid), make_product("oats", kcal=250, grid=grid)]
    budget = Budget(kcal=300)

    assert solve(pantry, budget).suggestions[0].product_ids == {"skyr"}

    best = solve(pantry, budget, eaten=[EatenMeal(frozenset({food_key(" OATS ")}), 1)]).suggestions[0]
    assert best.product_ids == {"oats"}
    assert best.habit > 0.9
    assert sum(best.breakdown.values()) == pytest.approx(best.score)


def test_saved_meals_have_to_fit_the_budget():
    small, right, close = (
        saved(number, kcal) for number, kcal in enumerate((200, 500, 450))
    )
    ranked = rank_saved([small, close, right], Budget(kcal=500), LUNCH)
    assert [one.meal for one in ranked] == [right, close]


def test_a_saved_meal_that_was_eaten_lately_comes_first():
    pancakes = saved(1, 450)
    porridge = saved(2, 500, {"oats", "milk"})
    ranked = rank_saved([porridge, pancakes], Budget(kcal=500), LUNCH, eaten=[EatenMeal(PANCAKES, 2)])
    assert [one.meal for one in ranked] == [pancakes, porridge]


def test_a_saved_meal_is_for_its_meal_of_the_day_or_where_it_was_eaten():
    pancakes = saved(1, 500, meal=Meal.BREAKFAST)

    def comes_up(meal, eaten=()):
        return bool(rank_saved([pancakes], Budget(kcal=500), meal, eaten=eaten))

    assert comes_up(Meal.BREAKFAST)
    assert not comes_up(LUNCH)
    assert comes_up(LUNCH, [EatenMeal(PANCAKES, 3)])


def test_a_saved_meal_grows_and_shrinks_in_whole_steps():
    eggs = SavedFood("Eggs", Nutrition(kcal=160, protein_g=14), grams=116, step_g=58)
    powder = SavedFood("Powder", Nutrition(kcal=120, protein_g=24), grams=30, step_g=10)
    syrup = SavedFood("Syrup", Nutrition(kcal=60))
    pancakes = SavedMeal(1, LUNCH, (eggs, powder, syrup))

    def amounts(kcal):
        ranked = rank_saved([pancakes], Budget(kcal=kcal), LUNCH)
        return [food.grams for one in ranked for food in one.foods]

    # As it was saved, if that is close enough.
    assert amounts(340) == amounts(350) == [116, 30, None]
    assert amounts(620) == [232, 60, None]
    assert amounts(200) == [58, 20, None]
    assert amounts(1000) == []

    [large] = rank_saved([pancakes], Budget(kcal=620), LUNCH)
    assert large.totals.kcal == pytest.approx(620)
    assert large.totals.protein_g == pytest.approx(76)
