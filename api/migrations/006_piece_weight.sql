-- What one piece weighs, for a product that is suggested in grams but sometimes
-- tracked in pieces. Packs already have pack_g.
ALTER TABLE product ADD COLUMN piece_g double precision CHECK (piece_g > 0);
ALTER TABLE product ADD CHECK (piece_g IS NULL OR pack_g IS NULL);
