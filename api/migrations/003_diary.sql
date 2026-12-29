-- The daily goal. There is exactly one per account, so it is part of the account.
-- No goal_kcal means that no goal is set yet. A macro without a goal is NULL.
ALTER TABLE account
    ADD COLUMN goal_kcal      double precision CHECK (goal_kcal > 0),
    ADD COLUMN goal_carbs_g   double precision CHECK (goal_carbs_g >= 0),
    ADD COLUMN goal_protein_g double precision CHECK (goal_protein_g >= 0),
    ADD COLUMN goal_fat_g     double precision CHECK (goal_fat_g >= 0);

-- One row for everything eaten. The values are a copy and not a link to a
-- product, so changing or deleting a product never changes what was eaten.
CREATE TABLE entry (
    id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id integer NOT NULL REFERENCES account ON DELETE CASCADE,
    day        date NOT NULL,
    name       text NOT NULL,
    kcal       double precision NOT NULL CHECK (kcal >= 0),
    -- NULL if only the calories are known.
    carbs_g    double precision CHECK (carbs_g >= 0),
    protein_g  double precision CHECK (protein_g >= 0),
    fat_g      double precision CHECK (fat_g >= 0)
);
CREATE INDEX ON entry (account_id, day);
