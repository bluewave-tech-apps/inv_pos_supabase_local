-- =============================================================================
-- Migration: 20261209000002_public_tenant_columns_and_backfill
-- Add parent_tenant_id, dedup_key, RBAC billing permissions & idempotent backfill
-- =============================================================================

-- 1. Add parent_tenant_id to public.companies and public.employees
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS parent_tenant_id uuid;

CREATE INDEX IF NOT EXISTS idx_companies_parent_tenant_id
  ON public.companies (parent_tenant_id)
  WHERE parent_tenant_id IS NOT NULL;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS parent_tenant_id uuid;

CREATE INDEX IF NOT EXISTS idx_employees_parent_tenant_id
  ON public.employees (parent_tenant_id)
  WHERE parent_tenant_id IS NOT NULL;

-- 2. Add dedup_key to public.app_notifications for anti-spam idempotency
ALTER TABLE public.app_notifications
  ADD COLUMN IF NOT EXISTS dedup_key varchar(160);

CREATE UNIQUE INDEX IF NOT EXISTS uq_app_notifications_company_dedup_key
  ON public.app_notifications (company_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

-- 3. Helper function public.current_tenant_id()
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
  SELECT COALESCE(
    NULLIF(current_setting('app.current_tenant_id', true), '')::uuid,
    (
      SELECT e.parent_tenant_id
      FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      LIMIT 1
    )
  );
$function$;

-- 4. Prevent dependent employees from changing their parent_tenant_id directly
CREATE OR REPLACE FUNCTION public.prevent_employee_reparenting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
BEGIN
  IF OLD.parent_tenant_id IS NOT NULL
     AND NEW.parent_tenant_id IS DISTINCT FROM OLD.parent_tenant_id THEN
    IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN
      RAISE EXCEPTION 'FORBIDDEN: Employees cannot change their parent tenant'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_employees_prevent_reparent ON public.employees;
CREATE TRIGGER trg_employees_prevent_reparent
  BEFORE UPDATE OF parent_tenant_id ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_employee_reparenting();

-- 5. Seed RBAC permissions: billing.notifications.view & subscription.view
DO $$
DECLARE
  v_security_module_id smallint;
  v_perm_billing_id uuid;
  v_perm_sub_id uuid;
  v_role_rec RECORD;
BEGIN
  SELECT id INTO v_security_module_id
  FROM public.modules
  WHERE key = 'security'
  LIMIT 1;

  IF v_security_module_id IS NULL THEN
    SELECT id INTO v_security_module_id
    FROM public.modules
    ORDER BY id ASC
    LIMIT 1;
  END IF;

  IF v_security_module_id IS NOT NULL THEN
    INSERT INTO public.permissions (
      id, module_id, key, resource, action, display_name, description, sensitivity, is_active
    )
    VALUES
      (
        gen_random_uuid(),
        v_security_module_id,
        'billing.notifications.view',
        'billing_notifications',
        'view',
        'View Billing & Subscription Alerts',
        'Allows viewing tenant subscription expiration, renewal, and payment notifications.',
        'SENSITIVE',
        true
      ),
      (
        gen_random_uuid(),
        v_security_module_id,
        'subscription.view',
        'subscription',
        'view',
        'View Tenant Subscription Summary',
        'Allows viewing tenant subscription plan, billing period, and payment status.',
        'SENSITIVE',
        true
      )
    ON CONFLICT (key) DO NOTHING;

    SELECT id INTO v_perm_billing_id FROM public.permissions WHERE key = 'billing.notifications.view' LIMIT 1;
    SELECT id INTO v_perm_sub_id FROM public.permissions WHERE key = 'subscription.view' LIMIT 1;

    FOR v_role_rec IN
      SELECT id FROM public.roles WHERE key IN ('super_admin', 'company_admin') AND is_active = true
    LOOP
      IF v_perm_billing_id IS NOT NULL THEN
        INSERT INTO public.role_permissions (role_id, permission_id)
        VALUES (v_role_rec.id, v_perm_billing_id)
        ON CONFLICT DO NOTHING;
      END IF;
      IF v_perm_sub_id IS NOT NULL THEN
        INSERT INTO public.role_permissions (role_id, permission_id)
        VALUES (v_role_rec.id, v_perm_sub_id)
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;
END $$;

-- 6. Idempotent Backfill: Link existing tenants & active companies into bluewave_core
DO $$
DECLARE
  v_bw_tenant_id uuid;
  v_bw_company_id bigint;
  v_corp_company RECORD;
  v_corp_tenant_id uuid;
  v_corp_owner_auth_id uuid;
  v_corp_owner_email text;
  v_corp_owner_name text;
  v_plan_id uuid;
  v_plan_version_id uuid;
  v_emp RECORD;
  v_emp_user_type text;
  v_emp_status text;
  v_tenant_owner_auth uuid;
BEGIN
  -- 6A. Link BW-T-20261207-AB7C04 -> public.companies (code = 'BW-T-20261207-AB7C04')
  SELECT id INTO v_bw_tenant_id
  FROM bluewave_core.tenants
  WHERE tenant_code = 'BW-T-20261207-AB7C04'
  LIMIT 1;

  SELECT id INTO v_bw_company_id
  FROM public.companies
  WHERE code = 'BW-T-20261207-AB7C04'
  LIMIT 1;

  IF v_bw_tenant_id IS NOT NULL AND v_bw_company_id IS NOT NULL THEN
    UPDATE bluewave_core.tenant_deployments
    SET
      deployment_mode = 'shared_schema',
      schema_name = 'public',
      external_company_id = v_bw_company_id,
      provision_status = 'active',
      provisioned_at = COALESCE(provisioned_at, now()),
      updated_at = now()
    WHERE tenant_id = v_bw_tenant_id;

    UPDATE public.companies
    SET parent_tenant_id = v_bw_tenant_id
    WHERE id = v_bw_company_id
      AND (parent_tenant_id IS NULL OR parent_tenant_id <> v_bw_tenant_id);
  END IF;

  -- 6B. Ensure CORP-HQ-01 exists in bluewave_core.tenants + deployments + settings + subscription
  SELECT * INTO v_corp_company
  FROM public.companies
  WHERE code = 'CORP-HQ-01'
  LIMIT 1;

  IF FOUND THEN
    SELECT id INTO v_corp_tenant_id
    FROM bluewave_core.tenants
    WHERE tenant_code = 'CORP-HQ-01'
    LIMIT 1;

    -- Find primary active super_admin employee in CORP-HQ-01 as owner
    SELECT e.auth_user_id, e.email, trim(e.first_name || ' ' || e.last_name)
    INTO v_corp_owner_auth_id, v_corp_owner_email, v_corp_owner_name
    FROM public.employees e
    JOIN public.branches b ON b.id = e.primary_branch_id
    LEFT JOIN public.employee_role_assignments era ON era.employee_id = e.id AND era.status = 'ACTIVE'
    LEFT JOIN public.roles r ON r.id = era.role_id
    WHERE b.company_id = v_corp_company.id
      AND e.auth_user_id IS NOT NULL
      AND e.status = 'ACTIVE'
    ORDER BY
      CASE WHEN r.key = 'super_admin' THEN 0 WHEN r.key = 'company_admin' THEN 1 ELSE 2 END ASC,
      e.id ASC
    LIMIT 1;

    IF v_corp_tenant_id IS NULL THEN
      INSERT INTO bluewave_core.tenants (
        tenant_code,
        slug,
        company_name,
        legal_name,
        email,
        phone,
        timezone,
        default_currency_code,
        owner_auth_user_id,
        owner_name,
        owner_email,
        tenant_schema_name,
        status,
        registered_at
      )
      VALUES (
        'CORP-HQ-01',
        'corp-hq-01',
        COALESCE(NULLIF(trim(v_corp_company.commercial_name), ''), v_corp_company.legal_name),
        v_corp_company.legal_name,
        COALESCE(NULLIF(trim(v_corp_company.email), ''), v_corp_owner_email, 'admin@corp-hq-01.local'),
        v_corp_company.phone,
        'UTC',
        'USD',
        v_corp_owner_auth_id,
        COALESCE(NULLIF(trim(v_corp_owner_name), ''), 'System Administrator'),
        COALESCE(v_corp_owner_email, v_corp_company.email),
        NULL,
        CASE WHEN v_corp_company.is_active THEN 'active' ELSE 'suspended' END,
        v_corp_company.created_at
      )
      RETURNING id INTO v_corp_tenant_id;
    END IF;

    INSERT INTO bluewave_core.tenant_settings (
      tenant_id,
      locale,
      invoice_email,
      auto_renew_enabled,
      notify_staff_operational_alerts,
      expiry_warning_days
    )
    VALUES (
      v_corp_tenant_id,
      'en',
      COALESCE(v_corp_owner_email, v_corp_company.email),
      true,
      true,
      ARRAY[7, 3, 0]
    )
    ON CONFLICT (tenant_id) DO NOTHING;

    INSERT INTO bluewave_core.tenant_deployments (
      tenant_id,
      deployment_mode,
      schema_name,
      external_company_id,
      provision_status,
      provisioned_at
    )
    VALUES (
      v_corp_tenant_id,
      'shared_schema',
      'public',
      v_corp_company.id,
      'active',
      now()
    )
    ON CONFLICT (tenant_id) DO UPDATE
      SET deployment_mode = 'shared_schema',
          schema_name = 'public',
          external_company_id = EXCLUDED.external_company_id,
          provision_status = 'active',
          provisioned_at = COALESCE(bluewave_core.tenant_deployments.provisioned_at, now()),
          updated_at = now();

    IF NOT EXISTS (
      SELECT 1 FROM bluewave_core.subscriptions s
      WHERE s.tenant_id = v_corp_tenant_id
        AND s.is_primary = true
        AND s.status IN ('incomplete', 'trialing', 'active', 'past_due', 'paused')
    ) THEN
      SELECT p.id, pv.id
      INTO v_plan_id, v_plan_version_id
      FROM bluewave_core.plans p
      JOIN bluewave_core.plan_versions pv ON pv.plan_id = p.id AND pv.is_active = true
      WHERE p.status = 'published'
      ORDER BY CASE WHEN p.code = 'growth' THEN 0 ELSE 1 END, p.display_order ASC
      LIMIT 1;

      IF v_plan_id IS NOT NULL AND v_plan_version_id IS NOT NULL THEN
        INSERT INTO bluewave_core.subscriptions (
          tenant_id,
          plan_id,
          plan_version_id,
          billing_interval_code,
          currency_code,
          is_primary,
          status,
          current_period_start,
          current_period_end,
          cancel_at_period_end
        )
        VALUES (
          v_corp_tenant_id,
          v_plan_id,
          v_plan_version_id,
          'annual',
          'USD',
          true,
          'active',
          now(),
          now() + interval '1 year',
          false
        );
      END IF;
    END IF;

    UPDATE public.companies
    SET parent_tenant_id = v_corp_tenant_id
    WHERE id = v_corp_company.id
      AND (parent_tenant_id IS NULL OR parent_tenant_id <> v_corp_tenant_id);
  END IF;

  -- 6C. Backfill public.employees.parent_tenant_id from company.parent_tenant_id
  UPDATE public.employees e
  SET parent_tenant_id = c.parent_tenant_id
  FROM public.branches b
  JOIN public.companies c ON c.id = b.company_id
  WHERE e.primary_branch_id = b.id
    AND c.parent_tenant_id IS NOT NULL
    AND (e.parent_tenant_id IS NULL OR e.parent_tenant_id <> c.parent_tenant_id);

  -- 6D. Backfill linked public.employees into bluewave_core.tenant_users
  FOR v_emp IN
    SELECT
      e.id,
      e.auth_user_id,
      e.parent_tenant_id,
      e.email,
      e.status,
      t.owner_auth_user_id,
      EXISTS (
        SELECT 1
        FROM public.employee_role_assignments era
        JOIN public.roles r ON r.id = era.role_id
        WHERE era.employee_id = e.id
          AND era.status = 'ACTIVE'
          AND r.is_active = true
          AND r.key IN ('super_admin', 'company_admin')
      ) AS is_admin
    FROM public.employees e
    JOIN bluewave_core.tenants t ON t.id = e.parent_tenant_id
    WHERE e.auth_user_id IS NOT NULL
      AND e.parent_tenant_id IS NOT NULL
  LOOP
    v_emp_user_type := CASE
      WHEN v_emp.owner_auth_user_id = v_emp.auth_user_id THEN 'tenant_owner'
      WHEN v_emp.is_admin THEN 'tenant_admin'
      ELSE 'tenant_user'
    END;

    v_emp_status := CASE upper(v_emp.status)
      WHEN 'ACTIVE' THEN 'active'
      WHEN 'INVITED' THEN 'invited'
      WHEN 'SUSPENDED' THEN 'suspended'
      WHEN 'BLOCKED' THEN 'blocked'
      ELSE 'deactivated'
    END;

    INSERT INTO bluewave_core.tenant_users (
      auth_user_id,
      parent_tenant_id,
      user_type,
      external_employee_id,
      email,
      status
    )
    VALUES (
      v_emp.auth_user_id,
      v_emp.parent_tenant_id,
      v_emp_user_type,
      v_emp.id,
      lower(v_emp.email),
      v_emp_status
    )
    ON CONFLICT (auth_user_id) DO UPDATE
      SET parent_tenant_id = EXCLUDED.parent_tenant_id,
          user_type = EXCLUDED.user_type,
          external_employee_id = EXCLUDED.external_employee_id,
          email = EXCLUDED.email,
          status = EXCLUDED.status,
          updated_at = now();
  END LOOP;
END $$;
