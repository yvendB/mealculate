from __future__ import annotations

from datetime import date, timedelta

import pytest

from test_products import BEANS, RICE, add

BANANA = {
    "name": "Banana",
    "amount": "2 pieces (240 g)",
    "kcal": 220,
    "carbs_g": 50,
    "protein_g": 3,
    "fat_g": 1,
    "grams": 240,
    "step_g": 120,
    "pack": {"pack_g": 120, "unit": "piece"},
}
POWDER = {**BANANA, "name": "Powder", "amount": "30 g", "kcal": 110, "protein_g": 24, "grams": 30, "step_g": 10, "pack": None}
# Only the calories are known.
SYRUP = {
    **dict.fromkeys(["carbs_g", "protein_g", "fat_g", "grams", "step_g", "pack"]),
    "name": "Syrup",
    "amount": "",
    "kcal": 70,
}
PANCAKES = {"name": "Pancakes", "meal": "breakfast", "foods": [BANANA, POWDER, SYRUP]}


def save(client, meal=PANCAKES):
    response = client.post("/api/meals", json=meal)
    assert response.status_code == 201
    return response.json()


def eat(client, meal, *names, days_ago=1):
    day = date.today() - timedelta(days=days_ago)
    foods = [{"name": name, "kcal": 100} for name in names]
    body = {"day": str(day), "meal": meal, "foods": foods}
    assert client.post("/api/entries", json=body).status_code == 201


def suggestions(client, kcal=400, meal="breakfast", **more):
    response = client.post("/api/suggestions", json={"kcal": kcal, "meal": meal, **more})
    assert response.status_code == 200
    return response.json()["suggestions"]


def names(client, **request):
    return [one["name"] for one in suggestions(client, **request)]


def test_a_meal_is_saved_replaced_and_removed(client, stranger):
    first = save(client)
    assert first == {**PANCAKES, "id": first["id"]}
    second = save(client, {**PANCAKES, "name": "pancakes", "foods": [BANANA]})
    assert client.get("/api/meals").json() == [second]
    assert client.get("/api/account/export").json()["saved_meals"] == [second]

    path = f"/api/meals/{second['id']}"
    assert stranger.get("/api/meals").json() == []
    assert stranger.delete(path).status_code == 404
    assert client.delete(path).status_code == 204
    assert client.delete(path).status_code == 404
    assert client.get("/api/meals").json() == []


@pytest.mark.parametrize(
    "change",
    [{"name": " "}, {"meal": "brunch"}, {"foods": []}, {"foods": [{**BANANA, "step_g": None}]}],
)
def test_bad_meals_are_rejected(client, change):
    assert client.post("/api/meals", json={**PANCAKES, **change}).status_code == 422


def test_a_saved_meal_is_suggested_when_it_fits(client, stranger):
    meal = save(client)

    [suggestion] = suggestions(client)
    assert suggestion["name"] == "Pancakes"
    assert suggestion["eaten_recently"] is False
    assert (suggestion["kcal"], suggestion["protein_g"]) == (400, 27)
    assert [item["product_id"] for item in suggestion["items"]] == [
        f"meal-{meal['id']}-{number}" for number in range(3)
    ]
    # Everything that was saved comes back, also what is not known.
    assert [{key: item[key] for key in BANANA} for item in suggestion["items"]] == PANCAKES["foods"]

    assert suggestions(client, kcal=1000) == []
    assert suggestions(client, meal="dinner") == []
    assert suggestions(stranger) == []


def test_a_saved_meal_also_comes_up_where_it_was_eaten(client):
    save(client)
    eat(client, "dinner", "Banana", "Powder", "Syrup", days_ago=3)
    [suggestion] = suggestions(client, meal="dinner")
    assert suggestion["eaten_recently"] is True
    assert suggestions(client, meal="lunch") == []


def test_a_saved_meal_needs_food_that_has_not_run_out(client):
    save(client)
    product = add(client, {**RICE, "name": "banana"})
    assert names(client) == ["Pancakes"]

    client.put(f"/api/products/{product['id']}", json={**RICE, "name": "banana", "in_stock": False})
    assert names(client) == []


def test_the_filter_also_counts_for_saved_meals(client):
    save(client)
    banana, rice = (add(client, {**RICE, "name": name})["id"] for name in ("Banana", "Rice"))
    assert "Pancakes" in names(client, product_ids=[banana])
    assert "Pancakes" not in names(client, product_ids=[rice])
    assert "Pancakes" not in names(client, product_ids=[banana, 10**9])


def test_what_was_eaten_at_this_meal_comes_first(client):
    add(client, RICE)
    add(client, BEANS)

    def best():
        first = suggestions(client, kcal=525, meal="dinner")[0]
        return {item["name"] for item in first["items"]}, first["eaten_recently"]

    assert best() == ({"Rice"}, False)
    # Another meal of the day, or too long ago.
    eat(client, "lunch", "Rice", "Beans")
    eat(client, "dinner", "Rice", "Beans", days_ago=30)
    assert best() == ({"Rice"}, False)
    eat(client, "dinner", "Rice", "Beans", days_ago=2)
    assert best() == ({"Rice", "Beans"}, True)


def test_a_saved_meal_replaces_the_same_foods_in_other_amounts(client):
    add(client, RICE)
    assert names(client, kcal=525, meal="dinner") == [None]
    save(client, {"name": "My rice", "meal": "dinner", "foods": [{**POWDER, "name": "Rice", "kcal": 500}]})
    assert names(client, kcal=525, meal="dinner") == ["My rice"]


def test_a_saved_meal_is_suggested_in_an_amount_that_fits(client):
    save(client)
    [suggestion] = suggestions(client, kcal=730)
    assert suggestion["kcal"] == pytest.approx(730)
    assert [item["amount"] for item in suggestion["items"]] == ["4 pieces (480 g)", "60 g", ""]
    assert [item["protein_g"] for item in suggestion["items"]] == pytest.approx([6, 48, None])
    # What was saved stays the same.
    assert client.get("/api/meals").json()[0]["foods"] == PANCAKES["foods"]
