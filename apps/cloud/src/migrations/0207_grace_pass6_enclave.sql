DROP TABLE IF EXISTS grace_emergency_incidents;

ALTER TABLE grace_households
  ADD COLUMN IF NOT EXISTS circle_pass6_json JSONB;

ALTER TABLE grace_care_circle_members
  ADD COLUMN IF NOT EXISTS display_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS photo_hash TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS has_companion BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS access_level TEXT NOT NULL DEFAULT 'CallOnly',
  ADD COLUMN IF NOT EXISTS benefits_access BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS calls_her TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_access_level'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_access_level
      CHECK (access_level IN ('CallOnly', 'SeeScreen', 'HelpOnScreen'));
  END IF;
END
$$;

UPDATE grace_care_circle_members
SET display_name = CASE
  WHEN member_id = 'senior' THEN 'Margaret'
  WHEN member_id = 'primary' THEN 'Susan'
  ELSE member_id
END
WHERE display_name = '';

UPDATE grace_care_circle_members
SET access_level = 'HelpOnScreen', benefits_access = TRUE
WHERE actor_role = 'PrimaryCaregiver';

UPDATE grace_care_circle_members
SET benefits_access = TRUE
WHERE actor_role = 'SeniorOwner';

UPDATE grace_care_circle_members
SET access_level = 'SeeScreen'
WHERE actor_role = 'CaregiverEditor' AND access_level = 'CallOnly';

CREATE TABLE IF NOT EXISTS grace_calling_sessions (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE grace_calling_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_calling_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_calling_sessions_rls_select ON grace_calling_sessions;
CREATE POLICY grace_calling_sessions_rls_select ON grace_calling_sessions
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_calling_sessions_rls_insert ON grace_calling_sessions;
CREATE POLICY grace_calling_sessions_rls_insert ON grace_calling_sessions
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_calling_sessions_rls_update ON grace_calling_sessions;
CREATE POLICY grace_calling_sessions_rls_update ON grace_calling_sessions
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_calling_sessions_rls_delete ON grace_calling_sessions;
CREATE POLICY grace_calling_sessions_rls_delete ON grace_calling_sessions
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_benefits_state (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  state_json JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE grace_benefits_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_benefits_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_benefits_state_rls_select ON grace_benefits_state;
CREATE POLICY grace_benefits_state_rls_select ON grace_benefits_state
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );
DROP POLICY IF EXISTS grace_benefits_state_rls_insert ON grace_benefits_state;
CREATE POLICY grace_benefits_state_rls_insert ON grace_benefits_state
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_benefits_state_rls_update ON grace_benefits_state;
CREATE POLICY grace_benefits_state_rls_update ON grace_benefits_state
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_benefits_state_rls_delete ON grace_benefits_state;
CREATE POLICY grace_benefits_state_rls_delete ON grace_benefits_state
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_concierge_verticals (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  vertical TEXT NOT NULL CHECK (
    vertical IN ('rides', 'grocery', 'medications', 'bill-pay', 'home-services', 'human-desk')
  ),
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, vertical)
);

ALTER TABLE grace_concierge_verticals ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_verticals FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_concierge_verticals_rls_select ON grace_concierge_verticals;
CREATE POLICY grace_concierge_verticals_rls_select ON grace_concierge_verticals
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_concierge_verticals_rls_insert ON grace_concierge_verticals;
CREATE POLICY grace_concierge_verticals_rls_insert ON grace_concierge_verticals
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_concierge_verticals_rls_update ON grace_concierge_verticals;
CREATE POLICY grace_concierge_verticals_rls_update ON grace_concierge_verticals
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_concierge_verticals_rls_delete ON grace_concierge_verticals;
CREATE POLICY grace_concierge_verticals_rls_delete ON grace_concierge_verticals
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_companion_sync (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  area TEXT NOT NULL CHECK (
    area IN ('digest', 'calendar', 'services', 'notifications', 'pairing', 'media')
  ),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, area)
);

ALTER TABLE grace_companion_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_companion_sync FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_companion_sync_rls_select ON grace_companion_sync;
CREATE POLICY grace_companion_sync_rls_select ON grace_companion_sync
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_companion_sync_rls_insert ON grace_companion_sync;
CREATE POLICY grace_companion_sync_rls_insert ON grace_companion_sync
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_companion_sync_rls_update ON grace_companion_sync;
CREATE POLICY grace_companion_sync_rls_update ON grace_companion_sync
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_companion_sync_rls_delete ON grace_companion_sync;
CREATE POLICY grace_companion_sync_rls_delete ON grace_companion_sync
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

REVOKE ALL ON TABLE grace_calling_sessions, grace_benefits_state, grace_concierge_verticals, grace_companion_sync FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_calling_sessions, grace_benefits_state, grace_concierge_verticals, grace_companion_sync TO grace_app;
REVOKE TRUNCATE ON TABLE grace_calling_sessions, grace_benefits_state, grace_concierge_verticals, grace_companion_sync FROM grace_app, PUBLIC;
