DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'grace_app') THEN
    CREATE ROLE grace_app
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      LOGIN
      NOBYPASSRLS;
  ELSE
    ALTER ROLE grace_app
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO grace_app;

CREATE OR REPLACE FUNCTION grace_current_household_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_household_id', true), '');
$$;

CREATE OR REPLACE FUNCTION grace_current_account_key()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_account_key', true), '');
$$;

CREATE OR REPLACE FUNCTION grace_current_invite_token_hash()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_invite_token_hash', true), '');
$$;

CREATE OR REPLACE FUNCTION grace_current_is_vault_executor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.current_is_vault_executor', true), '')::boolean, false);
$$;

CREATE OR REPLACE FUNCTION app_current_actor_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_actor_role', true), '');
$$;

CREATE OR REPLACE FUNCTION app_current_break_glass_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.break_glass_active', true), '')::boolean, false);
$$;

CREATE SEQUENCE IF NOT EXISTS grace_enclave_tenant_num_seq AS INTEGER;

CREATE TABLE IF NOT EXISTS grace_households (
  household_id TEXT PRIMARY KEY,
  account_key TEXT,
  organization_id TEXT,
  care_plan_mode TEXT NOT NULL DEFAULT 'Independent'
    CHECK (care_plan_mode IN ('Independent', 'Collaborative', 'ManagedMemorySupport')),
  vault_mode TEXT NOT NULL DEFAULT 'SeniorFull'
    CHECK (vault_mode IN ('SeniorFull', 'SeniorAutofillOnly')),
  vault_epoch INTEGER NOT NULL DEFAULT 1 CHECK (vault_epoch >= 1),
  enclave_tenant_num INTEGER NOT NULL DEFAULT nextval('grace_enclave_tenant_num_seq') CHECK (enclave_tenant_num > 0),
  active_phi_stored BOOLEAN NOT NULL DEFAULT TRUE,
  senior_veto_count INTEGER NOT NULL DEFAULT 0 CHECK (senior_veto_count >= 0),
  pending_caregiver_action BOOLEAN NOT NULL DEFAULT FALSE,
  circle_revision INTEGER NOT NULL DEFAULT 0 CHECK (circle_revision >= 0),
  audit_retention_days INTEGER NOT NULL DEFAULT 2192 CHECK (audit_retention_days >= 2192),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (active_phi_stored = TRUE OR (account_key IS NULL AND organization_id IS NULL))
);

ALTER TABLE grace_households
  ADD COLUMN IF NOT EXISTS audit_retention_days INTEGER NOT NULL DEFAULT 2192;

CREATE TABLE IF NOT EXISTS grace_care_circle_members (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  actor_role TEXT NOT NULL
    CHECK (actor_role IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EmergencyResponder'
    )),
  member_status TEXT NOT NULL
    CHECK (member_status IN ('InvitedMember', 'ActiveMember', 'RevokedMember')),
  invited_by TEXT NOT NULL,
  account_key TEXT,
  invite_token_hash TEXT
    CONSTRAINT chk_grace_care_circle_invite_token_hash_format
    CHECK (invite_token_hash IS NULL OR invite_token_hash ~ '^[0-9a-f]{64}$'),
  is_vault_executor BOOLEAN NOT NULL DEFAULT FALSE,
  pending_proposal BOOLEAN NOT NULL DEFAULT FALSE,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, member_id),
  CHECK (NOT is_vault_executor OR actor_role NOT IN ('ConciergeAgent', 'EmergencyResponder')),
  CONSTRAINT chk_grace_care_circle_invited_token_required
    CHECK (member_status <> 'InvitedMember' OR (account_key IS NULL AND invite_token_hash IS NOT NULL)),
  CONSTRAINT chk_grace_care_circle_non_invited_token_null
    CHECK (member_status = 'InvitedMember' OR invite_token_hash IS NULL)
);

ALTER TABLE grace_care_circle_members
  ADD COLUMN IF NOT EXISTS invite_token_hash TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_invite_token_hash_format'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_invite_token_hash_format
      CHECK (invite_token_hash IS NULL OR invite_token_hash ~ '^[0-9a-f]{64}$');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_invited_token_required'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_invited_token_required
      CHECK (member_status <> 'InvitedMember' OR (account_key IS NULL AND invite_token_hash IS NOT NULL));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_non_invited_token_null'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_non_invited_token_null
      CHECK (member_status = 'InvitedMember' OR invite_token_hash IS NULL);
  END IF;
END
$$;

DROP INDEX IF EXISTS idx_grace_care_circle_household_account;
CREATE UNIQUE INDEX IF NOT EXISTS idx_grace_care_circle_household_account
  ON grace_care_circle_members (household_id, account_key)
  WHERE account_key IS NOT NULL AND member_status = 'ActiveMember';

DROP INDEX IF EXISTS idx_grace_care_circle_account_key;
DROP INDEX IF EXISTS idx_grace_care_circle_active_account_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_grace_care_circle_active_account_key
  ON grace_care_circle_members (account_key)
  WHERE account_key IS NOT NULL AND member_status = 'ActiveMember';

