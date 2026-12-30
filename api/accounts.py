"""Create an account, sign in and out, download your data, delete the account."""

from __future__ import annotations

import os
import secrets
from datetime import datetime
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field, StringConstraints

import database
import diary
import login_limit
import products
import sessions
from database import Database, Row
from sessions import CurrentAccount, Token

router = APIRouter(prefix="/api")

# Argon2 is slow on purpose, so stolen hashes are expensive to try passwords on.
hasher = PasswordHasher()
UNKNOWN_ACCOUNT = hasher.hash("nobody has this password")

# On a server that everyone can reach, only people with this code can create an
# account. Without it, as at home, everyone can.
INVITE_CODE = os.environ.get("INVITE_CODE", "")

Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$"
    ),
]


class Credentials(BaseModel):
    email: Email
    password: str = Field(max_length=200)


class NewAccount(BaseModel):
    email: Email
    password: str = Field(min_length=10, max_length=200)
    invite_code: str = Field(default="", max_length=200)


class Password(BaseModel):
    password: str = Field(max_length=200)


class SignUpRules(BaseModel):
    invite_needed: bool


class AccountOut(BaseModel):
    email: str
    # Until the first steps are done: language, goal, pantry.
    is_new: bool
    created_at: datetime


class Export(BaseModel):
    email: str
    created_at: datetime
    goal: diary.Goal | None
    products: list[products.ProductOut]
    entries: list[diary.EntryOut]


def check_password(email: str, account: Row | None, password: str) -> None:
    """Takes equally long without an account, so the time does not tell which
    emails are registered."""
    login_limit.start_try(email)
    try:
        hasher.verify(account["password_hash"] if account else UNKNOWN_ACCOUNT, password)
    except VerifyMismatchError:
        account = None
    if account is None:
        raise HTTPException(403, "Email or password is wrong.")
    login_limit.succeeded(email)


@router.get("/sign-up-rules")
def sign_up_rules() -> SignUpRules:
    """Tells the page whether to ask for an invite code."""
    return SignUpRules(invite_needed=bool(INVITE_CODE))


@router.post("/account", status_code=201)
def create_account(new: NewAccount, response: Response, db: Database) -> AccountOut:
    # compare_digest takes equally long however much of the code is right.
    if INVITE_CODE and not secrets.compare_digest(
        new.invite_code.strip().encode(), INVITE_CODE.encode()
    ):
        raise HTTPException(403, "This invite code is not valid.")
    account = database.insert_account(db, new.email, hasher.hash(new.password))
    if account is None:
        raise HTTPException(409, "There already is an account with this email.")
    database.adopt_products(db, account["id"])
    sessions.start(db, response, account["id"])
    return AccountOut(**account)


@router.get("/account")
def get_account(account: CurrentAccount) -> AccountOut:
    return AccountOut(**account)


@router.put("/account/onboarded", status_code=204)
def finish_onboarding(account: CurrentAccount, db: Database) -> None:
    database.finish_onboarding(db, account["id"])


@router.get("/account/export")
def export(account: CurrentAccount, response: Response, db: Database) -> Export:
    response.headers["Content-Disposition"] = 'attachment; filename="mealculate.json"'
    return Export(
        email=account["email"],
        created_at=account["created_at"],
        goal=diary.goal_of(account),
        products=products.list_products(account, db),
        entries=database.all_entries(db, account["id"]),
    )


# POST and not DELETE, because a DELETE request should not have a body.
@router.post("/account/delete", status_code=204)
def delete_account(
    confirm: Password, account: CurrentAccount, response: Response, db: Database
) -> None:
    check_password(account["email"], account, confirm.password)
    database.delete_account(db, account["id"])
    response.delete_cookie(sessions.COOKIE)


@router.post("/session", status_code=201)
def sign_in(credentials: Credentials, response: Response, db: Database) -> AccountOut:
    account = database.account_by_email(db, credentials.email)
    check_password(credentials.email, account, credentials.password)
    sessions.start(db, response, account["id"])
    return AccountOut(**account)


@router.delete("/session", status_code=204)
def sign_out(response: Response, db: Database, token: Token = None) -> None:
    sessions.end(db, response, token)
