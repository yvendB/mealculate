from __future__ import annotations

import pytest

PAGES = ["/imprint", "/privacy"]


@pytest.mark.parametrize("page", PAGES)
@pytest.mark.parametrize("language", ["en", "de", "fr", "es"])
def test_everyone_can_read_who_runs_the_server(visitor, published, page, language):
    answer = visitor.get(page, params={"lang": language})

    assert answer.status_code == 200
    assert f'<html lang="{language}">' in answer.text
    assert "Kim &lt;Example&gt;<br>\nSome Street 1<br>\n12345 Some City" in answer.text
    assert "mailto:app@example.com" in answer.text
    assert '<a href="tel:+49123456">(+49) 123456</a>' in answer.text
    assert "{" not in answer.text.split("<main>")[1]  # every gap is filled in


@pytest.mark.parametrize("page", PAGES)
def test_without_an_address_there_are_no_pages(visitor, page):
    assert visitor.get(page).status_code == 404
    assert visitor.get("/api/sign-up-rules").json()["legal"] is False


def test_the_app_links_to_them(visitor, published):
    assert visitor.get("/api/sign-up-rules").json()["legal"] is True
