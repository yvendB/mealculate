-- When someone agreed that data about their body, food and sport is stored. The GDPR
-- asks for that, because it can say something about health. NULL means not (any more).
ALTER TABLE account ADD COLUMN consent_at timestamptz;
