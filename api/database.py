"""The connection to PostgreSQL, and all SQL for the pantry."""

from __future__ import annotations

import os
from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends
from psycopg import Connection, sql
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

# The default is the database from compose.yaml.
DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://whatfits:whatfits@127.0.0.1:5432/whatfits"
)
SCHEMA = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")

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


def create_tables(db: Connection[Row]) -> bool:
    """Set up an empty database. False if that has already been done."""
    if db.execute("SELECT to_regclass('product') AS name").fetchone()["name"]:
        return False
    db.execute(SCHEMA)
    return True


def all_products(db: Connection[Row]) -> list[Row]:
    return db.execute("SELECT * FROM product ORDER BY lower(name), id").fetchall()


def insert_product(db: Connection[Row], values: Row) -> Row:
    query = sql.SQL("INSERT INTO product ({}) VALUES ({}) RETURNING *").format(
        sql.SQL(", ").join(map(sql.Identifier, values)),
        sql.SQL(", ").join(map(sql.Placeholder, values)),
    )
    return db.execute(query, values).fetchone()


def update_product(db: Connection[Row], product_id: int, values: Row) -> Row | None:
    """None if there is no product with this id."""
    query = sql.SQL("UPDATE product SET {} WHERE id = %(id)s RETURNING *").format(
        sql.SQL(", ").join(
            sql.SQL("{} = {}").format(sql.Identifier(name), sql.Placeholder(name))
            for name in values
        )
    )
    return db.execute(query, {**values, "id": product_id}).fetchone()


def delete_product(db: Connection[Row], product_id: int) -> bool:
    """False if there is no product with this id."""
    return db.execute("DELETE FROM product WHERE id = %s", [product_id]).rowcount == 1