DROP INDEX IF EXISTS idx_grace_care_circle_invite_token_hash;
CREATE UNIQUE INDEX IF NOT EXISTS idx_grace_care_circle_invite_token_hash
  ON grace_care_circle_members (invite_token_hash)
  WHERE invite_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_grace_care_circle_revoked_account_key
  ON grace_care_circle_members (account_key)
  WHERE account_key IS NOT NULL AND member_status = 'RevokedMember';

ALTER SEQUENCE grace_enclave_tenant_num_seq OWNED BY grace_households.enclave_tenant_num;
ALTER TABLE grace_households ALTER COLUMN enclave_tenant_num SET DEFAULT nextval('grace_enclave_tenant_num_seq');
SELECT setval('grace_enclave_tenant_num_seq', GREATEST((SELECT COALESCE(MAX(enclave_tenant_num), 0) FROM grace_households), 1), (SELECT COUNT(*) > 0 FROM grace_households));
CREATE UNIQUE INDEX IF NOT EXISTS idx_grace_households_enclave_tenant_num
  ON grace_households (enclave_tenant_num);

CREATE TABLE IF NOT EXISTS grace_household_keys (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  kms_key_arn TEXT NOT NULL,
  hdek_status TEXT NOT NULL DEFAULT 'HdekActive'
    CHECK (hdek_status IN ('HdekActive', 'HdekShredPending', 'HdekDestroyed')),
  hdek_version INTEGER NOT NULL DEFAULT 1 CHECK (hdek_version >= 1),
  backups_recoverable BOOLEAN NOT NULL DEFAULT TRUE,
  identity_map_purged BOOLEAN NOT NULL DEFAULT FALSE,
  shredded_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (hdek_status <> 'HdekDestroyed' OR (backups_recoverable = FALSE AND identity_map_purged = TRUE))
);

ALTER TABLE grace_households ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_households FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_households_rls_isolation ON grace_households;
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
      'ConciergeAgent',
      'EmergencyResponder'
    )
  );
DROP POLICY IF EXISTS grace_households_rls_insert ON grace_households;
CREATE POLICY grace_households_rls_insert ON grace_households
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'SeniorOwner', 'PrimaryCaregiver')
  );
DROP POLICY IF EXISTS grace_households_rls_update ON grace_households;
CREATE POLICY grace_households_rls_update ON grace_households
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  );
DROP POLICY IF EXISTS grace_households_rls_delete ON grace_households;
CREATE POLICY grace_households_rls_delete ON grace_households
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

ALTER TABLE grace_care_circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_care_circle_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_care_circle_members_rls_isolation ON grace_care_circle_members;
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
        'ConciergeAgent',
        'EmergencyResponder'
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
DROP POLICY IF EXISTS grace_care_circle_members_rls_insert ON grace_care_circle_members;
CREATE POLICY grace_care_circle_members_rls_insert ON grace_care_circle_members
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() = 'EnclaveSystem'
      OR (
        app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
        AND actor_role <> 'SeniorOwner'
        AND member_status = 'InvitedMember'
        AND account_key IS NULL
        AND invite_token_hash IS NOT NULL
      )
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
        app_current_actor_role() IN ('CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent', 'EmergencyResponder')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
      )
      OR (
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent', 'EmergencyResponder')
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
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent', 'EmergencyResponder')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
        AND invite_token_hash IS NULL
      )
    )
  );
DROP POLICY IF EXISTS grace_care_circle_members_rls_delete ON grace_care_circle_members;
CREATE POLICY grace_care_circle_members_rls_delete ON grace_care_circle_members
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
      OR (app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver') AND actor_role <> 'SeniorOwner')
    )
  );

ALTER TABLE grace_household_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_household_keys_rls_isolation ON grace_household_keys;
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
      'ConciergeAgent',
      'EmergencyResponder'
    )
  );
DROP POLICY IF EXISTS grace_household_keys_rls_insert ON grace_household_keys;
CREATE POLICY grace_household_keys_rls_insert ON grace_household_keys
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );
DROP POLICY IF EXISTS grace_household_keys_rls_update ON grace_household_keys;
CREATE POLICY grace_household_keys_rls_update ON grace_household_keys
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON grace_households, grace_care_circle_members TO grace_app;
GRANT USAGE, SELECT ON SEQUENCE grace_enclave_tenant_num_seq TO grace_app;
GRANT SELECT, INSERT, UPDATE ON grace_household_keys TO grace_app;
REVOKE DELETE, TRUNCATE ON grace_household_keys FROM grace_app, PUBLIC;
REVOKE TRUNCATE ON grace_households, grace_care_circle_members FROM grace_app, PUBLIC;

DO $$
BEGIN
  IF to_regclass('public.accounts') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT ON TABLE public.accounts TO grace_app';
  END IF;
  IF to_regclass('public.sessions') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT ON TABLE public.sessions TO grace_app';
  END IF;
END
$$;
