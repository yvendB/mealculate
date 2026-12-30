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

-- A goal that is already decided but only starts on a later day. From that day on it
-- counts instead of the other one. All NULL if there is none.
ALTER TABLE account
    ADD COLUMN next_goal_day       date,
    ADD COLUMN next_goal_kcal      double precision CHECK (next_goal_kcal > 0),
    ADD COLUMN next_goal_carbs_g   double precision CHECK (next_goal_carbs_g >= 0),
    ADD COLUMN next_goal_protein_g double precision CHECK (next_goal_protein_g >= 0),
    ADD COLUMN next_goal_fat_g     double precision CHECK (next_goal_fat_g >= 0),
    ADD CHECK ((next_goal_day IS NULL) = (next_goal_kcal IS NULL));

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
