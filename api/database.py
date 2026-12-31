"""The connection to PostgreSQL, and all SQL."""

from __future__ import annotations

import os
import re
from collections import Counter
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends
from psycopg import Connection, sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from mealculate.openfoodfacts import name_key, search_words

# The default is the database from compose.yaml.
DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://mealculate:mealculate@127.0.0.1:5432/mealculate"
)
MIGRATIONS = Path(__file__).with_name("migrations")

Row = dict[str, Any]

# Keeps a few connections open, because opening one takes longer than a query.
pool = ConnectionPool(DATABASE_URL, open=False, kwargs={"row_factory": dict_row})


def get_connection() -> Iterator[Connection[Row]]:
    """One connection per request, and one transaction: it is committed when the
    endpoint is done, or rolled back if the endpoint raises an error."""
    with pool.connection() as connection:
        yield connection


# scope="function" commits before the answer is sent. Otherwise the browser
# could ask for the pantry again before its own change is in there.
Database = Annotated[Connection[Row], Depends(get_connection, scope="function")]


def migrate(db: Connection[Row]) -> None:
    """Bring the tables up to date: run every file in migrations/ once, in order.

    A file that has been released is never edited. A change is a new file.
    """
    # Two servers that start at the same time must not both do this.
    db.execute("SELECT pg_advisory_xact_lock(1)")
    db.execute("CREATE TABLE IF NOT EXISTS migration (name text PRIMARY KEY)")
    done = {row["name"] for row in db.execute("SELECT name FROM migration")}

    # The first version of the app had the product table, but no list of migrations.
    if not done and db.execute("SELECT to_regclass('product') AS name").fetchone()["name"]:
        done.add("001_products.sql")
        db.execute("INSERT INTO migration VALUES ('001_products.sql')")

    for file in sorted(MIGRATIONS.glob("*.sql")):
        if file.name not in done:
            db.execute(file.read_text(encoding="utf-8"))
            db.execute("INSERT INTO migration VALUES (%s)", [file.name])


# --- accounts and sessions ---


def insert_account(db: Connection[Row], email: str, password_hash: str | None) -> Row | None:
    """None if there already is an account with this email."""
    return db.execute(
        "INSERT INTO account (email, password_hash) VALUES (%s, %s)"
        " ON CONFLICT (email) DO NOTHING RETURNING *",
        [email, password_hash],
    ).fetchone()


def account_by_email(db: Connection[Row], email: str) -> Row | None:
    return db.execute("SELECT * FROM account WHERE email = %s", [email]).fetchone()


def account_by_session(db: Connection[Row], token_hash: bytes) -> Row | None:
    return db.execute(
        "SELECT account.* FROM session JOIN account ON account.id = session.account_id"
        " WHERE token_hash = %s AND expires_at > now()",
        [token_hash],
    ).fetchone()


def set_password(db: Connection[Row], email: str, password_hash: str) -> Row | None:
    """None if there is no account with this email."""
    return db.execute(
        "UPDATE account SET password_hash = %s WHERE email = %s RETURNING *",
        [password_hash, email],
    ).fetchone()


def account_by_identity(db: Connection[Row], provider: str, subject: str) -> Row | None:
    return db.execute(
        "SELECT account.* FROM identity JOIN account ON account.id = identity.account_id"
        " WHERE provider = %s AND subject = %s",
        [provider, subject],
    ).fetchone()


def identities_of(db: Connection[Row], account_id: int) -> list[Row]:
    return db.execute(
        "SELECT provider, subject FROM identity WHERE account_id = %s", [account_id]
    ).fetchall()


def insert_identity(db: Connection[Row], provider: str, subject: str, account_id: int) -> None:
    db.execute(
        "INSERT INTO identity VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
        [provider, subject, account_id],
    )


def delete_identities(db: Connection[Row], account_id: int) -> None:
    db.execute("DELETE FROM identity WHERE account_id = %s", [account_id])


