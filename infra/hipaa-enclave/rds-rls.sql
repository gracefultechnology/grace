BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgaudit;

REVOKE ALL ON SCHEMA public FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_pgaudit') THEN
    CREATE ROLE rds_pgaudit NOLOGIN;
  END IF;
END
$$;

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
  audit_retention_days INTEGER NOT NULL DEFAULT 2192
    CONSTRAINT chk_grace_households_audit_retention_days_min CHECK (audit_retention_days >= 2192),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (active_phi_stored = TRUE OR (account_key IS NULL AND organization_id IS NULL))
);

ALTER TABLE grace_households
  ADD COLUMN IF NOT EXISTS audit_retention_days INTEGER NOT NULL DEFAULT 2192;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_households'::regclass
      AND conname = 'chk_grace_households_audit_retention_days_min'
  ) THEN
    ALTER TABLE grace_households
      ADD CONSTRAINT chk_grace_households_audit_retention_days_min
      CHECK (audit_retention_days >= 2192);
  END IF;
END
$$;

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

DO $$
DECLARE
  v_next INTEGER;
  v_row RECORD;
BEGIN
  SELECT COALESCE(MAX(enclave_tenant_num), 0) INTO v_next FROM grace_households;
  FOR v_row IN
    SELECT household_id
    FROM (
      SELECT
        household_id,
        ROW_NUMBER() OVER (PARTITION BY enclave_tenant_num ORDER BY created_at ASC, household_id ASC) AS dup_rank
      FROM grace_households
    ) ranked
    WHERE dup_rank > 1
    ORDER BY household_id ASC
  LOOP
    v_next := v_next + 1;
    UPDATE grace_households
    SET enclave_tenant_num = v_next
    WHERE household_id = v_row.household_id;
  END LOOP;
END
$$;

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

CREATE TABLE IF NOT EXISTS grace_audit_log (
  household_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  category TEXT NOT NULL
    CHECK (category IN ('Phi', 'Vault', 'RemoteControl', 'VoiceCall', 'Emergency', 'BreakGlass', 'Auth')),
  result_kind TEXT NOT NULL
    CHECK (result_kind IN ('AllowAudit', 'DenyAudit', 'ErrorAudit')),
  actor TEXT NOT NULL
    CHECK (actor IN (
      'AuditSenior',
      'AuditPrimaryCaregiver',
      'AuditCaregiver',
      'AuditConcierge',
      'AuditResponder',
      'AuditEnclaveService'
    )),
  action_code TEXT NOT NULL CHECK (length(trim(action_code)) > 0),
  timestamp_iso TEXT NOT NULL,
  prev_hash_hex TEXT NOT NULL CHECK (prev_hash_hex ~ '^[0-9a-f]{64}$'),
  entry_hash_hex TEXT NOT NULL CHECK (entry_hash_hex ~ '^[0-9a-f]{64}$'),
  retention_days INTEGER NOT NULL DEFAULT 2192 CHECK (retention_days >= 2192),
  pseudonymized_only BOOLEAN NOT NULL DEFAULT TRUE CHECK (pseudonymized_only = TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, seq)
);

