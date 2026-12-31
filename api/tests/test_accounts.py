from __future__ import annotations

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

import accounts
import database
import login_limit
from conftest import PASSWORD, sign_up
from main import app
from test_diary import BODY, CAKE, GOAL, RUN, add_meal
from test_meals import PANCAKES
from test_products import RICE, add

LOGIN = {"email": "me@example.com", "password": PASSWORD}


def test_a_new_account_starts_with_an_empty_pantry(visitor):
    sign_up(visitor, "Me@Example.com ")

    account = visitor.get("/api/account").json()
    assert account["email"] == "me@example.com"
    # The page works out from this whether it is the first day.
    assert datetime.fromisoformat(account["created_at"]).tzinfo
    assert visitor.get("/api/products").json() == []


def test_the_first_steps_are_shown_until_they_are_done(client, stranger):
    assert client.put("/api/account/onboarded").status_code == 204

    assert client.get("/api/account").json()["is_new"] is False
    assert client.post("/api/session", json=LOGIN).json()["is_new"] is False
    assert stranger.get("/api/account").json()["is_new"] is True


def test_accounts_from_before_the_first_steps_do_not_see_them(client, db):
    # The database as the version before left it.
    db.execute("ALTER TABLE account DROP COLUMN is_new")
    db.execute("DELETE FROM migration WHERE name = '005_onboarding.sql'")

    database.migrate(db)

    assert client.get("/api/account").json()["is_new"] is False


def test_sign_out_and_in_again(client):
    old_cookie = client.cookies["session"]
    add(client, RICE)

    assert client.delete("/api/session").status_code == 204
    assert client.get("/api/products").status_code == 401

    # The old cookie must be useless, not just gone from this browser.
    thief = TestClient(app, cookies={"session": old_cookie})
    assert thief.get("/api/products").status_code == 401

    assert client.post("/api/session", json=LOGIN).status_code == 201
    assert [p["name"] for p in client.get("/api/products").json()] == ["Rice"]


@pytest.mark.parametrize("change", [{"password": "wrong"}, {"email": "nobody@example.com"}])
def test_wrong_login_does_not_say_what_is_wrong(client, change):
    response = client.post("/api/session", json={**LOGIN, **change})

    assert response.status_code == 403
    assert response.json() == {"detail": "Email or password is wrong."}


@pytest.mark.parametrize("email", ["me@example.com", "nobody@example.com"])
def test_too_many_wrong_passwords_have_to_wait(client, monkeypatch, email):
    def try_password(password, email=email):
        body = {"email": email, "password": password}
        return client.post("/api/session", json=body).status_code

    for _ in range(login_limit.passwords.most):
        assert try_password("wrong") == 403
    # Also with the right password, and the same for an email without an account.
    assert try_password(PASSWORD) == 429
    assert try_password("wrong", "someone.else@example.com") == 403

    monkeypatch.setattr(login_limit.passwords, "seconds", 0)  # the wait is over
    assert try_password("wrong") == 403


def test_a_right_password_forgets_the_wrong_ones(client):
    for _ in range(2):
        for _ in range(login_limit.passwords.most - 1):
            client.post("/api/session", json={**LOGIN, "password": "wrong"})
        assert client.post("/api/session", json=LOGIN).status_code == 201


def test_with_an_invite_code_only_invited_people_can_sign_up(visitor, monkeypatch):
    assert visitor.get("/api/sign-up-rules").json()["invite_needed"] is False
    monkeypatch.setattr(accounts, "INVITE_CODE", "let-me-in")
    assert visitor.get("/api/sign-up-rules").json()["invite_needed"] is True

    assert visitor.post("/api/account", json=LOGIN).status_code == 403
    wrong = visitor.post("/api/account", json={**LOGIN, "invite_code": "wröng"})
    assert wrong.status_code == 403
    right = visitor.post("/api/account", json={**LOGIN, "invite_code": "let-me-in"})
    assert right.status_code == 201


def test_new_accounts_are_limited_per_ip_address_and_in_total(visitor, monkeypatch):
    def create(name, ip):
        browser = TestClient(app, client=(ip, 1))
        body = {"email": f"{name}@example.com", "password": PASSWORD}
        return browser.post("/api/account", json=body).status_code

    monkeypatch.setattr(login_limit.accounts_per_ip, "most", 2)
    monkeypatch.setattr(login_limit.accounts_in_total, "most", 3)

    assert [create(name, "192.0.2.1") for name in "abc"] == [201, 201, 429]
    assert [create(name, "192.0.2.2") for name in "de"] == [201, 429]


def test_an_old_session_expires(client, db):
    db.execute("UPDATE session SET expires_at = now() - interval '1 second'")

    assert client.get("/api/account").status_code == 401


def test_the_cookie_is_hidden_from_scripts_and_other_sites(visitor):
    response = visitor.post("/api/account", json=LOGIN)

    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie


def test_neither_password_nor_token_is_stored(client, db):
    account = db.execute("SELECT * FROM account").fetchone()
    session = db.execute("SELECT * FROM session").fetchone()

    assert account["password_hash"].startswith("$argon2id$")
    assert session["token_hash"] != client.cookies["session"].encode()


