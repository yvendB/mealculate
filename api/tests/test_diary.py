from __future__ import annotations

import pytest

import database

GOAL = {"kcal": 2200, "carbs_g": None, "protein_g": 150, "fat_g": 70}
RICE = {
    "name": "Rice",
    "amount": "150 g",
    "kcal": 525,
    "carbs_g": 117,
    "protein_g": 10.5,
    "fat_g": 1.5,
}
BEANS = {**RICE, "name": "Beans", "amount": "1 tin (200 g)", "kcal": 200}
LUNCH = {"day": "2026-12-29", "meal": "lunch", "foods": [RICE, BEANS]}
# Only the calories are known.
CAKE = {"day": "2026-12-29", "meal": "snack", "foods": [{"name": "Cake", "kcal": 400}]}


def add_meal(client, meal):
    response = client.post("/api/entries", json=meal)
    assert response.status_code == 201
    return response.json()


def test_a_new_account_has_no_goal(client):
    assert client.get("/api/days/2026-12-29").json() == {"goal": None, "entries": []}


def test_the_goal_can_be_set_and_changed(client):
    assert client.put("/api/goal", json={**GOAL, "carbs_g": 250}).status_code == 200
    assert client.put("/api/goal", json=GOAL).status_code == 200

    assert client.get("/api/days/2026-12-29").json()["goal"] == GOAL


def test_a_day_has_only_its_own_entries(client):
    rice, beans = add_meal(client, LUNCH)
    [cake] = add_meal(client, CAKE)
    add_meal(client, {**CAKE, "day": "2026-12-30"})

    assert client.get("/api/days/2026-12-29").json()["entries"] == [rice, beans, cake]
    assert rice == {**RICE, "id": rice["id"], "day": "2026-12-29", "meal": "lunch"}
    # Unknown is not the same as 0 g.
    assert cake["protein_g"] is None


def test_entries_from_before_meals_are_kept(client, db):
    # The tables as migration 003 left them, with one entry.
    db.execute("ALTER TABLE entry DROP COLUMN meal, DROP COLUMN amount")
    db.execute("DELETE FROM migration WHERE name = '004_meals.sql'")
    db.execute(
        "INSERT INTO entry (account_id, day, name, kcal)"
        " SELECT id, '2026-12-29', '150 g Rice + 1 tin Beans', 725 FROM account"
    )

    database.migrate(db)

    [entry] = client.get("/api/days/2026-12-29").json()["entries"]
    assert (entry["name"], entry["meal"]) == ("150 g Rice + 1 tin Beans", "snack")


def test_an_entry_can_be_removed_once(client):
    rice, beans = add_meal(client, LUNCH)
    path = f"/api/entries/{rice['id']}"

    assert client.delete(path).status_code == 204
    assert client.delete(path).status_code == 404
    assert client.get("/api/days/2026-12-29").json()["entries"] == [beans]


def test_a_whole_meal_can_be_removed(client, stranger):
    add_meal(client, LUNCH)
    snack = add_meal(client, CAKE)
    tomorrow = add_meal(client, {**LUNCH, "day": "2026-12-30"})
    others = add_meal(stranger, LUNCH)

    assert client.delete("/api/days/2026-12-29/lunch").status_code == 204

    # Only this meal, on this day, of this account.
    assert client.get("/api/days/2026-12-29").json()["entries"] == snack
    assert client.get("/api/days/2026-12-30").json()["entries"] == tomorrow
    assert stranger.get("/api/days/2026-12-29").json()["entries"] == others


def test_accounts_cannot_reach_each_others_diary(client, stranger):
    client.put("/api/goal", json=GOAL)
    lunch = add_meal(client, LUNCH)

    assert stranger.get("/api/days/2026-12-29").json() == {"goal": None, "entries": []}
    assert stranger.delete(f"/api/entries/{lunch[0]['id']}").status_code == 404
    assert client.get("/api/days/2026-12-29").json()["entries"] == lunch


@pytest.mark.parametrize("change", [{"kcal": 0}, {"kcal": 5001}, {"protein_g": -1}])
def test_bad_goals_are_rejected(client, change):
    assert client.put("/api/goal", json={**GOAL, **change}).status_code == 422


@pytest.mark.parametrize(
    "change",
    [
        {"day": "today"},
        {"meal": "brunch"},
        {"foods": []},
        # One bad food is enough, and the good one is not saved either.
        {"foods": [RICE, {**RICE, "kcal": -1}]},
        {"foods": [{**RICE, "name": " "}]},
    ],
)
def test_bad_meals_are_rejected(client, change):
    assert client.post("/api/entries", json={**LUNCH, **change}).status_code == 422
    assert client.get("/api/days/2026-12-29").json()["entries"] == []
