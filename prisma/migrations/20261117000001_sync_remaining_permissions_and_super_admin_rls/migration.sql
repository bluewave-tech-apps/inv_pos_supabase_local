-- ============================================================================
-- Migration: 20261117000001_sync_remaining_permissions_and_super_admin_rls
-- Description:
--   1. Upsert the 4 remaining promotion runtime permissions into public.permissions
--      and register pos.ops.terminal_checkout in public.screens.
--   2. Guarantee 100% of active public.permissions are mapped to super_admin in
--      public.role_permissions.
--   3. Update public.has_permission(...) so an active super_admin assignment
--      always evaluates TRUE at the PostgreSQL RLS layer for active permissions.
-- ============================================================================

DO $$
DECLARE
  v_promo_mod_id SMALLINT;
  v_pos_mod_id SMALLINT;
  v_super_admin_role_id UUID;
BEGIN
  SELECT id INTO v_promo_mod_id FROM public.modules WHERE key = 'promotions';
  SELECT id INTO v_pos_mod_id FROM public.modules WHERE key = 'pos';

  IF v_promo_mod_id IS NOT NULL THEN
    INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
    VALUES
      (gen_random_uuid(), 'promotions.audit.view', v_promo_mod_id, 'audit', 'view', 'View Promotion Logs (API)', 'Inspect promotion execution and report logs via API', 'SENSITIVE', TRUE),
      (gen_random_uuid(), 'promotions.report.view', v_promo_mod_id, 'report', 'view', 'View Promotion Analytics (API)', 'Access promotion performance and analytical reports', 'STANDARD', TRUE),
      (gen_random_uuid(), 'promotions.pos.manual_discount', v_promo_mod_id, 'pos', 'manual_discount', 'Apply POS Manual Promotion Discount', 'Apply manual promotional discounts during POS checkout', 'SENSITIVE', TRUE),
      (gen_random_uuid(), 'promotions.pos.override_stacking', v_promo_mod_id, 'pos', 'override_stacking', 'Override POS Promotion Stacking', 'Override promotion stacking exclusivity rules at POS checkout', 'CRITICAL', TRUE)
    ON CONFLICT (key) DO UPDATE SET
      module_id = EXCLUDED.module_id,
      resource = EXCLUDED.resource,
      action = EXCLUDED.action,
      display_name = EXCLUDED.display_name,
      description = EXCLUDED.description,
      sensitivity = EXCLUDED.sensitivity,
      is_active = TRUE;
  END IF;

  IF v_pos_mod_id IS NOT NULL THEN
    INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
    VALUES (
      v_pos_mod_id,
      'pos.ops.terminal_checkout',
      'Terminal Counter Checkout',
      'Direct terminal-scoped POS counter checkout screen',
      '/pos/terminal/$terminalId',
      'pos.sale.create',
      520,
      TRUE,
      FALSE
    )
    ON CONFLICT (key) DO UPDATE SET
      module_id = EXCLUDED.module_id,
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      route_path = EXCLUDED.route_path,
      required_permission_key = EXCLUDED.required_permission_key,
      display_order = EXCLUDED.display_order,
      is_active = TRUE,
      is_nav_visible = EXCLUDED.is_nav_visible;
  END IF;

  SELECT id INTO v_super_admin_role_id FROM public.roles WHERE key = 'super_admin' LIMIT 1;
  IF v_super_admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_super_admin_role_id, p.id
    FROM public.permissions p
    WHERE p.is_active = TRUE
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- Update public.has_permission to guarantee Super Admin inviolability in PostgreSQL RLS
CREATE OR REPLACE FUNCTION public.has_permission(
  p_permission_key VARCHAR(100),
  p_branch_id BIGINT DEFAULT NULL,
  p_warehouse_id BIGINT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_permission_id UUID;
  v_is_super_admin BOOLEAN;
  v_is_denied BOOLEAN;
  v_is_granted_override BOOLEAN;
  v_is_role_granted BOOLEAN;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Super Admin root guarantee across all active company operations
  SELECT TRUE INTO v_is_super_admin
  FROM public.employee_role_assignments era
  JOIN public.roles r ON r.id = era.role_id AND r.is_active = TRUE
  WHERE era.employee_id = v_employee_id
    AND era.status = 'ACTIVE'
    AND r.key = 'super_admin'
    AND CURRENT_TIMESTAMP >= era.effective_from
    AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  LIMIT 1;

  IF v_is_super_admin IS TRUE THEN
    RETURN TRUE;
  END IF;

  -- Look up permission ID and verify permission is active
  SELECT id INTO v_permission_id
  FROM public.permissions
  WHERE key = p_permission_key
    AND is_active = TRUE;

  IF v_permission_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- STEP 1: Strict DENY override check (EXPLICIT DENY ALWAYS WINS)
  SELECT TRUE INTO v_is_denied
  FROM public.user_permission_overrides upo
  WHERE upo.employee_id = v_employee_id
    AND upo.permission_id = v_permission_id
    AND upo.effect = 'DENY'
    AND upo.status = 'ACTIVE'
    AND CURRENT_TIMESTAMP >= upo.effective_from
    AND (upo.effective_to IS NULL OR CURRENT_TIMESTAMP <= upo.effective_to)
    AND (
      upo.scope_type IS NULL
      OR upo.scope_type = 'COMPANY'
      OR (upo.scope_type = 'BRANCH' AND (p_branch_id IS NULL OR upo.branch_id = p_branch_id))
      OR (upo.scope_type = 'WAREHOUSE' AND (p_warehouse_id IS NULL OR upo.warehouse_id = p_warehouse_id))
    )
  LIMIT 1;

  IF v_is_denied IS TRUE THEN
    RETURN FALSE;
  END IF;

  -- STEP 2: GRANT override check
  SELECT TRUE INTO v_is_granted_override
  FROM public.user_permission_overrides upo
  WHERE upo.employee_id = v_employee_id
    AND upo.permission_id = v_permission_id
    AND upo.effect = 'GRANT'
    AND upo.status = 'ACTIVE'
    AND CURRENT_TIMESTAMP >= upo.effective_from
    AND (upo.effective_to IS NULL OR CURRENT_TIMESTAMP <= upo.effective_to)
    AND (
      upo.scope_type IS NULL
      OR upo.scope_type = 'COMPANY'
      OR (upo.scope_type = 'BRANCH' AND (p_branch_id IS NULL OR upo.branch_id = p_branch_id))
      OR (upo.scope_type = 'WAREHOUSE' AND (p_warehouse_id IS NULL OR upo.warehouse_id = p_warehouse_id))
    )
  LIMIT 1;

  IF v_is_granted_override IS TRUE THEN
    RETURN TRUE;
  END IF;

  -- STEP 3: Active role permission assignments check
  SELECT TRUE INTO v_is_role_granted
  FROM public.employee_role_assignments era
  JOIN public.roles r ON r.id = era.role_id AND r.is_active = TRUE
  JOIN public.role_permissions rp ON rp.role_id = r.id
  WHERE era.employee_id = v_employee_id
    AND era.status = 'ACTIVE'
    AND rp.permission_id = v_permission_id
    AND CURRENT_TIMESTAMP >= era.effective_from
    AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
    AND (
      era.scope_type = 'COMPANY'
      OR (
        era.scope_type = 'BRANCH'
        AND (
          p_branch_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.assignment_scopes ascope
            WHERE ascope.assignment_id = era.id AND ascope.branch_id = p_branch_id
          )
        )
      )
      OR (
        era.scope_type = 'WAREHOUSE'
        AND (
          p_warehouse_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.assignment_scopes ascope
            WHERE ascope.assignment_id = era.id AND ascope.warehouse_id = p_warehouse_id
          )
        )
      )
    )
  LIMIT 1;

  IF v_is_role_granted IS TRUE THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;
