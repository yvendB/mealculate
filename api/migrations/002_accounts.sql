CREATE TABLE account (
    id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text NOT NULL UNIQUE CHECK (email = lower(email)),
    password_hash text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- One row per signed-in browser. Only a hash of the token is stored, so someone
-- who can read this table still cannot sign in with it.
CREATE TABLE session (
    token_hash bytea PRIMARY KEY,
    account_id integer NOT NULL REFERENCES account ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

-- Every product belongs to an account, and is deleted together with it. Only
-- products from before there were accounts have none. The first account that is
-- created gets them.
ALTER TABLE product ADD COLUMN account_id integer REFERENCES account ON DELETE CASCADE;
CREATE INDEX ON product (account_id);
