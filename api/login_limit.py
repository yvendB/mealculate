"""Stops someone from trying passwords or codes until one fits, and from filling
someone's inbox.

The lists are only in memory: the app is one process, and a restart may forget
them.
"""

from __future__ import annotations

import time
from threading import Lock

from fastapi import HTTPException


class Limit:
    """After `most` tries for an email, that email has to wait."""

    def __init__(self, most: int, seconds: float, message: str) -> None:
        self.most = most
        self.seconds = seconds
        self.message = message
        # For each email the times of the last tries.
        self.tries: dict[str, list[float]] = {}
        self.lock = Lock()  # requests run in several threads

    def start_try(self, email: str) -> None:
        """Call this before checking the password or code. Every try counts as
        wrong until `succeeded` is called, so many tries at the same moment do not slip through."""
        now = time.monotonic()
        with self.lock:
            # Forget old tries of everyone, or the list would only ever grow.
            for key, times in list(self.tries.items()):
                self.tries[key] = [t for t in times if now - t < self.seconds]
                if not self.tries[key]:
                    del self.tries[key]

            times = self.tries.setdefault(email, [])
            if len(times) >= self.most:
                raise HTTPException(429, self.message)
            times.append(now)

    def succeeded(self, email: str) -> None:
        with self.lock:
            self.tries.pop(email, None)


passwords = Limit(10, 15 * 60, "Too many wrong passwords. Try again in 15 minutes.")
# A code has a million possibilities, so 10 tries an hour get nowhere.
codes = Limit(10, 60 * 60, "Too many wrong codes. Try again in 60 minutes.")
# How many codes are sent, wrong or not.
mails = Limit(5, 60 * 60, "Too many emails. Try again in 60 minutes.")
