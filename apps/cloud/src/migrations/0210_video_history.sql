CREATE TABLE IF NOT EXISTS grace_video_history (
  account_key TEXT NOT NULL,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  duration_label TEXT NOT NULL DEFAULT '',
  watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_key, video_id)
);

CREATE INDEX IF NOT EXISTS idx_grace_video_history_account_recent
  ON grace_video_history (account_key, watched_at DESC, video_id ASC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'grace_app') THEN
    ALTER TABLE grace_video_history ENABLE ROW LEVEL SECURITY;
    ALTER TABLE grace_video_history FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS grace_video_history_rls_all ON grace_video_history;
    CREATE POLICY grace_video_history_rls_all ON grace_video_history
      FOR ALL
      TO grace_app
      USING (account_key = current_setting('app.current_account_key', true))
      WITH CHECK (account_key = current_setting('app.current_account_key', true));
    REVOKE ALL ON TABLE grace_video_history FROM PUBLIC;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_video_history TO grace_app;
    REVOKE TRUNCATE ON TABLE grace_video_history FROM grace_app, PUBLIC;
  END IF;
END $$;
