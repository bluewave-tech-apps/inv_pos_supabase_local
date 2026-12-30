-- =============================================================================
-- Migration: 20261209000001_tenant_context_core_schema
-- Centralized Tenant Context Resolution, Multi-Schema Routing & Support Sessions
-- =============================================================================

-- 1. Extend bluewave_core.tenant_deployments with explicit schema_name & dedicated_schema mode
ALTER TABLE bluewave_core.tenant_deployments
  ADD COLUMN IF NOT EXISTS schema_name text;

ALTER TABLE bluewave_core.tenant_deployments
  DROP CONSTRAINT IF EXISTS tenant_deployments_deployment_mode_check;

ALTER TABLE bluewave_core.tenant_deployments
  ADD CONSTRAINT tenant_deployments_deployment_mode_check
  CHECK (deployment_mode = ANY (ARRAY['manual_pending'::text, 'shared_schema'::text, 'dedicated_schema'::text, 'dedicated_db'::text]));

ALTER TABLE bluewave_core.tenant_deployments
  DROP CONSTRAINT IF EXISTS tenant_deployments_schema_name_check;

ALTER TABLE bluewave_core.tenant_deployments
  ADD CONSTRAINT tenant_deployments_schema_name_check
  CHECK (
    schema_name IS NULL
    OR schema_name = 'public'
    OR schema_name ~ '^tenant_[a-z0-9][a-z0-9_]{2,55}$'
  );

ALTER TABLE bluewave_core.tenants
  DROP CONSTRAINT IF EXISTS tenants_tenant_schema_name_check;