def insert_pending_identity(
    db: Connection[Row], token_hash: bytes, provider: str, subject: str, email: str, minutes: int
) -> None:
    db.execute("DELETE FROM pending_identity WHERE expires_at < now()")
    db.execute(
        "INSERT INTO pending_identity"
        " VALUES (%s, %s, %s, %s, now() + make_interval(mins => %s))",
        [token_hash, provider, subject, email, minutes],
    )


def pending_identity(db: Connection[Row], token_hash: bytes) -> Row | None:
    return db.execute(
        "SELECT * FROM pending_identity WHERE token_hash = %s AND expires_at > now()",
        [token_hash],
    ).fetchone()


def delete_pending_identity(db: Connection[Row], token_hash: bytes) -> None:
    db.execute("DELETE FROM pending_identity WHERE token_hash = %s", [token_hash])


def save_email_code(db: Connection[Row], email: str, code: str, minutes: int) -> None:
    """Replaces the last code for this email."""
    db.execute("DELETE FROM email_code WHERE expires_at < now()")
    db.execute(
        "INSERT INTO email_code VALUES (%s, %s, now() + make_interval(mins => %s))"
        " ON CONFLICT (email) DO UPDATE"
        " SET code = excluded.code, expires_at = excluded.expires_at",
        [email, code, minutes],
    )


def use_email_code(db: Connection[Row], email: str, code: str) -> bool:
    """False if the code is wrong or too old. Checks and deletes in one step, so a
    code cannot be used twice at the same moment."""
    query = "DELETE FROM email_code WHERE email = %s AND code = %s AND expires_at > now()"
    return db.execute(query, [email, code]).rowcount == 1


def finish_onboarding(db: Connection[Row], account_id: int) -> None:
    db.execute("UPDATE account SET is_new = false WHERE id = %s", [account_id])


def give_consent(db: Connection[Row], account_id: int) -> None:
    """Keeps the time of the first consent if it is given twice."""
    db.execute(
        "UPDATE account SET consent_at = coalesce(consent_at, now()) WHERE id = %s", [account_id]
    )


def withdraw_consent(db: Connection[Row], account_id: int) -> None:
    """Deletes the goals, the body, the saved meals, and everything eaten and done."""
    db.execute("DELETE FROM entry WHERE account_id = %s", [account_id])
    db.execute("DELETE FROM saved_meal WHERE account_id = %s", [account_id])
    db.execute("DELETE FROM activity WHERE account_id = %s", [account_id])
    db.execute(
        "UPDATE account SET consent_at = NULL,"
        " goal_kcal = NULL, goal_carbs_g = NULL, goal_protein_g = NULL, goal_fat_g = NULL,"
        " next_goal_day = NULL, next_goal_kcal = NULL, next_goal_carbs_g = NULL,"
        " next_goal_protein_g = NULL, next_goal_fat_g = NULL,"
        " body_weight_kg = NULL, body_height_cm = NULL, body_age = NULL, body_sex = NULL,"
        " body_activity = NULL, body_direction = NULL, body_kg_per_week = NULL"
        " WHERE id = %s",
        [account_id],
    )


def delete_account(db: Connection[Row], account_id: int) -> None:
    """Everything that belongs to it goes with it (ON DELETE CASCADE)."""
    db.execute("DELETE FROM account WHERE id = %s", [account_id])


def insert_session(db: Connection[Row], token_hash: bytes, account_id: int, days: int) -> None:
    db.execute("DELETE FROM session WHERE expires_at < now()")
    db.execute(
        "INSERT INTO session VALUES (%s, %s, now() + make_interval(days => %s))",
        [token_hash, account_id, days],
    )


def delete_session(db: Connection[Row], token_hash: bytes) -> None:
    db.execute("DELETE FROM session WHERE token_hash = %s", [token_hash])


def delete_sessions(db: Connection[Row], account_id: int) -> None:
    db.execute("DELETE FROM session WHERE account_id = %s", [account_id])


