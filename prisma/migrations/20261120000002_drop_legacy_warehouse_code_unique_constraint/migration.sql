-- Drop Prisma-generated global unique constraint on (branch_id, warehouse_code)
-- so the partial unique index uq_warehouses_branch_code_active (WHERE deleted_at IS NULL)
-- governs uniqueness and allows reusing codes of soft-deleted warehouses.
ALTER TABLE public.warehouses DROP CONSTRAINT IF EXISTS warehouses_branch_id_warehouse_code_key;
DROP INDEX IF EXISTS public.warehouses_branch_id_warehouse_code_key;
ALTER TABLE public.warehouses DROP CONSTRAINT IF EXISTS uq_warehouses_branch_code;
DROP INDEX IF EXISTS public.uq_warehouses_branch_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_branch_code_active
  ON public.warehouses (branch_id, warehouse_code)
  WHERE deleted_at IS NULL;
