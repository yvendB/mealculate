"""The legal notice (Impressum) and the privacy policy.

They are pages of their own and not part of the React page, so that Google, app
stores and emails can link to them, and they work without JavaScript.

Who runs the server is a setting and not in the code, because the code is public
and its history keeps everything. Without OPERATOR_NAME, OPERATOR_ADDRESS and an address
that emails come from, as at home, the pages do not exist, nothing links to them, and
nobody is asked for consent.
"""

from __future__ import annotations

import os
import re
from html import escape
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse

import mail

router = APIRouter()

NAME = os.environ.get("OPERATOR_NAME", "")
# On one line: "Some Street 1, 12345 Some City, GERMANY".
ADDRESS = os.environ.get("OPERATOR_ADDRESS", "")
PHONE = os.environ.get("OPERATOR_PHONE", "")
# Where people find the app, for the link in emails.
APP_URL = os.environ.get("APP_URL", "")

# One HTML file per page and language.
TEXTS = Path(__file__).with_name("legal")
Page = Literal["imprint", "privacy"]

TITLES: dict[mail.Language, dict[Page, str]] = {
    "en": {"imprint": "Legal notice", "privacy": "Privacy policy"},
    "de": {"imprint": "Impressum", "privacy": "Datenschutzerklärung"},
    "fr": {"imprint": "Mentions légales", "privacy": "Politique de confidentialité"},
    "es": {"imprint": "Aviso legal", "privacy": "Política de privacidad"},
}
LANGUAGE_NAMES: dict[mail.Language, str] = {
    "en": "English",
    "de": "Deutsch",
    "fr": "Français",
    "es": "Español",
}

# The colours are those of the design "basic" in web/src/designs.css.
HTML = """\
<!doctype html>
<html lang="{language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title} · Mealculate</title>
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<style>
:root {{ color-scheme: light dark; }}
body {{
  max-width: 640px; margin: 0 auto; overflow-wrap: break-word;
  padding: calc(16px + env(safe-area-inset-top)) 20px calc(48px + env(safe-area-inset-bottom));
  background: light-dark(#eaeaea, #252a34); color: light-dark(#252a34, #eaeaea);
  font: 16px/25px system-ui, sans-serif;
}}
a {{ color: light-dark(#046f6e, #08d9d6); }}
nav {{ display: flex; flex-wrap: wrap; gap: 0 20px; }}
nav a, nav b {{ padding: 10px 0; }}
h1 {{ font-size: 28px; line-height: 34px; }}
h2 {{ margin: 32px 0 8px; font-size: 19px; }}
li {{ margin: 6px 0; }}
</style>
</head>
<body>
<nav><a href="/">← Mealculate</a> <a href="/{other}?lang={language}">{other_title}</a></nav>
<main>
<h1>{title}</h1>
{text}
</main>
<nav>{languages}</nav>
</body>
</html>
"""


def published() -> bool:
    return bool(NAME and ADDRESS and mail.SENDER)


def email_footer(language: mail.Language) -> tuple[str, str] | None:
    """The name and address of the legal notice, for the end of an email."""
    if not (published() and APP_URL):
        return None
    return TITLES[language]["imprint"], f"{APP_URL}/imprint?lang={language}"


def operator() -> str:
    lines = [NAME, *ADDRESS.split(", ")]
    return "<br>\n".join(escape(line) for line in lines)


def contact() -> str:
    email = escape(mail.SENDER)
    lines = [f'<a href="mailto:{email}">{email}</a>']
    if PHONE:
        number = re.sub(r"[^+\d]", "", PHONE)
        lines.append(f'<a href="tel:{number}">{escape(PHONE)}</a>')
    return "<br>\n".join(lines)


def show(page: Page, language: mail.Language) -> HTMLResponse:
    if not published():
        raise HTTPException(404)
    text = (TEXTS / f"{page}.{language}.html").read_text(encoding="utf-8")
    other: Page = "privacy" if page == "imprint" else "imprint"
    languages = " ".join(
        f"<b>{name}</b>"
        if code == language
        else f'<a href="/{page}?lang={code}" lang="{code}">{name}</a>'
        for code, name in LANGUAGE_NAMES.items()
    )
    return HTMLResponse(
        HTML.format(
            language=language,
            title=TITLES[language][page],
            other=other,
            other_title=TITLES[language][other],
            text=text.replace("{operator}", operator()).replace("{contact}", contact()),
            languages=languages,
        )
    )


@router.get("/imprint")
def imprint(lang: mail.Language = "en") -> HTMLResponse:
    return show("imprint", lang)


@router.get("/privacy")
def privacy(lang: mail.Language = "en") -> HTMLResponse:
    return show("privacy", lang)