# --- products: every query is limited to one account ---


def adopt_products(db: Connection[Row], account_id: int) -> None:
    """Take over products from before there were accounts, if there are any."""
    db.execute("UPDATE product SET account_id = %s WHERE account_id IS NULL", [account_id])


def all_products(db: Connection[Row], account_id: int) -> list[Row]:
    return db.execute(
        "SELECT * FROM product WHERE account_id = %s ORDER BY lower(name), id", [account_id]
    ).fetchall()


def insert_product(db: Connection[Row], account_id: int, values: Row) -> Row:
    values = {**values, "account_id": account_id}
    query = sql.SQL("INSERT INTO product ({}) VALUES ({}) RETURNING *").format(
        sql.SQL(", ").join(map(sql.Identifier, values)),
        sql.SQL(", ").join(map(sql.Placeholder, values)),
    )
    return db.execute(query, values).fetchone()


def update_product(
    db: Connection[Row], account_id: int, product_id: int, values: Row
) -> Row | None:
    """None if this account has no product with this id."""
    query = sql.SQL(
        "UPDATE product SET {} WHERE id = %(id)s AND account_id = %(account_id)s RETURNING *"
    ).format(
        sql.SQL(", ").join(
            sql.SQL("{} = {}").format(sql.Identifier(name), sql.Placeholder(name))
            for name in values
        )
    )
    return db.execute(query, {**values, "id": product_id, "account_id": account_id}).fetchone()


def delete_product(db: Connection[Row], account_id: int, product_id: int) -> bool:
    """False if this account has no product with this id."""
    query = "DELETE FROM product WHERE id = %s AND account_id = %s"
    return db.execute(query, [product_id, account_id]).rowcount == 1


def products_without_category(db: Connection[Row]) -> list[Row]:
    """The only query for products of all accounts, for load_foods.py."""
    return db.execute("SELECT id, name, barcode FROM product WHERE category IS NULL").fetchall()


def set_category(db: Connection[Row], product_id: int, category: str) -> None:
    db.execute("UPDATE product SET category = %s WHERE id = %s", [category, product_id])


# --- diary: goal and body are part of the account, the rest is limited to one account ---


def set_goal(db: Connection[Row], account_id: int, goal: Row) -> None:
    """Counts right away, also instead of a goal that would have started later."""
    db.execute(
        "UPDATE account SET goal_kcal = %(kcal)s, goal_carbs_g = %(carbs_g)s,"
        " goal_protein_g = %(protein_g)s, goal_fat_g = %(fat_g)s, next_goal_day = NULL,"
        " next_goal_kcal = NULL, next_goal_carbs_g = NULL, next_goal_protein_g = NULL,"
        " next_goal_fat_g = NULL WHERE id = %(id)s",
        {**goal, "id": account_id},
    )


def set_next_goal(db: Connection[Row], account_id: int, day: date, goal: Row) -> None:
    db.execute(
        "UPDATE account SET next_goal_day = %(day)s, next_goal_kcal = %(kcal)s,"
        " next_goal_carbs_g = %(carbs_g)s, next_goal_protein_g = %(protein_g)s,"
        " next_goal_fat_g = %(fat_g)s WHERE id = %(id)s",
        {**goal, "day": day, "id": account_id},
    )


def set_body(db: Connection[Row], account_id: int, body: Row) -> None:
    db.execute(
        "UPDATE account SET body_weight_kg = %(weight_kg)s, body_height_cm = %(height_cm)s,"
        " body_age = %(age)s, body_sex = %(sex)s, body_activity = %(activity)s,"
        " body_direction = %(direction)s, body_kg_per_week = %(kg_per_week)s WHERE id = %(id)s",
        {**body, "id": account_id},
    )


def entries_of_day(db: Connection[Row], account_id: int, day: date) -> list[Row]:
    return db.execute(
        "SELECT * FROM entry WHERE account_id = %s AND day = %s ORDER BY id", [account_id, day]
    ).fetchall()


