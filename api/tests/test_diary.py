from __future__ import annotations

import pytest

GOAL = {"kcal": 2200, "carbs_g": None, "protein_g": 150, "fat_g": 70}
LUNCH = {
    "day": "2026-12-29",
    "name": "150 g Rice",
    "kcal": 525,
    "carbs_g": 117,
    "protein_g": 10.5,
    "fat_g": 1.5,
}
# Only the calories are known.
CAKE = {"day": "2026-12-29", "name": "Cake", "kcal": 400}


def add_entry(client, entry):
    response = client.post("/api/entries", json=entry)
    assert response.status_code == 201
    return response.json()


def test_a_new_account_has_no_goal(client):
    assert client.get("/api/days/2026-12-29").json() == {"goal": None, "entries": []}


def test_the_goal_can_be_set_and_changed(client):
    assert client.put("/api/goal", json={**GOAL, "carbs_g": 250}).status_code == 200
    assert client.put("/api/goal", json=GOAL).status_code == 200

    assert client.get("/api/days/2026-12-29").json()["goal"] == GOAL


def test_a_day_has_only_its_own_entries(client):
    lunch = add_entry(client, LUNCH)
    cake = add_entry(client, CAKE)
    add_entry(client, {**CAKE, "day": "2026-12-30"})

    assert client.get("/api/days/2026-12-29").json()["entries"] == [lunch, cake]
    assert lunch == {**LUNCH, "id": lunch["id"]}
    # Unknown is not the same as 0 g.
    assert cake["protein_g"] is None


def test_an_entry_can_be_removed_once(client):
    path = f"/api/entries/{add_entry(client, LUNCH)['id']}"

    assert client.delete(path).status_code == 204
    assert client.delete(path).status_code == 404
    assert client.get("/api/days/2026-12-29").json()["entries"] == []


def test_accounts_cannot_reach_each_others_diary(client, stranger):
    client.put("/api/goal", json=GOAL)
    lunch = add_entry(client, LUNCH)

    assert stranger.get("/api/days/2026-12-29").json() == {"goal": None, "entries": []}
    assert stranger.delete(f"/api/entries/{lunch['id']}").status_code == 404
    assert client.get("/api/days/2026-12-29").json()["entries"] == [lunch]


@pytest.mark.parametrize("change", [{"kcal": 0}, {"kcal": 5001}, {"protein_g": -1}])
def test_bad_goals_are_rejected(client, change):
    assert client.put("/api/goal", json={**GOAL, **change}).status_code == 422


@pytest.mark.parametrize("change", [{"kcal": -1}, {"name": " "}, {"day": "today"}])
def test_bad_entries_are_rejected(client, change):
    assert client.post("/api/entries", json={**LUNCH, **change}).status_code == 422
