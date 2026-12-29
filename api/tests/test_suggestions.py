from __future__ import annotations

import pytest

from test_products import BEANS, RICE, add
from whatfits import Budget, solve


@pytest.fixture
def ids(client):
    """The pantry for these tests: rice, and beans with half a tin open."""
    return {"rice": str(add(client, RICE)["id"]), "beans": str(add(client, BEANS)["id"])}


def test_best_suggestion_hits_the_budget(client, ids):
    # 150 g rice (525) + the open half tin of beans (100) = 625 kcal exactly.
    response = client.post("/api/suggestions", json={"kcal": 625})

    assert response.status_code == 200
    best = response.json()["suggestions"][0]
    assert best["kcal"] == pytest.approx(625)
    assert [(i["product_id"], i["amount"]) for i in best["items"]] == [
        (ids["rice"], "150 g"),
        (ids["beans"], "1/2 tin (100 g)"),
    ]
    assert best["items"][1]["finishes_open_pack"] is True
    assert best["items"][0]["protein_g"] == pytest.approx(10.5)


def test_each_macro_lands_in_its_own_budget_field(client, monkeypatch):
    seen = []

    def spy(pantry, budget, meal):
        seen.append(budget)
        return solve(pantry, budget, meal)

    monkeypatch.setattr("main.solve", spy)
    client.post(
        "/api/suggestions",
        json={"kcal": 625, "carbs_g": 1, "protein_g": 2, "fat_g": 3},
    )

    assert seen == [Budget(kcal=625, carbs_g=1, protein_g=2, fat_g=3)]


def test_meal_filters_the_pantry(client, ids):
    response = client.post("/api/suggestions", json={"kcal": 625, "meal": "breakfast"})

    assert response.status_code == 200
    assert response.json() == {"suggestions": []}


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"kcal": 0},
        {"kcal": 5001},
        {"kcal": "lots"},
        {"kcal": 600, "protein_g": -1},
        {"kcal": 600, "meal": "brunch"},
    ],
)
def test_bad_input_is_rejected(client, body):
    assert client.post("/api/suggestions", json=body).status_code == 422


def test_only_uses_what_is_in_stock(client, ids):
    client.put(f"/api/products/{ids['beans']}", json={**BEANS, "in_stock": False})

    # 150 g rice alone is 525 kcal, which is still close enough.
    suggestions = client.post("/api/suggestions", json={"kcal": 625}).json()["suggestions"]

    assert [[i["product_id"] for i in s["items"]] for s in suggestions] == [[ids["rice"]]]
