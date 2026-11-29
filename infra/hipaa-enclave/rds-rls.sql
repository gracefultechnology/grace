BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgaudit;

REVOKE ALL ON SCHEMA public FROM PUBLIC;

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

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_pgaudit') THEN
    CREATE ROLE rds_pgaudit NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO grace_app;

CREATE OR REPLACE FUNCTION app_current_household_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_household_id', true), '')::uuid;
$$;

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

CREATE OR REPLACE FUNCTION app_current_actor_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_actor_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app_current_actor_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_actor_role', true), '');
$$;

CREATE OR REPLACE FUNCTION app_current_ticket_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_ticket_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION app_current_break_glass_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.break_glass_active', true), '')::boolean, false);
$$;

CREATE OR REPLACE FUNCTION app_current_step_up_document_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.step_up_document_id', true), '')::uuid;
$$;

CREATE TABLE IF NOT EXISTS care_circle (
  member_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id       UUID NOT NULL,
  principal_id       UUID NOT NULL,
  actor_role         TEXT NOT NULL CHECK (actor_role IN (
                       'SeniorOwner',
                       'PrimaryCaregiver',
                       'CaregiverEditor',
                       'FamilyMember',
                       'CareHelper',
                       'ConciergeAgent',
                       'EmergencyResponder'
                     )),
  care_plan_mode     TEXT NOT NULL CHECK (care_plan_mode IN (
                       'Independent',
                       'Collaborative',
                       'ManagedMemorySupport'
                     )),
  vault_mode         TEXT NOT NULL CHECK (vault_mode IN (
                       'SeniorFull',
                       'SeniorAutofillOnly'
                     )),
  invitation_status  TEXT NOT NULL CHECK (invitation_status IN (
                       'pending',
                       'active',
                       'suspended',
                       'revoked'
                     )),
  consent_grant_id   UUID,
  invited_by         UUID,
  revoked_at         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (household_id, principal_id)
);

CREATE INDEX IF NOT EXISTS idx_care_circle_household
  ON care_circle (household_id, invitation_status);

