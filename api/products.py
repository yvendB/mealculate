"""The pantry: list, add, change and delete products, or look one up by barcode."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date
from functools import lru_cache
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from psycopg import Connection
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

import database
import login_limit
import mail
from database import Database, Row
from sessions import CurrentAccount
from mealculate.categories import Category
from mealculate import (
    MassGrid,
    Meal,
    Nutrition,
    PackGrid,
    Product,
    barcode,
    openfoodfacts,
    plausibility_problems,
)

router = APIRouter(prefix="/api")

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class PackPortions(BaseModel):
    """Whole packs or pieces, or a half or quarter of one."""

    kind: Literal["pack"] = "pack"
    pack_g: float = Field(gt=0, le=5000)
    unit: Text
    fraction: Literal[1, 0.5, 0.25]
    max_packs: float = Field(gt=0, le=10)
    open_g: float = Field(default=0, ge=0)

    @model_validator(mode="after")
    def check(self) -> PackPortions:
        if self.max_packs < self.fraction:
            raise ValueError("The largest amount is less than the smallest one.")
        if self.open_g > self.pack_g:
            raise ValueError("The open pack cannot hold more than a full one.")
        return self


class MassPortions(BaseModel):
    """Any amount between two limits, in steps."""

    kind: Literal["mass"] = "mass"
    step_g: float = Field(gt=0, le=1000)
    min_g: float = Field(gt=0, le=5000)
    max_g: float = Field(gt=0, le=5000)
    # Only for tracking. The suggestions stay in grams.
    piece_g: float | None = Field(default=None, gt=0, le=5000)

    @model_validator(mode="after")
    def check(self) -> MassPortions:
        if self.max_g < self.min_g:
            raise ValueError("The largest amount is less than the smallest one.")
        # The solver tries every amount, so this keeps it fast.
        if (self.max_g - self.min_g) / self.step_g > 100:
            raise ValueError("That is over 100 different amounts. Use larger steps.")
        return self


class ProductIn(BaseModel):
    name: Text
    barcode: str | None = None
    in_stock: bool = True
    # per 100 g
    kcal: float = Field(ge=0, le=900)
    carbs_g: float = Field(ge=0, le=100)
    protein_g: float = Field(ge=0, le=100)
    fat_g: float = Field(ge=0, le=100)
    portions: Annotated[PackPortions | MassPortions, Field(discriminator="kind")]
    meals: set[Meal] = Field(min_length=1)
    # None lets the API guess.
    category: Category | None = None

    @field_validator("barcode")
    @classmethod
    def check_barcode(cls, value: str | None) -> str | None:
        return valid_barcode(value) if value else None

    @model_validator(mode="after")
    def check(self) -> ProductIn:
        if self.carbs_g + self.protein_g + self.fat_g > 100:
            raise ValueError("Carbs, protein and fat add up to more than 100 g.")
        return self


class ProductOut(ProductIn):
    id: int
    warnings: list[str]


class KnownNutrition(BaseModel):
    """Per 100 g. None if Open Food Facts does not have the value."""

    kcal: float | None = None
    carbs_g: float | None = None
    protein_g: float | None = None
    fat_g: float | None = None


class LookupOut(BaseModel):
    """What Open Food Facts knows. The portions are up to the user."""

    # None if the number is not a real one, for example from a shop's own scales.
    barcode: str | None
    name: str
    pack_g: float | None
    nutrition: KnownNutrition
    category: Category | None


def valid_barcode(text: str) -> str:
    if barcode.problems(text):
        raise ValueError("This barcode has a typo.")
    return barcode.normalise(text)


def to_row(product: ProductIn, db: Connection[Row]) -> Row:
    """One column per value, with NULL for the kind of portions not used."""
    row = {
        **dict.fromkeys(["pack_g", "unit", "fraction", "max_packs"]),
        **dict.fromkeys(["step_g", "min_g", "max_g", "piece_g"]),
        "open_g": 0,
        **product.model_dump(exclude={"portions", "meals"}),
        **product.portions.model_dump(exclude={"kind"}),
    }
    row["category"] = product.category or database.guess_category(
        db, product.name, product.barcode
    )
    row["meals"] = [meal.value for meal in Meal if meal in product.meals]
    return row


def to_out(row: Row) -> ProductOut:
    kind = "mass" if row["pack_g"] is None else "pack"
    return ProductOut(
        **row, portions={**row, "kind": kind}, warnings=plausibility_problems(nutrition(row))
    )


def nutrition(row: Row) -> Nutrition:
    return Nutrition(row["kcal"], row["carbs_g"], row["protein_g"], row["fat_g"])


def to_solver(row: Row) -> Product:
    if row["pack_g"] is None:
        grid = MassGrid(row["step_g"], row["min_g"], row["max_g"])
    else:
        grid = PackGrid(row["pack_g"], row["unit"], row["fraction"], row["max_packs"])
    return Product(
        id=str(row["id"]),
        name=row["name"],
        per_100g=nutrition(row),
        grid=grid,
        meals=frozenset(map(Meal, row["meals"])),
        open_g=row["open_g"],
        barcode=row["barcode"],
    )


@router.get("/products")
def list_products(account: CurrentAccount, db: Database) -> list[ProductOut]:
    return [to_out(row) for row in database.all_products(db, account["id"])]


@router.post("/products", status_code=201)
def add_product(product: ProductIn, account: CurrentAccount, db: Database) -> ProductOut:
    return to_out(database.insert_product(db, account["id"], to_row(product, db)))


@router.put("/products/{product_id}")
def change_product(
    product_id: int, product: ProductIn, account: CurrentAccount, db: Database
) -> ProductOut:
    row = database.update_product(db, account["id"], product_id, to_row(product, db))
    if row is None:
        raise HTTPException(404, "This product no longer exists.")
    return to_out(row)


@router.delete("/products/{product_id}", status_code=204)
def remove_product(product_id: int, account: CurrentAccount, db: Database) -> None:
    if not database.delete_product(db, account["id"], product_id):
        raise HTTPException(404, "This product no longer exists.")


@router.get("/barcodes/{code}")
def look_up_barcode(code: str, _: CurrentAccount) -> LookupOut:
    try:
        match = openfoodfacts.lookup(valid_barcode(code))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except openfoodfacts.LookupFailed as error:
        raise HTTPException(502, "Open Food Facts did not answer. Try again.") from error
    if match is None:
        raise HTTPException(404, "Open Food Facts does not know this barcode.")
    return to_lookup(code, match)


def to_lookup(code: str, match: openfoodfacts.Match) -> LookupOut:
    return LookupOut(
        barcode=barcode.normalise(code) if barcode.is_valid(code) else None,
        name=match.label if match.name else "",
        pack_g=match.pack_g,
        nutrition=KnownNutrition(**match.known),
        category=match.category,
    )


SearchText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100), Query()
]


@router.get("/foods")
def search_foods(q: SearchText, _: CurrentAccount, db: Database) -> list[LookupOut]:
    """Finds food sold in Germany by name or brand, also while someone is still typing."""
    all_words = database.search_words(q)
    words = [word for word in all_words if word not in openfoodfacts.SMALL_WORDS] or all_words
    if not words:
        return []
    rows = database.search_foods(db, words, 30) or database.search_similar_foods(db, words, 30)
    return without_repeats(
        openfoodfacts.Match(
            barcode=row["barcode"] or "",
            name=row["name"],
            brands=row["brand"] or "",
            quantity_raw=None,
            pack_g=row["pack_g"],
            nutrition=nutrition(row),
            missing=(),
            known={key: row[key] for key in ("kcal", "carbs_g", "protein_g", "fat_g")},
            category=row["category"],
        )
        for row in rows
    )


@router.get("/foods/worldwide")
def search_foods_worldwide(
    q: SearchText, _: CurrentAccount, language: mail.Language = "en"
) -> list[LookupOut]:
    """Asks Open Food Facts itself, which knows more foods. Not for searching while
    someone types."""
    try:
        return ask_worldwide(" ".join(q.lower().split()), language, date.today())
    except openfoodfacts.LookupFailed as error:
        raise HTTPException(502, "Open Food Facts did not answer. Try again.") from error


@lru_cache(maxsize=1000)
def ask_worldwide(q: str, language: str, _today: date) -> list[LookupOut]:
    """Remembers its answers for the day, so the same search only counts once for the
    limit. Errors are not remembered."""
    login_limit.searches.start_try(login_limit.EVERYONE)
    return without_repeats(openfoodfacts.search(q, limit=50, language=language))


def without_repeats(matches: Iterable[openfoodfacts.Match]) -> list[LookupOut]:
    """Fresh meat is often there many times, with the same values."""
    foods: dict[tuple[str, str], LookupOut] = {}
    for match in matches:
        if match.name:
            food = to_lookup(match.barcode, match)
            foods.setdefault((food.name.lower(), str(food.nutrition)), food)
    return list(foods.values())