CREATE TABLE IF NOT EXISTS grace_audit_merkle_batches (
  household_id TEXT NOT NULL,
  batch_id BIGSERIAL,
  upto_seq BIGINT NOT NULL CHECK (upto_seq >= 1),
  merkle_root_hex TEXT NOT NULL CHECK (merkle_root_hex ~ '^[0-9a-f]{64}$'),
  retention_days INTEGER NOT NULL DEFAULT 2192 CHECK (retention_days >= 2192),
  sealed_by TEXT NOT NULL,
  sealed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_grace_audit_log_household_created
  ON grace_audit_log (household_id, created_at DESC);

CREATE OR REPLACE FUNCTION grace_enforce_worm_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'WORM compliance audit table % forbids %', TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_grace_audit_log_worm_immutable ON grace_audit_log;
CREATE TRIGGER trg_grace_audit_log_worm_immutable
  BEFORE UPDATE OR DELETE ON grace_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION grace_enforce_worm_immutability();

DROP TRIGGER IF EXISTS trg_grace_audit_log_worm_no_truncate ON grace_audit_log;
CREATE TRIGGER trg_grace_audit_log_worm_no_truncate
  BEFORE TRUNCATE ON grace_audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION grace_enforce_worm_immutability();

DROP TRIGGER IF EXISTS trg_grace_audit_merkle_batches_worm_immutable ON grace_audit_merkle_batches;
CREATE TRIGGER trg_grace_audit_merkle_batches_worm_immutable
  BEFORE UPDATE OR DELETE ON grace_audit_merkle_batches
  FOR EACH ROW
  EXECUTE FUNCTION grace_enforce_worm_immutability();

DROP TRIGGER IF EXISTS trg_grace_audit_merkle_batches_worm_no_truncate ON grace_audit_merkle_batches;
CREATE TRIGGER trg_grace_audit_merkle_batches_worm_no_truncate
  BEFORE TRUNCATE ON grace_audit_merkle_batches
  FOR EACH STATEMENT
  EXECUTE FUNCTION grace_enforce_worm_immutability();

ALTER TABLE grace_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_audit_log_rls_select ON grace_audit_log;
CREATE POLICY grace_audit_log_rls_select ON grace_audit_log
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
DROP POLICY IF EXISTS grace_audit_log_rls_insert ON grace_audit_log;
CREATE POLICY grace_audit_log_rls_insert ON grace_audit_log
  FOR INSERT
  TO grace_app
  WITH CHECK (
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

ALTER TABLE grace_audit_merkle_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_merkle_batches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_audit_merkle_batches_rls_select ON grace_audit_merkle_batches;
CREATE POLICY grace_audit_merkle_batches_rls_select ON grace_audit_merkle_batches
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
DROP POLICY IF EXISTS grace_audit_merkle_batches_rls_insert ON grace_audit_merkle_batches;
CREATE POLICY grace_audit_merkle_batches_rls_insert ON grace_audit_merkle_batches
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  );

GRANT SELECT, INSERT ON grace_audit_log, grace_audit_merkle_batches TO grace_app;
GRANT USAGE, SELECT ON SEQUENCE grace_audit_merkle_batches_batch_id_seq TO grace_app;
REVOKE UPDATE, DELETE, TRUNCATE ON grace_audit_log, grace_audit_merkle_batches FROM grace_app, PUBLIC;

CREATE TABLE IF NOT EXISTS grace_vault_envelopes (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  envelope_kind TEXT NOT NULL DEFAULT 'sealedItem'
    CHECK (envelope_kind IN ('sealedItem', 'wrappedKek')),
  origin TEXT NOT NULL CHECK (length(trim(origin)) > 0),
  vault_epoch INTEGER NOT NULL DEFAULT 1 CHECK (vault_epoch >= 1),
  dek_iv_hex TEXT CHECK (dek_iv_hex IS NULL OR dek_iv_hex ~ '^[0-9a-f]{24}$'),
  wrapped_dek_hex TEXT CHECK (wrapped_dek_hex IS NULL OR wrapped_dek_hex ~ '^[0-9a-f]{32,}$'),
  wrapped_dek_tag_hex TEXT CHECK (wrapped_dek_tag_hex IS NULL OR wrapped_dek_tag_hex ~ '^[0-9a-f]{32}$'),
  item_iv_hex TEXT CHECK (item_iv_hex IS NULL OR item_iv_hex ~ '^[0-9a-f]{24}$'),
  ciphertext_hex TEXT CHECK (ciphertext_hex IS NULL OR ciphertext_hex ~ '^[0-9a-f]{2,}$'),
  auth_tag_hex TEXT CHECK (auth_tag_hex IS NULL OR auth_tag_hex ~ '^[0-9a-f]{32}$'),
  wrapped_kek_blob JSONB,
  needs_rotation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, item_id),
  CHECK (
    (envelope_kind = 'wrappedKek' AND item_id LIKE 'kek:%')
    OR (envelope_kind = 'sealedItem' AND item_id NOT LIKE 'kek:%')
  ),
  CHECK (
    (
      envelope_kind = 'sealedItem'
      AND dek_iv_hex IS NOT NULL
      AND wrapped_dek_hex IS NOT NULL
      AND wrapped_dek_tag_hex IS NOT NULL
      AND item_iv_hex IS NOT NULL
      AND ciphertext_hex IS NOT NULL
      AND auth_tag_hex IS NOT NULL
    )
    OR (
      envelope_kind = 'wrappedKek'
      AND wrapped_kek_blob IS NOT NULL
    )
  )
);