CREATE TABLE IF NOT EXISTS shared_calendar (
  event_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id         UUID NOT NULL,
  title_enc            BYTEA NOT NULL,
  notes_enc            BYTEA,
  location_label_enc   BYTEA,
  starts_at            TIMESTAMPTZ NOT NULL,
  ends_at              TIMESTAMPTZ NOT NULL,
  transport_mode       TEXT CHECK (transport_mode IN (
                         'none',
                         'family_drive',
                         'uber_health',
                         'lyft_healthcare',
                         'consumer_ride',
                         'wav_paratransit'
                       )),
  tell_senior          BOOLEAN NOT NULL DEFAULT true,
  delivery_receipt_at  TIMESTAMPTZ,
  external_source      TEXT CHECK (external_source IN ('grace', 'google', 'apple', 'outlook', 'ics')),
  external_uid         TEXT,
  revision             INT NOT NULL DEFAULT 1,
  created_by           UUID NOT NULL,
  deleted_by           UUID,
  delete_reason        TEXT,
  senior_vetoed_at     TIMESTAMPTZ,
  deleted_at           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS idx_shared_calendar_household_starts
  ON shared_calendar (household_id, starts_at)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS vault_items (
  item_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id     UUID NOT NULL,
  scope_id         UUID NOT NULL,
  vault_epoch      INT NOT NULL CHECK (vault_epoch >= 1),
  item_revision    INT NOT NULL DEFAULT 1 CHECK (item_revision >= 1),
  wrapped_dek      BYTEA NOT NULL,
  nonce            BYTEA NOT NULL CHECK (octet_length(nonce) = 12),
  ciphertext       BYTEA NOT NULL,
  vault_mode       TEXT NOT NULL CHECK (vault_mode IN ('SeniorFull', 'SeniorAutofillOnly')),
  needs_rotation   BOOLEAN NOT NULL DEFAULT false,
  deleted_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vault_items_household_scope
  ON vault_items (household_id, scope_id, vault_epoch)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS document_vault (
  document_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id         UUID NOT NULL,
  doc_category         TEXT NOT NULL CHECK (doc_category IN (
                         'insurance_card',
                         'medication_schedule',
                         'provider_contact',
                         'legal_directive',
                         'home_guide',
                         'routine_life_story',
                         'call_service_history',
                         'general_document'
                       )),
  title_enc            BYTEA NOT NULL,
  visibility           TEXT NOT NULL CHECK (visibility IN ('senior_and_caregiver', 'caregiver_only')),
  agent_context_ok     BOOLEAN NOT NULL DEFAULT false,
  external_call_ok     BOOLEAN NOT NULL DEFAULT false,
  high_sensitivity     BOOLEAN NOT NULL DEFAULT false,
  version_number       INT NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  is_current           BOOLEAN NOT NULL DEFAULT true,
  s3_object_key        TEXT NOT NULL,
  blob_sha256          TEXT NOT NULL CHECK (blob_sha256 ~ '^[0-9a-f]{64}$'),
  hdek_key_id          TEXT NOT NULL,
  mime_type            TEXT NOT NULL,
  page_count           INT NOT NULL DEFAULT 1 CHECK (page_count >= 1),
  ingest_source        TEXT NOT NULL CHECK (ingest_source IN (
                         'companion_scan',
                         'tablet_camera',
                         'email_import',
                         'file_upload',
                         'caregiver_note',
                         'concierge_summary'
                       )),
  ocr_status           TEXT NOT NULL CHECK (ocr_status IN (
                         'pending',
                         'extracted_unverified',
                         'verified',
                         'blocked_secret_detected',
                         'failed'
                       )),
  verification_status  TEXT NOT NULL DEFAULT 'extracted_unverified' CHECK (verification_status IN (
                         'extracted_unverified',
                         'verified'
                       )),
  verified_by          UUID,
  verified_at          TIMESTAMPTZ,
  payload_enc          BYTEA,
  chunk_tsv            TSVECTOR,
  embedding            VECTOR(1024),
  expires_at           DATE,
  archived_at          TIMESTAMPTZ,
  created_by           UUID NOT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_vault_household_active
  ON document_vault (household_id, doc_category, visibility)
  WHERE is_current = true AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_document_vault_chunk_tsv
  ON document_vault USING GIN (chunk_tsv);

CREATE INDEX IF NOT EXISTS idx_document_vault_embedding_hnsw
  ON document_vault USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS concierge_tasks (
  task_id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id              UUID NOT NULL,
  ticket_id                 UUID NOT NULL UNIQUE,
  workflow_kind             TEXT NOT NULL CHECK (workflow_kind IN (
                              'appointment',
                              'medication_refill',
                              'ride',
                              'grocery',
                              'bill_pay',
                              'home_service',
                              'sos_support',
                              'general'
                            )),
  status                    TEXT NOT NULL CHECK (status IN (
                              'draft',
                              'awaiting_approval',
                              'in_progress',
                              'human_handoff',
                              'completed',
                              'cancelled',
                              'blocked'
                            )),
  requested_by              UUID NOT NULL,
  assigned_concierge_id     UUID,
  spend_cap_cents           INT CHECK (spend_cap_cents IS NULL OR spend_cap_cents >= 0),
  estimated_amount_cents    INT CHECK (estimated_amount_cents IS NULL OR estimated_amount_cents >= 0),
  caregiver_approved_by     UUID,
  caregiver_approved_at     TIMESTAMPTZ,
  address_release_approved  BOOLEAN NOT NULL DEFAULT false,
  payload_enc               BYTEA NOT NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at                 TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_concierge_tasks_household_status
  ON concierge_tasks (household_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  event_id           UUID PRIMARY KEY,
  schema_version     SMALLINT NOT NULL DEFAULT 1,
  occurred_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  household_id       UUID NOT NULL,
  actor_id           UUID NOT NULL,
  actor_role         TEXT NOT NULL CHECK (actor_role IN (
                       'SeniorOwner',
                       'PrimaryCaregiver',
                       'CaregiverEditor',
                       'FamilyMember',
                       'CareHelper',
                       'ConciergeAgent',
                       'EmergencyResponder'
                     )),
  on_behalf_of       UUID,
  device_id          TEXT,
  attestation_level  TEXT,
  auth_method        TEXT NOT NULL,
  session_id         TEXT NOT NULL,
  request_id         TEXT NOT NULL,
  consent_grant_id   UUID,
  ticket_id          UUID,
  source_ip_hmac     TEXT,
  user_agent_class   TEXT,
  action             TEXT NOT NULL,
  resource_type      TEXT NOT NULL,
  resource_id        TEXT NOT NULL,
  classification     TEXT NOT NULL CHECK (classification IN (
                       'non_phi',
                       'operational_phi',
                       'restricted_phi',
                       'security_event'
                     )),
  outcome            TEXT NOT NULL CHECK (outcome IN ('allow', 'deny', 'error')),
  reason_code        TEXT NOT NULL,
  metadata_jsonb     JSONB NOT NULL DEFAULT '{}'::jsonb,
  sequence_num       BIGINT NOT NULL CHECK (sequence_num >= 1),
  prev_event_hash    TEXT NOT NULL,
  event_hash         TEXT NOT NULL,
  UNIQUE (household_id, sequence_num)
);

CREATE INDEX IF NOT EXISTS idx_audit_log_household_occurred
  ON audit_log (household_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION reject_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only; % operations are prohibited', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_no_update ON audit_log;
CREATE TRIGGER trg_audit_log_no_update
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW
  EXECUTE FUNCTION reject_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_log_no_truncate ON audit_log;
CREATE TRIGGER trg_audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION reject_audit_log_mutation();

ALTER TABLE care_circle ENABLE ROW LEVEL SECURITY;
ALTER TABLE care_circle FORCE ROW LEVEL SECURITY;

ALTER TABLE shared_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_calendar FORCE ROW LEVEL SECURITY;

ALTER TABLE vault_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_items FORCE ROW LEVEL SECURITY;

ALTER TABLE document_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_vault FORCE ROW LEVEL SECURITY;

ALTER TABLE concierge_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE concierge_tasks FORCE ROW LEVEL SECURITY;

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS care_circle_household_isolation ON care_circle;
DROP POLICY IF EXISTS care_circle_household_select ON care_circle;
CREATE POLICY care_circle_household_select ON care_circle
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EmergencyResponder'
    )
  );

DROP POLICY IF EXISTS care_circle_household_insert ON care_circle;
CREATE POLICY care_circle_household_insert ON care_circle
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
    AND actor_role <> 'SeniorOwner'
  );

DROP POLICY IF EXISTS care_circle_household_update ON care_circle;
CREATE POLICY care_circle_household_update ON care_circle
  FOR UPDATE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() = 'SeniorOwner'
      OR (app_current_actor_role() = 'PrimaryCaregiver' AND actor_role <> 'SeniorOwner')
      OR (
        app_current_actor_role() IN ('CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent', 'EmergencyResponder')
        AND actor_role = app_current_actor_role()
        AND invitation_status = 'pending'
      )
    )
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND (
      (app_current_actor_role() = 'SeniorOwner' AND (actor_role <> 'SeniorOwner' OR invitation_status = 'active'))
      OR (app_current_actor_role() = 'PrimaryCaregiver' AND actor_role <> 'SeniorOwner')
      OR (
        app_current_actor_role() IN ('CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent', 'EmergencyResponder')
        AND actor_role = app_current_actor_role()
        AND invitation_status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS care_circle_household_delete ON care_circle;
CREATE POLICY care_circle_household_delete ON care_circle
  FOR DELETE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
    AND actor_role <> 'SeniorOwner'
  );

DROP POLICY IF EXISTS shared_calendar_household_isolation ON shared_calendar;
DROP POLICY IF EXISTS shared_calendar_household_select ON shared_calendar;
CREATE POLICY shared_calendar_household_select ON shared_calendar
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent'
    )
  );

