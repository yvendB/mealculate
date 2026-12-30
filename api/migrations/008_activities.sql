-- What was last typed into the calculator for the goal, so that it does not have to
-- be typed in again. It is part of the account, so it is deleted together with it.
-- NULL means not given. The weight is also needed for the calories of an activity.
ALTER TABLE account
    ADD COLUMN body_weight_kg   double precision CHECK (body_weight_kg > 0),
    ADD COLUMN body_height_cm   double precision CHECK (body_height_cm > 0),
    ADD COLUMN body_age         double precision CHECK (body_age > 0),
    ADD COLUMN body_sex         text CHECK (body_sex IN ('female', 'male')),
    ADD COLUMN body_activity    text,
    ADD COLUMN body_direction   text CHECK (body_direction IN ('lose', 'keep', 'gain')),
    ADD COLUMN body_kg_per_week double precision CHECK (body_kg_per_week >= 0);

-- One row for every time someone did sport. The calories are a copy, like those of
-- an entry: a new weight does not change what was burned before.
CREATE TABLE activity (
    id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id integer NOT NULL REFERENCES account ON DELETE CASCADE,
    day        date NOT NULL,
    -- A key from web/src/sports.ts, for example "running".
    kind       text NOT NULL,
    minutes    double precision NOT NULL CHECK (minutes > 0),
    kcal       double precision NOT NULL CHECK (kcal >= 0)
);
CREATE INDEX ON activity (account_id, day);