CREATE TABLE IF NOT EXISTS grace_vault_recovery (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  recovery_phase TEXT NOT NULL DEFAULT 'RecoveryIdle'
    CHECK (recovery_phase IN ('RecoveryIdle', 'RecoveryPending72h', 'RecoveryVetoed', 'RecoveryCompleted')),
  enclave_share_ciphertext_hex TEXT NOT NULL CHECK (enclave_share_ciphertext_hex ~ '^[0-9a-f]{2,}$'),
  enclave_share_commitment_hex TEXT NOT NULL CHECK (enclave_share_commitment_hex ~ '^[0-9a-f]{64}$'),
  executor_share_commitment_hex TEXT
    CHECK (executor_share_commitment_hex IS NULL OR executor_share_commitment_hex ~ '^[0-9a-f]{64}$'),
  elapsed_hours INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_hours >= 0),
  veto_count INTEGER NOT NULL DEFAULT 0 CHECK (veto_count >= 0),
  initiated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grace_vault_envelopes_household_epoch
  ON grace_vault_envelopes (household_id, vault_epoch);

CREATE INDEX IF NOT EXISTS idx_grace_vault_envelopes_household_kind
  ON grace_vault_envelopes (household_id, envelope_kind);

ALTER TABLE grace_vault_envelopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_envelopes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_vault_envelopes_rls_isolation ON grace_vault_envelopes;
DROP POLICY IF EXISTS grace_vault_envelopes_rls_select ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_select ON grace_vault_envelopes
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );
DROP POLICY IF EXISTS grace_vault_envelopes_rls_insert ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_insert ON grace_vault_envelopes
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );
DROP POLICY IF EXISTS grace_vault_envelopes_rls_update ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_update ON grace_vault_envelopes
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );
DROP POLICY IF EXISTS grace_vault_envelopes_rls_delete ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_delete ON grace_vault_envelopes
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  );

ALTER TABLE grace_vault_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_recovery FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_vault_recovery_rls_isolation ON grace_vault_recovery;
DROP POLICY IF EXISTS grace_vault_recovery_rls_select ON grace_vault_recovery;
CREATE POLICY grace_vault_recovery_rls_select ON grace_vault_recovery
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'EnclaveSystem')
      OR (
        grace_current_is_vault_executor()
        AND app_current_actor_role() NOT IN ('ConciergeAgent', 'EmergencyResponder')
      )
    )
  );
DROP POLICY IF EXISTS grace_vault_recovery_rls_insert ON grace_vault_recovery;
CREATE POLICY grace_vault_recovery_rls_insert ON grace_vault_recovery
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('PrimaryCaregiver', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_vault_recovery_rls_update ON grace_vault_recovery;
CREATE POLICY grace_vault_recovery_rls_update ON grace_vault_recovery
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem')
      OR (
        grace_current_is_vault_executor()
        AND app_current_actor_role() NOT IN ('ConciergeAgent', 'EmergencyResponder')
      )
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem')
      OR (
        grace_current_is_vault_executor()
        AND app_current_actor_role() NOT IN ('ConciergeAgent', 'EmergencyResponder')
      )
    )
  );
