from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app, get_pantry  # noqa: E402
from whatfits import (  # noqa: E402
    Budget,
    MassGrid,
    Meal,
    Nutrition,
    PackGrid,
    Product,
    solve,
)

RICE = Product(
    id="rice",
    name="Rice",
    per_100g=Nutrition(kcal=350, carbs_g=78, protein_g=7, fat_g=1),
    grid=MassGrid(step_g=50, min_g=50, max_g=150),
    meals=frozenset({Meal.DINNER}),
)
BEANS = Product(
    id="beans",
    name="Beans",
    per_100g=Nutrition(kcal=100, carbs_g=13, protein_g=7, fat_g=1),
    grid=PackGrid(pack_g=200, unit="tin", fraction=0.5, max_packs=1),
    meals=frozenset({Meal.DINNER}),
    open_g=100,
)


@pytest.fixture
def client():
    # Our own pantry, so editing data/pantry.json never breaks these tests.
    app.dependency_overrides[get_pantry] = lambda: [RICE, BEANS]
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_best_suggestion_hits_the_budget(client):
    # 150 g rice (525) + the open half tin of beans (100) = 625 kcal exactly.
    response = client.post("/api/suggestions", json={"kcal": 625})

    assert response.status_code == 200
    best = response.json()["suggestions"][0]
    assert best["kcal"] == pytest.approx(625)
    assert [(i["product_id"], i["amount"]) for i in best["items"]] == [
        ("rice", "150 g"),
        ("beans", "1/2 tin (100 g)"),
    ]
    assert best["items"][1]["finishes_open_pack"] is True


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


def test_meal_filters_the_pantry(client):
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


def test_the_real_pantry_file_loads():
    assert get_pantry()
