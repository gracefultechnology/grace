ALTER TABLE grace_wellness_state
  ADD COLUMN IF NOT EXISTS check_in_day TEXT CHECK (check_in_day ~ '^\d{4}-\d{2}-\d{2}$');