DROP POLICY IF EXISTS grace_vault_recovery_rls_delete ON grace_vault_recovery;
CREATE POLICY grace_vault_recovery_rls_delete ON grace_vault_recovery
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON grace_vault_envelopes, grace_vault_recovery TO grace_app;
REVOKE TRUNCATE ON grace_vault_envelopes, grace_vault_recovery FROM grace_app, PUBLIC;

CREATE TABLE IF NOT EXISTS grace_documents (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  document_id TEXT NOT NULL,
  doc_category TEXT NOT NULL
    CHECK (doc_category IN (
      'InsuranceCard',
      'MedicationSchedule',
      'CareProviderContact',
      'LegalDirective',
      'HomeTroubleshootingGuide',
      'CareRoutineAndLifeStory',
      'CallAndServiceHistory',
      'GeneralDocument'
    )),
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  visibility_scope TEXT NOT NULL
    CHECK (visibility_scope IN ('SeniorAndCaregiver', 'CaregiverOnly')),
  agent_context_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  external_call_shareable BOOLEAN NOT NULL DEFAULT FALSE,
  high_sensitivity BOOLEAN NOT NULL DEFAULT FALSE,
  indexed_for_rag BOOLEAN NOT NULL DEFAULT FALSE,
  quarantine_status TEXT NOT NULL DEFAULT 'PendingOcr'
    CHECK (quarantine_status IN ('PendingOcr', 'QuarantinedSecret', 'ExtractedUnverified', 'VerifiedDoc', 'ArchivedDoc')),
  quarantine_count INTEGER NOT NULL DEFAULT 0
    CONSTRAINT chk_grace_documents_quarantine_count_nonneg CHECK (quarantine_count >= 0),
  step_up_lease_until TIMESTAMPTZ,
  ciphertext_blob BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, document_id),
  CHECK (
    quarantine_status <> 'QuarantinedSecret'
    OR (
      indexed_for_rag = FALSE
      AND agent_context_allowed = FALSE
      AND external_call_shareable = FALSE
      AND step_up_lease_until IS NULL
    )
  ),
  CONSTRAINT chk_grace_documents_verified_retrieval_flags
    CHECK (
      (NOT indexed_for_rag AND NOT external_call_shareable AND NOT agent_context_allowed)
      OR (quarantine_status = 'VerifiedDoc' AND agent_context_allowed)
    ),
  CONSTRAINT chk_grace_documents_step_up_lease_verified_high_sens
    CHECK (step_up_lease_until IS NULL OR (quarantine_status = 'VerifiedDoc' AND high_sensitivity = TRUE))
);

ALTER TABLE grace_documents
  ADD COLUMN IF NOT EXISTS quarantine_count INTEGER NOT NULL DEFAULT 0;

UPDATE grace_documents
SET
  indexed_for_rag = FALSE,
  agent_context_allowed = FALSE,
  external_call_shareable = FALSE,
  step_up_lease_until = NULL
WHERE quarantine_status <> 'VerifiedDoc'
  AND (indexed_for_rag OR agent_context_allowed OR external_call_shareable OR step_up_lease_until IS NOT NULL);

UPDATE grace_documents
SET
  indexed_for_rag = FALSE,
  external_call_shareable = FALSE
WHERE NOT agent_context_allowed
  AND (indexed_for_rag OR external_call_shareable);

