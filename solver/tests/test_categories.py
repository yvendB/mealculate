from __future__ import annotations

import pytest

from mealculate.categories import Category, from_tags


@pytest.mark.parametrize(
    "tags,category",
    [
        ("en:dairies,en:desserts,en:cheeses,en:skyrs", Category.DAIRY_EGGS),
        ("en:plant-based-foods-and-beverages,en:legumes,en:seeds,en:canned-foods", "legumes_nuts"),
        ("en:snacks,en:sweet-snacks,en:bars,en:bodybuilding-supplements", Category.SNACKS),
        ("en:breakfasts,en:spreads,en:legumes,en:peanut-butters", Category.SAUCES),
        ("en:meals,en:meals-with-chicken,en:meats", Category.MEALS),
        ("de:kidney-bohnen", None),
        ("", None),
    ],
)
def test_the_first_rule_that_fits_wins(tags, category):
    assert from_tags(tags.split(",")) == category
