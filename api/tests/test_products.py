from __future__ import annotations

import psycopg
import pytest

from mealculate.categories import Category
from mealculate import Nutrition, openfoodfacts

RICE = {
    "name": "Rice",
    "barcode": None,
    "in_stock": True,
    "kcal": 350,
    "carbs_g": 78,
    "protein_g": 7,
    "fat_g": 1,
    "portions": {"kind": "mass", "step_g": 50, "min_g": 50, "max_g": 150, "piece_g": None},
    "meals": ["dinner"],
    "category": "grains",
}
BEANS = {
    "name": "Beans",
    "barcode": "4006381333931",
    "in_stock": True,
    "kcal": 100,
    "carbs_g": 13,
    "protein_g": 7,
    "fat_g": 1,
    "portions": {
        "kind": "pack",
        "pack_g": 200,
        "unit": "tin",
        "fraction": 0.5,
        "max_packs": 1,
        "open_g": 100,
    },
    "meals": ["dinner"],
    "category": None,
}


def add(client, product):
    response = client.post("/api/products", json=product)
    assert response.status_code == 201
    return response.json()


CAKE = {**RICE, "portions": {**RICE["portions"], "piece_g": 80}}


@pytest.mark.parametrize("product", [RICE, BEANS, CAKE])
def test_a_product_comes_back_as_it_was_saved(client, product):
    added = add(client, product)

    assert added == {**product, "id": added["id"], "warnings": []}
    assert client.get("/api/products").json() == [added]


def test_change_can_switch_from_packs_to_grams(client):
    product_id = add(client, BEANS)["id"]

    response = client.put(f"/api/products/{product_id}", json=RICE)

    assert response.status_code == 200
    assert client.get("/api/products").json() == [
        {**RICE, "id": product_id, "warnings": []}
    ]


def test_delete(client):
    product_id = add(client, RICE)["id"]
    rest = add(client, BEANS)

    assert client.delete(f"/api/products/{product_id}").status_code == 204
    assert client.get("/api/products").json() == [rest]


def test_unknown_products_are_not_found(client):
    assert client.put("/api/products/1", json=RICE).status_code == 404
    assert client.delete("/api/products/1").status_code == 404


@pytest.mark.parametrize(
    "change",
    [
        {"name": "  "},
        {"kcal": 901},
        {"carbs_g": 95},  # more than 100 g together with protein and fat
        {"meals": []},
        {"barcode": "4006381333932"},  # wrong check digit
        {"portions": {"kind": "mass", "step_g": 10, "min_g": 200, "max_g": 100}},
        {"portions": {"kind": "mass", "step_g": 1, "min_g": 1, "max_g": 5000}},
        {"portions": {**BEANS["portions"], "fraction": 0.3}},
        {"portions": {**BEANS["portions"], "open_g": 201}},
    ],
)
def test_bad_products_are_rejected(client, change):
    assert client.post("/api/products", json={**RICE, **change}).status_code == 422
    assert client.get("/api/products").json() == []


def test_a_likely_typo_is_saved_with_a_warning(client):
    added = add(client, {**RICE, "kcal": 35})

    assert "the macros imply about" in added["warnings"][0]


def test_the_database_itself_refuses_a_product_without_portions(db):
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute(
            "INSERT INTO product (name, kcal, carbs_g, protein_g, fat_g, meals)"
            " VALUES ('Rice', 350, 78, 7, 1, '{dinner}')"
        )


def test_barcode_lookup(client, monkeypatch):
    match = openfoodfacts.Match(
        barcode="4006381333931",
        name="Skyr",
        brands="Brand",
        quantity_raw="400 g",
        pack_g=400,
        nutrition=Nutrition(kcal=62, carbs_g=4, protein_g=11, fat_g=0.2),
        missing=(),
        known={"kcal": 62, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2},
        category=Category.DAIRY_EGGS,
    )
    monkeypatch.setattr(openfoodfacts, "lookup", {"4006381333931": match}.get)

    # Spaces are fine, that is how the number is printed on the packet.
    assert client.get("/api/barcodes/4 006381 333931").json() == {
        "barcode": "4006381333931",
        "name": "Skyr (Brand)",
        "pack_g": 400,
        "nutrition": {"kcal": 62, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2},
        "category": "dairy_eggs",
    }
    assert client.get("/api/barcodes/96385074").status_code == 404
    assert client.get("/api/barcodes/123").status_code == 422


def test_barcode_lookup_keeps_the_values_that_are_there(client, monkeypatch):
    # Common for fresh meat.
    match = openfoodfacts.Match(
        barcode="4006381333931",
        name="Minced beef",
        brands="",
        quantity_raw=None,
        pack_g=None,
        nutrition=None,
        missing=("carbohydrates", "protein", "fat", "pack size"),
        known={"kcal": 220},
    )
    monkeypatch.setattr(openfoodfacts, "lookup", lambda code: match)

    assert client.get("/api/barcodes/4006381333931").json()["nutrition"] == {
        "kcal": 220,
        "carbs_g": None,
        "protein_g": None,
        "fat_g": None,
    }


def test_barcode_lookup_without_open_food_facts(client, monkeypatch):
    def fail(code):
        raise openfoodfacts.LookupFailed("busy")

    monkeypatch.setattr(openfoodfacts, "lookup", fail)

    assert client.get("/api/barcodes/96385074").status_code == 502
