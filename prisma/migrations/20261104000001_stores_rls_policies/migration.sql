-- =============================================================================
-- Migration: 20261104000001_stores_rls_policies
-- Description: PostgreSQL Row-Level Security for Stores and Warehouse Assignments
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- Enable RLS
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_service_branches ENABLE ROW LEVEL SECURITY;

-- 1. STORES Policies
DROP POLICY IF EXISTS "stores_service_role_all" ON public.stores;
CREATE POLICY "stores_service_role_all" ON public.stores 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stores_select_scoped" ON public.stores;
CREATE POLICY "stores_select_scoped" ON public.stores 
    FOR SELECT TO authenticated 
    USING (
        public.has_permission('organization.store.view', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
        AND deleted_at IS NULL
    );

DROP POLICY IF EXISTS "stores_insert_scoped" ON public.stores;
CREATE POLICY "stores_insert_scoped" ON public.stores 
    FOR INSERT TO authenticated 
    WITH CHECK (
        public.has_permission('organization.store.create', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    );

DROP POLICY IF EXISTS "stores_update_scoped" ON public.stores;
CREATE POLICY "stores_update_scoped" ON public.stores 
    FOR UPDATE TO authenticated 
    USING (
        public.has_permission('organization.store.update', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    )
    WITH CHECK (
        public.has_permission('organization.store.update', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    );

-- 2. STORE_WAREHOUSES Policies
DROP POLICY IF EXISTS "store_warehouses_service_role_all" ON public.store_warehouses;
CREATE POLICY "store_warehouses_service_role_all" ON public.store_warehouses 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "store_warehouses_select_scoped" ON public.store_warehouses;
CREATE POLICY "store_warehouses_select_scoped" ON public.store_warehouses 
    FOR SELECT TO authenticated 
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s 
            WHERE s.id = store_id 
              AND public.has_branch_scope(s.branch_id)
        )
        OR public.has_warehouse_scope(warehouse_id)
    );

DROP POLICY IF EXISTS "store_warehouses_modify_scoped" ON public.store_warehouses;
CREATE POLICY "store_warehouses_modify_scoped" ON public.store_warehouses 
    FOR ALL TO authenticated 
    USING (
        public.has_permission('organization.store.assign_warehouse', NULL, warehouse_id)
        OR public.has_permission('organization.store.approve_assignment', NULL, warehouse_id)
    )
    WITH CHECK (
        public.has_permission('organization.store.assign_warehouse', NULL, warehouse_id)
        OR public.has_permission('organization.store.approve_assignment', NULL, warehouse_id)
    );

-- 3. WAREHOUSE_SERVICE_BRANCHES Policies
DROP POLICY IF EXISTS "wsb_service_role_all" ON public.warehouse_service_branches;
CREATE POLICY "wsb_service_role_all" ON public.warehouse_service_branches 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "wsb_select_scoped" ON public.warehouse_service_branches;
CREATE POLICY "wsb_select_scoped" ON public.warehouse_service_branches 
    FOR SELECT TO authenticated 
    USING (
        public.has_branch_scope(branch_id) OR public.has_warehouse_scope(warehouse_id)
    );

DROP POLICY IF EXISTS "wsb_modify_scoped" ON public.warehouse_service_branches;
CREATE POLICY "wsb_modify_scoped" ON public.warehouse_service_branches 
    FOR ALL TO authenticated 
    USING (
        public.has_permission('organization.warehouse.manage_service_branches', branch_id, warehouse_id)
    )
    WITH CHECK (
        public.has_permission('organization.warehouse.manage_service_branches', branch_id, warehouse_id)
    );

