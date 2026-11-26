USE zhiyin;

ALTER TABLE profiles
  ADD COLUMN target_category VARCHAR(100) NULL AFTER user_id;

UPDATE profiles
SET target_category = ''
WHERE target_category IS NULL;