"""Create an account, sign in and out, replace a forgotten password, download your
data, delete the account."""

from __future__ import annotations

import os
import secrets
from datetime import date, datetime
from typing import Annotated, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, Field, StringConstraints

import database
import diary
import legal
import login_limit
import mail
import meals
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

# Without it nobody can sign in with Google, see google_sign_in.py.
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")

CODE_MINUTES = 15

Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$"
    ),
]


NewPassword = Annotated[str, Field(min_length=10, max_length=200)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]


class Credentials(BaseModel):
    email: Email
    password: str = Field(max_length=200)


class NewAccount(BaseModel):
    email: Email
    password: NewPassword
    invite_code: str = Field(default="", max_length=200)
    # From the email, if the server sends any.
    code: Code = ""


class CodeRequest(BaseModel):
    email: Email
    purpose: Literal["new_account", "new_password"]
    language: mail.Language = "en"
    invite_code: str = Field(default="", max_length=200)


class PasswordReset(BaseModel):
    email: Email
    password: NewPassword
    code: Code


class Password(BaseModel):
    password: str = Field(max_length=200)


class Confirmation(BaseModel):
    """The password, or the email for an account that has none."""

    password: str = Field(default="", max_length=200)
    email: str = Field(default="", max_length=254)


class SignUpRules(BaseModel):
    invite_needed: bool
    # Whether a new account needs a code from an email. Only then can a forgotten
    # password be replaced.
    sends_mail: bool
    google: bool
    # Whether there is a legal notice and a privacy policy to link to.
    legal: bool


class AccountOut(BaseModel):
    email: str
    # Until the first steps are done: language, goal, pantry.
    is_new: bool
    # False if it was created with Google.
    has_password: bool
    # To storing data about body, food and sport. None if this server does not ask.
    consent: Literal["missing", "given"] | None
    created_at: datetime


def account_out(account: Row) -> AccountOut:
    consent = None
    if legal.published():
        consent = "given" if account["consent_at"] else "missing"
    has_password = account["password_hash"] is not None
    return AccountOut(**account, has_password=has_password, consent=consent)


class Identity(BaseModel):
    provider: str
    subject: str


class Export(BaseModel):
    email: str
    created_at: datetime
    identities: list[Identity]
    consent_at: datetime | None
    goal: diary.Goal | None
    next_goal: diary.Goal | None
    body: diary.Body | None
    products: list[products.ProductOut]
    entries: list[diary.EntryOut]
    activities: list[diary.ActivityOut]
    saved_meals: list[meals.SavedMealOut]


def check_password(email: str, account: Row | None, password: str) -> None:
    """Takes equally long without an account or without a password, so the time does
    not tell which emails are registered."""
    login_limit.passwords.start_try(email)
    password_hash = account["password_hash"] if account else None
    try:
        hasher.verify(password_hash or UNKNOWN_ACCOUNT, password)
    except VerifyMismatchError:
        password_hash = None
    if password_hash is None:
        raise HTTPException(403, "Email or password is wrong.")
    login_limit.passwords.succeeded(email)


def check_invite(invite_code: str) -> None:
    # compare_digest takes equally long however much of the code is right.
    if INVITE_CODE and not secrets.compare_digest(
        invite_code.strip().encode(), INVITE_CODE.encode()
    ):
        raise HTTPException(403, "This invite code is not valid.")


def use_code(db: Database, email: str, code: str) -> None:
    """Proves that someone can read the emails to this address. Works once."""
    login_limit.codes.start_try(email)
    if not database.use_email_code(db, email, code):
        raise HTTPException(403, "This code is wrong or too old.")
    login_limit.codes.succeeded(email)


@router.get("/sign-up-rules")
def sign_up_rules() -> SignUpRules:
    """Tells the page what to ask for."""
    return SignUpRules(
        invite_needed=bool(INVITE_CODE),
        sends_mail=bool(mail.HOST),
        google=bool(GOOGLE_CLIENT_ID),
        legal=legal.published(),
    )


