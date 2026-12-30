-- The foods for the search. load_foods.py fills this table, and replaces it with a
-- newer list every week. So nothing else may refer to it.
CREATE TABLE food (
    barcode     text NOT NULL,
    name        text NOT NULL,
    brand       text,
    pack_g      double precision,
    -- per 100 g
    kcal        double precision NOT NULL,
    carbs_g     double precision NOT NULL,
    protein_g   double precision NOT NULL,
    fat_g       double precision NOT NULL,
    popularity  double precision NOT NULL,
    -- Name and brand the way the search compares them, see search_words in database.py.
    words       text NOT NULL
);

-- For the index that load_foods.py makes. It finds text in the middle of a word, and words with a typo.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
