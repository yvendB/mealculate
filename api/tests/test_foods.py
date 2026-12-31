from __future__ import annotations

import pytest

import database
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
    "categories_tags": "en:dairies,en:desserts,en:skyrs",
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
        "category": "dairy_eggs",
        "popularity": 10.5,
        "merged_name": "",
    }


@pytest.mark.parametrize(
    "change",
    [
        {"product_name": " "},
        {"product_name": "Do NOT add English if the barcode is German"},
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


def test_the_same_food_of_many_brands_becomes_one():
    values = [("A", 140), ("B", 150), ("C", 151), ("D", 155), ("E", 156), ("F", 20)]
    eggs = [
        {"code": str(kcal), "product_name": "Eier", "brands": brand, "energy-kcal_100g": str(kcal),
         "unique_scans_n": "2"}
        for brand, kcal in values
    ]  # fmt: skip
    # With other values, but many people know it.
    eggs.append({**eggs[0], "code": "7", "brands": "G", "energy-kcal_100g": "300",
                 "unique_scans_n": "50"})  # fmt: skip
    few = [{"code": brand, "product_name": "Skyr", "brands": brand} for brand in "AB"]

    foods = [dict(zip(COLUMNS, food, strict=True)) for food in build(export(*eggs, *few))]
    [merged] = [food for food in foods if not food["barcode"]]
    others = [food for food in foods if food["barcode"]]

    assert (merged["name"], merged["brand"], merged["barcode"]) == ("Eier", "", "")
    assert (merged["kcal"], merged["category"], merged["merged_name"]) == (151, "dairy_eggs", "")
    assert sorted(food["merged_name"] for food in others) == [""] * 3 + ["eier"] * 6


def test_banana_and_bananas_are_the_same():
    names = [("A", "Banane"), ("", "Bananen"), ("", "Banane")]
    juice = [("D", "Banane"), ("E", "Banane"), ("F", "Banane")]
    foods = [
        {"code": str(code), "product_name": name, "brands": brand, "energy-kcal_100g": kcal,
         "unique_scans_n": kcal}
        for kcal, group in [("90", names), ("60", juice)]
        for code, (brand, name) in enumerate(group, int(kcal))
    ]  # fmt: skip

    merged = [food for food in build(export(*foods)) if not food[0]]

    assert [(food[1], food[4]) for food in merged] == [("Bananen", 90)]


def test_small_differences_do_not_make_a_second_food():
    tomatoes = [
        {"code": brand + kcal, "product_name": "Tomaten", "brands": brand, "energy-kcal_100g": kcal}
        for brand in "ABCDE"
        for kcal in ("20", "20.5", "30")
    ]

    merged = [food for food in build(export(*tomatoes)) if not food[0]]

    assert len(merged) == 1


def test_foods_with_only_the_calories_in_common_stay_apart():
    popcorn = [
        {"code": brand, "product_name": "Popcorn", "brands": brand, "energy-kcal_100g": "420",
         "carbohydrates_100g": carbs, "fat_100g": fat}
        for brand, carbs, fat in [("A", "78", "4"), ("B", "76", "5"), ("C", "77", "5"),
                                  ("D", "50", "22"), ("E", "48", "24"), ("F", "49", "23")]
    ]  # fmt: skip

    foods = build(export(*popcorn))

    assert [(food[0] != "", food[-1]) for food in foods] == [(True, "")] * 6


def test_a_name_can_stand_for_two_foods():
    milk = [
        {"code": brand + kcal, "product_name": "Milch", "brands": brand, "energy-kcal_100g": kcal}
        for brand in "ABCDE"
        for kcal in ("47", "65")
    ]

    merged = [food for food in build(export(*milk)) if not food[0]]

    assert sorted(food[4] for food in merged) == [47, 65]


# --- categories ---


@pytest.mark.parametrize(
    "name,barcode,category",
    [
        ("Paprika", None, "fruit_vegetables"),  # not crisps, although they are better known
        ("Paprika, rot", None, "fruit_vegetables"),
        ("Paprika (Brand)", None, "fruit_vegetables"),
        ("Paprika", "4006381333931", "snacks"),
        ("Chips", None, "snacks"),
        ("Müsli", None, None),  # one says this, one says that
        ("Tofu", None, None),
        ("Reis", None, "grains"),  # what the merged one has counts more
        ("!", None, None),
    ],
)
def test_the_category_is_guessed_from_other_foods(db, name, barcode, category):
    listed = [
        food("Chips Paprika", popularity=90, category="snacks"),
        food("Chips Paprika scharf", popularity=80, code="1", category="snacks"),
        food("Paprika", code="2", category="fruit_vegetables"),
        food("Müsli Beeren", code="3", category="grains"),
        food("Müsli Riegel", code="4", category="snacks"),
        food("Tofu", code="5"),
        food("Reis", code="", category="grains"),
        food("Reis", code="6", category="drinks"),
    ]
    load_foods.load(db, listed, "first")

    assert database.guess_category(db, name, barcode) == category


def test_a_new_list_sorts_the_products_nobody_could_sort_before(client, db):
    product = {
        "name": "Skyr", "kcal": 60, "carbs_g": 4, "protein_g": 11, "fat_g": 0,
        "portions": {"kind": "mass", "step_g": 50, "min_g": 50, "max_g": 150}, "meals": ["snack"],
    }  # fmt: skip
    assert client.post("/api/products", json=product).json()["category"] is None
    client.post("/api/products", json={**product, "category": "other"})

    load_foods.load(db, [food("Skyr", category="dairy_eggs")], "first")

    categories = [one["category"] for one in client.get("/api/products").json()]
    assert categories == ["dairy_eggs", "other"]  # what the user chose stays


# --- the search ---


def food(name, brand="", popularity=0, code="4006381333931", kcal=60, category="", merged_name=""):
    values = [code, name, brand, "", kcal, 4, 11, 0.2, category, popularity, merged_name]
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


@pytest.mark.parametrize(
    "q,names",
    [
        ("eier", ["Eier"]),
        ("ei", ["Eier"]),
        ("eierr", ["Eier"]),  # a typo
        ("eier rewe", ["Eier (REWE)"]),
        ("rewe", ["Eier (REWE)"]),
        ("eier edekka", ["Eier (Edeka)"]),
    ],
)
def test_merged_foods_are_only_found_with_their_brand(client, db, q, names):
    listed = [
        food("Eier", code="", popularity=9),
        food("Eier", "REWE", merged_name="eier"),
        food("Eier", "Edeka", merged_name="eier"),
    ]
    load_foods.load(db, listed, "first")

    assert search(client, q) == names


def test_a_basic_food_comes_first(client, db):
    listed = [food("Passierte Tomaten", "ja!", 90), food("Tomaten", code="", popularity=5)]
    load_foods.load(db, listed, "first")

    assert search(client, "tomate") == ["Tomaten", "Passierte Tomaten (ja!)"]


def test_a_found_food_has_its_values(client, foods):
    [match] = client.get("/api/foods", params={"q": "speisequark"}).json()

    assert match == {
        "barcode": None,  # 123 is not a real one
        "name": "Speisequark (Milbona)",
        "pack_g": None,
        "nutrition": {"kcal": 60, "carbs_g": 4, "protein_g": 11, "fat_g": 0.2},
        "category": None,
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
        "category": None,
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