@router.post("/email-codes", status_code=204)
def send_code(
    request: CodeRequest, http: Request, tasks: BackgroundTasks, db: Database
) -> None:
    """The answer is the same with and without an account, and so is the time it
    takes, so nobody can find out which emails are registered."""
    if not mail.HOST:
        raise HTTPException(404, "This server does not send emails.")
    if request.purpose == "new_account":
        check_invite(request.invite_code)
    login_limit.start_mail(http.client.host, request.email, request.purpose == "new_account")

    code = f"{secrets.randbelow(1_000_000):06}"
    database.save_email_code(db, request.email, code, CODE_MINUTES)

    kind: mail.Kind = request.purpose
    if database.account_by_email(db, request.email):
        if kind == "new_account":
            kind = "known_account"
    elif kind == "new_password":
        return  # there is no password to replace
    if kind == "new_password":
        login_limit.password_mails.start_try(login_limit.EVERYONE)
    footer = legal.email_footer(request.language)
    tasks.add_task(mail.send, request.email, kind, request.language, code, CODE_MINUTES, footer)


@router.post("/account", status_code=201)
def create_account(
    new: NewAccount, http: Request, response: Response, db: Database
) -> AccountOut:
    check_invite(new.invite_code)
    if mail.HOST:
        use_code(db, new.email, new.code)
    login_limit.start_new_account(http.client.host)
    account = database.insert_account(db, new.email, hasher.hash(new.password))
    if account is None:
        raise HTTPException(409, "There already is an account with this email.")
    database.adopt_products(db, account["id"])
    sessions.start(db, response, account["id"])
    return account_out(account)


@router.post("/account/password", status_code=201)
def reset_password(reset: PasswordReset, response: Response, db: Database) -> AccountOut:
    """For someone who has forgotten the password. Signs in as well."""
    use_code(db, reset.email, reset.code)
    account = database.set_password(db, reset.email, hasher.hash(reset.password))
    if account is None:
        # Nobody gets here by accident: without an account no code is sent.
        raise HTTPException(403, "This code is wrong or too old.")
    # Whoever could get in before cannot any more. Connecting Google again only
    # takes the new password.
    database.delete_sessions(db, account["id"])
    database.delete_identities(db, account["id"])
    login_limit.passwords.succeeded(reset.email)
    sessions.start(db, response, account["id"])
    return account_out(account)


@router.get("/account")
def get_account(account: CurrentAccount) -> AccountOut:
    return account_out(account)


@router.put("/account/onboarded", status_code=204)
def finish_onboarding(account: CurrentAccount, db: Database) -> None:
    database.finish_onboarding(db, account["id"])


@router.put("/account/consent", status_code=204)
def give_consent(account: CurrentAccount, db: Database) -> None:
    database.give_consent(db, account["id"])


@router.delete("/account/consent", status_code=204)
def withdraw_consent(account: CurrentAccount, db: Database) -> None:
    """Also deletes everything that needed it. The pantry stays."""
    database.withdraw_consent(db, account["id"])


@router.get("/account/export")
def export(account: CurrentAccount, response: Response, db: Database) -> Export:
    response.headers["Content-Disposition"] = 'attachment; filename="mealculate.json"'
    return Export(
        email=account["email"],
        created_at=account["created_at"],
        identities=database.identities_of(db, account["id"]),
        consent_at=account["consent_at"],
        goal=diary.goal_of(account, date.today()),
        next_goal=diary.next_goal_of(account, date.today()),
        body=diary.body_of(account),
        products=products.list_products(account, db),
        entries=database.all_entries(db, account["id"]),
        activities=database.all_activities(db, account["id"]),
        saved_meals=database.saved_meals(db, account["id"]),
    )


# POST and not DELETE, because a DELETE request should not have a body.
@router.post("/account/delete", status_code=204)
def delete_account(
    confirm: Confirmation, account: CurrentAccount, response: Response, db: Database
) -> None:
    if account["password_hash"]:
        check_password(account["email"], account, confirm.password)
    elif confirm.email.strip().lower() != account["email"]:
        raise HTTPException(403, "This is not the email of this account.")
    database.delete_account(db, account["id"])
    response.delete_cookie(sessions.COOKIE)


@router.post("/session", status_code=201)
def sign_in(credentials: Credentials, response: Response, db: Database) -> AccountOut:
    account = database.account_by_email(db, credentials.email)
    check_password(credentials.email, account, credentials.password)
    sessions.start(db, response, account["id"])
    return account_out(account)


@router.delete("/session", status_code=204)
def sign_out(response: Response, db: Database, token: Token = None) -> None:
    sessions.end(db, response, token)
