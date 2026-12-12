ALTER TABLE grace_households
  ADD COLUMN IF NOT EXISTS b2b_program_enrolled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE grace_care_circle_members
  ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ;

DELETE FROM grace_care_circle_members WHERE actor_role = 'EmergencyResponder';

DO $$
DECLARE
  constraint_rec RECORD;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%EmergencyResponder%'
  LOOP
    EXECUTE format('ALTER TABLE grace_care_circle_members DROP CONSTRAINT IF EXISTS %I', constraint_rec.conname);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_actor_role'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_actor_role
      CHECK (actor_role IN (
        'SeniorOwner',
        'PrimaryCaregiver',
        'CaregiverEditor',
        'FamilyMember',
        'CareHelper',
        'ConciergeAgent'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_executor_role'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_executor_role
      CHECK (NOT is_vault_executor OR actor_role <> 'ConciergeAgent');
  END IF;
END
$$;

DROP POLICY IF EXISTS grace_households_rls_select ON grace_households;
CREATE POLICY grace_households_rls_select ON grace_households
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'AuthResolver',
      'EnclaveSystem',
      'PrivacyOfficer',
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent'
    )
  );

DROP POLICY IF EXISTS grace_care_circle_members_rls_select ON grace_care_circle_members;
CREATE POLICY grace_care_circle_members_rls_select ON grace_care_circle_members
  FOR SELECT
  TO grace_app
  USING (
    (
      household_id = grace_current_household_id()
      AND app_current_actor_role() IN (
        'AuthResolver',
        'EnclaveSystem',
        'PrivacyOfficer',
        'SeniorOwner',
        'PrimaryCaregiver',
        'CaregiverEditor',
        'FamilyMember',
        'CareHelper',
        'ConciergeAgent'
      )
    )
    OR (
      app_current_actor_role() = 'AuthResolver'
      AND account_key IS NOT NULL
      AND account_key = grace_current_account_key()
      AND member_status IN ('ActiveMember', 'RevokedMember')
    )
    OR (
      app_current_actor_role() = 'AuthResolver'
      AND member_status = 'InvitedMember'
      AND account_key IS NULL
      AND invite_token_hash IS NOT NULL
      AND invite_token_hash = grace_current_invite_token_hash()
    )
  );

DROP POLICY IF EXISTS grace_care_circle_members_rls_update ON grace_care_circle_members;
CREATE POLICY grace_care_circle_members_rls_update ON grace_care_circle_members
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('EnclaveSystem', 'SeniorOwner')
      OR (app_current_actor_role() = 'PrimaryCaregiver' AND actor_role <> 'SeniorOwner')
      OR (
        app_current_actor_role() IN ('CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
      )
      OR (
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
        AND actor_role = app_current_actor_role()
        AND member_status = 'InvitedMember'
        AND account_key IS NULL
        AND invite_token_hash IS NOT NULL
        AND invite_token_hash = grace_current_invite_token_hash()
      )
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() = 'EnclaveSystem'
      OR (app_current_actor_role() = 'SeniorOwner' AND (actor_role <> 'SeniorOwner' OR member_status = 'ActiveMember'))
      OR (app_current_actor_role() = 'PrimaryCaregiver' AND actor_role <> 'SeniorOwner')
      OR (
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
        AND invite_token_hash IS NULL
      )
    )
  );

DROP POLICY IF EXISTS grace_household_keys_rls_select ON grace_household_keys;
CREATE POLICY grace_household_keys_rls_select ON grace_household_keys
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'AuthResolver',
      'EnclaveSystem',
      'PrivacyOfficer',
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent'
    )
  );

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
      'ConciergeAgent',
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
      'ConciergeAgent',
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

CREATE TABLE IF NOT EXISTS grace_reminders_state (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  state_json JSONB NOT NULL DEFAULT '{"reminders":[]}'::jsonb,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE grace_reminders_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_reminders_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_reminders_state_rls_select ON grace_reminders_state;
CREATE POLICY grace_reminders_state_rls_select ON grace_reminders_state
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
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );
DROP POLICY IF EXISTS grace_reminders_state_rls_insert ON grace_reminders_state;
CREATE POLICY grace_reminders_state_rls_insert ON grace_reminders_state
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
DROP POLICY IF EXISTS grace_reminders_state_rls_update ON grace_reminders_state;
CREATE POLICY grace_reminders_state_rls_update ON grace_reminders_state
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
DROP POLICY IF EXISTS grace_reminders_state_rls_delete ON grace_reminders_state;
CREATE POLICY grace_reminders_state_rls_delete ON grace_reminders_state
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_wellness_state (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  state_json JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE grace_wellness_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_wellness_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_wellness_state_rls_select ON grace_wellness_state;
CREATE POLICY grace_wellness_state_rls_select ON grace_wellness_state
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
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );
DROP POLICY IF EXISTS grace_wellness_state_rls_insert ON grace_wellness_state;
CREATE POLICY grace_wellness_state_rls_insert ON grace_wellness_state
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
DROP POLICY IF EXISTS grace_wellness_state_rls_update ON grace_wellness_state;
CREATE POLICY grace_wellness_state_rls_update ON grace_wellness_state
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
DROP POLICY IF EXISTS grace_wellness_state_rls_delete ON grace_wellness_state;
CREATE POLICY grace_wellness_state_rls_delete ON grace_wellness_state
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_device_hardening_state (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL DEFAULT 'primary-tablet',
  state_json JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, device_id)
);

ALTER TABLE grace_device_hardening_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_device_hardening_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_device_hardening_state_rls_select ON grace_device_hardening_state;
CREATE POLICY grace_device_hardening_state_rls_select ON grace_device_hardening_state
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );
DROP POLICY IF EXISTS grace_device_hardening_state_rls_insert ON grace_device_hardening_state;
CREATE POLICY grace_device_hardening_state_rls_insert ON grace_device_hardening_state
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_device_hardening_state_rls_update ON grace_device_hardening_state;
CREATE POLICY grace_device_hardening_state_rls_update ON grace_device_hardening_state
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_device_hardening_state_rls_delete ON grace_device_hardening_state;
CREATE POLICY grace_device_hardening_state_rls_delete ON grace_device_hardening_state
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_push_tokens (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('apns', 'fcm', 'apns_voip')),
  token TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, member_id, device_id, platform)
);

ALTER TABLE grace_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_push_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_push_tokens_rls_select ON grace_push_tokens;
CREATE POLICY grace_push_tokens_rls_select ON grace_push_tokens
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
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );
DROP POLICY IF EXISTS grace_push_tokens_rls_insert ON grace_push_tokens;
CREATE POLICY grace_push_tokens_rls_insert ON grace_push_tokens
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
DROP POLICY IF EXISTS grace_push_tokens_rls_update ON grace_push_tokens;
CREATE POLICY grace_push_tokens_rls_update ON grace_push_tokens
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
DROP POLICY IF EXISTS grace_push_tokens_rls_delete ON grace_push_tokens;
CREATE POLICY grace_push_tokens_rls_delete ON grace_push_tokens
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );

REVOKE ALL ON TABLE grace_reminders_state, grace_wellness_state, grace_device_hardening_state, grace_push_tokens FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_reminders_state, grace_wellness_state, grace_device_hardening_state, grace_push_tokens TO grace_app;
REVOKE TRUNCATE ON TABLE grace_reminders_state, grace_wellness_state, grace_device_hardening_state, grace_push_tokens FROM grace_app, PUBLIC;

DROP TABLE IF EXISTS grace_benefits_state;

ALTER TABLE grace_care_circle_members
  DROP COLUMN IF EXISTS benefits_access;
