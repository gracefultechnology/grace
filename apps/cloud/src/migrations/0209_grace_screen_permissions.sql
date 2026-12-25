ALTER TABLE grace_care_circle_members
  ADD COLUMN IF NOT EXISTS can_view_screen BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS can_control_screen BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'grace_care_circle_members'
      AND column_name = 'access_level'
  ) THEN
    UPDATE grace_care_circle_members
    SET can_view_screen = access_level IN ('SeeScreen', 'HelpOnScreen'),
        can_control_screen = access_level = 'HelpOnScreen'
    WHERE actor_role NOT IN ('SeniorOwner', 'ConciergeAgent');
  END IF;
END
$$;

ALTER TABLE grace_care_circle_members
  DROP CONSTRAINT IF EXISTS chk_grace_care_circle_access_level,
  DROP COLUMN IF EXISTS access_level,
  DROP COLUMN IF EXISTS benefits_access;

DROP TABLE IF EXISTS grace_benefits_state;