def all_entries(db: Connection[Row], account_id: int) -> list[Row]:
    return db.execute(
        "SELECT * FROM entry WHERE account_id = %s ORDER BY day, id", [account_id]
    ).fetchall()


def insert_entry(
    db: Connection[Row], account_id: int, day: date, meal: str, food: Row
) -> Row:
    return db.execute(
        "INSERT INTO entry"
        " (account_id, day, meal, name, amount, kcal, carbs_g, protein_g, fat_g) VALUES"
        " (%(account_id)s, %(day)s, %(meal)s, %(name)s, %(amount)s,"
        " %(kcal)s, %(carbs_g)s, %(protein_g)s, %(fat_g)s) RETURNING *",
        {**food, "account_id": account_id, "day": day, "meal": meal},
    ).fetchone()


def delete_entry(db: Connection[Row], account_id: int, entry_id: int) -> bool:
    """False if this account has no entry with this id."""
    query = "DELETE FROM entry WHERE id = %s AND account_id = %s"
    return db.execute(query, [entry_id, account_id]).rowcount == 1


def delete_meal(db: Connection[Row], account_id: int, day: date, meal: str) -> None:
    db.execute(
        "DELETE FROM entry WHERE account_id = %s AND day = %s AND meal = %s",
        [account_id, day, meal],
    )


def recent_meals(db: Connection[Row], account_id: int, meal: str, days: int) -> list[Row]:
    """The names of what was eaten at this meal, one row for each day."""
    return db.execute(
        "SELECT day, array_agg(name) AS foods FROM entry"
        " WHERE account_id = %s AND meal = %s AND day > current_date - %s::int GROUP BY day",
        [account_id, meal, days],
    ).fetchall()


def saved_meals(db: Connection[Row], account_id: int) -> list[Row]:
    return db.execute(
        "SELECT * FROM saved_meal WHERE account_id = %s ORDER BY lower(name)", [account_id]
    ).fetchall()


def save_meal(db: Connection[Row], account_id: int, meal: Row) -> Row:
    return db.execute(
        "INSERT INTO saved_meal (account_id, name, meal, foods)"
        " VALUES (%(account_id)s, %(name)s, %(meal)s, %(foods)s)"
        " ON CONFLICT (account_id, lower(name)) DO UPDATE"
        " SET name = excluded.name, meal = excluded.meal, foods = excluded.foods RETURNING *",
        {**meal, "foods": Jsonb(meal["foods"]), "account_id": account_id},
    ).fetchone()


def delete_saved_meal(db: Connection[Row], account_id: int, meal_id: int) -> bool:
    """False if this account has no saved meal with this id."""
    query = "DELETE FROM saved_meal WHERE id = %s AND account_id = %s"
    return db.execute(query, [meal_id, account_id]).rowcount == 1


def activities_of_day(db: Connection[Row], account_id: int, day: date) -> list[Row]:
    return db.execute(
        "SELECT * FROM activity WHERE account_id = %s AND day = %s ORDER BY id", [account_id, day]
    ).fetchall()


def recent_activities(db: Connection[Row], account_id: int, day: date) -> list[Row]:
    """The last time of each of the last three sports, up to this day."""
    return db.execute(
        "SELECT * FROM ("
        " SELECT DISTINCT ON (kind) * FROM activity WHERE account_id = %s AND day <= %s"
        " ORDER BY kind, day DESC, id DESC"
        ") AS last_time ORDER BY day DESC, id DESC LIMIT 3",
        [account_id, day],
    ).fetchall()


def all_activities(db: Connection[Row], account_id: int) -> list[Row]:
    return db.execute(
        "SELECT * FROM activity WHERE account_id = %s ORDER BY day, id", [account_id]
    ).fetchall()


