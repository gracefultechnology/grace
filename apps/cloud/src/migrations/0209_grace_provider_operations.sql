CREATE TABLE IF NOT EXISTS grace_provider_operations (
  operation_id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  vertical TEXT NOT NULL CHECK (vertical IN ('rides', 'grocery', 'bill-pay', 'home-services')),
  action TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  approval_revision INTEGER NOT NULL CHECK (approval_revision > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  quote_ref TEXT NOT NULL DEFAULT '',
  anchor_hash TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  provider_ref TEXT NOT NULL DEFAULT '',
  correlation_id TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (
    phase IN (
      'OpAdmitted',
      'OpDispatching',
      'OpAccepted',
      'OpUncertain',
      'OpConfirmed',
      'OpCompleted',
      'OpFailed',
      'OpCancelled'
    )
  ),
  state_json JSONB NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (household_id, anchor_hash)
);

CREATE INDEX IF NOT EXISTS idx_grace_provider_ops_provider_ref
  ON grace_provider_operations (provider, provider_ref)
  WHERE provider_ref <> '';

CREATE INDEX IF NOT EXISTS idx_grace_provider_ops_household
  ON grace_provider_operations (household_id, vertical, updated_at DESC);

ALTER TABLE grace_provider_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_provider_operations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grace_provider_operations_rls_select ON grace_provider_operations;
CREATE POLICY grace_provider_operations_rls_select ON grace_provider_operations
  FOR SELECT
  TO grace_app
  USING (
    (
      household_id = grace_current_household_id()
      AND app_current_actor_role() IN (
        'SeniorOwner',
        'PrimaryCaregiver',
        'CaregiverEditor',
        'ConciergeAgent',
        'EnclaveSystem',
        'PrivacyOfficer'
      )
    )
    OR (
      app_current_actor_role() = 'EnclaveSystem'
      AND (
        (
          provider_ref <> ''
          AND provider_ref = current_setting('app.current_provider_ref', true)
        )
        OR idempotency_key = current_setting('app.current_operation_key', true)
      )
    )
  );

DROP POLICY IF EXISTS grace_provider_operations_rls_insert ON grace_provider_operations;
CREATE POLICY grace_provider_operations_rls_insert ON grace_provider_operations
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

DROP POLICY IF EXISTS grace_provider_operations_rls_update ON grace_provider_operations;
CREATE POLICY grace_provider_operations_rls_update ON grace_provider_operations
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

DROP POLICY IF EXISTS grace_provider_operations_rls_delete ON grace_provider_operations;
CREATE POLICY grace_provider_operations_rls_delete ON grace_provider_operations
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_provider_event_inbox (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  operation_id TEXT NOT NULL REFERENCES grace_provider_operations(operation_id) ON DELETE CASCADE,
  provider_ref TEXT NOT NULL,
  event_type TEXT NOT NULL,
  observed_status TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  applied BOOLEAN NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, event_id)
);

CREATE INDEX IF NOT EXISTS idx_grace_provider_event_inbox_op
  ON grace_provider_event_inbox (household_id, operation_id, received_at DESC);

ALTER TABLE grace_provider_event_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_provider_event_inbox FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grace_provider_event_inbox_rls_select ON grace_provider_event_inbox;
CREATE POLICY grace_provider_event_inbox_rls_select ON grace_provider_event_inbox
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

DROP POLICY IF EXISTS grace_provider_event_inbox_rls_insert ON grace_provider_event_inbox;
CREATE POLICY grace_provider_event_inbox_rls_insert ON grace_provider_event_inbox
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() = 'EnclaveSystem'
  );

DROP POLICY IF EXISTS grace_provider_event_inbox_rls_delete ON grace_provider_event_inbox;
CREATE POLICY grace_provider_event_inbox_rls_delete ON grace_provider_event_inbox
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

REVOKE ALL ON TABLE grace_provider_operations, grace_provider_event_inbox FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_provider_operations, grace_provider_event_inbox TO grace_app;
REVOKE TRUNCATE ON TABLE grace_provider_operations, grace_provider_event_inbox FROM grace_app, PUBLIC;
