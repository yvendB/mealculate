-- Where a product stands in the pantry, one of Category in categories.py. NULL as long as
-- nobody knows: load_foods.py tries to find it out whenever there is a new list.
ALTER TABLE product ADD COLUMN category text;
ALTER TABLE food ADD COLUMN category text;
