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

CREATE INDEX IF NOT EXISTS idx_grace_documents_household_status
  ON grace_documents (household_id, quarantine_status, visibility_scope);

CREATE INDEX IF NOT EXISTS idx_grace_concierge_tasks_household_phase
  ON grace_concierge_tasks (household_id, phase);

ALTER TABLE grace_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_documents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_documents_rls_isolation ON grace_documents;
CREATE POLICY grace_documents_rls_isolation ON grace_documents
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));

ALTER TABLE grace_concierge_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_concierge_tasks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_concierge_tasks_rls_isolation ON grace_concierge_tasks;
CREATE POLICY grace_concierge_tasks_rls_isolation ON grace_concierge_tasks
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));

ALTER TABLE grace_emergency_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_emergency_incidents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_emergency_incidents_rls_isolation ON grace_emergency_incidents;
CREATE POLICY grace_emergency_incidents_rls_isolation ON grace_emergency_incidents
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));
