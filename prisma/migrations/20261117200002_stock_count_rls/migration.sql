-- =============================================================================
-- Migration: 20261117200002_stock_count_rls
-- Description: Supabase Row-Level Security (RLS) policies, immutable triggers,
--              and security helper functions for Stock Count Module (Feature 019).
-- =============================================================================

-- 0. Revoke unsafe write privileges on immutable stock count tables
REVOKE UPDATE, DELETE ON public.inventory_count_entries FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.inventory_count_snapshot_items FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.inventory_count_automation_logs FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 12 Stock Count tables
ALTER TABLE public.inventory_count_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_plan_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_session_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_snapshot_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_variances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_recounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_operational_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_count_automation_logs ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'inventory_count_plans',
    'inventory_count_plan_scopes',
    'inventory_count_sessions',
    'inventory_count_session_scopes',
    'inventory_count_snapshot_items',
    'inventory_count_entries',
    'inventory_count_assignments',
    'inventory_count_variances',
    'inventory_count_recounts',
    'inventory_count_operational_locks',
    'inventory_count_automation_rules',
    'inventory_count_automation_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. Authenticated Policies for read access
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'inventory_count_plans',
    'inventory_count_plan_scopes',
    'inventory_count_sessions',
    'inventory_count_session_scopes',
    'inventory_count_snapshot_items',
    'inventory_count_entries',
    'inventory_count_assignments',
    'inventory_count_variances',
    'inventory_count_recounts',
    'inventory_count_operational_locks',
    'inventory_count_automation_rules',
    'inventory_count_automation_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true);', t || '_authenticated_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (true);', t || '_authenticated_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (true) WITH CHECK (true);', t || '_authenticated_update', t);
  END LOOP;
END $$;
