-- =============================================================================
-- Migration: 20261210000001_tenant_email_resolution_and_active_sub_priority
-- Deterministic tenant resolution via tenant_users -> owner_auth_user_id ->
-- unlinked owner_email/email fallback with active-subscription & schema priority.
-- =============================================================================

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

  -- Priority 1: Resolve tenant_user directory entry first (prevents owner/employee conflict)
  SELECT to_jsonb(tu.*), tu.parent_tenant_id
  INTO v_tenant_user, v_tenant_id
  FROM bluewave_core.tenant_users tu
  WHERE tu.auth_user_id = p_auth_user_id
  LIMIT 1;

  -- Priority 2: Direct tenant owner lookup by owner_auth_user_id (preferring active tenant + active subscription)
  IF v_tenant_id IS NULL THEN
    SELECT t.id
    INTO v_tenant_id
    FROM bluewave_core.tenants t
    WHERE t.owner_auth_user_id = p_auth_user_id
      AND t.deleted_at IS NULL
    ORDER BY
      CASE WHEN t.status IN ('active', 'trial', 'past_due') THEN 0 ELSE 1 END ASC,
      CASE WHEN EXISTS (
        SELECT 1
        FROM bluewave_core.subscriptions s
        WHERE s.tenant_id = t.id
          AND (
            (s.status IN ('active', 'trialing') AND COALESCE(s.ended_at, s.current_period_end, s.trial_end_at) > now())
            OR (s.status = 'past_due' AND s.grace_until IS NOT NULL AND s.grace_until > now())
            OR (s.status = 'cancelled' AND COALESCE(s.ended_at, s.current_period_end) > now())
          )
      ) THEN 0 ELSE 1 END ASC,
      CASE WHEN t.tenant_schema_name IS NOT NULL THEN 0 ELSE 1 END ASC,
      t.created_at DESC
    LIMIT 1;
  END IF;

  -- Priority 3: Email fallback for unlinked tenant owners only (never steals a tenant owned by another auth_user_id)
  IF v_tenant_id IS NULL AND p_email IS NOT NULL AND length(trim(p_email)) > 0 THEN
    SELECT t.id
    INTO v_tenant_id
    FROM bluewave_core.tenants t
    WHERE t.deleted_at IS NULL
      AND (t.owner_auth_user_id IS NULL OR t.owner_auth_user_id = p_auth_user_id)
      AND (
        lower(trim(COALESCE(t.owner_email, ''))) = lower(trim(p_email))
        OR lower(trim(COALESCE(t.email, ''))) = lower(trim(p_email))
      )
    ORDER BY
      CASE WHEN t.status IN ('active', 'trial', 'past_due') THEN 0 ELSE 1 END ASC,
      CASE WHEN EXISTS (
        SELECT 1
        FROM bluewave_core.subscriptions s
        WHERE s.tenant_id = t.id
          AND (
            (s.status IN ('active', 'trialing') AND COALESCE(s.ended_at, s.current_period_end, s.trial_end_at) > now())
            OR (s.status = 'past_due' AND s.grace_until IS NOT NULL AND s.grace_until > now())
            OR (s.status = 'cancelled' AND COALESCE(s.ended_at, s.current_period_end) > now())
          )
      ) THEN 0 ELSE 1 END ASC,
      CASE WHEN t.tenant_schema_name IS NOT NULL THEN 0 ELSE 1 END ASC,
      CASE WHEN lower(trim(COALESCE(t.owner_email, ''))) = lower(trim(p_email)) THEN 0 ELSE 1 END ASC,
      t.created_at DESC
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
