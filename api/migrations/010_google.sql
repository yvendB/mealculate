-- Whoever signs up with Google has no password.
ALTER TABLE account ALTER COLUMN password_hash DROP NOT NULL;

-- Which account at Google opens which account here. subject is the ID Google gives a
-- person: unlike the email it never changes. The provider is there so that others,
-- like Apple, fit in as well.
CREATE TABLE identity (
    provider   text NOT NULL,
    subject    text NOT NULL,
    account_id integer NOT NULL REFERENCES account ON DELETE CASCADE,
    PRIMARY KEY (provider, subject)
);
CREATE INDEX ON identity (account_id);

-- Someone who has signed in at Google but not here yet, because there still is a
-- question on the page. As with a session, only a hash of the token is stored.
CREATE TABLE pending_identity (
    token_hash bytea PRIMARY KEY,
    provider   text NOT NULL,
    subject    text NOT NULL,
    email      text NOT NULL,
    expires_at timestamptz NOT NULL
);
