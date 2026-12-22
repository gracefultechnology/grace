ALTER TABLE grace_care_circle_members
  DROP CONSTRAINT IF EXISTS chk_grace_care_circle_executor_role;

DROP POLICY IF EXISTS grace_vault_envelopes_rls_select ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_select ON grace_vault_envelopes
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem', 'PrivacyOfficer')
  );

DROP POLICY IF EXISTS grace_vault_envelopes_rls_insert ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_insert ON grace_vault_envelopes
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver')
  );

DROP POLICY IF EXISTS grace_vault_envelopes_rls_update ON grace_vault_envelopes;
CREATE POLICY grace_vault_envelopes_rls_update ON grace_vault_envelopes
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem')
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem')
  );

DROP POLICY IF EXISTS grace_vault_recovery_rls_select ON grace_vault_recovery;
CREATE POLICY grace_vault_recovery_rls_select ON grace_vault_recovery
  FOR SELECT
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
  );