DROP POLICY IF EXISTS shared_calendar_household_insert ON shared_calendar;
CREATE POLICY shared_calendar_household_insert ON shared_calendar
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  );

DROP POLICY IF EXISTS shared_calendar_household_update ON shared_calendar;
CREATE POLICY shared_calendar_household_update ON shared_calendar
  FOR UPDATE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  );

DROP POLICY IF EXISTS shared_calendar_household_delete ON shared_calendar;
CREATE POLICY shared_calendar_household_delete ON shared_calendar
  FOR DELETE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS vault_items_household_zero_knowledge ON vault_items;
DROP POLICY IF EXISTS vault_items_household_select ON vault_items;
CREATE POLICY vault_items_household_select ON vault_items
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS vault_items_household_insert ON vault_items;
CREATE POLICY vault_items_household_insert ON vault_items
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS vault_items_household_update ON vault_items;
CREATE POLICY vault_items_household_update ON vault_items
  FOR UPDATE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS vault_items_household_delete ON vault_items;
CREATE POLICY vault_items_household_delete ON vault_items
  FOR DELETE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
  );

DROP POLICY IF EXISTS document_vault_household_scoped_read ON document_vault;
CREATE POLICY document_vault_household_scoped_read ON document_vault
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND (
      CASE app_current_actor_role()
        WHEN 'PrimaryCaregiver' THEN true
        WHEN 'CaregiverEditor' THEN true
        WHEN 'SeniorOwner' THEN visibility = 'senior_and_caregiver'
        WHEN 'FamilyMember' THEN visibility = 'senior_and_caregiver' AND NOT high_sensitivity
        WHEN 'CareHelper' THEN visibility = 'senior_and_caregiver' AND doc_category IN ('home_guide', 'routine_life_story')
        WHEN 'ConciergeAgent' THEN
          app_current_ticket_id() IS NOT NULL
          AND is_current = true
          AND archived_at IS NULL
          AND agent_context_ok = true
          AND verification_status = 'verified'
          AND ocr_status <> 'blocked_secret_detected'
          AND (NOT high_sensitivity OR document_id = app_current_step_up_document_id())
        WHEN 'EmergencyResponder' THEN
          app_current_break_glass_active() = true
          AND is_current = true
          AND archived_at IS NULL
          AND doc_category IN ('medication_schedule', 'legal_directive', 'insurance_card', 'provider_contact')
        ELSE false
      END
    )
  );

