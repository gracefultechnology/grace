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

CREATE SEQUENCE IF NOT EXISTS grace_enclave_tenant_num_seq AS INTEGER;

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
SELECT setval(
  'grace_enclave_tenant_num_seq',
  GREATEST((SELECT COALESCE(MAX(enclave_tenant_num), 0) FROM grace_households), 1),
  (SELECT COUNT(*) > 0 FROM grace_households)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_grace_households_enclave_tenant_num
  ON grace_households (enclave_tenant_num);
GRANT USAGE, SELECT ON SEQUENCE grace_enclave_tenant_num_seq TO grace_app;

CREATE INDEX IF NOT EXISTS idx_grace_care_circle_revoked_account_key
  ON grace_care_circle_members (account_key)
  WHERE account_key IS NOT NULL AND member_status = 'RevokedMember';

CREATE INDEX IF NOT EXISTS idx_grace_vault_envelopes_household_kind
  ON grace_vault_envelopes (household_id, envelope_kind);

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
GRANT USAGE, SELECT ON SEQUENCE grace_concierge_voice_calls_call_seq_seq TO grace_app;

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
