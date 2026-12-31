"""Puts a food into one of a few groups, like the aisles of a supermarket.

Open Food Facts has thousands of categories, and a food is in all the ones above its
own too: a skyr is a dairy, a dessert and a fermented food. So the order of the rules
below decides, and the first one that fits wins.
"""

from __future__ import annotations

from collections.abc import Iterable
from enum import StrEnum


class Category(StrEnum):
    """In the order in which the pantry shows them."""

    MEAT_FISH = "meat_fish"
    DAIRY_EGGS = "dairy_eggs"
    FRUIT_VEGETABLES = "fruit_vegetables"
    GRAINS = "grains"
    LEGUMES_NUTS = "legumes_nuts"
    SAUCES = "sauces"
    MEALS = "meals"
    SNACKS = "snacks"
    DRINKS = "drinks"
    OTHER = "other"


_RULES: list[tuple[Category, str]] = [
    (Category.SNACKS, "bars protein-bars"),
    (Category.OTHER, "dietary-supplements bodybuilding-supplements protein-powders baby-foods"),
    (Category.DAIRY_EGGS, "cheeses butters"),
    (Category.SAUCES, "vegetable-oils broths spreads nut-butters honeys jams"),
    (Category.SNACKS, "ice-creams-and-sorbets ice-creams frozen-desserts"),
    (Category.MEALS, "meals pizzas-pies-and-quiches pizzas sandwiches soups"),
    (Category.DAIRY_EGGS, "milks plant-based-milk-alternatives milk-substitutes dairy-substitutes"),
    (Category.SAUCES, "dressings-and-sauces sauces condiments"),
    (Category.DAIRY_EGGS, "dairies yogurts eggs-and-their-products eggs"),
    (Category.DRINKS, "beverages-and-beverages-preparations beverages coffees"),
    (Category.MEAT_FISH, "meats-and-their-products meats meat-preparations seafood fishes"),
    (Category.MEAT_FISH, "fishes-and-their-products meat-alternatives meat-analogues"),
    (Category.GRAINS, "breakfast-cereals mueslis"),
    (Category.SNACKS, "biscuits-and-cakes confectioneries chocolates sweet-snacks salty-snacks"),
    (Category.LEGUMES_NUTS, "nuts-and-their-products nuts"),
    (Category.SNACKS, "snacks"),
    (Category.LEGUMES_NUTS, "legumes-and-their-products legumes"),
    (Category.FRUIT_VEGETABLES, "fruits-and-vegetables-based-foods fruits vegetables olives pickles"),
    (Category.GRAINS, "breads pastas flours cereals-and-their-products cereals-and-potatoes"),
    (Category.SAUCES, "fats sweeteners sugars syrups salts spices cooking-helpers"),
    (Category.SNACKS, "desserts cocoa-and-its-products"),
    (Category.LEGUMES_NUTS, "seeds"),
]
RULES = [(category, {f"en:{tag}" for tag in tags.split()}) for category, tags in _RULES]


def from_tags(tags: Iterable[str]) -> Category | None:
    """None if nothing that is known fits."""
    tags = set(tags)
    return next((category for category, known in RULES if tags & known), None)
