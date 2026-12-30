-- The code that was last sent to an email address. Entering it proves that the
-- address is yours, for a new account or a new password. The code itself is
-- stored, because it is worth nothing after a few minutes, and a hash of only six
-- digits could be undone in a moment anyway.
CREATE TABLE email_code (
    email      text PRIMARY KEY,
    code       text NOT NULL,
    expires_at timestamptz NOT NULL
);
