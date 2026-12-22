CREATE TABLE IF NOT EXISTS grace_household_media (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  media_id TEXT NOT NULL CHECK (media_id ~ '^[A-Za-z0-9-]{8,64}$'),
  sender_member_id TEXT NOT NULL CHECK (length(sender_member_id) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('HouseholdPhoto', 'HouseholdPaper')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  byte_count INTEGER NOT NULL CHECK (byte_count BETWEEN 1 AND 20971520),
  sha256_hex TEXT NOT NULL CHECK (sha256_hex ~ '^[0-9a-f]{64}$'),
  state TEXT NOT NULL CHECK (state IN ('MediaExpected', 'MediaAvailable', 'MediaQuarantined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available_at TIMESTAMPTZ,
  object_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  PRIMARY KEY (household_id, media_id),
  CHECK ((content_type = 'application/pdf') = (kind = 'HouseholdPaper')),
  CHECK ((state = 'MediaAvailable') = (available_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS grace_household_media_receipts (
  household_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  member_id TEXT NOT NULL CHECK (length(member_id) > 0),
  device_id TEXT NOT NULL CHECK (length(device_id) BETWEEN 1 AND 128),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, media_id, member_id, device_id),
  FOREIGN KEY (household_id, media_id) REFERENCES grace_household_media(household_id, media_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS grace_household_media_purges (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  object_id UUID NOT NULL,
  media_id TEXT NOT NULL CHECK (media_id ~ '^[A-Za-z0-9-]{8,64}$'),
  removed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, object_id)
);

CREATE INDEX IF NOT EXISTS idx_grace_household_media_available
  ON grace_household_media (household_id, available_at DESC, media_id)
  WHERE state = 'MediaAvailable';

ALTER TABLE grace_household_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_media FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_household_media_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_media_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE grace_household_media_purges ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_household_media_purges FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grace_household_media_rls_select ON grace_household_media;
CREATE POLICY grace_household_media_rls_select ON grace_household_media
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      (kind = 'HouseholdPhoto' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'CareHelper'))
      OR (kind = 'HouseholdPaper' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor'))
      OR app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
    )
  );

DROP POLICY IF EXISTS grace_household_media_rls_insert ON grace_household_media;
CREATE POLICY grace_household_media_rls_insert ON grace_household_media
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      (kind = 'HouseholdPhoto' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember'))
      OR (kind = 'HouseholdPaper' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor'))
    )
  );

DROP POLICY IF EXISTS grace_household_media_rls_update ON grace_household_media;
CREATE POLICY grace_household_media_rls_update ON grace_household_media
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND (
      (kind = 'HouseholdPhoto' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember'))
      OR (kind = 'HouseholdPaper' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor'))
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND (
      (kind = 'HouseholdPhoto' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember'))
      OR (kind = 'HouseholdPaper' AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor'))
    )
  );

DROP POLICY IF EXISTS grace_household_media_rls_delete ON grace_household_media;
CREATE POLICY grace_household_media_rls_delete ON grace_household_media
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'CaregiverEditor', 'FamilyMember', 'EnclaveSystem', 'PrivacyOfficer')
  );

DROP POLICY IF EXISTS grace_household_media_receipts_rls_select ON grace_household_media_receipts;
CREATE POLICY grace_household_media_receipts_rls_select ON grace_household_media_receipts
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND EXISTS (
      SELECT 1 FROM grace_household_media item
      WHERE item.household_id = grace_household_media_receipts.household_id
        AND item.media_id = grace_household_media_receipts.media_id
        AND item.state = 'MediaAvailable'
    )
  );

DROP POLICY IF EXISTS grace_household_media_receipts_rls_insert ON grace_household_media_receipts;
CREATE POLICY grace_household_media_receipts_rls_insert ON grace_household_media_receipts
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND EXISTS (
      SELECT 1 FROM grace_household_media item
      WHERE item.household_id = grace_household_media_receipts.household_id
        AND item.media_id = grace_household_media_receipts.media_id
        AND item.state = 'MediaAvailable'
    )
    AND app_current_actor_role() <> 'EnclaveSystem'
  );

DROP POLICY IF EXISTS grace_household_media_purges_rls ON grace_household_media_purges;
CREATE POLICY grace_household_media_purges_rls ON grace_household_media_purges
  FOR ALL
  TO grace_app
  USING (household_id = grace_current_household_id() AND app_current_actor_role() = 'EnclaveSystem')
  WITH CHECK (household_id = grace_current_household_id() AND app_current_actor_role() = 'EnclaveSystem');

REVOKE ALL ON TABLE grace_household_media, grace_household_media_receipts, grace_household_media_purges FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_household_media TO grace_app;
GRANT SELECT, INSERT ON TABLE grace_household_media_receipts TO grace_app;
GRANT SELECT, INSERT, DELETE ON TABLE grace_household_media_purges TO grace_app;
REVOKE TRUNCATE ON TABLE grace_household_media, grace_household_media_receipts, grace_household_media_purges FROM grace_app, PUBLIC;
