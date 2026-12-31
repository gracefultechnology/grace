DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'grace_care_circle_members'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%member_status%RevokedMember%'
  LOOP
    EXECUTE format('ALTER TABLE grace_care_circle_members DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END
$$;

ALTER TABLE grace_care_circle_members
  ADD CONSTRAINT grace_care_circle_members_member_status_check
  CHECK (member_status IN ('InvitedMember', 'WaitingForHerYes', 'ActiveMember', 'RevokedMember'));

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
      AND member_status IN ('WaitingForHerYes', 'ActiveMember', 'RevokedMember')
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
        AND member_status IN ('WaitingForHerYes', 'ActiveMember')
        AND invite_token_hash IS NULL
      )
    )
  );
