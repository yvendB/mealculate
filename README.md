# Mealculate

**The leftover-budget planner for the last meal of the day.**

It's 9 pm and you have 950 kcal left. What fits — from what is actually in your cupboard, without spending five minutes nudging gram counts around in a tracker?

## Running the app

Set what is left of the day by turning the ring or typing it in. The meals update
as you change it.

Or set a daily goal and let the app keep count. Then the ring recommends an amount for
the next meal: what is left today, shared between the meals still to come (25% breakfast,
35% lunch, 30% dinner, 10% snack). On the day of signing up a meal gets at most its
usual share, because nothing was tracked before. "Choose this meal" tracks the selected suggestion, and
other food can be added from the pantry, by name, by barcode or as plain calories, in grams or
pieces and several foods at once. The ring can
still be turned to another amount, which the macros follow, and "Max" plans everything left of the day. The filter above the suggestions asks for up to three
foods that every meal has to contain, until the next meal is tracked. Several foods can be saved as a meal
of their own while they are added. A saved meal is suggested when it fits, if needed a bit larger or smaller, for the meal of the day it was saved for
or lately eaten at, unless one of its foods has run out. And whatever was eaten at the same meal in the last four weeks
moves up in the suggestions ([`solver/mealculate/habits.py`](solver/mealculate/habits.py)). The API stores the goal and the entries, and the page
works out the rest ([`web/src/budget.ts`](web/src/budget.ts)). Every food eaten is one
row with its day and meal, and a copy of the values, so changing a product later does
not change what was eaten.

The goal can be calculated from weight and height with the Mifflin-St Jeor formula
([`web/src/calories.ts`](web/src/calories.ts)). What was typed in is saved with the
account, so the next time only the changes have to be typed in.
The macros can follow a split of the calories, and start with 50/25/25.

