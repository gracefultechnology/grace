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
CREATE POLICY care_circle_household_isolation ON care_circle
  FOR ALL
  TO grace_app
  USING (household_id = app_current_household_id())
  WITH CHECK (household_id = app_current_household_id());

DROP POLICY IF EXISTS shared_calendar_household_isolation ON shared_calendar;
CREATE POLICY shared_calendar_household_isolation ON shared_calendar
  FOR ALL
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND COALESCE(app_current_actor_role(), '') <> 'EmergencyResponder'
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'ConciergeAgent')
  );

DROP POLICY IF EXISTS vault_items_household_zero_knowledge ON vault_items;
CREATE POLICY vault_items_household_zero_knowledge ON vault_items
  FOR ALL
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper')
  )
  WITH CHECK (
    household_id = app_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor')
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
CREATE POLICY concierge_tasks_household_isolation ON concierge_tasks
  FOR ALL
  TO grace_app
  USING (
    household_id = app_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper')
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

DROP POLICY IF EXISTS audit_log_household_read ON audit_log;
CREATE POLICY audit_log_household_read ON audit_log
  FOR SELECT
  TO grace_app
  USING (household_id = app_current_household_id());

DROP POLICY IF EXISTS audit_log_household_append ON audit_log;
CREATE POLICY audit_log_household_append ON audit_log
  FOR INSERT
  TO grace_app
  WITH CHECK (household_id = app_current_household_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON
  care_circle,
  shared_calendar,
  vault_items,
  document_vault,
  concierge_tasks
TO grace_app;

GRANT SELECT, INSERT ON audit_log TO grace_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM grace_app;

COMMIT;