def test_accounts_cannot_reach_each_others_products(client, stranger):
    mine = add(client, RICE)
    path = f"/api/products/{mine['id']}"

    assert mine["id"] not in [p["id"] for p in stranger.get("/api/products").json()]
    assert stranger.put(path, json={**RICE, "name": "Stolen"}).status_code == 404
    assert stranger.delete(path).status_code == 404
    assert client.get("/api/products").json() == [mine]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/account"),
        ("GET", "/api/account/export"),
        ("PUT", "/api/account/consent"),
        ("DELETE", "/api/account/consent"),
        ("POST", "/api/account/delete"),
        ("PUT", "/api/account/onboarded"),
        ("GET", "/api/products"),
        ("POST", "/api/products"),
        ("PUT", "/api/products/1"),
        ("DELETE", "/api/products/1"),
        ("GET", "/api/barcodes/96385074"),
        ("POST", "/api/suggestions"),
        ("PUT", "/api/goal"),
        ("PUT", "/api/goal/from/2026-12-30"),
        ("PUT", "/api/body"),
        ("GET", "/api/days/2026-12-29"),
        ("DELETE", "/api/days/2026-12-29/lunch"),
        ("POST", "/api/entries"),
        ("DELETE", "/api/entries/1"),
        ("POST", "/api/activities"),
        ("PUT", "/api/activities/1"),
        ("DELETE", "/api/activities/1"),
        ("GET", "/api/meals"),
        ("POST", "/api/meals"),
        ("DELETE", "/api/meals/1"),
    ],
)
def test_visitors_have_to_sign_in(visitor, method, path):
    body = {**RICE, "password": PASSWORD}
    assert visitor.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(
    ("change", "status"),
    [
        ({}, 409),
        ({"email": "ME@example.com"}, 409),
        ({"email": "no-at-sign"}, 422),
        ({"email": "new@example.com", "password": "too short"}, 422),
    ],
)
def test_bad_new_accounts_are_rejected(client, change, status):
    assert client.post("/api/account", json={**LOGIN, **change}).status_code == status


def test_consent_is_only_asked_for_with_a_privacy_policy(client, published):
    assert client.get("/api/account").json()["consent"] == "missing"
    assert client.put("/api/account/consent").status_code == 204
    assert client.get("/api/account").json()["consent"] == "given"
    assert client.get("/api/account/export").json()["consent_at"]


def test_without_a_privacy_policy_nobody_is_asked(client):
    assert client.get("/api/account").json()["consent"] is None


def test_withdrawing_consent_deletes_what_needed_it(client, stranger, published):
    for browser in (client, stranger):
        browser.put("/api/account/consent")
        browser.put("/api/goal", json=GOAL)
        browser.put("/api/goal/from/2026-12-30", json=GOAL)
        browser.put("/api/body", json=BODY)
        add_meal(browser, CAKE)
        browser.post("/api/activities", json=RUN)
        browser.post("/api/meals", json=PANCAKES)
    rice = add(client, RICE)
    others = stranger.get("/api/account/export").json()

    assert client.delete("/api/account/consent").status_code == 204

    mine = client.get("/api/account/export").json()
    assert mine.pop("products") == [rice]
    assert mine.pop("email") and mine.pop("created_at")
    assert not any(mine.values())
    assert client.get("/api/account").json()["consent"] == "missing"
    assert stranger.get("/api/account/export").json() == others


def test_export_has_everything(client):
    mine = add(client, RICE)
    client.put("/api/goal", json={"kcal": 2200})
    client.put("/api/body", json={"weight_kg": 80})
    entries = add_meal(client, CAKE)
    run = client.post("/api/activities", json=RUN).json()

    response = client.get("/api/account/export")

    assert "attachment" in response.headers["content-disposition"]
    assert response.json()["email"] == "me@example.com"
    assert response.json()["products"] == [mine]
    assert response.json()["goal"]["kcal"] == 2200
    assert response.json()["body"]["weight_kg"] == 80
    assert response.json()["entries"] == entries
    assert response.json()["activities"] == [run]


def test_deleting_the_account_deletes_everything_of_it(client, stranger, db):
    add(client, RICE)
    add_meal(client, CAKE)
    client.post("/api/activities", json=RUN)
    client.post("/api/meals", json=PANCAKES)
    add(stranger, RICE)
    others = stranger.get("/api/products").json()

    wrong = client.post("/api/account/delete", json={"password": "wrong"})
    assert wrong.status_code == 403
    right = client.post("/api/account/delete", json={"password": PASSWORD})
    assert right.status_code == 204

    assert client.post("/api/session", json=LOGIN).status_code == 403
    assert stranger.get("/api/products").json() == others
    assert db.execute("SELECT count(*) AS n FROM product").fetchone()["n"] == len(others)
    assert db.execute("SELECT count(*) AS n FROM entry").fetchone()["n"] == 0
    assert db.execute("SELECT count(*) AS n FROM activity").fetchone()["n"] == 0
    assert db.execute("SELECT count(*) AS n FROM saved_meal").fetchone()["n"] == 0
    assert db.execute("SELECT count(*) AS n FROM session").fetchone()["n"] == 1


def test_products_from_before_accounts_go_to_the_first_account(visitor, db):
    # The database as the first version of the app left it.
    db.execute(
        "DROP TABLE migration, product, session, entry, activity, saved_meal, identity, pending_identity,"
        " account, email_code, food"
    )
    db.execute((database.MIGRATIONS / "001_products.sql").read_text(encoding="utf-8"))
    db.execute(
        "INSERT INTO product (name, kcal, carbs_g, protein_g, fat_g, step_g, min_g, max_g, meals)"
        " VALUES ('Old rice', 350, 78, 7, 1, 10, 50, 150, '{dinner}')"
    )

    database.migrate(db)
    database.migrate(db)  # A second start changes nothing.

    sign_up(visitor, "me@example.com")
    assert [p["name"] for p in visitor.get("/api/products").json()] == ["Old rice"]
    sign_up(visitor, "other@example.com")
    assert "Old rice" not in [p["name"] for p in visitor.get("/api/products").json()]
