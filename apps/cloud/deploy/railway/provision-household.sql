\set ON_ERROR_STOP on

BEGIN;

DO $$
BEGIN
  IF current_database() <> 'grace_pilot' THEN
    RAISE EXCEPTION 'Pilot households belong in the grace_pilot database';
  END IF;
END
$$;

INSERT INTO grace_households (household_id, account_key)
VALUES (:'household_id', :'senior_account_id');

INSERT INTO grace_household_keys (household_id, kms_key_arn)
VALUES (:'household_id', 'alias/grace-hdek-' || :'household_id');

INSERT INTO grace_care_circle_members (
  household_id, member_id, actor_role, member_status, invited_by, account_key, display_name
)
VALUES (
  :'household_id', 'senior', 'SeniorOwner', 'ActiveMember', 'pilot-operator', :'senior_account_id',
  NULLIF(BTRIM(:'senior_first_name'), '')
);

COMMIT;
