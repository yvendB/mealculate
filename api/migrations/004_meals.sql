-- Every food is a row of its own now, and says which meal it belonged to. What a
-- meal consists of is all rows with the same day and meal.
ALTER TABLE entry
    ADD COLUMN meal   text CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
    -- For example "1/2 tin (128 g)". Empty if only the calories are known.
    ADD COLUMN amount text NOT NULL DEFAULT '';

-- For older rows nobody knows the meal.
UPDATE entry SET meal = 'snack';
ALTER TABLE entry ALTER COLUMN meal SET NOT NULL;
