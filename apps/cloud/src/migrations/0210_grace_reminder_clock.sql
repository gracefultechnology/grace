ALTER TABLE grace_reminders_state
  ADD COLUMN IF NOT EXISTS time_zone TEXT CHECK (length(time_zone) BETWEEN 1 AND 128),
  ADD COLUMN IF NOT EXISTS tablet_seen_ms BIGINT CHECK (tablet_seen_ms BETWEEN 0 AND 8640000000000000),
  ADD COLUMN IF NOT EXISTS reminder_deliveries JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(reminder_deliveries) = 'array');

CREATE TABLE IF NOT EXISTS grace_reminder_wakes (
  household_id TEXT PRIMARY KEY REFERENCES grace_reminders_state(household_id) ON DELETE CASCADE,
  wake_at_ms BIGINT NOT NULL CHECK (wake_at_ms BETWEEN 0 AND 8640000000000000)
);

CREATE INDEX IF NOT EXISTS idx_grace_reminder_wakes_due ON grace_reminder_wakes (wake_at_ms, household_id);

ALTER TABLE grace_reminder_wakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_reminder_wakes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grace_reminder_wakes_bound ON grace_reminder_wakes;
CREATE POLICY grace_reminder_wakes_bound ON grace_reminder_wakes
  FOR ALL TO grace_app
  USING (app_current_actor_role() = 'EnclaveSystem' AND household_id = grace_current_household_id())
  WITH CHECK (app_current_actor_role() = 'EnclaveSystem' AND household_id = grace_current_household_id());

DROP POLICY IF EXISTS grace_reminder_wakes_due ON grace_reminder_wakes;
CREATE POLICY grace_reminder_wakes_due ON grace_reminder_wakes
  FOR SELECT TO grace_app
  USING (
    app_current_actor_role() = 'EnclaveSystem'
    AND grace_current_household_id() IS NULL
    AND current_setting('app.reminder_clock', true) = 'claim'
    AND wake_at_ms <= FLOOR(EXTRACT(EPOCH FROM statement_timestamp()) * 1000)::bigint
  );

REVOKE ALL ON TABLE grace_reminder_wakes FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_reminder_wakes TO grace_app;
REVOKE TRUNCATE ON TABLE grace_reminder_wakes FROM grace_app;
