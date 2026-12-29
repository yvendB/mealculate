"""Who is signed in.

Signing in creates a long random token. The browser keeps it in a cookie and
sends it with every request, the database keeps a hash of it. Signing out
deletes it, so an old cookie is worth nothing afterwards.
"""

from __future__ import annotations

import hashlib
import os
import secrets
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response
from psycopg import Connection

import database
from database import Database, Row

COOKIE = "session"
DAYS = 30

# Set this on a server with HTTPS: the browser then never sends the cookie
# unencrypted. It has to be off at home, where the page is plain http.
SECURE = os.environ.get("COOKIE_SECURE") == "1"

Token = Annotated[str | None, Cookie(alias=COOKIE)]


def hash_token(token: str) -> bytes:
    # A fast hash is fine here. Unlike a password, the token cannot be guessed.
    return hashlib.sha256(token.encode()).digest()


def start(db: Connection[Row], response: Response, account_id: int) -> None:
    token = secrets.token_urlsafe(32)
    database.insert_session(db, hash_token(token), account_id, DAYS)
    response.set_cookie(
        COOKIE,
        token,
        max_age=DAYS * 24 * 60 * 60,
        httponly=True,  # JavaScript cannot read it
        samesite="lax",  # other websites cannot send changes in your name
        secure=SECURE,
    )


def end(db: Connection[Row], response: Response, token: str | None) -> None:
    if token:
        database.delete_session(db, hash_token(token))
    response.delete_cookie(COOKIE)


def get_account(db: Database, token: Token = None) -> Row:
    account = database.account_by_session(db, hash_token(token)) if token else None
    if account is None:
        raise HTTPException(401, "Please sign in.")
    return account


# An endpoint with a parameter of this type only runs for someone who is signed in.
CurrentAccount = Annotated[Row, Depends(get_account, scope="function")]
