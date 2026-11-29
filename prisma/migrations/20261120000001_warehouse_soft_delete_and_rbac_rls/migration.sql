-- =============================================================================
-- Migration: 20261120000001_warehouse_soft_delete_and_rbac_rls
-- Description: Add DELETED warehouse status, soft-delete audit columns,
--              partial unique index for active (branch_id, warehouse_code),
--              and align public.warehouses RLS policies to warehouses.warehouse.*
-- =============================================================================

-- 1. Seed system DELETED warehouse status (is_active = false)
INSERT INTO public.warehouse_statuses (code, name, is_active)
VALUES ('DELETED', 'Deleted', false)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    is_active = false;

-- 2. Add soft-delete audit columns & index on public.warehouses
ALTER TABLE public.warehouses
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6) NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_warehouses_deleted_at ON public.warehouses(deleted_at);

-- 3. Replace global unique constraint with partial unique index for active rows
ALTER TABLE public.warehouses DROP CONSTRAINT IF EXISTS uq_warehouses_branch_code;
DROP INDEX IF EXISTS uq_warehouses_branch_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_branch_code_active
  ON public.warehouses (branch_id, warehouse_code)
  WHERE deleted_at IS NULL;

-- 4. Align RLS policies on public.warehouses to canonical warehouses.warehouse.* keys
DROP POLICY IF EXISTS "warehouses_select_policy" ON public.warehouses;
CREATE POLICY "warehouses_select_policy"
  ON public.warehouses
  FOR SELECT
  TO authenticated
  USING (
    public.has_warehouse_scope(id)
    OR public.has_branch_scope(branch_id)
    OR public.has_permission('warehouses.warehouse.view')
  );

DROP POLICY IF EXISTS "warehouses_modify_policy" ON public.warehouses;
DROP POLICY IF EXISTS "warehouses_insert_policy" ON public.warehouses;
CREATE POLICY "warehouses_insert_policy"
  ON public.warehouses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_permission('warehouses.warehouse.create')
  );

DROP POLICY IF EXISTS "warehouses_update_policy" ON public.warehouses;
CREATE POLICY "warehouses_update_policy"
  ON public.warehouses
  FOR UPDATE
  TO authenticated
  USING (
    public.has_permission('warehouses.warehouse.update')
    OR public.has_permission('warehouses.warehouse.delete')
  )
  WITH CHECK (
    public.has_permission('warehouses.warehouse.update')
    OR public.has_permission('warehouses.warehouse.delete')
  );
