-- =============================================================================
-- Migration: PostgreSQL RLS Security Definer Helper Functions
-- Feature: 003-auth-rbac-system
-- Security standard: fixed search_path = public, auth, pg_temp (prevents search_path injection)
-- =============================================================================

-- 1. Helper function: Get current authenticated employee ID
CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_auth_id UUID;
  v_employee_id BIGINT;
BEGIN
  v_auth_id := auth.uid();
  IF v_auth_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_employee_id
  FROM public.employees
  WHERE auth_user_id = v_auth_id
    AND status = 'ACTIVE'
  LIMIT 1;

  RETURN v_employee_id;
END;
$$;

-- 2. Helper function: Check if current employee has branch scope
CREATE OR REPLACE FUNCTION public.has_branch_scope(p_branch_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_has_access BOOLEAN;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Check if employee is assigned company-wide
  IF EXISTS (
    SELECT 1 
    FROM public.employee_role_assignments era
    WHERE era.employee_id = v_employee_id
      AND era.status = 'ACTIVE'
      AND era.scope_type = 'COMPANY'
      AND CURRENT_TIMESTAMP >= era.effective_from
      AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  ) THEN
    RETURN TRUE;
  END IF;

  -- 2. Check if employee has branch scope assignment specifically for this branch
  IF EXISTS (
    SELECT 1 
    FROM public.employee_role_assignments era
    JOIN public.assignment_scopes ascope ON ascope.assignment_id = era.id
    WHERE era.employee_id = v_employee_id
      AND era.status = 'ACTIVE'
      AND era.scope_type = 'BRANCH'
      AND ascope.branch_id = p_branch_id
      AND CURRENT_TIMESTAMP >= era.effective_from
      AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  ) THEN
    RETURN TRUE;
  END IF;

  -- 3. Check if this is the employee's primary branch
  IF EXISTS (
    SELECT 1 
    FROM public.employees e
    WHERE e.id = v_employee_id
      AND e.primary_branch_id = p_branch_id
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- 3. Helper function: Check if current employee has warehouse scope
CREATE OR REPLACE FUNCTION public.has_warehouse_scope(p_warehouse_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_branch_id BIGINT;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Check if employee is assigned company-wide
  IF EXISTS (
    SELECT 1 
    FROM public.employee_role_assignments era
    WHERE era.employee_id = v_employee_id
      AND era.status = 'ACTIVE'
      AND era.scope_type = 'COMPANY'
      AND CURRENT_TIMESTAMP >= era.effective_from
      AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  ) THEN
    RETURN TRUE;
  END IF;

  -- 2. Check warehouse assignment scope
  IF EXISTS (
    SELECT 1 
    FROM public.employee_role_assignments era
    JOIN public.assignment_scopes ascope ON ascope.assignment_id = era.id
    WHERE era.employee_id = v_employee_id
      AND era.status = 'ACTIVE'
      AND era.scope_type = 'WAREHOUSE'
      AND ascope.warehouse_id = p_warehouse_id
      AND CURRENT_TIMESTAMP >= era.effective_from
      AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  ) THEN
    RETURN TRUE;
  END IF;

  -- 3. Check if employee has branch scope covering the warehouse's branch
  SELECT branch_id INTO v_branch_id
  FROM public.warehouses
  WHERE id = p_warehouse_id;

  IF v_branch_id IS NOT NULL THEN
    RETURN public.has_branch_scope(v_branch_id);
  END IF;

  RETURN FALSE;
END;
$$;

-- 4. Helper function: Core permission evaluation engine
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
  v_is_denied BOOLEAN;
  v_is_granted_override BOOLEAN;
  v_is_role_granted BOOLEAN;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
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
      -- Company scope grants across all branches and warehouses
      era.scope_type = 'COMPANY'
      -- Branch scope check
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
      -- Warehouse scope check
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

  -- Default deny
  RETURN FALSE;
END;
$$;