UPDATE grace_documents
SET step_up_lease_until = NULL
WHERE NOT high_sensitivity
  AND step_up_lease_until IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_documents'::regclass
      AND conname = 'chk_grace_documents_quarantine_count_nonneg'
  ) THEN
    ALTER TABLE grace_documents
      ADD CONSTRAINT chk_grace_documents_quarantine_count_nonneg
      CHECK (quarantine_count >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_documents'::regclass
      AND conname = 'chk_grace_documents_verified_retrieval_flags'
  ) THEN
    ALTER TABLE grace_documents
      ADD CONSTRAINT chk_grace_documents_verified_retrieval_flags
      CHECK (
        (NOT indexed_for_rag AND NOT external_call_shareable AND NOT agent_context_allowed)
        OR (quarantine_status = 'VerifiedDoc' AND agent_context_allowed)
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_documents'::regclass
      AND conname = 'chk_grace_documents_step_up_lease_verified_high_sens'
  ) THEN
    ALTER TABLE grace_documents
      ADD CONSTRAINT chk_grace_documents_step_up_lease_verified_high_sens
      CHECK (step_up_lease_until IS NULL OR (quarantine_status = 'VerifiedDoc' AND high_sensitivity = TRUE));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS grace_concierge_tasks (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  phase TEXT NOT NULL
    CHECK (phase IN (
      'Intake',
      'Scoping',
      'AIExecuting',
      'AwaitingApproval',
      'HumanEscalated',
      'UncertainPending',
      'ObservedComplete',
      'Cancelled'
    )),
  care_plan_mode TEXT NOT NULL
    CHECK (care_plan_mode IN ('Independent', 'Collaborative', 'ManagedMemorySupport')),
  context_slice TEXT NOT NULL
    CHECK (context_slice IN (
      'NoSlice',
      'AppointmentSlice',
      'RideSlice',
      'GrocerySlice',
      'MedicationSlice',
      'BillSlice',
      'HomeServiceSlice'
    )),
  budget_cap_cents INTEGER NOT NULL CHECK (budget_cap_cents >= 0),
  quoted_amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (quoted_amount_cents >= 0),
  quote_present BOOLEAN NOT NULL DEFAULT FALSE,
  quote_revision INTEGER NOT NULL DEFAULT 0 CHECK (quote_revision >= 0),
  approved_by_senior BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by_caregiver BOOLEAN NOT NULL DEFAULT FALSE,
  caregiver_required BOOLEAN NOT NULL DEFAULT FALSE,
  submitted BOOLEAN NOT NULL DEFAULT FALSE,
  submission_count INTEGER NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
  uncertain_locked BOOLEAN NOT NULL DEFAULT FALSE,
  provider_confirmation_ref TEXT NOT NULL DEFAULT '',
  evidence_ref TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, task_id)
);

CREATE TABLE IF NOT EXISTS grace_emergency_incidents (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  incident_id INTEGER NOT NULL CHECK (incident_id >= 0),
  phase TEXT NOT NULL
    CHECK (phase IN ('Standby', 'EmergencyActive', 'EmergencyResolved')),
  sos_tier TEXT NOT NULL
    CHECK (sos_tier IN ('Tier0CaregiverAnd911', 'Tier1UlDispatch')),
  executed_baa BOOLEAN NOT NULL DEFAULT FALSE,
  direct_911_dialed BOOLEAN NOT NULL DEFAULT FALSE,
  caregiver_critical_alert_sent BOOLEAN NOT NULL DEFAULT FALSE,
  dispatch_scope TEXT NOT NULL
    CHECK (dispatch_scope IN ('NoDispatch', 'MinimalDispatchOnly', 'FullMedicalProfileWithBaa')),
  break_glass_active BOOLEAN NOT NULL DEFAULT FALSE,
  break_glass_remaining_min INTEGER NOT NULL DEFAULT 0
    CHECK (break_glass_remaining_min >= 0 AND break_glass_remaining_min <= 15),
  break_glass_expires_at TIMESTAMPTZ,
  break_glass_reattestations INTEGER NOT NULL DEFAULT 0 CHECK (break_glass_reattestations >= 0),
  break_glass_holder TEXT NOT NULL DEFAULT 'SosPrimaryCaregiver'
    CHECK (break_glass_holder IN (
      'SosSenior',
      'SosPrimaryCaregiver',
      'SosConciergeDualApproved',
      'SosEmergencyResponder',
      'SosEnclaveHost'
    )),
  senior_banner_visible BOOLEAN NOT NULL DEFAULT FALSE,
  review_pending BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, incident_id)
);

