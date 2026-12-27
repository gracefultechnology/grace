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
