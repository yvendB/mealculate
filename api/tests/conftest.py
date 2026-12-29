from __future__ import annotations

import sys
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import database  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture
def db():
    """An empty pantry in a real PostgreSQL.

    The tables go into a schema of their own, and nothing is ever committed.
    So the tests can use the same database as the app without touching it.
    """
    with psycopg.connect(database.DATABASE_URL, row_factory=dict_row) as connection:
        connection.execute("CREATE SCHEMA test")
        connection.execute("SET LOCAL search_path TO test")
        database.create_tables(connection)
        yield connection
        connection.rollback()


@pytest.fixture
def client(db):
    app.dependency_overrides[database.get_connection] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()