DROP POLICY IF EXISTS document_vault_household_write ON document_vault;
CREATE POLICY document_vault_household_write ON document_vault
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS document_vault_household_update ON document_vault;
CREATE POLICY document_vault_household_update ON document_vault
  FOR UPDATE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS document_vault_household_delete ON document_vault;
CREATE POLICY document_vault_household_delete ON document_vault
  FOR DELETE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
  );

DROP POLICY IF EXISTS concierge_tasks_household_isolation ON concierge_tasks;
DROP POLICY IF EXISTS concierge_tasks_household_select ON concierge_tasks;
CREATE POLICY concierge_tasks_household_select ON concierge_tasks
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper')
      OR (app_current_actor_role() = 'ConciergeAgent' AND ticket_id = app_current_ticket_id())
    )
  );

DROP POLICY IF EXISTS concierge_tasks_household_insert ON concierge_tasks;
CREATE POLICY concierge_tasks_household_insert ON concierge_tasks
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
      OR (app_current_actor_role() = 'ConciergeAgent' AND ticket_id = app_current_ticket_id())
    )
  );

DROP POLICY IF EXISTS concierge_tasks_household_update ON concierge_tasks;
CREATE POLICY concierge_tasks_household_update ON concierge_tasks
  FOR UPDATE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
      OR (app_current_actor_role() = 'ConciergeAgent' AND ticket_id = app_current_ticket_id())
    )
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
      OR (app_current_actor_role() = 'ConciergeAgent' AND ticket_id = app_current_ticket_id())
    )
  );

DROP POLICY IF EXISTS concierge_tasks_household_delete ON concierge_tasks;
CREATE POLICY concierge_tasks_household_delete ON concierge_tasks
  FOR DELETE
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
  );

DROP POLICY IF EXISTS audit_log_household_read ON audit_log;
CREATE POLICY audit_log_household_read ON audit_log
  FOR SELECT
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EmergencyResponder',
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );

DROP POLICY IF EXISTS audit_log_household_append ON audit_log;
CREATE POLICY audit_log_household_append ON audit_log
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'FamilyMember',
      'CareHelper',
      'ConciergeAgent',
      'EmergencyResponder',
      'EnclaveSystem',
      'PrivacyOfficer'
    )
  );