CREATE TABLE IF NOT EXISTS grace_concierge_voice_calls (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  call_seq BIGSERIAL,
  call_ref TEXT,
  phase TEXT NOT NULL DEFAULT 'CallIdle'
    CHECK (phase IN (
      'CallIdle',
      'Dialing',
      'Disclosing',
      'ActiveConversation',
      'HoldMonitor',
      'WarmConference',
      'LeavingVoicemail',
      'HumanTransferred',
      'CallEnded'
    )),
  caller_id_source TEXT NOT NULL DEFAULT 'NoCallerId'
    CHECK (caller_id_source IN ('NoCallerId', 'SharedAttestedPoolDid', 'SeniorPersonalNumber')),
  attestation TEXT NOT NULL DEFAULT 'NoAttestation'
    CHECK (attestation IN ('NoAttestation', 'StirShakenA', 'StirShakenB', 'StirShakenC')),
  branded_active BOOLEAN NOT NULL DEFAULT FALSE,
  branded_reason TEXT NOT NULL DEFAULT '',
  dedicated_agent_number_issued BOOLEAN NOT NULL DEFAULT FALSE CHECK (dedicated_agent_number_issued = FALSE),
  opening_disclosure_played BOOLEAN NOT NULL DEFAULT FALSE,
  consent TEXT NOT NULL DEFAULT 'ConsentPending'
    CHECK (consent IN ('ConsentPending', 'ConsentGranted', 'ConsentNotesRefused', 'ConsentAiRefused')),
  persistent_notes_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  raw_audio_retention_seconds INTEGER NOT NULL DEFAULT 0 CHECK (raw_audio_retention_seconds = 0),
  llm_active BOOLEAN NOT NULL DEFAULT FALSE,
  hold_minutes INTEGER NOT NULL DEFAULT 0 CHECK (hold_minutes >= 0 AND hold_minutes <= 25),
  conference_bridged BOOLEAN NOT NULL DEFAULT FALSE,
  voicemail_left BOOLEAN NOT NULL DEFAULT FALSE,
  voicemail_message TEXT NOT NULL DEFAULT '',
  inbound_rejected_count INTEGER NOT NULL DEFAULT 0 CHECK (inbound_rejected_count >= 0),
  redial_routed_count INTEGER NOT NULL DEFAULT 0 CHECK (redial_routed_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, call_seq)
);

CREATE SEQUENCE IF NOT EXISTS grace_concierge_voice_calls_call_seq_seq AS BIGINT;

ALTER TABLE grace_concierge_voice_calls
  ADD COLUMN IF NOT EXISTS call_seq BIGINT,
  ADD COLUMN IF NOT EXISTS call_ref TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE grace_concierge_voice_calls
SET call_seq = nextval('grace_concierge_voice_calls_call_seq_seq')
WHERE call_seq IS NULL;

ALTER SEQUENCE grace_concierge_voice_calls_call_seq_seq OWNED BY grace_concierge_voice_calls.call_seq;
ALTER TABLE grace_concierge_voice_calls
  ALTER COLUMN call_seq SET DEFAULT nextval('grace_concierge_voice_calls_call_seq_seq'),
  ALTER COLUMN call_seq SET NOT NULL;

SELECT setval(
  'grace_concierge_voice_calls_call_seq_seq',
  GREATEST((SELECT COALESCE(MAX(call_seq), 0) FROM grace_concierge_voice_calls), 1),
  (SELECT COUNT(*) > 0 FROM grace_concierge_voice_calls)
);

DO $$
DECLARE
  v_pk_name TEXT;
  v_pk_cols TEXT;
