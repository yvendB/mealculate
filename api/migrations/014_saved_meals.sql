-- Foods that are often eaten together, saved under a name. They are only ever read and
-- replaced as a whole, so they are one JSON list and not rows of their own. Like in
-- entry, they are copies and not links to products.
CREATE TABLE saved_meal (
    id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id integer NOT NULL REFERENCES account ON DELETE CASCADE,
    name       text NOT NULL,
    -- What it was saved for. It is suggested for other meals once it was eaten there.
    meal       text NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
    foods      jsonb NOT NULL
);
-- Saving a meal under the same name again replaces it.
CREATE UNIQUE INDEX ON saved_meal (account_id, lower(name));
