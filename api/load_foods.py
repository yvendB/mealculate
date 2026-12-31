"""Fills the table of foods for the search with the newest list from GitHub.

    python load_foods.py           once
    python load_foods.py --daily   looks for a newer list every day, for the server
"""

from __future__ import annotations

import csv
import gzip
import io
import os
import sys
import time
import urllib.request
from collections.abc import Iterable

import psycopg
from psycopg import Connection, sql
from psycopg.rows import dict_row

import database
from build_foods import COLUMNS

URL = os.environ.get(
    "FOODS_URL", "https://github.com/yvendB/mealculate/releases/download/foods/foods-de.csv.gz"
)
HOUR = 60 * 60


def load(db: Connection, foods: Iterable[dict[str, str]], version: str) -> int:
    """Replaces all foods. The new ones go into a table of their own first, so the
    search can use the old ones until the last moment."""
    db.execute("CREATE TABLE food_new (LIKE food INCLUDING CONSTRAINTS)")
    count = 0
    columns = sql.SQL(", ").join(map(sql.Identifier, [*COLUMNS, "words"]))
    with db.cursor().copy(sql.SQL("COPY food_new ({}) FROM STDIN").format(columns)) as copy:
        for food in foods:
            words = " ".join(database.search_words(f"{food['name']} {food['brand']}"))
            # A space before every word, so the search can tell where one starts.
            copy.write_row([*(food.get(column) or None for column in COLUMNS), f" {words} "])
            count += 1
    db.execute("CREATE INDEX ON food_new USING gin (words public.gin_trgm_ops)")
    db.execute("ANALYZE food_new")
    db.execute("DROP TABLE food")
    db.execute("ALTER TABLE food_new RENAME TO food")
    # Remembers which list this is.
    db.execute(sql.SQL("COMMENT ON TABLE food IS {}").format(sql.Literal(version)))
    # Now it may be known what the products of the users are.
    for product in database.products_without_category(db):
        if category := database.guess_category(db, product["name"], product["barcode"]):
            database.set_category(db, product["id"], category)
    return count


def loaded_version(db: Connection) -> str | None:
    return db.execute("SELECT obj_description('food'::regclass) AS version").fetchone()["version"]


def update() -> None:
    """Loads the list, unless it is the one that is already there."""
    with psycopg.connect(database.DATABASE_URL, row_factory=dict_row) as db:
        # On a new server this can run before the app has made the tables.
        database.migrate(db)
        db.commit()
        with urllib.request.urlopen(URL, timeout=60) as response:
            version = response.headers["ETag"]
            if version and version == loaded_version(db):
                print("The foods are up to date.", flush=True)
                return
            text = io.TextIOWrapper(gzip.GzipFile(fileobj=response), encoding="utf-8")
            print(f"Loaded {load(db, csv.DictReader(text), version or '')} foods.", flush=True)


def update_daily() -> None:
    while True:
        try:
            update()
            time.sleep(24 * HOUR)
        except (OSError, EOFError, psycopg.Error) as error:
            # The search still works, with the old foods or with Open Food Facts itself.
            print(f"Could not load the foods: {error}", file=sys.stderr, flush=True)
            time.sleep(HOUR)


if __name__ == "__main__":
    update_daily() if "--daily" in sys.argv else update()
