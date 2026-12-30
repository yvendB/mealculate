"""Sends emails through any provider that offers SMTP.

Without SMTP_HOST, as at home, the app sends no emails: then new accounts work
without a code, and a forgotten password cannot be replaced.
"""

from __future__ import annotations

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from typing import Literal

HOST = os.environ.get("SMTP_HOST", "")
PORT = int(os.environ.get("SMTP_PORT") or 465)
USER = os.environ.get("SMTP_USER", "")
PASSWORD = os.environ.get("SMTP_PASSWORD", "")
# The address the emails come from. With most providers it is also the user name.
SENDER = os.environ.get("MAIL_FROM") or USER

BANNER = Path(__file__).with_name("mail_banner.png").read_bytes()

Language = Literal["en", "de", "fr", "es"]
Kind = Literal["new_account", "known_account", "new_password"]

# Subject and text. known_account is for someone who signs up a second time.
TEXTS: dict[Language, dict[Kind, tuple[str, str]]] = {
    "en": {
        "new_account": (
            "{code} is your Mealculate code",
            "Enter this code to create your account:\n\n{code}\n\n"
            "It works for {minutes} minutes. If this was not you, ignore this email.",
        ),
        "known_account": (
            "You already have a Mealculate account",
            "Someone tried to create an account with this email, but there already is one.\n\n"
            'If this was you, sign in. "Forgot password?" helps if you do not know your'
            " password any more. If this was not you, ignore this email.",
        ),
        "new_password": (
            "{code} is your Mealculate code",
            "Enter this code to choose a new password:\n\n{code}\n\n"
            "It works for {minutes} minutes. If this was not you, ignore this email."
            " Your password stays as it is.",
        ),
    },
    "de": {
        "new_account": (
            "{code} ist dein Mealculate-Code",
            "Gib diesen Code ein, um dein Konto zu erstellen:\n\n{code}\n\n"
            "Er gilt {minutes} Minuten. Wenn du das nicht warst, ignoriere diese E-Mail.",
        ),
        "known_account": (
            "Du hast schon ein Mealculate-Konto",
            "Jemand wollte mit dieser E-Mail ein Konto erstellen, es gibt aber schon eins.\n\n"
            "Wenn du das warst, melde dich an. „Passwort vergessen?“ hilft, falls du dein"
            " Passwort nicht mehr weißt. Wenn du das nicht warst, ignoriere diese E-Mail.",
        ),
        "new_password": (
            "{code} ist dein Mealculate-Code",
            "Gib diesen Code ein, um ein neues Passwort zu wählen:\n\n{code}\n\n"
            "Er gilt {minutes} Minuten. Wenn du das nicht warst, ignoriere diese E-Mail."
            " Dein Passwort bleibt, wie es ist.",
        ),
    },
    "fr": {
        "new_account": (
            "{code} est ton code Mealculate",
            "Saisis ce code pour créer ton compte :\n\n{code}\n\n"
            "Il est valable {minutes} minutes. Si ce n’était pas toi, ignore cet e-mail.",
        ),
        "known_account": (
            "Tu as déjà un compte Mealculate",
            "Quelqu’un a voulu créer un compte avec cet e-mail, mais il en existe déjà un.\n\n"
            "Si c’était toi, connecte-toi. « Mot de passe oublié ? » t’aide si tu ne connais"
            " plus ton mot de passe. Si ce n’était pas toi, ignore cet e-mail.",
        ),
        "new_password": (
            "{code} est ton code Mealculate",
            "Saisis ce code pour choisir un nouveau mot de passe :\n\n{code}\n\n"
            "Il est valable {minutes} minutes. Si ce n’était pas toi, ignore cet e-mail."
            " Ton mot de passe reste le même.",
        ),
    },
    "es": {
        "new_account": (
            "{code} es tu código de Mealculate",
            "Introduce este código para crear tu cuenta:\n\n{code}\n\n"
            "Es válido durante {minutes} minutos. Si no has sido tú, ignora este correo.",
        ),
        "known_account": (
            "Ya tienes una cuenta de Mealculate",
            "Alguien ha intentado crear una cuenta con este correo, pero ya existe una.\n\n"
            "Si has sido tú, inicia sesión. «¿Has olvidado la contraseña?» te ayuda si ya no"
            " la recuerdas. Si no has sido tú, ignora este correo.",
        ),
        "new_password": (
            "{code} es tu código de Mealculate",
            "Introduce este código para elegir una contraseña nueva:\n\n{code}\n\n"
            "Es válido durante {minutes} minutos. Si no has sido tú, ignora este correo."
            " Tu contraseña no cambia.",
        ),
    },
}


