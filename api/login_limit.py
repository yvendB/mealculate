"""Stops someone from trying passwords until one fits.

After TRIES wrong passwords for an email, that email has to wait. The list is
only in memory: the app is one process, and a restart may forget it.
"""

from __future__ import annotations

import time
from threading import Lock

from fastapi import HTTPException

TRIES = 10
SECONDS = 15 * 60

# For each email the times of the last tries.
tries: dict[str, list[float]] = {}
lock = Lock()  # requests run in several threads


def start_try(email: str) -> None:
    """Call this before checking the password. Every try counts as wrong until
    `succeeded` is called, so many tries at the same moment do not slip through."""
    now = time.monotonic()
    with lock:
        # Forget old tries of everyone, or the list would only ever grow.
        for key, times in list(tries.items()):
            tries[key] = [t for t in times if now - t < SECONDS]
            if not tries[key]:
                del tries[key]

        times = tries.setdefault(email, [])
        if len(times) >= TRIES:
            raise HTTPException(429, "Too many wrong passwords. Try again in 15 minutes.")
        times.append(now)


def succeeded(email: str) -> None:
    with lock:
        tries.pop(email, None)
