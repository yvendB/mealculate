"""Stops someone from trying passwords or codes until one fits, from filling
someone's inbox, and from creating masses of accounts. Also keeps the app within the
limit of Open Food Facts.

The lists are only in memory: the app is one process, and a restart may forget
them.
"""

from __future__ import annotations

import time
from threading import Lock

from fastapi import HTTPException


class Limit:
    """After `most` tries for a key, that key has to wait. The key is an email, an IP
    address, or EVERYONE."""

    def __init__(self, most: int, seconds: float, message: str) -> None:
        self.most = most
        self.seconds = seconds
        self.message = message
        # For each key the times of the last tries.
        self.tries: dict[str, list[float]] = {}
        self.lock = Lock()  # requests run in several threads

    def start_try(self, key: str) -> None:
        """Call this before checking the password or code. Every try counts as
        wrong until `succeeded` is called, so many tries at the same moment do not slip through."""
        with self.lock:
            self._check(key)
            self.tries.setdefault(key, []).append(time.monotonic())

    def check(self, key: str) -> None:
        """Like `start_try`, but does not count as a try."""
        with self.lock:
            self._check(key)

    def _check(self, key: str) -> None:
        # Forget old tries of everyone, or the list would only ever grow.
        now = time.monotonic()
        for other, times in list(self.tries.items()):
            self.tries[other] = [t for t in times if now - t < self.seconds]
            if not self.tries[other]:
                del self.tries[other]

        if len(self.tries.get(key, [])) >= self.most:
            raise HTTPException(429, self.message)

    def succeeded(self, key: str) -> None:
        with self.lock:
            self.tries.pop(key, None)


EVERYONE = "everyone"
DAY = 24 * 60 * 60
MAILS_TODAY = "Too many emails today. Try again tomorrow."
ACCOUNTS_TODAY = "Too many new accounts today. Try again tomorrow."


passwords = Limit(10, 15 * 60, "Too many wrong passwords. Try again in 15 minutes.")
# A code has a million possibilities, so 10 tries an hour get nowhere.
codes = Limit(10, 60 * 60, "Too many wrong codes. Try again in 60 minutes.")
# How many codes are sent, wrong or not.
mails = Limit(5, 60 * 60, "Too many emails. Try again in 60 minutes.")

# People in the same Wi-Fi, and many on mobile data, share one IP address. So these
# are higher than one person needs.
mails_per_ip = Limit(20, DAY, MAILS_TODAY)
accounts_per_ip = Limit(10, DAY, ACCOUNTS_TODAY)

# Gmail blocks an account that sends about 500 emails a day. New passwords have a
# limit of their own, so masses of sign-ups cannot lock out people with an account.
sign_up_mails = Limit(300, DAY, MAILS_TODAY)
password_mails = Limit(100, DAY, MAILS_TODAY)
accounts_in_total = Limit(300, DAY, ACCOUNTS_TODAY)

# Open Food Facts allows 10 searches a minute and may block the server after that.
# For them, everyone using the app is this one server.
searches = Limit(9, 60, "Too many searches right now. Try again in a minute.")


def start_mail(ip: str, email: str, new_account: bool) -> None:
    """Call this before sending a code. The IP address comes first: once it is
    blocked, it cannot use up the tries of an email or of everyone."""
    mails_per_ip.start_try(ip)
    mails.start_try(email)
    if new_account:
        sign_up_mails.start_try(EVERYONE)
    else:
        # Only counted when there is an account to send an email to. Checked for
        # every email, so the answer does not tell which ones are registered.
        password_mails.check(EVERYONE)


def start_new_account(ip: str) -> None:
    """Call this right before a new account is created."""
    accounts_per_ip.start_try(ip)
    accounts_in_total.start_try(EVERYONE)
