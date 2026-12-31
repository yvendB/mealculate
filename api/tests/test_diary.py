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

EMPTY_DAY = {
    "goal": None,
    "next_goal": None,
    "body": None,
    "entries": [],
    "activities": [],
    "recent_activities": [],
}
BODY = {
    "weight_kg": 80,
    "height_cm": 180,
    "age": 30,
    "sex": None,
    "activity": "sitting",
    "direction": "lose",
    "kg_per_week": 0.5,
}
RUN = {"day": "2026-12-29", "kind": "running", "intensity": "moderate", "minutes": 30, "kcal": 332}


def add_meal(client, meal):
    response = client.post("/api/entries", json=meal)
    assert response.status_code == 201
    return response.json()


def test_a_new_account_has_no_goal(client):
    assert client.get("/api/days/2026-12-29").json() == EMPTY_DAY


def test_the_goal_can_be_set_and_changed(client):
    assert client.put("/api/goal", json={**GOAL, "carbs_g": 250}).status_code == 200
    assert client.put("/api/goal", json=GOAL).status_code == 200

    assert client.get("/api/days/2026-12-29").json()["goal"] == GOAL


def test_a_goal_can_start_on_a_later_day(client):
    def goals(day):
        answer = client.get(f"/api/days/{day}").json()
        return [goal and goal["kcal"] for goal in (answer["goal"], answer["next_goal"])]

    client.put("/api/goal", json=GOAL)
    client.put("/api/goal/from/2026-12-30", json={**GOAL, "kcal": 2300})
    assert goals("2026-12-29") == [2200, 2300]
    assert goals("2026-12-30") == [2300, None]

    # Changing one's mind on the same day.
    client.put("/api/goal/from/2026-12-30", json={**GOAL, "kcal": 2400})
    assert goals("2026-12-29") == [2200, 2400]
    # The next day, so 2400 is the goal that is kept until then.
    client.put("/api/goal/from/2026-12-31", json={**GOAL, "kcal": 2500})
    assert goals("2026-12-30") == [2400, 2500]
    # A new goal right away replaces both.
    client.put("/api/goal", json=GOAL)
    assert goals("2026-12-31") == [2200, None]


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

    assert stranger.get("/api/days/2026-12-29").json() == EMPTY_DAY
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


def test_the_body_is_remembered_and_replaced(client, stranger):
    # Enough to know what an activity burns.
    assert client.put("/api/body", json={"weight_kg": 82}).status_code == 200
    assert client.put("/api/body", json=BODY).status_code == 200

    assert client.get("/api/days/2026-12-29").json()["body"] == BODY
    assert stranger.get("/api/days/2026-12-29").json()["body"] is None


@pytest.mark.parametrize("change", [{"weight_kg": None}, {"weight_kg": 8}, {"activity": "gym"}])
def test_bad_bodies_are_rejected(client, change):
    assert client.put("/api/body", json={**BODY, **change}).status_code == 422


def test_activities_from_before_the_intensity_are_kept(client, db):
    # The table as migration 008 left it.
    db.execute("ALTER TABLE activity DROP COLUMN intensity")
    db.execute("DELETE FROM migration WHERE name = '009_intensity.sql'")
    db.execute(
        "INSERT INTO activity (account_id, day, kind, minutes, kcal)"
        " SELECT id, '2026-12-29', kind, 30, 200 FROM account,"
        " unnest(ARRAY['jogging', 'vigorous', 'yoga']) AS kind"
    )

    database.migrate(db)

    activities = client.get("/api/days/2026-12-29").json()["activities"]
    assert [(one["kind"], one["intensity"]) for one in activities] == [
        ("running", "light"),
        ("other", "vigorous"),
        ("yoga", "moderate"),
    ]


def test_an_activity_belongs_to_its_day_and_account(client, stranger):
    response = client.post("/api/activities", json=RUN)
    assert response.status_code == 201
    run = response.json()
    assert run == {**RUN, "id": run["id"]}
    path = f"/api/activities/{run['id']}"

    assert client.get("/api/days/2026-12-29").json()["activities"] == [run]
    assert client.get("/api/days/2026-12-30").json()["activities"] == []
    assert stranger.get("/api/days/2026-12-29").json()["activities"] == []
    assert stranger.delete(path).status_code == 404

    assert client.delete(path).status_code == 204
    assert client.delete(path).status_code == 404
    assert client.get("/api/days/2026-12-29").json()["activities"] == []


def test_the_last_three_sports_are_recent(client, stranger):
    def add(kind, day, minutes=30):
        body = {**RUN, "kind": kind, "day": f"2026-12-{day}", "minutes": minutes}
        assert client.post("/api/activities", json=body).status_code == 201

    def recent(browser, day):
        activities = browser.get(f"/api/days/2026-12-{day}").json()["recent_activities"]
        return [(one["kind"], one["minutes"]) for one in activities]

    add("yoga", 20)
    add("running", 21, 60)
    add("tennis", 22)
    add("running", 24, 45)
    add("strength", 24)
    assert recent(client, 29) == [("strength", 30), ("running", 45), ("tennis", 30)]
    assert recent(client, 23) == [("tennis", 30), ("running", 60), ("yoga", 30)]
    assert recent(stranger, 29) == []


def test_an_activity_can_be_changed(client, stranger):
    first, second = (client.post("/api/activities", json=RUN).json() for _ in range(2))
    path = f"/api/activities/{first['id']}"
    longer = {**RUN, "intensity": "vigorous", "minutes": 45, "kcal": 600}

    assert stranger.put(path, json=longer).status_code == 404
    assert client.put(path, json={**longer, "minutes": 0}).status_code == 422
    assert client.get("/api/days/2026-12-29").json()["activities"] == [first, second]

    response = client.put(path, json=longer)
    assert response.json() == {**longer, "id": first["id"]}
    # It stays in its place.
    assert client.get("/api/days/2026-12-29").json()["activities"] == [response.json(), second]

    client.delete(path)
    assert client.put(path, json=longer).status_code == 404


@pytest.mark.parametrize("change", [{"minutes": 0}, {"minutes": 1441}, {"kcal": -1}, {"kind": ""}, {"intensity": "easy"}])
def test_bad_activities_are_rejected(client, change):
    assert client.post("/api/activities", json={**RUN, **change}).status_code == 422
