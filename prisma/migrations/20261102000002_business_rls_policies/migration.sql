-- =============================================================================
-- Migration: PostgreSQL Business Tables Row-Level Security (RLS) Policies
-- Feature: 003-auth-rbac-system
-- Security standard: Fail closed by default; bypass for service_role; enforce scopes & permissions
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. COMPANIES Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "companies_service_role_all" ON public.companies;
CREATE POLICY "companies_service_role_all"
  ON public.companies
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "companies_select_policy" ON public.companies;
CREATE POLICY "companies_select_policy"
  ON public.companies
  FOR SELECT
  TO authenticated
  USING (
    public.current_employee_id() IS NOT NULL
  );

DROP POLICY IF EXISTS "companies_modify_policy" ON public.companies;
CREATE POLICY "companies_modify_policy"
  ON public.companies
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('system.company.update')
  )
  WITH CHECK (
    public.has_permission('system.company.update')
  );

-- -----------------------------------------------------------------------------
-- 2. BRANCHES Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branches_service_role_all" ON public.branches;
CREATE POLICY "branches_service_role_all"
  ON public.branches
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "branches_select_policy" ON public.branches;
CREATE POLICY "branches_select_policy"
  ON public.branches
  FOR SELECT
  TO authenticated
  USING (
    public.has_branch_scope(id) 
    OR public.has_permission('system.branches.view')
  );

DROP POLICY IF EXISTS "branches_modify_policy" ON public.branches;
CREATE POLICY "branches_modify_policy"
  ON public.branches
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('system.branches.update')
  )
  WITH CHECK (
    public.has_permission('system.branches.update')
  );

-- -----------------------------------------------------------------------------
-- 3. WAREHOUSES Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "warehouses_service_role_all" ON public.warehouses;
CREATE POLICY "warehouses_service_role_all"
  ON public.warehouses
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "warehouses_select_policy" ON public.warehouses;
CREATE POLICY "warehouses_select_policy"
  ON public.warehouses
  FOR SELECT
  TO authenticated
  USING (
    public.has_warehouse_scope(id)
    OR public.has_branch_scope(branch_id)
    OR public.has_permission('warehouse.topology.view')
  );

DROP POLICY IF EXISTS "warehouses_modify_policy" ON public.warehouses;
CREATE POLICY "warehouses_modify_policy"
  ON public.warehouses
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('warehouse.topology.update')
  )
  WITH CHECK (
    public.has_permission('warehouse.topology.update')
  );

-- -----------------------------------------------------------------------------
-- 4. WAREHOUSE_LOCATIONS Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.warehouse_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "locations_service_role_all" ON public.warehouse_locations;
CREATE POLICY "locations_service_role_all"
  ON public.warehouse_locations
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "locations_select_policy" ON public.warehouse_locations;
CREATE POLICY "locations_select_policy"
  ON public.warehouse_locations
  FOR SELECT
  TO authenticated
  USING (
    public.has_warehouse_scope(warehouse_id)
    OR public.has_permission('warehouse.locations.view')
  );

DROP POLICY IF EXISTS "locations_modify_policy" ON public.warehouse_locations;
CREATE POLICY "locations_modify_policy"
  ON public.warehouse_locations
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('warehouse.locations.update')
  )
  WITH CHECK (
    public.has_permission('warehouse.locations.update')
  );

-- -----------------------------------------------------------------------------
-- 5. PRODUCTS Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "products_service_role_all" ON public.products;
CREATE POLICY "products_service_role_all"
  ON public.products
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "products_select_policy" ON public.products;
CREATE POLICY "products_select_policy"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (
    public.has_permission('inventory.products.view')
    OR public.current_employee_id() IS NOT NULL
  );

DROP POLICY IF EXISTS "products_modify_policy" ON public.products;
CREATE POLICY "products_modify_policy"
  ON public.products
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('inventory.products.update')
    OR public.has_permission('inventory.products.create')
  )
  WITH CHECK (
    public.has_permission('inventory.products.update')
    OR public.has_permission('inventory.products.create')
  );

-- -----------------------------------------------------------------------------
-- 6. ORDERS Table RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orders_service_role_all" ON public.orders;
CREATE POLICY "orders_service_role_all"
  ON public.orders
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "orders_select_policy" ON public.orders;
CREATE POLICY "orders_select_policy"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    public.has_permission('sales.orders.view')
    OR public.has_permission('pos.terminal.access')
    OR public.current_employee_id() IS NOT NULL
  );

DROP POLICY IF EXISTS "orders_modify_policy" ON public.orders;
CREATE POLICY "orders_modify_policy"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (
    public.has_permission('sales.orders.create')
    OR public.has_permission('pos.terminal.access')
  )
  WITH CHECK (
    public.has_permission('sales.orders.create')
    OR public.has_permission('pos.terminal.access')
  );

