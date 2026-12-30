-- =============================================================================
-- Rollback for: 20261209000002_public_tenant_columns_and_backfill
-- =============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_employees_prevent_reparent ON public.employees;
DROP FUNCTION IF EXISTS public.prevent_employee_reparenting();
DROP FUNCTION IF EXISTS public.current_tenant_id();

DROP INDEX IF EXISTS public.uq_app_notifications_company_dedup_key;
ALTER TABLE public.app_notifications DROP COLUMN IF EXISTS dedup_key;

DROP INDEX IF EXISTS public.idx_employees_parent_tenant_id;
ALTER TABLE public.employees DROP COLUMN IF EXISTS parent_tenant_id;

DROP INDEX IF EXISTS public.idx_companies_parent_tenant_id;
ALTER TABLE public.companies DROP COLUMN IF EXISTS parent_tenant_id;

DELETE FROM public.role_permissions
WHERE permission_id IN (
  SELECT id FROM public.permissions WHERE key IN ('billing.notifications.view', 'subscription.view')
);

DELETE FROM public.permissions
WHERE key IN ('billing.notifications.view', 'subscription.view');

COMMIT;
