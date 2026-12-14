DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pgaudit') THEN
    CREATE EXTENSION IF NOT EXISTS pgaudit;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_pgaudit') THEN
    CREATE ROLE rds_pgaudit NOLOGIN;
  END IF;
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
  IF to_regclass('public.accounts') IS NOT NULL THEN
    REVOKE ALL ON TABLE public.accounts FROM grace_app;
  END IF;
  IF to_regclass('public.sessions') IS NOT NULL THEN
    REVOKE ALL ON TABLE public.sessions FROM grace_app;
  END IF;
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;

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

DROP POLICY IF EXISTS grace_audit_merkle_batches_rls_insert ON grace_audit_merkle_batches;
CREATE POLICY grace_audit_merkle_batches_rls_insert ON grace_audit_merkle_batches
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() = 'EnclaveSystem'
  );

CREATE OR REPLACE FUNCTION grace_enforce_audit_chain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_seq BIGINT;
  v_hash TEXT;
BEGIN
  SELECT seq, entry_hash_hex INTO v_seq, v_hash
  FROM public.grace_audit_log
  WHERE household_id = NEW.household_id
  ORDER BY seq DESC
  LIMIT 1;
  IF NEW.seq <> COALESCE(v_seq, 0) + 1 OR NEW.prev_hash_hex <> COALESCE(v_hash, repeat('0', 64)) THEN
    RAISE EXCEPTION 'audit entry does not extend the chain';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grace_audit_log_chain ON grace_audit_log;
CREATE TRIGGER trg_grace_audit_log_chain
  BEFORE INSERT ON grace_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION grace_enforce_audit_chain();