CREATE TABLE IF NOT EXISTS grace_households (
  household_id TEXT PRIMARY KEY,
  account_key TEXT,
  organization_id TEXT,
  care_plan_mode TEXT NOT NULL DEFAULT 'Independent'
    CHECK (care_plan_mode IN ('Independent', 'Collaborative', 'ManagedMemorySupport')),
  vault_mode TEXT NOT NULL DEFAULT 'SeniorFull'
    CHECK (vault_mode IN ('SeniorFull', 'SeniorAutofillOnly')),
  vault_epoch INTEGER NOT NULL DEFAULT 1 CHECK (vault_epoch >= 1),
  enclave_tenant_num INTEGER NOT NULL DEFAULT 1 CHECK (enclave_tenant_num > 0),
  active_phi_stored BOOLEAN NOT NULL DEFAULT TRUE,
  senior_veto_count INTEGER NOT NULL DEFAULT 0 CHECK (senior_veto_count >= 0),
  pending_caregiver_action BOOLEAN NOT NULL DEFAULT FALSE,
  circle_revision INTEGER NOT NULL DEFAULT 0 CHECK (circle_revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (active_phi_stored = TRUE OR (account_key IS NULL AND organization_id IS NULL))
);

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
  )
);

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
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grace_documents_household_status
  ON grace_documents (household_id, quarantine_status, visibility_scope);

CREATE INDEX IF NOT EXISTS idx_grace_concierge_tasks_household_phase
  ON grace_concierge_tasks (household_id, phase);

ALTER TABLE grace_households ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_households FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_care_circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_care_circle_members FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_household_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_log FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_merkle_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_audit_merkle_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_envelopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_envelopes FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_vault_recovery FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_emergency_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_emergency_incidents FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_voice_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_voice_calls FORCE ROW LEVEL SECURITY;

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
        WHEN 'FamilyMember' THEN visibility_scope = 'SeniorAndCaregiver' AND NOT high_sensitivity
        WHEN 'CareHelper' THEN visibility_scope = 'SeniorAndCaregiver' AND doc_category IN ('HomeTroubleshootingGuide', 'CareRoutineAndLifeStory')
        WHEN 'ConciergeAgent' THEN
          agent_context_allowed = true
          AND quarantine_status = 'VerifiedDoc'
          AND NOT high_sensitivity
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
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
  );

DROP POLICY IF EXISTS grace_documents_rls_update ON grace_documents;
CREATE POLICY grace_documents_rls_update ON grace_documents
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

DROP POLICY IF EXISTS grace_documents_rls_delete ON grace_documents;
CREATE POLICY grace_documents_rls_delete ON grace_documents
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer', 'SeniorOwner', 'PrimaryCaregiver')
  );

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
  care_circle,
  shared_calendar,
  vault_items,
  document_vault,
  concierge_tasks,
  grace_households,
  grace_care_circle_members,
  grace_vault_envelopes,
  grace_vault_recovery,
  grace_documents,
  grace_concierge_tasks,
  grace_emergency_incidents,
  grace_concierge_voice_calls
TO grace_app;

GRANT SELECT, INSERT, UPDATE ON grace_household_keys TO grace_app;
REVOKE DELETE, TRUNCATE ON grace_household_keys FROM grace_app, PUBLIC;

GRANT SELECT, INSERT ON audit_log, grace_audit_log, grace_audit_merkle_batches TO grace_app;
GRANT USAGE, SELECT ON SEQUENCE grace_audit_merkle_batches_batch_id_seq TO grace_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log, grace_audit_log, grace_audit_merkle_batches FROM grace_app, PUBLIC;

REVOKE TRUNCATE ON
  care_circle,
  shared_calendar,
  vault_items,
  document_vault,
  concierge_tasks,
  grace_households,
  grace_care_circle_members,
  grace_vault_envelopes,
  grace_vault_recovery,
  grace_documents,
  grace_concierge_tasks,
  grace_emergency_incidents,
  grace_concierge_voice_calls
FROM grace_app, PUBLIC;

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

COMMIT;
