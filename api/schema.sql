-- One row per food. The CHECKs repeat the most important rules of ProductIn in
-- products.py, so that wrong data cannot get in some other way either.
CREATE TABLE product (
    id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text NOT NULL,
    barcode    text,
    in_stock   boolean NOT NULL DEFAULT true,

    -- per 100 g
    kcal       double precision NOT NULL CHECK (kcal >= 0),
    carbs_g    double precision NOT NULL CHECK (carbs_g >= 0),
    protein_g  double precision NOT NULL CHECK (protein_g >= 0),
    fat_g      double precision NOT NULL CHECK (fat_g >= 0),

    -- The portion grid: either whole packs and fractions of them ...
    pack_g     double precision CHECK (pack_g > 0),
    unit       text,
    fraction   double precision CHECK (fraction > 0),
    max_packs  double precision,
    open_g     double precision NOT NULL DEFAULT 0 CHECK (open_g >= 0),

    -- ... or an amount in steps of some grams.
    step_g     double precision CHECK (step_g > 0),
    min_g      double precision CHECK (min_g > 0),
    max_g      double precision,

    meals      text[] NOT NULL CHECK (cardinality(meals) > 0),

    CHECK (
        (num_nulls(pack_g, unit, fraction, max_packs) = 0
            AND num_nonnulls(step_g, min_g, max_g) = 0)
        OR
        (num_nonnulls(pack_g, unit, fraction, max_packs) = 0
            AND num_nulls(step_g, min_g, max_g) = 0)
    )
);