BEGIN
  SELECT
    c.conname,
    string_agg(a.attname, ',' ORDER BY k.ord)
  INTO v_pk_name, v_pk_cols
  FROM pg_constraint c
  JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord) ON TRUE
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
  WHERE c.conrelid = 'grace_concierge_voice_calls'::regclass
    AND c.contype = 'p'
  GROUP BY c.conname;

  IF v_pk_cols IS DISTINCT FROM 'household_id,call_seq' THEN
    IF v_pk_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE grace_concierge_voice_calls DROP CONSTRAINT %I', v_pk_name);
    END IF;
    ALTER TABLE grace_concierge_voice_calls ADD PRIMARY KEY (household_id, call_seq);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_grace_concierge_voice_calls_household_seq
  ON grace_concierge_voice_calls (household_id, call_seq DESC);

CREATE INDEX IF NOT EXISTS idx_grace_documents_household_status
  ON grace_documents (household_id, quarantine_status, visibility_scope);

CREATE INDEX IF NOT EXISTS idx_grace_concierge_tasks_household_phase
  ON grace_concierge_tasks (household_id, phase);

ALTER TABLE grace_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_documents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_documents_rls_isolation ON grace_documents;
DROP POLICY IF EXISTS grace_documents_rls_select ON grace_documents;
CREATE POLICY grace_documents_rls_select ON grace_documents
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      CASE app_current_actor_role()
        WHEN 'PrimaryCaregiver' THEN true
        WHEN 'CaregiverEditor' THEN true
        WHEN 'SeniorOwner' THEN visibility_scope = 'SeniorAndCaregiver'
        WHEN 'FamilyMember' THEN
          visibility_scope = 'SeniorAndCaregiver'
          AND (
            NOT high_sensitivity
            OR (step_up_lease_until IS NOT NULL AND step_up_lease_until > NOW())
          )
        WHEN 'CareHelper' THEN
          visibility_scope = 'SeniorAndCaregiver'
          AND doc_category IN ('HomeTroubleshootingGuide', 'CareRoutineAndLifeStory')
        WHEN 'ConciergeAgent' THEN
          agent_context_allowed = true
          AND indexed_for_rag = true
          AND quarantine_status = 'VerifiedDoc'
          AND (
            NOT high_sensitivity
            OR (step_up_lease_until IS NOT NULL AND step_up_lease_until > NOW())
          )
        WHEN 'EmergencyResponder' THEN
          app_current_break_glass_active() = true
          AND quarantine_status = 'VerifiedDoc'
          AND doc_category IN ('MedicationSchedule', 'LegalDirective', 'InsuranceCard', 'CareProviderContact')
        WHEN 'EnclaveSystem' THEN true
        ELSE false
      END
    )
  );
DROP POLICY IF EXISTS grace_documents_rls_insert ON grace_documents;
CREATE POLICY grace_documents_rls_insert ON grace_documents
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'EnclaveSystem')
      OR (app_current_actor_role() = 'SeniorOwner' AND visibility_scope = 'SeniorAndCaregiver')
      OR (
        app_current_actor_role() = 'ConciergeAgent'
        AND doc_category = 'CallAndServiceHistory'
        AND visibility_scope = 'SeniorAndCaregiver'
        AND high_sensitivity = FALSE
        AND quarantine_status IN ('PendingOcr', 'QuarantinedSecret', 'ExtractedUnverified')
        AND indexed_for_rag = FALSE
        AND agent_context_allowed = FALSE
        AND external_call_shareable = FALSE
        AND step_up_lease_until IS NULL
      )
    )
  );
DROP POLICY IF EXISTS grace_documents_rls_update ON grace_documents;
CREATE POLICY grace_documents_rls_update ON grace_documents
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'EnclaveSystem')
      OR (app_current_actor_role() = 'SeniorOwner' AND visibility_scope = 'SeniorAndCaregiver')
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'EnclaveSystem')
      OR (app_current_actor_role() = 'SeniorOwner' AND visibility_scope = 'SeniorAndCaregiver')
    )
  );
