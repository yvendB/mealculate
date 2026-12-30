"""Sign in with Google (OAuth 2.0 with OpenID Connect).

1. The button opens /api/google, which sends the browser to Google.
2. Google sends it back to /api/google/callback with a code. The server exchanges
   the code for the ID and the email of the person.
3. If that ID belongs to an account, they are signed in. Otherwise the page asks
   first: for the password if there is an account with this email, or whether to
   create a new account.

It is a redirect and not a popup, because a popup cannot answer an app on the home
screen of an iPhone. And the page loads nothing from Google until someone wants it.

Without GOOGLE_CLIENT_ID, as at home, there is no such button.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import secrets
import time
import urllib.parse
import urllib.request
from typing import Annotated, Any

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

import accounts
import database
import login_limit
import sessions
from database import Database, Row

router = APIRouter(prefix="/api/google")

CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "")
# Where the browser finds the app. Google only sends people back to an address that
# is registered there.
CALLBACK = os.environ.get("APP_URL", "http://localhost:5173") + "/api/google/callback"

SIGN_IN_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")

MINUTES = 15
# The page reads this address and asks what is pending.
PAGE = "/#google"

VERIFIER_COOKIE = "google_verifier"
PENDING_COOKIE = "google_pending"


class PendingOut(BaseModel):
    email: str
    # Whether to ask for its password, or whether to create one.
    has_account: bool
    invite_needed: bool


class NewAccount(BaseModel):
    invite_code: str = Field(default="", max_length=200)


def set_cookie(response: Response, name: str, value: str) -> None:
    response.set_cookie(
        name,
        value,
        max_age=MINUTES * 60,
        path=router.prefix,
        httponly=True,
        samesite="lax",  # still sent when Google sends the browser back
        secure=sessions.SECURE,
    )


def challenge_of(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


@router.get("")
def start() -> RedirectResponse:
    """The browser keeps a random secret, and Google only gets its hash. It proves on
    the way back that this browser started the sign-in (state), that the answer was
    made for it (nonce), and that nobody else has picked up the code (PKCE)."""
    if not accounts.GOOGLE_CLIENT_ID:
        raise HTTPException(404, "This server does not offer Google.")
    verifier = secrets.token_urlsafe(32)
    challenge = challenge_of(verifier)
    query = urllib.parse.urlencode(
        {
            "client_id": accounts.GOOGLE_CLIENT_ID,
            "redirect_uri": CALLBACK,
            "response_type": "code",
            "scope": "openid email",
            "state": challenge,
            "nonce": challenge,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
    )
    response = RedirectResponse(f"{SIGN_IN_URL}?{query}", 303)
    set_cookie(response, VERIFIER_COOKIE, verifier)
    return response


def fetch_token(code: str, verifier: str) -> str:
    """The ID token for a code. Raises OSError if Google refuses or does not answer."""
    form = {
        "client_id": accounts.GOOGLE_CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "redirect_uri": CALLBACK,
        "grant_type": "authorization_code",
        "code": code,
        "code_verifier": verifier,
    }
    body = urllib.parse.urlencode(form).encode()
    with urllib.request.urlopen(TOKEN_URL, body, timeout=10) as answer:
        return json.load(answer)["id_token"]


def read_token(token: str, nonce: str) -> dict[str, Any]:
    """What Google says about the person. The signature is not checked, because the
    token comes straight from Google over HTTPS and never through the browser."""
    payload = token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    if (
        claims["iss"] not in ISSUERS
        or claims["aud"] != accounts.GOOGLE_CLIENT_ID
        or claims["exp"] < time.time()
        or claims["nonce"] != nonce
        or claims["email_verified"] is not True
    ):
        raise ValueError(f"unexpected ID token from {claims['iss']}")
    return claims


@router.get("/callback")
def callback(
    db: Database,
    code: str = "",
    state: str = "",
    error: str = "",
    verifier: Annotated[str, Cookie(alias=VERIFIER_COOKIE)] = "",
) -> RedirectResponse:
    """Always ends on the page. An iPhone may open this address twice, and the second
    time the code is used up. That changes nothing about the first time, and the page
    finds out by itself whether it worked."""
    if error == "access_denied":
        return RedirectResponse("/", 303)  # cancelled at Google

    response = RedirectResponse(PAGE, 303)
    challenge = challenge_of(verifier)
    if not verifier or not secrets.compare_digest(state.encode(), challenge.encode()):
        return response
    try:
        claims = read_token(fetch_token(code, verifier), challenge)
    except (OSError, ValueError, KeyError):  # OSError: no connection, or refused
        logging.getLogger("uvicorn.error").exception("Could not sign in with Google")
        return response

    account = database.account_by_identity(db, "google", claims["sub"])
    if account:
        sessions.start(db, response, account["id"])
    else:
        token = secrets.token_urlsafe(32)
        email = claims["email"].strip().lower()
        database.insert_pending_identity(
            db, sessions.hash_token(token), "google", claims["sub"], email, MINUTES
        )
        set_cookie(response, PENDING_COOKIE, token)
    return response


def get_pending(
    db: Database, token: Annotated[str, Cookie(alias=PENDING_COOKIE)] = ""
) -> Row:
    pending = database.pending_identity(db, sessions.hash_token(token))
    if pending is None:
        raise HTTPException(403, "Signing in with Google did not work. Try again.")
    return pending


Pending = Annotated[Row, Depends(get_pending, scope="function")]


@router.get("/pending")
def show_pending(pending: Pending, db: Database) -> PendingOut:
    return PendingOut(
        email=pending["email"],
        has_account=database.account_by_email(db, pending["email"]) is not None,
        invite_needed=bool(accounts.INVITE_CODE),
    )


@router.post("/account", status_code=201)
def create_account(
    new: NewAccount, pending: Pending, http: Request, response: Response, db: Database
) -> accounts.AccountOut:
    """Needs no code from an email, because Google has checked the address."""
    accounts.check_invite(new.invite_code)
    login_limit.start_new_account(http.client.host)
    account = database.insert_account(db, pending["email"], None)
    if account is None:
        raise HTTPException(409, "There already is an account with this email.")
    database.adopt_products(db, account["id"])
    return connect(db, response, pending, account)


@router.post("/link", status_code=201)
def link_account(
    confirm: accounts.Password, pending: Pending, response: Response, db: Database
) -> accounts.AccountOut:
    """The same email is not enough: someone else could have created the account here
    with it, or could have had the address before. Whoever also knows the password is
    the owner."""
    account = database.account_by_email(db, pending["email"])
    accounts.check_password(pending["email"], account, confirm.password)
    return connect(db, response, pending, account)


def connect(
    db: Database, response: Response, pending: Row, account: Row
) -> accounts.AccountOut:
    """From now on Google opens this account."""
    database.insert_identity(db, pending["provider"], pending["subject"], account["id"])
    database.delete_pending_identity(db, pending["token_hash"])
    response.delete_cookie(PENDING_COOKIE, path=router.prefix)
    sessions.start(db, response, account["id"])
    return accounts.account_out(account)
