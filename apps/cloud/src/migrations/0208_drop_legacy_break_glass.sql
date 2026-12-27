DELETE FROM grace_care_circle_members WHERE actor_role = 'EmergencyResponder';

DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'grace_care_circle_members'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%EmergencyResponder%'
  LOOP
    EXECUTE format('ALTER TABLE grace_care_circle_members DROP CONSTRAINT %I', v_con.conname);
  END LOOP;

  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'grace_audit_log'::regclass
      AND c.contype = 'c'
      AND (
        pg_get_constraintdef(c.oid) LIKE '%BreakGlass%'
        OR pg_get_constraintdef(c.oid) LIKE '%Emergency%'
        OR pg_get_constraintdef(c.oid) LIKE '%AuditResponder%'
      )
  LOOP
    EXECUTE format('ALTER TABLE grace_audit_log DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_actor_role'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_actor_role
      CHECK (actor_role IN (
        'SeniorOwner',
        'PrimaryCaregiver',
        'CaregiverEditor',
        'FamilyMember',
        'CareHelper',
        'ConciergeAgent'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_care_circle_members'::regclass
      AND conname = 'chk_grace_care_circle_vault_executor_role'
  ) THEN
    ALTER TABLE grace_care_circle_members
      ADD CONSTRAINT chk_grace_care_circle_vault_executor_role
      CHECK (NOT is_vault_executor OR actor_role <> 'ConciergeAgent');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_audit_log'::regclass
      AND conname = 'chk_grace_audit_log_category'
  ) THEN
    ALTER TABLE grace_audit_log
      ADD CONSTRAINT chk_grace_audit_log_category
      CHECK (category IN ('Phi', 'Vault', 'RemoteControl', 'VoiceCall', 'Auth'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grace_audit_log'::regclass
      AND conname = 'chk_grace_audit_log_actor'
  ) THEN
    ALTER TABLE grace_audit_log
      ADD CONSTRAINT chk_grace_audit_log_actor
      CHECK (actor IN (
        'AuditSenior',
        'AuditPrimaryCaregiver',
        'AuditCaregiver',
        'AuditConcierge',
        'AuditEnclaveService'
      ));
  END IF;
END
$$;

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
      'ConciergeAgent'
    )
  );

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
        'ConciergeAgent'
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
        app_current_actor_role() IN ('CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
      )
      OR (
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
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
        app_current_actor_role() IN ('PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper', 'ConciergeAgent')
        AND actor_role = app_current_actor_role()
        AND account_key = grace_current_account_key()
        AND member_status = 'ActiveMember'
        AND invite_token_hash IS NULL
      )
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
      'ConciergeAgent'
    )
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
      'ConciergeAgent'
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
      'ConciergeAgent'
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
      'ConciergeAgent'
    )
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
        AND app_current_actor_role() <> 'ConciergeAgent'
      )
    )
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
        AND app_current_actor_role() <> 'ConciergeAgent'
      )
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem')
      OR (
        grace_current_is_vault_executor()
        AND app_current_actor_role() <> 'ConciergeAgent'
      )
    )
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
        WHEN 'SeniorOwner' THEN
          visibility_scope = 'SeniorAndCaregiver'
          AND quarantine_status NOT IN ('QuarantinedSecret', 'ArchivedDoc')
        WHEN 'FamilyMember' THEN
          visibility_scope = 'SeniorAndCaregiver'
          AND quarantine_status NOT IN ('QuarantinedSecret', 'ArchivedDoc')
          AND (
            NOT high_sensitivity
            OR (step_up_lease_until IS NOT NULL AND step_up_lease_until > NOW())
          )
        WHEN 'CareHelper' THEN
          visibility_scope = 'SeniorAndCaregiver'
          AND quarantine_status NOT IN ('QuarantinedSecret', 'ArchivedDoc')
          AND doc_category IN ('HomeTroubleshootingGuide', 'CareRoutineAndLifeStory')
        WHEN 'ConciergeAgent' THEN
          agent_context_allowed = true
          AND indexed_for_rag = true
          AND quarantine_status = 'VerifiedDoc'
          AND (
            NOT high_sensitivity
            OR (step_up_lease_until IS NOT NULL AND step_up_lease_until > NOW())
          )
        WHEN 'EnclaveSystem' THEN true
        ELSE false
      END
    )
  );

DROP FUNCTION IF EXISTS app_current_break_glass_active();
