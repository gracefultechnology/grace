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
