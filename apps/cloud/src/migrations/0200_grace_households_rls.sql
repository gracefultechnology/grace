CREATE TABLE IF NOT EXISTS grace_households (
  household_id TEXT PRIMARY KEY,
  account_key TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  care_plan_mode TEXT NOT NULL DEFAULT 'Independent'
    CHECK (care_plan_mode IN ('Independent', 'Collaborative', 'ManagedMemorySupport')),
  vault_mode TEXT NOT NULL DEFAULT 'SeniorFull'
    CHECK (vault_mode IN ('SeniorFull', 'SeniorAutofillOnly')),
  enclave_tenant_num INTEGER NOT NULL DEFAULT 1 CHECK (enclave_tenant_num > 0),
  active_phi_stored BOOLEAN NOT NULL DEFAULT TRUE,
  senior_veto_count INTEGER NOT NULL DEFAULT 0 CHECK (senior_veto_count >= 0),
  pending_caregiver_action BOOLEAN NOT NULL DEFAULT FALSE,
  circle_revision INTEGER NOT NULL DEFAULT 0 CHECK (circle_revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, member_id)
);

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
CREATE POLICY grace_households_rls_isolation ON grace_households
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));

ALTER TABLE grace_care_circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_care_circle_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_care_circle_members_rls_isolation ON grace_care_circle_members;
CREATE POLICY grace_care_circle_members_rls_isolation ON grace_care_circle_members
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));

ALTER TABLE grace_household_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_household_keys_rls_isolation ON grace_household_keys;
CREATE POLICY grace_household_keys_rls_isolation ON grace_household_keys
  FOR ALL
  USING (household_id = NULLIF(current_setting('app.current_household_id', true), ''))
  WITH CHECK (household_id = NULLIF(current_setting('app.current_household_id', true), ''));
