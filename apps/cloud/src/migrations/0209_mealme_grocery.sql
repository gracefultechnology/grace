CREATE TABLE IF NOT EXISTS grace_grocery_delivery_preferences (
  household_id TEXT PRIMARY KEY REFERENCES grace_households(household_id) ON DELETE CASCADE,
  delivery_address TEXT NOT NULL DEFAULT '',
  dropoff_preference TEXT NOT NULL DEFAULT 'LeaveAtDoor',
  delivery_note TEXT NOT NULL DEFAULT '',
  preferred_grocery_store_id TEXT NOT NULL DEFAULT '',
  preferred_meal_store_id TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  street_num TEXT NOT NULL DEFAULT '',
  street_name TEXT NOT NULL DEFAULT '',
  apt_num TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  zipcode TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'US',
  access_code_sealed TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE grace_grocery_delivery_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_grocery_delivery_preferences FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_grocery_delivery_preferences_rls_select ON grace_grocery_delivery_preferences;
CREATE POLICY grace_grocery_delivery_preferences_rls_select ON grace_grocery_delivery_preferences
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_delivery_preferences_rls_insert ON grace_grocery_delivery_preferences;
CREATE POLICY grace_grocery_delivery_preferences_rls_insert ON grace_grocery_delivery_preferences
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_delivery_preferences_rls_update ON grace_grocery_delivery_preferences;
CREATE POLICY grace_grocery_delivery_preferences_rls_update ON grace_grocery_delivery_preferences
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_delivery_preferences_rls_delete ON grace_grocery_delivery_preferences;
CREATE POLICY grace_grocery_delivery_preferences_rls_delete ON grace_grocery_delivery_preferences
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_grocery_payment_methods (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  payment_method_id TEXT NOT NULL,
  brand TEXT NOT NULL,
  last4 TEXT NOT NULL CHECK (last4 ~ '^[0-9]{4}$'),
  exp_month INTEGER CHECK (exp_month IS NULL OR (exp_month >= 1 AND exp_month <= 12)),
  exp_year INTEGER CHECK (exp_year IS NULL OR (exp_year >= 2024 AND exp_year <= 2100)),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, payment_method_id)
);

ALTER TABLE grace_grocery_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_grocery_payment_methods FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_grocery_payment_methods_rls_select ON grace_grocery_payment_methods;
CREATE POLICY grace_grocery_payment_methods_rls_select ON grace_grocery_payment_methods
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_payment_methods_rls_insert ON grace_grocery_payment_methods;
CREATE POLICY grace_grocery_payment_methods_rls_insert ON grace_grocery_payment_methods
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_payment_methods_rls_update ON grace_grocery_payment_methods;
CREATE POLICY grace_grocery_payment_methods_rls_update ON grace_grocery_payment_methods
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_grocery_payment_methods_rls_delete ON grace_grocery_payment_methods;
CREATE POLICY grace_grocery_payment_methods_rls_delete ON grace_grocery_payment_methods
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('SeniorOwner', 'PrimaryCaregiver', 'EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_mealme_orders (
  mealme_order_id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  store_id TEXT NOT NULL DEFAULT '',
  store_name TEXT NOT NULL DEFAULT '',
  menu_id TEXT NOT NULL DEFAULT '',
  quote_hash TEXT NOT NULL DEFAULT '',
  payment_method_id TEXT NOT NULL DEFAULT '',
  quote_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (household_id, order_id)
);

ALTER TABLE grace_mealme_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_mealme_orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_mealme_orders_rls_select ON grace_mealme_orders;
CREATE POLICY grace_mealme_orders_rls_select ON grace_mealme_orders
  FOR SELECT
  TO grace_app
  USING (
    app_current_actor_role() = 'EnclaveSystem'
    OR (
      household_id = grace_current_household_id()
      AND app_current_actor_role() IN (
        'SeniorOwner',
        'PrimaryCaregiver',
        'CaregiverEditor',
        'ConciergeAgent'
      )
    )
  );
DROP POLICY IF EXISTS grace_mealme_orders_rls_insert ON grace_mealme_orders;
CREATE POLICY grace_mealme_orders_rls_insert ON grace_mealme_orders
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_mealme_orders_rls_update ON grace_mealme_orders;
CREATE POLICY grace_mealme_orders_rls_update ON grace_mealme_orders
  FOR UPDATE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  )
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN (
      'SeniorOwner',
      'PrimaryCaregiver',
      'CaregiverEditor',
      'ConciergeAgent',
      'EnclaveSystem'
    )
  );
DROP POLICY IF EXISTS grace_mealme_orders_rls_delete ON grace_mealme_orders;
CREATE POLICY grace_mealme_orders_rls_delete ON grace_mealme_orders
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

CREATE TABLE IF NOT EXISTS grace_mealme_webhook_events (
  household_id TEXT NOT NULL REFERENCES grace_households(household_id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL,
  mealme_order_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, dedupe_key)
);

ALTER TABLE grace_mealme_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE grace_mealme_webhook_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS grace_mealme_webhook_events_rls_select ON grace_mealme_webhook_events;
CREATE POLICY grace_mealme_webhook_events_rls_select ON grace_mealme_webhook_events
  FOR SELECT
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );
DROP POLICY IF EXISTS grace_mealme_webhook_events_rls_insert ON grace_mealme_webhook_events;
CREATE POLICY grace_mealme_webhook_events_rls_insert ON grace_mealme_webhook_events
  FOR INSERT
  TO grace_app
  WITH CHECK (
    household_id = grace_current_household_id()
    AND app_current_actor_role() = 'EnclaveSystem'
  );
DROP POLICY IF EXISTS grace_mealme_webhook_events_rls_delete ON grace_mealme_webhook_events;
CREATE POLICY grace_mealme_webhook_events_rls_delete ON grace_mealme_webhook_events
  FOR DELETE
  TO grace_app
  USING (
    household_id = grace_current_household_id()
    AND app_current_actor_role() IN ('EnclaveSystem', 'PrivacyOfficer')
  );

REVOKE ALL ON TABLE grace_grocery_delivery_preferences, grace_grocery_payment_methods, grace_mealme_orders, grace_mealme_webhook_events FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE grace_grocery_delivery_preferences, grace_grocery_payment_methods, grace_mealme_orders, grace_mealme_webhook_events TO grace_app;
REVOKE TRUNCATE ON TABLE grace_grocery_delivery_preferences, grace_grocery_payment_methods, grace_mealme_orders, grace_mealme_webhook_events FROM grace_app, PUBLIC;
