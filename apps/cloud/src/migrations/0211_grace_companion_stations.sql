DO $$
DECLARE
  constraint_rec RECORD;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'grace_companion_sync'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%area%'
  LOOP
    EXECUTE format('ALTER TABLE grace_companion_sync DROP CONSTRAINT IF EXISTS %I', constraint_rec.conname);
  END LOOP;

  ALTER TABLE grace_companion_sync
    ADD CONSTRAINT chk_grace_companion_sync_area
    CHECK (area IN ('digest', 'calendar', 'services', 'notifications', 'pairing', 'media', 'stations'));
END
$$;
