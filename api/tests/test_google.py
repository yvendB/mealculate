"""Signing in with Google. Google itself is replaced by a function."""

from __future__ import annotations

import base64
import json
import time
from urllib.parse import parse_qs, urlsplit

import pytest

import accounts
import google_sign_in
import login_limit
from conftest import PASSWORD
from test_codes import ask, code_in, reset

ME = "me@example.com"
CLIENT_ID = "our-client-id"


@pytest.fixture
def google(monkeypatch):
    """What Google says about the person who signs in there. Tests change it."""
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "exp": time.time() + 3600,
        "sub": "1234567890",
        "email": "Me@Example.com",
        "email_verified": True,
    }

    def fetch_token(code, verifier):
        if code != "good":
            raise OSError("invalid_grant")
        # The nonce of this sign-in, unless a test sets another one.
        answer = {"nonce": google_sign_in.challenge_of(verifier), **claims}
        payload = base64.urlsafe_b64encode(json.dumps(answer).encode()).rstrip(b"=")
        return f"header.{payload.decode()}.signature"

    monkeypatch.setattr(accounts, "GOOGLE_CLIENT_ID", CLIENT_ID)
    monkeypatch.setattr(google_sign_in, "fetch_token", fetch_token)
    return claims


def go_to_google(browser):
    """Returns the state that Google sends back."""
    response = browser.get("/api/google", follow_redirects=False)
    return parse_qs(urlsplit(response.headers["location"]).query)["state"][0]


def come_back(browser, state, code="good"):
    response = browser.get(
        "/api/google/callback", params={"state": state, "code": code}, follow_redirects=False
    )
    assert response.status_code == 303
    assert response.headers["location"] == "/#google"


def use_google(browser):
    come_back(browser, go_to_google(browser))


def is_signed_in(browser):
    return browser.get("/api/account").status_code == 200


def pending(browser):
    return browser.get("/api/google/pending").status_code == 200


def test_the_way_to_google(visitor, google):
    assert visitor.get("/api/sign-up-rules").json()["google"] is True
    response = visitor.get("/api/google", follow_redirects=False)

    query = parse_qs(urlsplit(response.headers["location"]).query)
    assert query["client_id"] == [CLIENT_ID]
    assert query["redirect_uri"] == ["http://localhost:5173/api/google/callback"]
    assert query["scope"] == ["openid email"]
    # The secret itself stays in the browser.
    assert visitor.cookies["google_verifier"] not in response.headers["location"]
    assert "HttpOnly" in response.headers["set-cookie"]


def test_without_a_client_id_there_is_no_google(visitor):
    assert visitor.get("/api/sign-up-rules").json()["google"] is False
    assert visitor.get("/api/google", follow_redirects=False).status_code == 404


def test_a_new_account_is_only_created_after_a_yes(visitor, google, db):
    use_google(visitor)
    assert not is_signed_in(visitor)
    assert db.execute("SELECT count(*) AS n FROM account").fetchone()["n"] == 0
    assert visitor.get("/api/google/pending").json() == {
        "email": ME,
        "has_account": False,
        "invite_needed": False,
    }

    assert visitor.post("/api/google/account", json={}).status_code == 201
    account = visitor.get("/api/account").json()
    assert account["email"] == ME
    assert account["has_password"] is False
    assert not pending(visitor)


def test_the_second_time_google_signs_in_right_away(visitor, visitor_2, google):
    use_google(visitor)
    visitor.post("/api/google/account", json={})
    google["email"] = "new.address@example.com"  # changed at Google, still the same person

    use_google(visitor_2)

    assert visitor_2.get("/api/account").json()["email"] == ME


def test_an_account_with_the_same_email_needs_its_password_once(client, visitor_2, google):
    use_google(visitor_2)
    assert visitor_2.get("/api/google/pending").json()["has_account"] is True
    assert not is_signed_in(visitor_2)
    assert visitor_2.post("/api/google/account", json={}).status_code == 409
    assert visitor_2.post("/api/google/link", json={"password": "wrong"}).status_code == 403
    assert not is_signed_in(visitor_2)

    right = visitor_2.post("/api/google/link", json={"password": PASSWORD})
    assert right.status_code == 201
    assert right.json()["has_password"] is True

    visitor_2.delete("/api/session")
    use_google(visitor_2)
    assert is_signed_in(visitor_2)


