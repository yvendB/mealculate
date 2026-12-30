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
from typing import Literal

HOST = os.environ.get("SMTP_HOST", "")
PORT = int(os.environ.get("SMTP_PORT") or 465)
USER = os.environ.get("SMTP_USER", "")
PASSWORD = os.environ.get("SMTP_PASSWORD", "")
# The address the emails come from. With most providers it is also the user name.
SENDER = os.environ.get("MAIL_FROM") or USER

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


def send(to: str, kind: Kind, language: Language, code: str, minutes: int) -> None:
    """Runs after the answer has been sent, so a problem only shows up in the log."""
    subject, text = TEXTS[language][kind]
    message = EmailMessage()
    message["Subject"] = subject.format(code=code)
    message["From"] = f"Mealculate <{SENDER}>"
    message["To"] = to
    message.set_content(text.format(code=code, minutes=minutes))
    message.add_alternative(as_html(text).format(code=code, minutes=minutes), subtype="html")
    try:
        with connect() as server:
            if USER:
                server.login(USER, PASSWORD)
            server.send_message(message)
    except (OSError, smtplib.SMTPException):  # OSError: no connection
        logging.getLogger("uvicorn.error").exception("Could not send an email")


def as_html(text: str) -> str:
    """The same text with a large code. No colours, so it also fits a dark inbox."""
    code = '<p style="font-size: 36px; font-weight: 800; letter-spacing: 6px">{code}</p>'
    paragraphs = [code if part == "{code}" else f"<p>{part}</p>" for part in text.split("\n\n")]
    return f'<div style="font: 16px/1.5 sans-serif">{"".join(paragraphs)}</div>'


def connect() -> smtplib.SMTP:
    """Always encrypted, because the password goes through this connection."""
    secure = ssl.create_default_context()
    if PORT == 465:
        return smtplib.SMTP_SSL(HOST, PORT, timeout=20, context=secure)
    server = smtplib.SMTP(HOST, PORT, timeout=20)
    server.starttls(context=secure)
    return server
