-- How hard an activity was. Before, that was part of its kind.
ALTER TABLE activity ADD COLUMN intensity text CHECK (intensity IN ('light', 'moderate', 'vigorous'));

UPDATE activity SET kind = 'other', intensity = kind WHERE kind IN ('light', 'moderate', 'vigorous');
UPDATE activity SET kind = 'running', intensity = 'light' WHERE kind = 'jogging';
-- Only brisk walking could be chosen.
UPDATE activity SET intensity = 'vigorous' WHERE kind = 'walking';
UPDATE activity SET intensity = 'moderate' WHERE intensity IS NULL;

ALTER TABLE activity ALTER COLUMN intensity SET NOT NULL;