def test_passwords_cannot_be_guessed_here_either(client, visitor_2, google):
    use_google(visitor_2)
    for _ in range(login_limit.passwords.most):
        visitor_2.post("/api/google/link", json={"password": "wrong"})
    assert visitor_2.post("/api/google/link", json={"password": PASSWORD}).status_code == 429


def test_an_account_without_a_password_has_none_to_guess(visitor, google):
    use_google(visitor)
    visitor.post("/api/google/account", json={})
    for password in ["", "nobody has this password"]:
        body = {"email": ME, "password": password}
        assert visitor.post("/api/session", json=body).status_code == 403


def test_new_accounts_need_an_invite_and_are_limited(visitor, google, monkeypatch):
    monkeypatch.setattr(accounts, "INVITE_CODE", "let-me-in")
    use_google(visitor)
    assert visitor.get("/api/google/pending").json()["invite_needed"] is True
    assert visitor.post("/api/google/account", json={}).status_code == 403

    monkeypatch.setattr(login_limit.accounts_per_ip, "most", 0)
    invited = {"invite_code": "let-me-in"}
    assert visitor.post("/api/google/account", json=invited).status_code == 429
    monkeypatch.setattr(login_limit.accounts_per_ip, "most", 1)
    assert visitor.post("/api/google/account", json=invited).status_code == 201


@pytest.mark.parametrize(
    "change",
    [
        {"aud": "another app"},
        {"iss": "https://evil.example.com"},
        {"exp": 0},
        {"nonce": "of another sign-in"},
        {"email_verified": False},
    ],
)
def test_a_wrong_token_is_refused(visitor, google, change):
    google.update(change)
    use_google(visitor)
    assert not pending(visitor)


def test_only_the_browser_that_started_can_finish(visitor, visitor_2, google):
    state = go_to_google(visitor)
    come_back(visitor_2, state)  # never started
    assert not pending(visitor_2)

    go_to_google(visitor_2)
    come_back(visitor_2, state)  # started another sign-in
    assert not pending(visitor_2)


def test_opening_the_callback_twice_changes_nothing(visitor, google):
    state = go_to_google(visitor)
    come_back(visitor, state)
    come_back(visitor, state, code="used up")
    assert pending(visitor)

    visitor.post("/api/google/account", json={})
    come_back(visitor, state, code="used up")
    assert is_signed_in(visitor)


def test_cancelling_at_google_leads_back_to_the_start(visitor, google):
    response = visitor.get("/api/google/callback?error=access_denied", follow_redirects=False)
    assert response.headers["location"] == "/"


def test_an_old_pending_sign_in_expires(visitor, google, db):
    use_google(visitor)
    db.execute("UPDATE pending_identity SET expires_at = now() - interval '1 second'")
    assert visitor.post("/api/google/account", json={}).status_code == 403


def test_a_new_password_disconnects_google(visitor, visitor_2, google, mails):
    use_google(visitor)
    visitor.post("/api/google/account", json={})
    ask(visitor_2, "new_password")
    assert reset(visitor_2, code_in(mails[0])).json()["has_password"] is True
    assert not is_signed_in(visitor)

    use_google(visitor)
    assert not is_signed_in(visitor)
    assert visitor.get("/api/google/pending").json()["has_account"] is True


def test_export_and_delete_without_a_password(visitor, google, db):
    use_google(visitor)
    visitor.post("/api/google/account", json={})
    identity = {"provider": "google", "subject": google["sub"]}
    assert visitor.get("/api/account/export").json()["identities"] == [identity]

    wrong = {"email": "other@example.com"}
    assert visitor.post("/api/account/delete", json={}).status_code == 403
    assert visitor.post("/api/account/delete", json=wrong).status_code == 403
    assert visitor.post("/api/account/delete", json={"email": f"{ME} "}).status_code == 204
    assert db.execute("SELECT count(*) AS n FROM identity").fetchone()["n"] == 0