ALTER TABLE bluewave_core.tenants
  ADD CONSTRAINT tenants_tenant_schema_name_check
  CHECK (
    tenant_schema_name IS NULL
    OR tenant_schema_name ~ '^tenant_[a-z0-9][a-z0-9_]{2,55}$'
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_deployments_dedicated_schema
  ON bluewave_core.tenant_deployments (schema_name)
  WHERE schema_name IS NOT NULL AND schema_name <> 'public';

CREATE INDEX IF NOT EXISTS idx_tenant_deployments_external_company_id
  ON bluewave_core.tenant_deployments (external_company_id)
  WHERE external_company_id IS NOT NULL;

-- 2. Create bluewave_core.tenant_users (authoritative user -> parent_tenant_id directory)
CREATE TABLE IF NOT EXISTS bluewave_core.tenant_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL UNIQUE,
  parent_tenant_id uuid NOT NULL REFERENCES bluewave_core.tenants(id) ON DELETE RESTRICT,
  user_type text NOT NULL CHECK (user_type IN ('tenant_owner', 'tenant_admin', 'tenant_user')),
  external_employee_id bigint,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended', 'deactivated', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_users_parent_tenant_status
  ON bluewave_core.tenant_users (parent_tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_tenant_users_parent_emp
  ON bluewave_core.tenant_users (parent_tenant_id, external_employee_id)
  WHERE external_employee_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_tenant_users_set_updated_at ON bluewave_core.tenant_users;
CREATE TRIGGER trg_tenant_users_set_updated_at
  BEFORE UPDATE ON bluewave_core.tenant_users
  FOR EACH ROW
  EXECUTE FUNCTION bluewave_core.set_updated_at();

-- Prevent dependent users from changing their parent_tenant_id or auth_user_id
CREATE OR REPLACE FUNCTION bluewave_core.prevent_tenant_user_reparenting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'bluewave_core', 'public', 'extensions'
AS $function$
BEGIN
  IF (OLD.parent_tenant_id IS DISTINCT FROM NEW.parent_tenant_id)
     OR (OLD.auth_user_id IS DISTINCT FROM NEW.auth_user_id) THEN
    IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin')
       AND NOT bluewave_core.has_platform_permission('tenants.update') THEN
      RAISE EXCEPTION 'FORBIDDEN: Dependent users cannot change their parent tenant'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_tenant_users_prevent_reparent ON bluewave_core.tenant_users;
CREATE TRIGGER trg_tenant_users_prevent_reparent
  BEFORE UPDATE ON bluewave_core.tenant_users
  FOR EACH ROW
  EXECUTE FUNCTION bluewave_core.prevent_tenant_user_reparenting();

ALTER TABLE bluewave_core.tenant_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_tenant_users_service_all ON bluewave_core.tenant_users;
CREATE POLICY p_tenant_users_service_all
  ON bluewave_core.tenant_users
  AS PERMISSIVE FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS p_tenant_users_self_select ON bluewave_core.tenant_users;
CREATE POLICY p_tenant_users_self_select
  ON bluewave_core.tenant_users
  AS PERMISSIVE FOR SELECT
  TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR bluewave_core.has_platform_permission('tenants.view')
  );

DROP POLICY IF EXISTS p_tenant_users_platform_write ON bluewave_core.tenant_users;
CREATE POLICY p_tenant_users_platform_write
  ON bluewave_core.tenant_users
  AS PERMISSIVE FOR ALL
  TO authenticated
  USING (bluewave_core.has_platform_permission('tenants.update'))
  WITH CHECK (bluewave_core.has_platform_permission('tenants.update'));

-- 3. Create bluewave_core.tenant_support_sessions (audited platform admin support access)
CREATE TABLE IF NOT EXISTS bluewave_core.tenant_support_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_user_id uuid NOT NULL REFERENCES bluewave_core.platform_users(id) ON DELETE RESTRICT,
  target_tenant_id uuid NOT NULL REFERENCES bluewave_core.tenants(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(trim(reason)) >= 5),
  access_level text NOT NULL DEFAULT 'read_only' CHECK (access_level IN ('read_only', 'support_write')),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_support_sessions_active
  ON bluewave_core.tenant_support_sessions (platform_user_id, target_tenant_id, expires_at)
  WHERE revoked_at IS NULL;

ALTER TABLE bluewave_core.tenant_support_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_tenant_support_sessions_service_all ON bluewave_core.tenant_support_sessions;
CREATE POLICY p_tenant_support_sessions_service_all
  ON bluewave_core.tenant_support_sessions
  AS PERMISSIVE FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS p_tenant_support_sessions_admin_select ON bluewave_core.tenant_support_sessions;
CREATE POLICY p_tenant_support_sessions_admin_select
  ON bluewave_core.tenant_support_sessions
  AS PERMISSIVE FOR SELECT
  TO authenticated
  USING (
    bluewave_core.has_platform_permission('tenants.view')
    OR bluewave_core.has_platform_permission('support.view')
  );

DROP POLICY IF EXISTS p_tenant_support_sessions_admin_write ON bluewave_core.tenant_support_sessions;
CREATE POLICY p_tenant_support_sessions_admin_write
  ON bluewave_core.tenant_support_sessions
  AS PERMISSIVE FOR ALL
  TO authenticated
  USING (
    bluewave_core.has_platform_permission('support.manage')
    OR bluewave_core.has_platform_permission('tenants.update')
  )
  WITH CHECK (
    bluewave_core.has_platform_permission('support.manage')
    OR bluewave_core.has_platform_permission('tenants.update')
  );

-- 4. Extend tenant_settings & notification_events + seed notification_templates
ALTER TABLE bluewave_core.tenant_settings
  ADD COLUMN IF NOT EXISTS notify_staff_operational_alerts boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS expiry_warning_days integer[] NOT NULL DEFAULT ARRAY[7, 3, 0];

ALTER TABLE bluewave_core.notification_events
  ADD COLUMN IF NOT EXISTS dedup_key text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bw_notification_events_dedup_key
  ON bluewave_core.notification_events (dedup_key)
  WHERE dedup_key IS NOT NULL;

INSERT INTO bluewave_core.notification_templates (
  code, name, event_type, subject_template, body_template, default_channels, is_active
)
VALUES
  ('subscription_expiring_soon', 'Subscription Expiring Soon', 'subscription.expiring_soon', 'Subscription Expiring Soon', 'Your subscription plan {{plan_name}} expires in {{remaining_days}} day(s).', ARRAY['in_app','email'], true),
  ('subscription_expires_today', 'Subscription Expires Today', 'subscription.expires_today', 'Subscription Expires Today', 'Your subscription plan {{plan_name}} expires today.', ARRAY['in_app','email'], true),
  ('subscription_expired', 'Subscription Expired', 'subscription.expired', 'Subscription Expired', 'Your subscription plan {{plan_name}} has expired.', ARRAY['in_app','email'], true),
  ('subscription_renewed', 'Subscription Renewed', 'subscription.renewed', 'Subscription Renewed', 'Your subscription plan {{plan_name}} has been renewed.', ARRAY['in_app','email'], true),
  ('payment_pending', 'Subscription Payment Pending', 'payment.pending', 'Subscription Payment Pending', 'A subscription payment is pending for {{company_name}}.', ARRAY['in_app','email'], true),
  ('payment_failed', 'Subscription Payment Failed', 'payment.failed', 'Subscription Payment Failed', 'Your recent subscription payment failed.', ARRAY['in_app','email'], true),
  ('tenant_suspended', 'Tenant Account Suspended', 'tenant.suspended', 'Workspace Suspended', 'Your workspace has been suspended.', ARRAY['in_app','email'], true),
  ('tenant_reactivated', 'Tenant Account Reactivated', 'tenant.reactivated', 'Workspace Reactivated', 'Your workspace has been reactivated.', ARRAY['in_app','email'], true),
  ('schema_provisioning_failed', 'Tenant Schema Provisioning Failed', 'schema.provisioning_failed', 'Workspace Provisioning Failed', 'Workspace provisioning encountered an issue.', ARRAY['in_app','email'], true),
  ('schema_unavailable', 'Tenant Schema Unavailable', 'schema.unavailable', 'Workspace Temporarily Unavailable', 'The workspace schema is currently unavailable.', ARRAY['in_app','email'], true),
  ('subscription_plan_changed', 'Subscription Plan Changed', 'subscription.plan_changed', 'Subscription Plan Updated', 'Your subscription plan has changed to {{plan_name}}.', ARRAY['in_app','email'], true)
ON CONFLICT (code) DO NOTHING;

-- 5. PostgreSQL Helper: validate_tenant_schema_ready
CREATE OR REPLACE FUNCTION bluewave_core.validate_tenant_schema_ready(p_schema_name text)
RETURNS TABLE(
  valid_name boolean,
  schema_exists boolean,
  missing_tables text[],
  is_ready boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'information_schema'
AS $function$
DECLARE
  v_valid_name boolean := false;
  v_schema_exists boolean := false;
  v_missing text[] := ARRAY[]::text[];
  v_required text[] := ARRAY['companies', 'branches', 'employees', 'roles', 'app_notifications'];
BEGIN
  IF p_schema_name IS NULL OR length(trim(p_schema_name)) = 0 THEN
    RETURN QUERY SELECT false, false, v_required, false;
    RETURN;
  END IF;

  v_valid_name := (p_schema_name ~ '^(public|tenant_[a-z0-9][a-z0-9_]{2,55})$');
  IF NOT v_valid_name THEN
    RETURN QUERY SELECT false, false, v_required, false;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.schemata s
    WHERE s.schema_name = p_schema_name
  )
  INTO v_schema_exists;

  IF NOT v_schema_exists THEN
    RETURN QUERY SELECT true, false, v_required, false;
    RETURN;
  END IF;

  SELECT COALESCE(array_agg(req.tbl ORDER BY req.tbl), ARRAY[]::text[])
  INTO v_missing
  FROM unnest(v_required) AS req(tbl)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.tables t
    WHERE t.table_schema = p_schema_name
      AND t.table_name = req.tbl
      AND t.table_type = 'BASE TABLE'
  );

  RETURN QUERY SELECT true, true, v_missing, (cardinality(v_missing) = 0);
