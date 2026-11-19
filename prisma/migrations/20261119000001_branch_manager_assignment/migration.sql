-- =============================================================================
-- Migration: 20261119000001_branch_manager_assignment
-- Description: Add manager_employee_id to branches with 1:1 active branch constraint,
--              integrity triggers, security audit events, RBAC permission, and RLS update.
-- =============================================================================

-- 1. Add manager_employee_id column to branches
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS "manager_employee_id" BIGINT;

-- 2. Foreign Key Constraint: branches.manager_employee_id -> employees.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'branches_manager_employee_id_fkey'
      AND table_name = 'branches'
  ) THEN
    ALTER TABLE public.branches
      ADD CONSTRAINT "branches_manager_employee_id_fkey"
      FOREIGN KEY ("manager_employee_id") REFERENCES public.employees("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Standard B-Tree index for joins
CREATE INDEX IF NOT EXISTS "branches_manager_employee_id_idx"
  ON public.branches ("manager_employee_id");

-- 4. Idempotent Backfill: Assign eligible active employees to existing active branches
-- Prioritizes employees already stationed at the branch as primary_branch_id
DO $$
DECLARE
  v_branch RECORD;
  v_eligible_emp_id BIGINT;
BEGIN
  FOR v_branch IN
    SELECT b.id, b.company_id
    FROM public.branches b
    WHERE b.is_active = TRUE
      AND b.manager_employee_id IS NULL
    ORDER BY b.parent_branch_id NULLS FIRST, b.id ASC
  LOOP
    -- Look for an eligible active employee in the same company not already assigned to another active branch
    SELECT e.id INTO v_eligible_emp_id
    FROM public.employees e
    JOIN public.branches pb ON pb.id = e.primary_branch_id
    WHERE pb.company_id = v_branch.company_id
      AND e.status = 'ACTIVE'
      AND e.auth_user_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.branches ab
        WHERE ab.manager_employee_id = e.id
          AND ab.is_active = TRUE
      )
    ORDER BY
      CASE WHEN e.primary_branch_id = v_branch.id THEN 0 ELSE 1 END,
      e.id ASC
    LIMIT 1;

    IF v_eligible_emp_id IS NOT NULL THEN
      UPDATE public.branches
      SET "manager_employee_id" = v_eligible_emp_id
      WHERE id = v_branch.id;
    END IF;
  END LOOP;
END $$;

-- 5. 1:1 Partial Unique Index on Active Branches
-- Enforces that an employee can manage at most one active branch simultaneously
CREATE UNIQUE INDEX IF NOT EXISTS "branches_active_manager_unique"
  ON public.branches ("manager_employee_id")
  WHERE "is_active" = TRUE AND "manager_employee_id" IS NOT NULL;

-- 6. Trigger: Validate Branch Manager Eligibility
CREATE OR REPLACE FUNCTION public.validate_branch_manager()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_emp_status VARCHAR(30);
  v_emp_auth_id UUID;
  v_emp_company_id BIGINT;
  v_auth_is_active BOOLEAN;
BEGIN
  IF NEW.manager_employee_id IS NOT NULL THEN
    -- Verify employee exists, status is ACTIVE, auth_user_id is present, and belongs to same company
    SELECT e.status, e.auth_user_id, pb.company_id
    INTO v_emp_status, v_emp_auth_id, v_emp_company_id
    FROM public.employees e
    JOIN public.branches pb ON pb.id = e.primary_branch_id
    WHERE e.id = NEW.manager_employee_id;

    IF v_emp_status IS NULL THEN
      RAISE EXCEPTION 'Manager validation failed: Employee with ID % does not exist', NEW.manager_employee_id;
    END IF;

    IF v_emp_status <> 'ACTIVE' THEN
      RAISE EXCEPTION 'Manager validation failed: Employee % has status % (must be ACTIVE and not blocked/suspended)',
        NEW.manager_employee_id, v_emp_status;
    END IF;

    IF v_emp_auth_id IS NULL THEN
      RAISE EXCEPTION 'Manager validation failed: Employee % is not linked to an active authentication account',
        NEW.manager_employee_id;
    END IF;

    IF v_emp_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Manager validation failed: Employee % belongs to company % but branch belongs to company %',
        NEW.manager_employee_id, v_emp_company_id, NEW.company_id;
    END IF;

    -- Verify linked Supabase Auth user is not deleted or banned if auth.users table is present
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
      SELECT (deleted_at IS NULL AND (banned_until IS NULL OR banned_until <= CURRENT_TIMESTAMP))
      INTO v_auth_is_active
      FROM auth.users
      WHERE id = v_emp_auth_id;

      IF v_auth_is_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Manager validation failed: Linked authentication account for employee % is suspended, blocked, or deleted',
          NEW.manager_employee_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_branch_manager ON public.branches;