DROP POLICY IF EXISTS grace_documents_rls_delete ON grace_documents;
CREATE POLICY grace_documents_rls_delete ON grace_documents
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'PrimaryCaregiver')
      OR (app_current_actor_role() = 'SeniorOwner' AND visibility_scope = 'SeniorAndCaregiver')
    )
  );

ALTER TABLE grace_concierge_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_tasks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_concierge_tasks_rls_isolation ON grace_concierge_tasks;
DROP POLICY IF EXISTS grace_concierge_tasks_rls_select ON grace_concierge_tasks;
CREATE POLICY grace_concierge_tasks_rls_select ON grace_concierge_tasks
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
DROP POLICY IF EXISTS grace_concierge_tasks_rls_insert ON grace_concierge_tasks;
CREATE POLICY grace_concierge_tasks_rls_insert ON grace_concierge_tasks
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  );
DROP POLICY IF EXISTS grace_concierge_tasks_rls_update ON grace_concierge_tasks;
CREATE POLICY grace_concierge_tasks_rls_update ON grace_concierge_tasks
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  );
DROP POLICY IF EXISTS grace_concierge_tasks_rls_delete ON grace_concierge_tasks;
CREATE POLICY grace_concierge_tasks_rls_delete ON grace_concierge_tasks
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  );

ALTER TABLE grace_emergency_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_emergency_incidents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_emergency_incidents_rls_isolation ON grace_emergency_incidents;
DROP POLICY IF EXISTS grace_emergency_incidents_rls_select ON grace_emergency_incidents;
CREATE POLICY grace_emergency_incidents_rls_select ON grace_emergency_incidents
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EmergencyResponder',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_emergency_incidents_rls_insert ON grace_emergency_incidents;
CREATE POLICY grace_emergency_incidents_rls_insert ON grace_emergency_incidents
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EmergencyResponder', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_emergency_incidents_rls_update ON grace_emergency_incidents;
CREATE POLICY grace_emergency_incidents_rls_update ON grace_emergency_incidents
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EmergencyResponder', 'EnclaveSystem')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EmergencyResponder', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_emergency_incidents_rls_delete ON grace_emergency_incidents;
CREATE POLICY grace_emergency_incidents_rls_delete ON grace_emergency_incidents
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

ALTER TABLE grace_concierge_voice_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_voice_calls FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_concierge_voice_calls_rls_select ON grace_concierge_voice_calls;
CREATE POLICY grace_concierge_voice_calls_rls_select ON grace_concierge_voice_calls
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_concierge_voice_calls_rls_insert ON grace_concierge_voice_calls;
CREATE POLICY grace_concierge_voice_calls_rls_insert ON grace_concierge_voice_calls
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_concierge_voice_calls_rls_update ON grace_concierge_voice_calls;
CREATE POLICY grace_concierge_voice_calls_rls_update ON grace_concierge_voice_calls
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EnclaveSystem')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'ConciergeAgent', 'EnclaveSystem')
  );
DROP POLICY IF EXISTS grace_concierge_voice_calls_rls_delete ON grace_concierge_voice_calls;
CREATE POLICY grace_concierge_voice_calls_rls_delete ON grace_concierge_voice_calls
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON
  grace_documents,
  grace_concierge_tasks,
  grace_emergency_incidents,
  grace_concierge_voice_calls
TO grace_app;
GRANT USAGE, SELECT ON SEQUENCE grace_concierge_voice_calls_call_seq_seq TO grace_app;
REVOKE TRUNCATE ON
  grace_documents,
  grace_concierge_tasks,
  grace_emergency_incidents,
  grace_concierge_voice_calls
FROM grace_app, PUBLIC;

COMMIT;
