"""Makes the list of foods for the search from the export of Open Food Facts.

Only runs on GitHub, once a week (.github/workflows/foods.yml), because the export is
too big for the small server. The server then loads the finished list with load_foods.py.

    curl EXPORT_URL | gunzip | python build_foods.py > foods-de.csv
"""

from __future__ import annotations

import csv
import html
import sys
from collections.abc import Iterable
from itertools import chain

from mealculate.categories import from_tags
from mealculate.openfoodfacts import parse_quantity

COUNTRY = "en:germany"
NUTRIENTS = ["energy-kcal_100g", "carbohydrates_100g", "proteins_100g", "fat_100g"]
COLUMNS = ["barcode", "name", "brand", "pack_g", "kcal", "carbs_g", "protein_g", "fat_g"]
COLUMNS += ["category", "popularity"]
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
    if COUNTRY not in countries or not name:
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
    return [product["code"], name, brand, pack_g or "", kcal, *macros, category, popularity]


def build(lines: Iterable[str]) -> list[list]:
    """The best known first. Of foods that look the same only the best known one."""
    lines = iter(lines)
    header = next(lines)
    # Splitting 5 million lines into 200 columns would take long, so this comes first.
    lines = (line for line in lines if COUNTRY in line)
    # The export has no quotes, a " is only a character.
    products = csv.DictReader(chain([header], lines), delimiter="\t", quoting=csv.QUOTE_NONE)
    foods = [food for food in map(to_food, products) if food]
    foods.sort(key=lambda food: -food[-1])
    unique: dict[tuple, list] = {}
    for food in foods:
        _, name, brand, _, *values, _, _ = food
        unique.setdefault((name.lower(), brand.lower(), *values), food)
    return list(unique.values())


if __name__ == "__main__":
    csv.field_size_limit(10_000_000)
    sys.stdin.reconfigure(encoding="utf-8", errors="replace", newline="\n")
    foods = build(sys.stdin)
    if len(foods) < FEWEST:
        sys.exit(f"Only {len(foods)} foods, so the export must have changed.")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(COLUMNS)
    writer.writerows(foods)
