from __future__ import annotations

import pytest

import load_foods
import products
from build_foods import COLUMNS, build
from mealculate import Nutrition, openfoodfacts


# --- the list from the export ---

EXPORTED = {
    "code": "4006381333931",
    "product_name": "Skyr  &quot;Natur&quot;",
    "quantity": "400 g",
    "brands": "Exquisa, Karwendel",
    "countries_tags": "en:austria,en:germany",
    "unique_scans_n": "21",
    "energy-kcal_100g": "63.96",
    "carbohydrates_100g": "4",
    "proteins_100g": "11",
    "fat_100g": "0.200000002980232",
}


def export(*changes):
    lines = ["\t".join(EXPORTED)]
    return [*lines, *("\t".join({**EXPORTED, **change}.values()) for change in changes)]


def test_the_list_has_what_the_search_needs():
    [food] = build(export({}))

    assert dict(zip(COLUMNS, food, strict=True)) == {
        "barcode": "4006381333931",
        "name": 'Skyr "Natur"',
        "brand": "Exquisa",
        "pack_g": 400,
        "kcal": 64,
        "carbs_g": 4,
        "protein_g": 11,
        "fat_g": 0.2,
        "popularity": 10.5,
    }


@pytest.mark.parametrize(
    "change",
    [
        {"product_name": " "},
        {"countries_tags": "en:france"},
        {"fat_100g": ""},
        {"energy-kcal_100g": "4000"},
        {"carbohydrates_100g": "95"},  # more than 100 g together with the protein
        {"fat_100g": "-1"},
    ],
)
def test_the_list_leaves_out_what_cannot_be_used(change):
    assert build(export(change)) == []


def test_the_list_has_every_food_once_and_the_best_known_first():
    foods = build(
        export(
            {"code": "1", "unique_scans_n": ""},
            {"code": "2", "product_name": "Quark", "unique_scans_n": "8"},
            {"code": "3", "unique_scans_n": "4"},
        )
    )

    assert [food[0] for food in foods] == ["2", "3"]


# --- the search ---


def food(name, brand="", popularity=0, code="4006381333931", kcal=60):
    values = [code, name, brand, "", kcal, 4, 11, 0.2, popularity]
    return dict(zip(COLUMNS, map(str, values), strict=True))


@pytest.fixture
def foods(db):
    listed = [
        food("Milder Skyr", "Exquisa", 10),
        food("Skyr Natur", "ja!", 20),
        food("Fettarme Milch 1,5%", "Müller"),
        food("Schoko-Banane", "Corny", 5),
        food("Banane"),
        food("Speisequark", "Milbona", code="123"),
    ]
    assert load_foods.load(db, listed, "first") == len(listed)


def search(client, q):
    response = client.get("/api/foods", params={"q": q})
    assert response.status_code == 200
    return [match["name"] for match in response.json()]


@pytest.mark.parametrize(
    "q,names",
    [
        ("Skyr Exquisa", ["Milder Skyr (Exquisa)"]),
        ("exqisa skyr", ["Milder Skyr (Exquisa)"]),  # a typo
        ("skyr", ["Skyr Natur (ja!)", "Milder Skyr (Exquisa)"]),  # the best known first
        ("sky", ["Skyr Natur (ja!)", "Milder Skyr (Exquisa)"]),  # still typing
        ("quark", ["Speisequark (Milbona)"]),  # in the middle of a word
        ("muller MILCH", ["Fettarme Milch 1,5% (Müller)"]),
        ("milch mit 1.5 %", ["Fettarme Milch 1,5% (Müller)"]),
        ("banane", ["Banane", "Schoko-Banane (Corny)"]),
        ("100% _", []),
        ("%%", []),
        ("xyz", []),
    ],
)
def test_search(client, foods, q, names):
    assert search(client, q) == names


def test_a_found_food_has_its_values(client, foods):
    [match] = client.get("/api/foods", params={"q": "speisequark"}).json()

    assert match == {
        "barcode": None,  # 123 is not a real one
        "name": "Speisequark (Milbona)",
        "pack_g": None,
        "nutrition": {"kcal": 60, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2},
    }


def test_a_newer_list_replaces_all_foods(client, db, foods):
    assert load_foods.loaded_version(db) == "first"

    load_foods.load(db, [food("Tofu")], "it's new")

    assert load_foods.loaded_version(db) == "it's new"
    assert search(client, "tofu") == ["Tofu"]
    assert search(client, "skyr") == []


def test_search_works_before_a_list_is_loaded(client):
    assert search(client, "skyr") == []


# --- all countries ---


def skyr(code="4006381333931", name="Skyr"):
    known = {"kcal": 62, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2}
    return openfoodfacts.Match(code, name, "Brand", "400 g", 400, Nutrition(**known), (), known)


@pytest.fixture
def searches(monkeypatch):
    """What Open Food Facts was asked for. It always finds the same."""
    asked = []

    def search(query, limit, language):
        asked.append((query, language))
        return [skyr(), skyr(name=""), skyr(code="123", name="Quark"), skyr(code="96385074")]

    products.ask_worldwide.cache_clear()
    monkeypatch.setattr(openfoodfacts, "search", search)
    yield asked
    products.ask_worldwide.cache_clear()


def test_a_search_worldwide_shows_every_food_once(client, searches):
    skyr = {
        "barcode": "4006381333931",
        "name": "Skyr (Brand)",
        "pack_g": 400,
        "nutrition": {"kcal": 62, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2},
    }

    assert client.get("/api/foods/worldwide", params={"q": "skyr"}).json() == [
        skyr,
        {**skyr, "barcode": None, "name": "Quark (Brand)"},
    ]
    assert client.get("/api/foods/worldwide", params={"q": " a "}).status_code == 422


def test_the_same_search_is_only_sent_once(client, searches):
    for q in ["Skyr  Exquisa", "skyr exquisa "]:
        client.get("/api/foods/worldwide", params={"q": q, "language": "de"})

    assert searches == [("skyr exquisa", "de")]


def test_searches_stay_below_the_limit_of_open_food_facts(client, stranger, searches):
    for number in range(9):
        assert client.get("/api/foods/worldwide", params={"q": f"skyr {number}"}).status_code == 200

    # The limit is for everyone together, but known answers do not count.
    assert stranger.get("/api/foods/worldwide", params={"q": "quark"}).status_code == 429
    assert stranger.get("/api/foods/worldwide", params={"q": "skyr 1"}).status_code == 200
    assert len(searches) == 9


def test_a_failed_search_is_not_remembered(client, searches, monkeypatch):
    def fail(*_, **__):
        raise openfoodfacts.LookupFailed("busy")

    with monkeypatch.context() as patch:
        patch.setattr(openfoodfacts, "search", fail)
        assert client.get("/api/foods/worldwide", params={"q": "skyr"}).status_code == 502

    assert client.get("/api/foods/worldwide", params={"q": "skyr"}).status_code == 200


def test_search_needs_an_account(visitor, searches):
    assert visitor.get("/api/foods/worldwide", params={"q": "skyr"}).status_code == 401
