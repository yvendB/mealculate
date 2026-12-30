from __future__ import annotations

import sys
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import database  # noqa: E402
import legal  # noqa: E402
import login_limit  # noqa: E402
import mail  # noqa: E402
from main import app  # noqa: E402

PASSWORD = "correct horse battery"


@pytest.fixture
def db():
    """Empty tables in a real PostgreSQL.

    The tables go into a schema of their own, and nothing is ever committed.
    So the tests can use the same database as the app without touching it.
    """
    with psycopg.connect(database.DATABASE_URL, row_factory=dict_row) as connection:
        connection.execute("CREATE SCHEMA test")
        connection.execute("SET LOCAL search_path TO test")
        database.migrate(connection)
        yield connection
        connection.rollback()


@pytest.fixture
def visitor(db):
    """A browser that is not signed in."""
    app.dependency_overrides[database.get_connection] = lambda: db
    for limit in vars(login_limit).values():
        if isinstance(limit, login_limit.Limit):
            limit.tries.clear()
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def mails(monkeypatch):
    """The server sends emails. They end up in this list instead of an inbox."""
    sent = []

    class Inbox:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(mail, "HOST", "smtp.example.com")
    monkeypatch.setattr(mail, "SENDER", "app@example.com")
    monkeypatch.setattr(mail, "connect", Inbox)
    return sent


@pytest.fixture
def published(monkeypatch):
    """The server knows who runs it, so it has a legal notice and a privacy policy."""
    monkeypatch.setattr(legal, "NAME", "Kim <Example>")
    monkeypatch.setattr(legal, "ADDRESS", "Some Street 1, 12345 Some City")
    monkeypatch.setattr(legal, "PHONE", "(+49) 123456")
    monkeypatch.setattr(legal, "APP_URL", "https://app.example.com")
    monkeypatch.setattr(mail, "SENDER", "app@example.com")


@pytest.fixture
def client(visitor):
    """A browser that is signed in."""
    sign_up(visitor, "me@example.com")
    return visitor


@pytest.fixture
def visitor_2(visitor):
    """A second browser that is not signed in."""
    return TestClient(app)


@pytest.fixture
def stranger(client):
    """A second browser, signed in to another account."""
    browser = TestClient(app)
    sign_up(browser, "other@example.com")
    return browser


def sign_up(browser, email):
    response = browser.post("/api/account", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
