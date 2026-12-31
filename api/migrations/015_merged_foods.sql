-- Basic foods that many brands sell, like eggs, are one food in the search. It has no barcode.
-- The foods it was made of have their name here, the way the search compares it.
ALTER TABLE food ALTER COLUMN barcode DROP NOT NULL;
ALTER TABLE food ADD COLUMN merged_name text;