CREATE TRIGGER trg_validate_branch_manager
  BEFORE INSERT OR UPDATE OF manager_employee_id, company_id, is_active
  ON public.branches
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_branch_manager();

-- 7. Trigger: Prevent Deactivating, Suspending, or Unlinking an Active Branch Manager
CREATE OR REPLACE FUNCTION public.prevent_deactivating_branch_manager()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_managed_branches TEXT;
BEGIN
  -- If employee status is changing away from ACTIVE, or auth account is being unlinked
  IF (OLD.status = 'ACTIVE' AND NEW.status <> 'ACTIVE') OR (OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS NULL) THEN
    SELECT string_agg(b.branch_code || ' (' || b.name || ')', ', ')
    INTO v_managed_branches
    FROM public.branches b
    WHERE b.manager_employee_id = OLD.id
      AND b.is_active = TRUE;

    IF v_managed_branches IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot deactivate, suspend, or unlink employee % (%) because they currently manage active branch(es): %. Please reassign a replacement branch manager first.',
        OLD.employee_number, OLD.first_name || ' ' || OLD.last_name, v_managed_branches;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_deactivating_branch_manager ON public.employees;
CREATE TRIGGER trg_prevent_deactivating_branch_manager
  BEFORE UPDATE OF status, auth_user_id
  ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_deactivating_branch_manager();

-- 8. Seed Granular Permission: organization.branch.assign_manager
INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
SELECT
  gen_random_uuid(),
  'organization.branch.assign_manager',
  m.id,
  'branch',
  'assign_manager',
  'Assign Branch Manager',
  'Assign or reassign an active eligible employee as the operational manager of an operating branch',
  'ELEVATED',
  TRUE
FROM public.modules m
WHERE m.key = 'organization'
ON CONFLICT (key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sensitivity = EXCLUDED.sensitivity,
  is_active = TRUE;

-- Map organization.branch.assign_manager to super_admin and security_administrator
DO $$
DECLARE
  v_perm_id UUID;
  v_super_admin_role_id UUID;
  v_sec_admin_role_id UUID;
BEGIN
  SELECT id INTO v_perm_id FROM public.permissions WHERE key = 'organization.branch.assign_manager';
  SELECT id INTO v_super_admin_role_id FROM public.roles WHERE key = 'super_admin';
  SELECT id INTO v_sec_admin_role_id FROM public.roles WHERE key = 'security_administrator';

  IF v_perm_id IS NOT NULL AND v_super_admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id, created_at)
    VALUES (v_super_admin_role_id, v_perm_id, CURRENT_TIMESTAMP)
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;

  IF v_perm_id IS NOT NULL AND v_sec_admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id, created_at)
    VALUES (v_sec_admin_role_id, v_perm_id, CURRENT_TIMESTAMP)
    ON CONFLICT (role_id, permission_id) DO NOTHING;
  END IF;
END $$;

-- 9. Update has_branch_scope RLS helper to grant branch access to assigned branch manager
CREATE OR REPLACE FUNCTION public.has_branch_scope(p_branch_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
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

  -- 4. Check if employee is the active assigned manager of this branch
  IF EXISTS (
    SELECT 1
    FROM public.branches b
    WHERE b.id = p_branch_id
      AND b.manager_employee_id = v_employee_id
      AND b.is_active = TRUE
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;