Sport is tracked by its kind, intensity and minutes, and what it burned is added to
the goal of the day. Calories, carbs, protein and fat all grow by the same factor. The
calories are (MET - 1) × weight × hours, with the MET values of the
[2024 Adult Compendium of Physical Activities](https://pacompendium.com)
([`web/src/sports.ts`](web/src/sports.ts)). One MET is what the body burns at rest, and that
is already part of the goal. For the same reason the calculator only asks how active the
days are without sport.

The page is in English, German, French or Spanish. All texts are in
[`web/src/texts/`](web/src/texts), one file per language, and the English file is the
type of the others, so a missing translation does not compile. To add a language,
translate that file and list it in [`web/src/language.ts`](web/src/language.ts). The API
always answers in English, and the page translates its messages. Product names stay
the way they were typed in.

The settings have the account, the goal, the language, the colours and the units: metric, or ounces, pounds and
feet. Everything is stored in metric units, and only the page converts
([`web/src/units.ts`](web/src/units.ts)).

```
web/     React + TypeScript page
  |  JSON over HTTP
api/     FastAPI, checks the input ---- SQL ---- PostgreSQL, pantry and diary
  |  solve(pantry, budget, meal)
solver/  plain Python, no dependencies, decides what fits
```

You need Python 3.11+, Node 24 (or 22.22.2+) and Docker Desktop, which runs the
database. In VS Code: `Ctrl+Shift+P` → **Tasks: Run
Task** → **Mealculate: set up the app** once, then **Mealculate: start the app**.

Or in two terminals:

```bash
docker compose up --detach --wait
cd api
python -m pip install -r requirements-dev.txt
python -m uvicorn main:app --reload
```

```bash
cd web
npm ci
npm run dev
```

Then open <http://localhost:5173>. The interactive API docs are at
<http://127.0.0.1:8000/docs>. To try it on a phone in the same Wi-Fi, open the
"Network" address that `npm run dev` prints.

Barcodes are read by the camera with [zxing-wasm](https://github.com/Sec-ant/zxing-wasm),
because Safari has no barcode reader that is on by default. The picture stays on the
device, only the number is sent. Browsers allow the camera only over HTTPS and on
localhost, so over the Wi-Fi address the number has to be typed in.

Food can also be searched by name or brand. Open Food Facts allows 10 searches a minute,
and all users share that limit because the API asks for them. So the foods sold in
Germany with all values, about 236,000, are in our own PostgreSQL. There the search is fast
enough for every key and forgives typos, with the extension `pg_trgm`. Once a week
[`api/build_foods.py`](api/build_foods.py) picks them from the export of Open Food Facts on GitHub
Actions, and [`api/load_foods.py`](api/load_foods.py) loads the finished list. To have
them on your computer too, run `python load_foods.py` in `api/` once. "Search in all
countries" asks Open Food Facts itself, and the API remembers those answers for the day.
The pantry is sorted into ten categories, which
[`solver/mealculate/categories.py`](solver/mealculate/categories.py) makes from the thousands in Open Food Facts.
For food without a barcode, the API takes the category that most foods with the same name have.

Create an account on the first visit. Every account has its own pantry, which
starts empty. The first visit asks for the language, the goal and what is at home. The
suggestions there ([`web/src/staples.ts`](web/src/staples.ts)) are only food whose values
hardly depend on the brand. Everything else is scanned or typed in. The solver's own terminal commands use the example data in
[`solver/data/pantry.json`](solver/data/pantry.json) instead. `docker compose down` stops the database and keeps the
pantry, `docker compose down --volumes` deletes it. To use another PostgreSQL,
set `DATABASE_URL`.

Passwords are stored as Argon2 hashes, sessions as a random token in a cookie
that scripts cannot read. After 10 wrong passwords an email has to wait 15 minutes.
With `SMTP_HOST`, `SMTP_USER` and `SMTP_PASSWORD` set, the app sends emails
([`api/mail.py`](api/mail.py)): a new account needs a six-digit code from its inbox,
and so does replacing a forgotten password. It is a code and not a link, because a link
would open the browser instead of the app on the home screen. How many emails and new
accounts there can be a day, from one IP address and in total, is in
[`api/login_limit.py`](api/login_limit.py).
With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set, people can also sign in with
Google ([`api/google_sign_in.py`](api/google_sign_in.py)). If there already is an account
with the same email, its password is needed once to connect the two. `APP_URL` is the
address of the page, `http://localhost:5173` unless it is set.
The legal notice and the privacy policy ([`api/legal.py`](api/legal.py)) are pages of their
own at `/imprint` and `/privacy`. They only exist when `OPERATOR_NAME` and `OPERATOR_ADDRESS`
are set. Then the app also asks for consent before it stores data about body, food and
sport, and withdrawing it in the settings deletes that data.
To change the tables, add a new file to `api/migrations/`; the API runs it once at
the next start.

A server that everyone can reach needs these settings: `COOKIE_SECURE=1` sends the
cookie only over HTTPS. Behind a proxy, `FORWARDED_ALLOW_IPS` says which proxy may tell
the app the IP address of a visitor, or the limits count everyone as one. With `INVITE_CODE=...` only people who know the code can
create an account. [`deploy/`](deploy/README.md) sets up such a server on AWS.

To run the whole app the way a server does, in one Docker image and without
Python or Node: `docker compose --profile app up --build`, then open
<http://localhost:8080>.

Tests: `python -m pytest` in `solver/` and in `api/`, `npm test` in `web/`.
The API tests need the database running. They never change your pantry.
GitHub Actions runs all three on every push, and builds and starts the image.

---

## 1. The Problem

Calorie trackers (Yazio, MyFitnessPal, …) tell you *how much* you are still allowed to eat. None of them tell you *what*. In practice the evening goes like this:

- X kcal and Y g of protein are still open.
- You mentally walk through your cupboard, type in 80 g of rice, correct it to 120 g, add corn, recalculate, drop the chicken again.
- It takes far too long — and you routinely forget food you actually have.
- Worst of all, the result is unusable in real life: nobody opens a tin for 37 grams of sweetcorn.

## 2. The Idea in One Sentence

You enter your remaining budget (or it arrives automatically), and the app proposes combinations from **your own** food that hit that budget — in **amounts you can actually measure**: whole tins, half packs, one chicken breast.

## 3. Core Features

### 3.1 Capturing the Remaining Budget

- **Manual** (the baseline, must always work): remaining kcal, plus optionally the remaining macros (carbs / protein / fat).
- **Tracked in the app:** daily goal minus what was eaten today.
- **Automatic** (later): sync with the tracker the user already runs. Plenty of people deliberately do *not* want their apps connected, so the manual path stays fully equivalent and must never become second class.

### 3.2 My Pantry

The user registers the food they eat regularly once — e.g. chicken breast, rice, sweetcorn, kidney beans, peas & carrots, peanuts.

Per entry:

| Field | Example | Purpose |
|---|---|---|
| Product (from DB) | "Bonduelle sweetcorn, tinned" | exact nutrition values |
| Pack size | tin, 285 g / 150 g drained | basis for whole units |
| **Portion grid** | 1 tin · ½ tin | permitted step size in a suggestion |
| Partial pack allowed? | corn: no · peanuts: yes | prevents "37 g of sweetcorn" |
| Suitable for | dinner, lunch | filters out breakfast nonsense |
| Already open in the fridge? | yes, ½ tin | bonus for using it up |

The **portion grid** is the one idea that separates this app from a plain calculator.

### 3.3 The Suggestion Algorithm (the core)

**Input:** remaining budget (kcal + macros with tolerances), the pantry with its portion grids, the meal type, user preferences.
**Output:** several combinations, ranked by how well they fit.

The search space is deliberately **discrete**: every product may only contribute amounts from its own grid (corn: 0 / ½ / 1 / 1½ tins — rice: 0 / 50 / 60 / … / 150 g). That makes the result practical by construction, instead of rounding it into shape afterwards.

Each combination is ranked by a weighted score, roughly:

```
score =  w_kcal  · deviation(kcal)          // asymmetric: over ≠ under
       + w_macro · deviation(P, C, F)
       + w_pack  · partial_pack_penalty     // odd leftovers are expensive, whole packs are free
       - w_open  · use_up_bonus             // clearing an already-open pack pays off
       - w_habit · eaten_recently           // people like to eat the same breakfast again
       + w_n     · component_count          // three ingredients beat six
```

In practice: pre-filter by meal and category, then depth-first search with branch and bound over at most three to five components. The search takes milliseconds with the current pantry; 20–40 products still need measuring.

> **Architecture note:** the solver belongs in a standalone, platform-independent module covered by unit tests, independent of the UI framework. It is the app's one genuine differentiator, and the part that is easiest to test — and to show in a portfolio.

### 3.4 Getting Products In, and Keeping Them Clean

Three ways in, in ascending order of how much work they cost the user:

1. **Barcode scan.** The least work possible, and how people already add products in trackers they know. The barcode is not merely a convenience: it is the *primary key* of [Open Food Facts](https://world.openfoodfacts.org), so scanning and the cold-start fix are the same mechanism rather than two features.
2. **Search by name or brand.** For the packet that is already open, or whose barcode the database does not carry. Typing "Rinderhack Purland" has to find the Kaufland own brand.
3. **By hand.** The fallback — and needed more often than one would hope (see below). It must never feel like a punishment.

**Barcodes get validated before they are trusted.** Every retail barcode is a GTIN carrying a mod-10 check digit, so a mistyped one is detectable with no network call at all. Worth doing: a wrong barcode does not fail, it silently points at a different food.

Users may add their own products — as in Yazio — because otherwise the one store brand you actually buy is always missing. Two stages keep the database from rotting:

**Automatic plausibility check on entry:**

- Calculated calories: `kcal ≈ 4·carbs + 4·protein + 9·fat`. If the entered kcal value deviates by more than roughly 20 %, warn.
- Hard bounds: macros sum to ≤ 100 g per 100 g; no single value above that; ≤ ~900 kcal per 100 g, which would be pure fat.
- Order-of-magnitude check against the category: 500 g of rice is ~600 kcal, not 6,000 — this catches decimal-place typos reliably.

**Community review** for entries that look suspicious or are used frequently.

> **Cold start — measured.** An empty product database makes the app unusable, and [Open Food Facts](https://world.openfoodfacts.org) is the base layer: open, barcode-indexed, ~2.8 M products across 150+ countries, ODbL. Coverage, counting only what the solver needs — kcal, carbohydrates, protein and fat:
>
> | Slice | Size | Has all four |
> |---|---|---|
> | German products, most scanned | 100 | 97 % |
> | German products, newest entries | 100 | 97 % |
> | German products, least scanned | 100 | 95 % |
> | Landjunker (Lidl, fresh meat) | 87 — full census | 77 % |
> | **Purland (Kaufland, fresh meat)** | **157 — full census** | **53 %** |
>
> So the database is in good shape for packaged goods and has a **specific hole in fresh meat and produce**. A scan of "Rinder-Hackfleisch Purland, 500 g" returns a real product with not one nutrition value attached. So **"scanned, but incomplete" has to be a designed-for path rather than an error state** — rare for a tin of sweetcorn, routine for mince — and it has to lead straight into filling the gaps by hand. Which feeds the community database, closing the same loop as 3.7.
>
> *Method, because an earlier version of this table was wrong:* first-page samples are not random samples — Open Food Facts orders by popularity by default, which flattered the big brands and misrepresented the small ones. The figures above come from comparing several different sort orders, and from enumerating the two small brands completely. Separately, only 58 % of German products carry Open Food Facts' own `nutrition-facts-completed` flag, but that demands the full table including salt, sugars and saturated fat. We need four numbers, so that stricter measure is not our constraint.

> **Why this database and not another one.** The question is worth asking once, properly:
>
> - **USDA FoodData Central** — free, open, ~450 k branded foods. Tested with three European barcodes (Nutella EAN-13, Purland mince, K-Classic sweetcorn): **zero hits for all three.** It is a US database keyed on UPC. Not usable here.
> - **FatSecret, Nutritionix, Edamam, Spike** — 3 M+ products and good coverage, but commercial APIs. You may query them; you may not hold the data. For a product whose roadmap ends in a paid app, that means a per-request cost, a hard dependency, and a supplier who can change the terms.
> - **Open Food Facts** — the only one in its class you can actually keep a copy of.
>
> It is not a compromise for lack of a better option; it is the only open barcode-to-nutrition database at this scale. The fresh-produce gap gets closed by users, which is the community mechanism the concept already calls for.

> **The portion grid can never come from a database.** Open Food Facts knows the net weight. It does not know the drained weight of a tin, how many pieces are in a pack, or whether you would use half of one. That knowledge is the user's, and it is precisely what makes this more than a lookup table.

> **Licence, still open:** ODbL requires attribution and imposes conditions on derived databases. That has to be settled *before* commercial use, not after.

### 3.5 Meal Context

Split into **breakfast / lunch / dinner / snack**. This matters to the solver because different food makes sense per meal — suggestion sets for different meals should overlap as little as possible.

### 3.6 Suggestions From History

From the usage data of recent weeks the app learns which products fit which budget situations — and reminds the user of food they keep forgetting despite having it in the cupboard. That is exactly the mistake people make when doing this in their head.

### 3.7 Community

- Users can publish their own **dishes** (finished combinations), which can then be offered to others as ready-made suggestions.
- **Community points** on the profile as an incentive to contribute data.

## 4. User-Facing Settings

- **Target accuracy:** how precisely does the budget have to be hit?
- **May I go over?** Overshoot allowed yes/no, and if yes, by how much.
- **Partial-pack rules** per product or category: tins only whole or half, nuts to the gram.
- **Maximum number of components** per suggestion.

These settings are the weights of the score function, translated into plain language.

## 5. Business Model

- The app is **free** by default, funded by ads.
- A **Pro subscription** removes the ads. Price range in line with Yazio — deliberately cheap; this is not a premium product.

## 6. Platforms & Roadmap

**A web app first, used on an iPhone. Native apps only if it proves useful.**

| Phase | Content | Goal |
|---|---|---|
| **0** | [Solver prototype](solver/) — plain script, real pantry data | **Done.** The portion grid costs almost nothing in accuracy |
| **1** | Web app, manual entry, own pantry, solver. **Works:** suggestions, pantry, accounts and a small tracker, online at <https://mealculate.duckdns.org> | Usable daily by myself |
| **2** | Product database + barcode scan + search, Health integration | Usable by strangers |
| **3** | Accounts, community dishes, points | Network effect |
| **4** | Ads + Pro subscription | Monetisation |
| **5** | Native iOS and Android apps | Reach |

Phases 0 and 1 are the only ones strictly needed to find out whether the idea holds up.

### Phase 0 result

The [solver prototype](solver/) answers the question phase 0 was for. Restricted
to whole tins, whole pieces and sensible gram steps, it hits the calorie target
within a median of 3 kcal across 300 random evening budgets, leaves nothing
standing open in the fridge, and runs in about 5 ms with no dependencies and no
server. The search is exhaustive rather than heuristic, and is pinned to a
brute-force enumeration by a test.

Two things phase 0 changed: the default plate is three components rather than
four (same accuracy, seven times faster), and the scoring weights are now known
to be plausible but uncalibrated — `use_up_bonus` is the first one phase 1
should tune against real use. Details and caveats in [solver/README.md](solver/README.md).

## 7. Technical Notes

**On tracker integration:** a direct Yazio integration is unrealistic — there is no public API, and it would require a partnership. The practical route is the platform's own health store: **Apple Health (HealthKit)**, and **Health Connect** on Android. Trackers write their nutrition data there; Mealculate reads today's consumed kcal and macros and derives the remainder itself. This works without any cooperation from Yazio, and with every other tracker at the same time.
*To verify:* whether Yazio actually writes nutrition data to Apple Health in the version in use, and at what granularity.

**Stack:** React and TypeScript for the page, FastAPI in front of the Python solver. This replaces the earlier plan of a cross-platform native app with the solver on the device. The trade-off is deliberate: the solver stays in one tested implementation instead of being ported, but suggestions now need a connection to the server. A web app also cannot read Apple Health or Health Connect, so the automatic path above needs a native app. Pantry and accounts are in PostgreSQL, with plain SQL instead of an ORM. Everything runs as one Docker image on a small [AWS server](deploy/README.md).

## 8. Scope

Mealculate is about the last decision of the day: what still fits. It has a small tracker, because without one everybody would have to copy the remaining calories from another app every day, and Mealculate would depend on that app for good. The tracker only does what the suggestions need: a daily goal, what was eaten and burned today, and what is left. Photo recognition, recipes and statistics are out of scope. A saved meal is no recipe, only a shortcut for foods that are eaten together. That is where the big trackers are strong, and competing with them is not the point.

## 9. Open Questions

- Open Food Facts licensing (ODbL) under commercial use.
- Does Yazio reliably write to Apple Health? What about the other major trackers?
- How much of the gap in fresh-produce coverage can community contributions realistically close, and how fast?
- Trademark clearance for "Mealculate" (DPMA, EUIPO, USPTO) — a web search found no collisions, but that is not a legal clearance.
- Community features need moderation. At what point is that worth the effort?

## 10. Licence

Copyright (c) 2026 Yven de Buhr. All rights reserved. See [LICENSE](LICENSE).

This repository is public so the work can be read and evaluated. It is not
open source: no permission is granted to reuse the code or the concept
material in another project.

---

*Idea dump of 2026-08-29, structured. Changes and additions belong directly in this file.*
