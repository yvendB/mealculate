"""Makes the list of foods for the search from the export of Open Food Facts.

Only runs on GitHub, once a week (.github/workflows/foods.yml), because the export is
too big for the small server. The server then loads the finished list with load_foods.py.

    curl EXPORT_URL | gunzip | python build_foods.py > foods-de.csv
"""

from __future__ import annotations

import csv
import html
import sys
from collections import Counter, defaultdict
from collections.abc import Iterable
from itertools import chain
from statistics import median

from mealculate.categories import from_tags
from mealculate.openfoodfacts import parse_quantity, search_words

COUNTRY = "en:germany"
NUTRIENTS = ["energy-kcal_100g", "carbohydrates_100g", "proteins_100g", "fat_100g"]
COLUMNS = ["barcode", "name", "brand", "pack_g", "kcal", "carbs_g", "protein_g", "fat_g"]
# merged_name: the name for the search, only if merge() made one food out of this and others.
COLUMNS += ["category", "popularity", "merged_name"]
# From so many brands on, a name like "Eggs" is not a product but a basic food.
FEWEST_BRANDS = 5
# The popularity of about one in ten foods is higher.
WELL_KNOWN = 3
# The list has about 236,000. With far fewer, something about the export has changed.
FEWEST = 150_000


def tidy(text: str) -> str:
    """'Rock &amp;  Roll' -> 'Rock & Roll', and without characters nobody can see."""
    visible = (char for char in html.unescape(text) if char.isprintable() or char.isspace())
    return " ".join("".join(visible).split())


def to_food(product: dict[str, str]) -> list | None:
    """None if the product is not sold in the country, or a value is missing or wrong."""
    countries = product["countries_tags"].split(",")
    name = tidy(product["product_name"])
    # Some have a note for the people who enter them instead of a name.
    if COUNTRY not in countries or not name or name.startswith("Do NOT add"):
        return None
    try:
        kcal, *macros = [round(float(product[key]), 1) for key in NUTRIENTS]
    except ValueError:
        return None
    # A little over 100 g comes from rounding.
    if not 0 <= kcal <= 900 or min(macros) < 0 or sum(macros) > 101:
        return None

    pack_g = parse_quantity(product["quantity"])
    # People scan all over the world. What is sold in many countries is not that much
    # more popular in this one.
    popularity = round(int(product["unique_scans_n"] or 0) / len(countries), 1)
    brand = tidy(product["brands"].split(",")[0])
    category = from_tags(product["categories_tags"].split(",")) or ""
    return [product["code"], name, brand, pack_g or "", kcal, *macros, category, popularity, ""]


def build(lines: Iterable[str]) -> list[list]:
    """The best known first. Of foods that look the same only the best known one."""
    lines = iter(lines)
    header = next(lines)
    # Splitting 5 million lines into 200 columns would take long, so this comes first.
    lines = (line for line in lines if COUNTRY in line)
    # The export has no quotes, a " is only a character.
    products = csv.DictReader(chain([header], lines), delimiter="\t", quoting=csv.QUOTE_NONE)
    foods = [food for food in map(to_food, products) if food]
    foods.sort(key=by_popularity)
    unique: dict[tuple, list] = {}
    for food in foods:
        _, name, brand, _, *values, _, _, _ = food
        unique.setdefault((name.lower(), brand.lower(), *values), food)
    foods = list(unique.values())
    return sorted([*merge(foods), *foods], key=by_popularity)


def by_popularity(food: list) -> float:
    return -food[COLUMNS.index("popularity")]


def merge(foods: list[list]) -> list[list]:
    """One new food for every basic food that many brands sell under the same name, so
    the search does not show "Eggs" 60 times. It has the values in the middle. Different
    ones stay apart: "Milk" is there with 65 kcal and with 47 kcal."""
    same_name = defaultdict(list)
    for food in foods:
        same_name[" ".join(search_words(food[1]))].append(food)
    merged = []
    for name, group in same_name.items():
        alike = [foods for foods in groups_alike(group) if is_one_food(foods)]
        merged += map(middle, alike)
        used = [food for foods in alike for food in foods]
        for food in group if alike else []:
            # Others with this name can be a food of their own. But if hardly anyone knows
            # them, their values are often wrong, so they are only found with the brand.
            if food in used or -by_popularity(food) < WELL_KNOWN:
                food[-1] = name
    return merged


def groups_alike(foods: list[list]) -> list[list[list]]:
    """Groups with about the same calories, the one with the most brands first."""
    foods = sorted(foods, key=lambda food: food[4])
    groups = []
    while True:
        candidates = (
            [food for food in foods[start:] if food[4] <= first[4] * 1.2 + 5]
            for start, first in enumerate(foods)
        )
        group = max(candidates, key=count_brands, default=[])
        if count_brands(group) < FEWEST_BRANDS:
            return groups
        groups.append(group)
        foods = [food for food in foods if food not in group]


def is_one_food(foods: list[list]) -> bool:
    """Not if they only have the calories in common, like sweet and salty popcorn."""
    middles = middle(foods)[5:8]
    close = [
        food
        for food in foods
        if all(abs(a - b) <= 8 for a, b in zip(food[5:8], middles, strict=True))
    ]
    return len(close) > len(foods) / 2


def count_brands(foods: list[list]) -> int:
    return len({food[2].lower() for food in foods})


def middle(foods: list[list]) -> list:
    _, names, _, _, *values, categories, popularities, _ = zip(*foods, strict=True)
    [(name, _)] = Counter(names).most_common(1)
    [(category, _)] = Counter(filter(None, categories)).most_common(1) or [("", 0)]
    values = [round(median(value), 1) for value in values]
    return ["", name, "", "", *values, category, round(sum(popularities), 1), ""]


if __name__ == "__main__":
    csv.field_size_limit(10_000_000)
    sys.stdin.reconfigure(encoding="utf-8", errors="replace", newline="\n")
    foods = build(sys.stdin)
    if len(foods) < FEWEST:
        sys.exit(f"Only {len(foods)} foods, so the export must have changed.")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(COLUMNS)
    writer.writerows(foods)