END;
$function$;

REVOKE ALL ON FUNCTION bluewave_core.validate_tenant_schema_ready(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION bluewave_core.validate_tenant_schema_ready(text) TO service_role;

-- 6. PostgreSQL Helper: resolve_user_tenant_context_raw (single round-trip, server-only)
CREATE OR REPLACE FUNCTION bluewave_core.resolve_user_tenant_context_raw(
  p_auth_user_id uuid,
  p_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'bluewave_core', 'public', 'pg_catalog'
AS $function$
DECLARE
  v_platform_user jsonb := NULL;
  v_tenant_user jsonb := NULL;
  v_tenant_id uuid := NULL;
  v_tenant jsonb := NULL;
  v_deployment jsonb := NULL;
  v_settings jsonb := NULL;
  v_status_history jsonb := NULL;
  v_subscription jsonb := NULL;
  v_latest_payment jsonb := NULL;
  v_latest_invoice jsonb := NULL;
  v_registration jsonb := NULL;
  v_pu_id uuid := NULL;
  v_roles text[] := ARRAY[]::text[];
  v_perms text[] := ARRAY[]::text[];
BEGIN
  IF p_auth_user_id IS NULL THEN
    RETURN jsonb_build_object('authenticated', false);
  END IF;

  -- Check active platform administrator
  SELECT pu.id
  INTO v_pu_id
  FROM bluewave_core.platform_users pu
  WHERE pu.auth_user_id = p_auth_user_id
    AND pu.is_active = true
    AND pu.status = 'active'
  LIMIT 1;

  IF v_pu_id IS NOT NULL THEN
    SELECT COALESCE(array_agg(DISTINCT pr.code), ARRAY[]::text[])
    INTO v_roles
    FROM bluewave_core.platform_user_roles pur
    JOIN bluewave_core.platform_roles pr ON pr.id = pur.role_id
    WHERE pur.platform_user_id = v_pu_id
      AND pr.is_active = true;

    SELECT COALESCE(array_agg(DISTINCT pp.code), ARRAY[]::text[])
    INTO v_perms
    FROM bluewave_core.platform_user_roles pur
    JOIN bluewave_core.platform_roles pr ON pr.id = pur.role_id
    JOIN bluewave_core.platform_role_permissions prp ON prp.role_id = pr.id
    JOIN bluewave_core.platform_permissions pp ON pp.id = prp.permission_id
    WHERE pur.platform_user_id = v_pu_id
      AND pr.is_active = true;

    SELECT jsonb_build_object(
      'id', pu.id,
      'auth_user_id', pu.auth_user_id,
      'email', pu.email,
      'full_name', pu.full_name,
      'status', pu.status,
      'is_active', pu.is_active,
      'roles', to_jsonb(v_roles),
      'permissions', to_jsonb(v_perms)
    )
    INTO v_platform_user
    FROM bluewave_core.platform_users pu
    WHERE pu.id = v_pu_id;
  END IF;

  -- Resolve tenant_user directory entry first
  SELECT to_jsonb(tu.*), tu.parent_tenant_id
  INTO v_tenant_user, v_tenant_id
  FROM bluewave_core.tenant_users tu
  WHERE tu.auth_user_id = p_auth_user_id
  LIMIT 1;

  -- Fallback to direct tenant owner lookup if tenant_users not yet populated
  IF v_tenant_id IS NULL THEN
    SELECT t.id
    INTO v_tenant_id
    FROM bluewave_core.tenants t
    WHERE t.owner_auth_user_id = p_auth_user_id
    ORDER BY t.created_at DESC
    LIMIT 1;
  END IF;

  IF v_tenant_id IS NOT NULL THEN
    SELECT to_jsonb(t.*)
    INTO v_tenant
    FROM bluewave_core.tenants t
    WHERE t.id = v_tenant_id;

    SELECT to_jsonb(td.*)
    INTO v_deployment
    FROM bluewave_core.tenant_deployments td
    WHERE td.tenant_id = v_tenant_id
    LIMIT 1;

    SELECT to_jsonb(ts.*)
    INTO v_settings
    FROM bluewave_core.tenant_settings ts
    WHERE ts.tenant_id = v_tenant_id
    LIMIT 1;

    SELECT jsonb_build_object(
      'from_status', h.from_status,
      'to_status', h.to_status,
      'reason', h.reason,
      'created_at', h.created_at
    )
    INTO v_status_history
    FROM bluewave_core.tenant_status_history h
    WHERE h.tenant_id = v_tenant_id
    ORDER BY h.created_at DESC
    LIMIT 1;

    SELECT jsonb_build_object(
      'id', s.id,
      'tenant_id', s.tenant_id,
      'plan_id', s.plan_id,
      'plan_version_id', s.plan_version_id,
      'plan_code', p.code,
      'plan_name', p.name,
      'pricing_model', p.pricing_model,
      'trial_days', p.trial_days,
      'billing_interval_code', s.billing_interval_code,
      'interval_months', bi.months_count,
      'currency_code', trim(s.currency_code),
      'is_primary', s.is_primary,
      'status', s.status,
      'current_period_start', s.current_period_start,
      'current_period_end', s.current_period_end,
      'trial_start_at', s.trial_start_at,
      'trial_end_at', s.trial_end_at,
      'grace_until', s.grace_until,
      'cancel_at_period_end', s.cancel_at_period_end,
      'cancelled_at', s.cancelled_at,
      'ended_at', s.ended_at,
      'created_at', s.created_at,
      'updated_at', s.updated_at
    )
    INTO v_subscription
    FROM bluewave_core.subscriptions s
    JOIN bluewave_core.plans p ON p.id = s.plan_id
    LEFT JOIN bluewave_core.billing_intervals bi ON bi.code = s.billing_interval_code
    WHERE s.tenant_id = v_tenant_id
    ORDER BY
      s.is_primary DESC,
      CASE
        WHEN s.status IN ('active', 'trialing', 'past_due', 'incomplete', 'paused') THEN 0
        WHEN s.status = 'cancelled' THEN 1
        ELSE 2
      END ASC,
      s.current_period_end DESC,
      s.created_at DESC
    LIMIT 1;

    SELECT jsonb_build_object(
      'id', pay.id,
      'status', pay.status,
      'amount', pay.amount,
      'currency_code', trim(pay.currency_code),
      'received_at', pay.received_at,
      'created_at', pay.created_at
    )
    INTO v_latest_payment
    FROM bluewave_core.payments pay
    WHERE pay.tenant_id = v_tenant_id
    ORDER BY pay.created_at DESC
    LIMIT 1;

    SELECT jsonb_build_object(
      'id', inv.id,
      'invoice_number', inv.invoice_number,
      'status', inv.status,
      'amount_due', inv.amount_due,
      'due_at', inv.due_at
    )
    INTO v_latest_invoice
    FROM bluewave_core.invoices inv
    WHERE inv.tenant_id = v_tenant_id
      AND inv.status IN ('open', 'partially_paid', 'overdue', 'uncollectible')
    ORDER BY inv.created_at DESC
    LIMIT 1;
  ELSIF p_email IS NOT NULL AND length(trim(p_email)) > 0 THEN
    SELECT jsonb_build_object(
      'id', r.id,
      'request_code', r.request_code,
      'company_name', r.company_name,
      'status', r.status,
      'rejection_reason', r.rejection_reason,
      'approved_tenant_id', r.approved_tenant_id,
      'created_at', r.created_at
    )
    INTO v_registration
    FROM bluewave_core.tenant_registration_requests r
    WHERE lower(r.email) = lower(trim(p_email))
    ORDER BY r.created_at DESC
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'platform_user', v_platform_user,
    'tenant_user', v_tenant_user,
    'tenant', v_tenant,
    'deployment', v_deployment,
    'settings', v_settings,
    'latest_status_history', v_status_history,
    'subscription', v_subscription,
    'latest_payment', v_latest_payment,
    'latest_open_invoice', v_latest_invoice,
    'registration_request', v_registration
  );
END;
$function$;

REVOKE ALL ON FUNCTION bluewave_core.resolve_user_tenant_context_raw(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION bluewave_core.resolve_user_tenant_context_raw(uuid, text) TO service_role;

-- 7. Trigger: Keep tenant_users in sync when tenant owner_auth_user_id or status changes
CREATE OR REPLACE FUNCTION bluewave_core.sync_tenant_owner_to_tenant_users()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'bluewave_core', 'public', 'extensions'
AS $function$
DECLARE
  v_user_status text;
BEGIN
  IF NEW.owner_auth_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_user_status := CASE
    WHEN NEW.status = 'suspended' THEN 'suspended'
    WHEN NEW.status IN ('cancelled', 'archived') THEN 'deactivated'
    ELSE 'active'
  END;

  INSERT INTO bluewave_core.tenant_users (
    auth_user_id,
    parent_tenant_id,
    user_type,
    email,
    status
  )
  VALUES (
    NEW.owner_auth_user_id,
    NEW.id,
    'tenant_owner',
    COALESCE(NULLIF(trim(NEW.owner_email), ''), NEW.email),
    v_user_status
  )
  ON CONFLICT (auth_user_id) DO UPDATE
    SET parent_tenant_id = EXCLUDED.parent_tenant_id,
        user_type = 'tenant_owner',
        email = EXCLUDED.email,
        status = CASE
          WHEN bluewave_core.tenant_users.status = 'blocked' THEN 'blocked'
          ELSE EXCLUDED.status
        END,
        updated_at = now();

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_tenants_sync_owner_user ON bluewave_core.tenants;
CREATE TRIGGER trg_tenants_sync_owner_user
  AFTER INSERT OR UPDATE OF owner_auth_user_id, owner_email, status ON bluewave_core.tenants
  FOR EACH ROW
  EXECUTE FUNCTION bluewave_core.sync_tenant_owner_to_tenant_users();

-- 8. Trigger: Notify application cache invalidation channel on control-plane mutations
CREATE OR REPLACE FUNCTION bluewave_core.notify_tenant_context_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'bluewave_core', 'public', 'pg_catalog'
AS $function$
DECLARE
  v_tenant_id uuid := NULL;
  v_auth_user_id uuid := NULL;
BEGIN
  IF TG_TABLE_NAME = 'tenants' THEN
    v_tenant_id := COALESCE(NEW.id, OLD.id);
  ELSIF TG_TABLE_NAME IN ('tenant_deployments', 'subscriptions', 'tenant_settings') THEN
    v_tenant_id := COALESCE(NEW.tenant_id, OLD.tenant_id);
  ELSIF TG_TABLE_NAME = 'tenant_users' THEN
    v_tenant_id := COALESCE(NEW.parent_tenant_id, OLD.parent_tenant_id);
    v_auth_user_id := COALESCE(NEW.auth_user_id, OLD.auth_user_id);
  ELSIF TG_TABLE_NAME = 'tenant_support_sessions' THEN
    v_tenant_id := COALESCE(NEW.target_tenant_id, OLD.target_tenant_id);
  END IF;

  PERFORM pg_notify(
    'tenant_context_changed',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'tenant_id', v_tenant_id,
      'auth_user_id', v_auth_user_id,
      'at', now()
    )::text
  );

  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_tenants_change ON bluewave_core.tenants;
CREATE TRIGGER trg_notify_tenants_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.tenants
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();

DROP TRIGGER IF EXISTS trg_notify_deployments_change ON bluewave_core.tenant_deployments;
CREATE TRIGGER trg_notify_deployments_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.tenant_deployments
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();

DROP TRIGGER IF EXISTS trg_notify_subscriptions_change ON bluewave_core.subscriptions;
CREATE TRIGGER trg_notify_subscriptions_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.subscriptions
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();

DROP TRIGGER IF EXISTS trg_notify_tenant_users_change ON bluewave_core.tenant_users;
CREATE TRIGGER trg_notify_tenant_users_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.tenant_users
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();

DROP TRIGGER IF EXISTS trg_notify_tenant_settings_change ON bluewave_core.tenant_settings;
CREATE TRIGGER trg_notify_tenant_settings_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.tenant_settings
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();

DROP TRIGGER IF EXISTS trg_notify_support_sessions_change ON bluewave_core.tenant_support_sessions;
CREATE TRIGGER trg_notify_support_sessions_change
  AFTER INSERT OR UPDATE OR DELETE ON bluewave_core.tenant_support_sessions
  FOR EACH ROW EXECUTE FUNCTION bluewave_core.notify_tenant_context_change();
