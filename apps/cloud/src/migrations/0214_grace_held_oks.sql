ALTER TABLE grace_reminders_state
  ADD COLUMN IF NOT EXISTS held_oks JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(held_oks) = 'array');