def insert_activity(db: Connection[Row], account_id: int, activity: Row) -> Row:
    return db.execute(
        "INSERT INTO activity (account_id, day, kind, intensity, minutes, kcal) VALUES"
        " (%(account_id)s, %(day)s, %(kind)s, %(intensity)s, %(minutes)s, %(kcal)s) RETURNING *",
        {**activity, "account_id": account_id},
    ).fetchone()


def change_activity(
    db: Connection[Row], account_id: int, activity_id: int, activity: Row
) -> Row | None:
    """None if this account has no activity with this id."""
    return db.execute(
        "UPDATE activity SET day = %(day)s, kind = %(kind)s, intensity = %(intensity)s,"
        " minutes = %(minutes)s, kcal = %(kcal)s"
        " WHERE id = %(id)s AND account_id = %(account_id)s RETURNING *",
        {**activity, "id": activity_id, "account_id": account_id},
    ).fetchone()


def delete_activity(db: Connection[Row], account_id: int, activity_id: int) -> bool:
    """False if this account has no activity with this id."""
    query = "DELETE FROM activity WHERE id = %s AND account_id = %s"
    return db.execute(query, [activity_id, account_id]).rowcount == 1


# --- foods: the same for all accounts, filled by load_foods.py ---


def search_foods(db: Connection[Row], words: list[str], limit: int) -> list[Row]:
    """Foods with all of these words in the name or brand, the best first."""
    return _foods_where(db, "{} LIKE %s", [f"%{word}%" for word in words], words, limit)


def search_similar_foods(db: Connection[Row], words: list[str], limit: int) -> list[Row]:
    """The same, but the words may have typos."""
    # How much of a word has to be right. The default of 0.6 is too strict for short ones.
    db.execute("SET LOCAL pg_trgm.word_similarity_threshold = 0.5")
    return _foods_where(db, "{} OPERATOR(public.%%>) %s", words, words, limit)


def guess_category(db: Connection[Row], name: str, barcode: str | None) -> str | None:
    """The category of the same food, or the one most foods with this name have."""
    if barcode:
        query = "SELECT category FROM food WHERE barcode = %s AND category IS NOT NULL LIMIT 1"
        if row := db.execute(query, [barcode]).fetchone():
            return row["category"]
    # What comes after the name is a detail or the brand: "Rice, dry", "Skyr (Brand)".
    words = search_words(re.split(r" \(|, ", name)[0])
    if not words:
        return None
    foods = [food for food in search_foods(db, words, 50) if food["category"]]
    key = name_key(" ".join(words))
    # "Paprika" is a vegetable, although most foods with that word are crisps.
    same = [food for food in foods if name_key(food["name"]) == key]
    # One without a barcode stands for many foods, see merge() in build_foods.py.
    merged = [food for food in same if food["barcode"] is None]
    counts = Counter(food["category"] for food in merged or same or foods[:15])
    # No category is better than a wrong one.
    for category, count in counts.most_common(1):
        if count > counts.total() / 2:
            return category
    return None


def _foods_where(
    db: Connection[Row], condition: str, values: list[str], words: list[str], limit: int
) -> list[Row]:
    fits = " AND ".join([condition.format("words")] * len(values))
    # Foods that were merged into one are only found with more than their name, like the brand.
    name_fits = " AND ".join([condition.format("merged_name")] * len(values))
    # The best ones have words that start like the ones typed in, not much else in the
    # name, few typos, and are well known. Merged ones, which have no barcode, come before that
    # if they are what was typed in, give or take two letters: "Tomaten" for "tomate".
    return db.execute(
        f"SELECT * FROM food WHERE {fits} AND (merged_name IS NULL OR NOT ({name_fits}))"
        " ORDER BY (words LIKE ALL (%s))::int + public.similarity(words, %s)"
        " + 2 * public.word_similarity(%s, words) + 0.2 * ln(1 + popularity)"
        " + (barcode IS NULL AND length(words) <= length(%s) + 4)::int DESC, name"
        " LIMIT %s",
        [*values, *values, [f"% {word}%" for word in words], *[" ".join(words)] * 3, limit],
    ).fetchall()