def send(
    to: str,
    kind: Kind,
    language: Language,
    code: str,
    minutes: int,
    footer: tuple[str, str] | None = None,
) -> None:
    """Runs after the answer has been sent, so a problem only shows up in the log. The
    footer is a link: its text and its address."""
    subject, text = TEXTS[language][kind]
    message = EmailMessage()
    message["Subject"] = subject.format(code=code)
    message["From"] = f"Mealculate <{SENDER}>"
    message["To"] = to
    text = text.format(code=code, minutes=minutes)
    message.set_content(text + "\n\n{}: {}".format(*footer) if footer else text)
    message.add_alternative(as_html(text, code, language, footer), subtype="html")
    # The banner is part of the email. Many mail apps block pictures from the internet.
    message.get_payload()[1].add_related(BANNER, "image", "png", cid="<banner>")
    try:
        with connect() as server:
            if USER:
                server.login(USER, PASSWORD)
            server.send_message(message)
    except (OSError, smtplib.SMTPException):  # OSError: no connection
        logging.getLogger("uvicorn.error").exception("Could not send an email")


# Mail apps only understand simple HTML: tables, and styles on every element.
# Mail apps with a dark mode change the colours by themselves.
PAGE = """\
<!doctype html>
<html lang="{language}">
<body style="margin: 0; background: #eaeaea">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eaeaea">
<tr><td align="center" style="padding: 32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"
  style="max-width: 440px; border-radius: 20px; font: 16px/24px Helvetica, Arial, sans-serif;
  color: #252a34">
<tr><td><img src="cid:banner" width="440" alt="Mealculate"
  style="display: block; width: 100%; height: auto; border-radius: 20px 20px 0 0"></td></tr>
<tr><td style="padding: 16px 28px 20px">{content}</td></tr>
</table>
{footer}</td></tr>
</table>
</body>
</html>
"""
CODE = """\
<div style="margin: 20px 0; padding: 20px 0 20px 8px; border-radius: 14px; background: #252a34;
  color: #ffffff; text-align: center; font: 700 36px/40px Helvetica, Arial, sans-serif; letter-spacing: 8px">
{code}</div>"""
FIRST = '<p style="margin: 12px 0">{}</p>'
# What comes after the most important part is smaller.
REST = '<p style="margin: 12px 0; font-size: 14px; line-height: 21px; color: #4f5663">{}</p>'


FOOTER = """\
<p style="margin: 16px 0 0; font: 13px/20px Helvetica, Arial, sans-serif">
<a href="{1}" style="color: #4f5663">{0}</a></p>
"""


def as_html(
    text: str, code: str, language: Language, footer: tuple[str, str] | None = None
) -> str:
    """The same text as in the plain version, with a large code."""
    first, *rest = text.split("\n\n")
    content = FIRST.format(first)
    for part in rest:
        content += CODE.format(code=code) if part == code else REST.format(part)
    return PAGE.format(
        language=language, content=content, footer=FOOTER.format(*footer) if footer else ""
    )


def connect() -> smtplib.SMTP:
    """Always encrypted, because the password goes through this connection."""
    secure = ssl.create_default_context()
    if PORT == 465:
        return smtplib.SMTP_SSL(HOST, PORT, timeout=20, context=secure)
    server = smtplib.SMTP(HOST, PORT, timeout=20)
    server.starttls(context=secure)
    return server
