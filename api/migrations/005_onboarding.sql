-- A new account sees the first steps until it has finished them. The accounts
-- that are already there have found their way around.
ALTER TABLE account ADD COLUMN is_new boolean NOT NULL DEFAULT false;
ALTER TABLE account ALTER COLUMN is_new SET DEFAULT true;
