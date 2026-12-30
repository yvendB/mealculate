"""The codes that are sent by email: for a new account and for a new password."""

from __future__ import annotations

import re

import pytest
from fastapi.testclient import TestClient

import accounts
import login_limit
from conftest import PASSWORD
from main import app

ME = "me@example.com"
NEW_PASSWORD = "a completely new one"


def ask(browser, purpose, email=ME, **more):
    body = {"email": email, "purpose": purpose, **more}
    return browser.post("/api/email-codes", json=body).status_code


def text_of(message, kind="plain"):
    return message.get_body((kind,)).get_content()


def code_in(message):
    return re.search(r"^\d{6}$", text_of(message), re.MULTILINE)[0]


def create(browser, code, email=ME):
    body = {"email": email, "password": PASSWORD, "code": code}
    return browser.post("/api/account", json=body)


def reset(browser, code, email=ME):
    body = {"email": email, "password": NEW_PASSWORD, "code": code}
    return browser.post("/api/account/password", json=body)


def sign_in(browser, password):
    return browser.post("/api/session", json={"email": ME, "password": password}).status_code


def wrong(code):
    return f"{(int(code) + 1) % 1_000_000:06}"


def test_a_new_account_needs_the_code_from_the_email(visitor, mails):
    assert visitor.get("/api/sign-up-rules").json()["sends_mail"] is True
    assert ask(visitor, "new_account") == 204
    assert mails[0]["To"] == ME
    code = code_in(mails[0])

    for bad in ["", wrong(code)]:
        assert create(visitor, bad).status_code == 403
    assert create(visitor, code, "someone.else@example.com").status_code == 403
    assert visitor.get("/api/account").status_code == 401

    assert create(visitor, f" {code} ").status_code == 201
    assert visitor.get("/api/account").json()["email"] == ME


def test_without_mail_there_are_no_codes(visitor):
    assert visitor.get("/api/sign-up-rules").json()["sends_mail"] is False
    assert ask(visitor, "new_account") == 404
    assert create(visitor, "").status_code == 201


def test_a_new_password_signs_out_everyone_else(client, visitor_2, mails):
    assert ask(visitor_2, "new_password") == 204
    code = code_in(mails[0])
    assert reset(visitor_2, wrong(code)).status_code == 403
    assert reset(visitor_2, code).status_code == 201

    assert visitor_2.get("/api/account").json()["email"] == ME
    assert client.get("/api/account").status_code == 401
    assert sign_in(client, PASSWORD) == 403
    assert sign_in(client, NEW_PASSWORD) == 201
    # The code is used up.
    assert reset(client, code).status_code == 403


def test_a_new_password_ends_the_wait_after_wrong_ones(client, mails):
    for _ in range(login_limit.passwords.most):
        sign_in(client, "wrong")
    assert sign_in(client, PASSWORD) == 429

    ask(client, "new_password")
    reset(client, code_in(mails[0]))
    assert sign_in(client, NEW_PASSWORD) == 201


def test_only_the_owner_of_the_email_learns_whether_there_is_an_account(client, mails):
    # Without an account: the same answer, but no email.
    assert ask(client, "new_password", "nobody@example.com") == 204
    assert mails == []

    assert ask(client, "new_account") == 204
    assert "already" in mails[0]["Subject"]
    assert not re.search(r"\d{6}", text_of(mails[0]))
    assert "letter-spacing" not in text_of(mails[0], "html")


def test_an_old_code_and_a_replaced_code_do_not_work(client, db, mails):
    ask(client, "new_password")
    ask(client, "new_password")
    first, second = map(code_in, mails)
    if first != second:
        assert reset(client, first).status_code == 403

    db.execute("UPDATE email_code SET expires_at = now() - interval '1 second'")
    assert reset(client, second).status_code == 403


def test_codes_cannot_be_guessed(client, mails):
    ask(client, "new_password")
    code = code_in(mails[0])
    for _ in range(login_limit.codes.most):
        assert reset(client, wrong(code)).status_code == 403
    # Also with the right code, and a new one does not help.
    assert reset(client, code).status_code == 429
    ask(client, "new_password")
    assert reset(client, code_in(mails[1])).status_code == 429


@pytest.mark.parametrize("email", [ME, "nobody@example.com"])
def test_nobody_can_fill_an_inbox(client, mails, email):
    for _ in range(login_limit.mails.most):
        assert ask(client, "new_password", email) == 204
    assert ask(client, "new_password", email) == 429


def test_only_invited_people_get_a_code_for_a_new_account(visitor, mails, monkeypatch):
    monkeypatch.setattr(accounts, "INVITE_CODE", "let-me-in")
    assert ask(visitor, "new_account") == 403
    assert mails == []
    assert ask(visitor, "new_account", invite_code="let-me-in") == 204


@pytest.mark.parametrize("language", ["en", "de", "fr", "es"])
@pytest.mark.parametrize("purpose", ["new_account", "new_password"])
def test_every_language_has_its_emails(client, mails, language, purpose):
    email = "new@example.com" if purpose == "new_account" else ME
    assert ask(client, purpose, email, language=language) == 204
    assert code_in(mails[0]) in mails[0]["Subject"]
    assert "15" in text_of(mails[0])
    # On its own, large and bold.
    assert f">\n{code_in(mails[0])}</div>" in text_of(mails[0], "html")


def test_a_broken_mail_server_does_not_break_the_page(client, mails, monkeypatch):
    def connect():
        raise OSError("no connection")

    monkeypatch.setattr("mail.connect", connect)
    assert ask(client, "new_password") == 204


def test_one_ip_address_cannot_ask_for_many_codes(client, mails):
    for i in range(login_limit.mails_per_ip.most):
        assert ask(client, "new_account", f"{i}@example.com") == 204
    assert ask(client, "new_account", "one.more@example.com") == 429
    assert ask(client, "new_password") == 429
    assert len(mails) == login_limit.mails_per_ip.most

    # The refused tries do not count against the email itself.
    elsewhere = TestClient(app, client=("192.0.2.1", 1))
    assert ask(elsewhere, "new_password") == 204


def test_masses_of_sign_ups_do_not_block_new_passwords(client, mails, monkeypatch):
    monkeypatch.setattr(login_limit.sign_up_mails, "most", 1)
    assert ask(client, "new_account", "a@example.com") == 204
    assert ask(client, "new_account", "b@example.com") == 429
    assert ask(client, "new_password") == 204


def test_the_limit_for_new_passwords_does_not_tell_who_has_an_account(client, mails, monkeypatch):
    monkeypatch.setattr(login_limit.password_mails, "most", 1)
    # Without an account no email is sent, so it does not count.
    assert ask(client, "new_password", "nobody@example.com") == 204
    assert ask(client, "new_password") == 204
    assert ask(client, "new_password") == 429
    assert ask(client, "new_password", "nobody@example.com") == 429


def test_emails_link_to_the_legal_notice(visitor, mails, published):
    assert ask(visitor, "new_account", language="de") == 204

    link = "https://app.example.com/imprint?lang=de"
    assert text_of(mails[0]).rstrip().endswith(f"Impressum: {link}")
    assert f'<a href="{link}"' in text_of(mails[0], "html")
    assert code_in(mails[0])


def test_without_a_legal_notice_emails_do_not_link_to_it(visitor, mails):
    assert ask(visitor, "new_account") == 204
    assert "imprint" not in text_of(mails[0]) + text_of(mails[0], "html")
