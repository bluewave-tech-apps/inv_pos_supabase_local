-- =============================================================================
-- Migration: 20261214000001_security_rls_core_and_tightening
-- Description:
--   Part A (CRIT-07): Enable Row-Level Security (RLS), revoke `anon` privileges,
--     and enforce least-privilege tenant/role policies on 13 core Auth, RBAC,
--     Audit, and Operational tables that previously lacked RLS.
--   Part B (CRIT-08): Replace overly permissive `USING (true)` / `WITH CHECK (true)`
--     policies for `authenticated` on all 12 Stock Count tables and all 21
--     Fulfillment & Shipment tables with strict company-scoped + RBAC policies.
-- =============================================================================

-- =============================================================================
-- PART A: CORE AUTH, RBAC, AUDIT & OPERATIONAL TABLES (CRIT-07)
-- =============================================================================

-- 0. Revoke all anonymous access and protect immutable audit log
REVOKE ALL ON TABLE
  public.employees,
  public.users,
  public.roles,
  public.permissions,
  public.role_permissions,
  public.employee_role_assignments,
  public.user_permission_overrides,
  public.security_audit_logs,
  public.event_outbox,
  public.addresses,
  public.approval_policies,
  public.approval_actions,
  public.stock_movements
FROM anon;

REVOKE UPDATE, DELETE ON TABLE public.security_audit_logs FROM PUBLIC, authenticated;
REVOKE ALL ON TABLE public.event_outbox FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 13 core tables
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- 2. Service role full-access policies
DO $$
DECLARE
  t TEXT;
  core_tables TEXT[] := ARRAY[
    'employees',
    'users',
    'roles',
    'permissions',
    'role_permissions',
    'employee_role_assignments',
    'user_permission_overrides',
    'security_audit_logs',
    'event_outbox',
    'addresses',
    'approval_policies',
    'approval_actions',
    'stock_movements'
  ];
BEGIN
  FOREACH t IN ARRAY core_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. `public.users`: Self-access only for authenticated users
DROP POLICY IF EXISTS users_authenticated_select ON public.users;
CREATE POLICY users_authenticated_select ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS users_authenticated_update ON public.users;
CREATE POLICY users_authenticated_update ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 4. `public.employees`: Own record or same-company employees
DROP POLICY IF EXISTS employees_authenticated_select ON public.employees;
CREATE POLICY employees_authenticated_select ON public.employees
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = primary_branch_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS employees_authenticated_insert ON public.employees;
CREATE POLICY employees_authenticated_insert ON public.employees
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission('security.assignments.manage', primary_branch_id, NULL)
    AND EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = primary_branch_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS employees_authenticated_update ON public.employees;
CREATE POLICY employees_authenticated_update ON public.employees
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = primary_branch_id
        AND b.company_id = public.current_company_id()
    )
    AND (
      auth_user_id = auth.uid()
      OR public.has_permission('security.assignments.manage', primary_branch_id, NULL)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = primary_branch_id
        AND b.company_id = public.current_company_id()
    )
  );

-- 5. RBAC catalog & configuration tables (`roles`, `permissions`, `role_permissions`)
DROP POLICY IF EXISTS roles_authenticated_select ON public.roles;
CREATE POLICY roles_authenticated_select ON public.roles
  FOR SELECT TO authenticated
  USING (public.current_employee_id() IS NOT NULL);

DROP POLICY IF EXISTS roles_authenticated_write ON public.roles;
CREATE POLICY roles_authenticated_write ON public.roles
  FOR ALL TO authenticated
  USING (public.has_permission('security.roles.manage', NULL, NULL))
  WITH CHECK (public.has_permission('security.roles.manage', NULL, NULL));

DROP POLICY IF EXISTS permissions_authenticated_select ON public.permissions;
CREATE POLICY permissions_authenticated_select ON public.permissions
  FOR SELECT TO authenticated
  USING (public.current_employee_id() IS NOT NULL);

DROP POLICY IF EXISTS role_permissions_authenticated_select ON public.role_permissions;
CREATE POLICY role_permissions_authenticated_select ON public.role_permissions
  FOR SELECT TO authenticated
  USING (public.current_employee_id() IS NOT NULL);

DROP POLICY IF EXISTS role_permissions_authenticated_write ON public.role_permissions;
CREATE POLICY role_permissions_authenticated_write ON public.role_permissions
  FOR ALL TO authenticated
  USING (public.has_permission('security.matrix.update', NULL, NULL))
  WITH CHECK (public.has_permission('security.matrix.update', NULL, NULL));

-- 6. `public.employee_role_assignments` (Own or company-scoped RBAC view/manage; self-mutation blocked)
DROP POLICY IF EXISTS era_authenticated_select ON public.employee_role_assignments;
CREATE POLICY era_authenticated_select ON public.employee_role_assignments
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR (
      public.has_permission('security.assignments.view', NULL, NULL)
      AND EXISTS (
        SELECT 1 FROM public.employees e
        JOIN public.branches b ON b.id = e.primary_branch_id
        WHERE e.id = employee_id
          AND b.company_id = public.current_company_id()
      )
    )
  );

DROP POLICY IF EXISTS era_authenticated_insert ON public.employee_role_assignments;
CREATE POLICY era_authenticated_insert ON public.employee_role_assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.assignments.manage', NULL, NULL)
    AND EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = employee_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS era_authenticated_update ON public.employee_role_assignments;
CREATE POLICY era_authenticated_update ON public.employee_role_assignments
  FOR UPDATE TO authenticated
  USING (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.assignments.manage', NULL, NULL)
    AND EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = employee_id
        AND b.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.assignments.manage', NULL, NULL)
  );

-- 7. `public.user_permission_overrides` (Own or company-scoped RBAC view/manage; self-mutation blocked)
DROP POLICY IF EXISTS upo_authenticated_select ON public.user_permission_overrides;
CREATE POLICY upo_authenticated_select ON public.user_permission_overrides
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR (
      public.has_permission('security.overrides.view', branch_id, warehouse_id)
      AND EXISTS (
        SELECT 1 FROM public.employees e
        JOIN public.branches b ON b.id = e.primary_branch_id
        WHERE e.id = employee_id
          AND b.company_id = public.current_company_id()
      )
    )
  );

DROP POLICY IF EXISTS upo_authenticated_insert ON public.user_permission_overrides;
CREATE POLICY upo_authenticated_insert ON public.user_permission_overrides
  FOR INSERT TO authenticated
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.overrides.manage', branch_id, warehouse_id)
    AND EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = employee_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS upo_authenticated_update ON public.user_permission_overrides;
CREATE POLICY upo_authenticated_update ON public.user_permission_overrides
  FOR UPDATE TO authenticated
  USING (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.overrides.manage', branch_id, warehouse_id)
    AND EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = employee_id
        AND b.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND public.has_permission('security.overrides.manage', branch_id, warehouse_id)
  );

-- 8. `public.security_audit_logs` (Immutable append-only; read restricted by company & permission)
DROP POLICY IF EXISTS security_audit_logs_authenticated_select ON public.security_audit_logs;
CREATE POLICY security_audit_logs_authenticated_select ON public.security_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.has_permission('security.audit_logs.view', NULL, NULL)
    AND (
      actor_employee_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.employees e
        JOIN public.branches b ON b.id = e.primary_branch_id
        WHERE e.id = actor_employee_id
          AND b.company_id = public.current_company_id()
      )
    )
  );

DROP POLICY IF EXISTS security_audit_logs_authenticated_insert ON public.security_audit_logs;
CREATE POLICY security_audit_logs_authenticated_insert ON public.security_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_auth_id IS NULL OR actor_auth_id = auth.uid()
  );

-- 9. `public.approval_policies` & `public.approval_actions`
DROP POLICY IF EXISTS approval_policies_authenticated_select ON public.approval_policies;
CREATE POLICY approval_policies_authenticated_select ON public.approval_policies
  FOR SELECT TO authenticated
  USING (
    branch_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = branch_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS approval_policies_authenticated_write ON public.approval_policies;
CREATE POLICY approval_policies_authenticated_write ON public.approval_policies
  FOR ALL TO authenticated
  USING (public.has_permission('security.approval_policies.manage', branch_id, warehouse_id))
  WITH CHECK (public.has_permission('security.approval_policies.manage', branch_id, warehouse_id));

DROP POLICY IF EXISTS approval_actions_authenticated_select ON public.approval_actions;
CREATE POLICY approval_actions_authenticated_select ON public.approval_actions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = approver_employee_id
        AND b.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS approval_actions_authenticated_insert ON public.approval_actions;
CREATE POLICY approval_actions_authenticated_insert ON public.approval_actions
  FOR INSERT TO authenticated
  WITH CHECK (
    approver_employee_id = public.current_employee_id()
    AND EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.branches b ON b.id = e.primary_branch_id
      WHERE e.id = approver_employee_id
        AND b.company_id = public.current_company_id()
    )
  );

-- 10. `public.addresses` (Scoped via linked company branch, warehouse, or customer address)
DROP POLICY IF EXISTS addresses_authenticated_select ON public.addresses;
CREATE POLICY addresses_authenticated_select ON public.addresses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.branch_addresses ba
      JOIN public.branches b ON b.id = ba.branch_id
      WHERE ba.address_id = id AND b.company_id = public.current_company_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.warehouse_addresses wa
      JOIN public.warehouses w ON w.id = wa.warehouse_id
      JOIN public.branches b ON b.id = w.branch_id
      WHERE wa.address_id = id AND b.company_id = public.current_company_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.customer_addresses ca
      JOIN public.customers c ON c.id = ca.customer_id
      WHERE ca.address_id = id AND c.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS addresses_authenticated_insert ON public.addresses;
CREATE POLICY addresses_authenticated_insert ON public.addresses
  FOR INSERT TO authenticated
  WITH CHECK (public.current_employee_id() IS NOT NULL);

DROP POLICY IF EXISTS addresses_authenticated_update ON public.addresses;
CREATE POLICY addresses_authenticated_update ON public.addresses
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.branch_addresses ba
      JOIN public.branches b ON b.id = ba.branch_id
      WHERE ba.address_id = id AND b.company_id = public.current_company_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.warehouse_addresses wa
      JOIN public.warehouses w ON w.id = wa.warehouse_id
      JOIN public.branches b ON b.id = w.branch_id
      WHERE wa.address_id = id AND b.company_id = public.current_company_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.customer_addresses ca
      JOIN public.customers c ON c.id = ca.customer_id
      WHERE ca.address_id = id AND c.company_id = public.current_company_id()
    )
  )
  WITH CHECK (public.current_employee_id() IS NOT NULL);

-- 11. `public.stock_movements` (Company-scoped via product)
DROP POLICY IF EXISTS stock_movements_authenticated_select ON public.stock_movements;
CREATE POLICY stock_movements_authenticated_select ON public.stock_movements
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND p.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS stock_movements_authenticated_insert ON public.stock_movements;
CREATE POLICY stock_movements_authenticated_insert ON public.stock_movements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission('inventory.items.update', NULL, NULL)
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND p.company_id = public.current_company_id()
    )
  );


-- =============================================================================
-- PART B: TIGHTEN OVERLY PERMISSIVE STOCK COUNT & FULFILLMENT RLS (CRIT-08)
-- =============================================================================

-- 12. Drop legacy permissive `USING (true)` authenticated policies on Stock Count & Fulfillment
DO $$
DECLARE
  t TEXT;
  tighten_tables TEXT[] := ARRAY[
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
    'inventory_count_automation_logs',
    'fulfillments',
    'fulfillment_line_items',
    'picking_tasks',
    'picking_task_items',
    'picking_item_serials',
    'quality_inspection_records',
    'quality_inspection_items',
    'packages',
    'package_items',
    'shipments',
    'shipment_address_snapshots',
    'shipment_items',
    'shipment_handovers',
    'proof_of_deliveries',
    'delivery_reviews',
    'fulfillment_status_histories',
    'shipment_status_histories',
    'fulfillment_exceptions',
    'external_delivery_mappings',
    'external_delivery_events',
    'fulfillment_configurations'
  ];
BEGIN
  FOREACH t IN ARRAY tighten_tables LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_update', t);
  END LOOP;
END $$;

-- 13. Stock Count direct `company_id` tables
DO $$
DECLARE
  t TEXT;
  sc_company_tables TEXT[] := ARRAY[
    'inventory_count_plans',
    'inventory_count_sessions',
    'inventory_count_operational_locks',
    'inventory_count_automation_rules'
  ];
BEGIN
  FOREACH t IN ARRAY sc_company_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (company_id = public.current_company_id());',
      t || '_authenticated_select', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (company_id = public.current_company_id());',
      t || '_authenticated_insert', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (company_id = public.current_company_id()) WITH CHECK (company_id = public.current_company_id());',
      t || '_authenticated_update', t
    );
  END LOOP;
END $$;

-- 14. Stock Count child tables scoped via parent `plan_id` / `count_session_id` / `rule_id`
CREATE POLICY inventory_count_plan_scopes_authenticated_select ON public.inventory_count_plan_scopes
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inventory_count_plans p WHERE p.id = plan_id AND p.company_id = public.current_company_id()));
CREATE POLICY inventory_count_plan_scopes_authenticated_insert ON public.inventory_count_plan_scopes
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.inventory_count_plans p WHERE p.id = plan_id AND p.company_id = public.current_company_id()));
CREATE POLICY inventory_count_plan_scopes_authenticated_update ON public.inventory_count_plan_scopes
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inventory_count_plans p WHERE p.id = plan_id AND p.company_id = public.current_company_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.inventory_count_plans p WHERE p.id = plan_id AND p.company_id = public.current_company_id()));

DO $$
DECLARE
  t TEXT;
  sc_session_child_tables TEXT[] := ARRAY[
    'inventory_count_session_scopes',
    'inventory_count_snapshot_items',
    'inventory_count_entries',
    'inventory_count_assignments',
    'inventory_count_variances',
    'inventory_count_recounts'
  ];
BEGIN
  FOREACH t IN ARRAY sc_session_child_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.inventory_count_sessions s WHERE s.id = count_session_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_select', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.inventory_count_sessions s WHERE s.id = count_session_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_insert', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.inventory_count_sessions s WHERE s.id = count_session_id AND s.company_id = public.current_company_id())) WITH CHECK (EXISTS (SELECT 1 FROM public.inventory_count_sessions s WHERE s.id = count_session_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_update', t
    );
  END LOOP;
END $$;

CREATE POLICY inventory_count_automation_logs_authenticated_select ON public.inventory_count_automation_logs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inventory_count_automation_rules r WHERE r.id = rule_id AND r.company_id = public.current_company_id()));
CREATE POLICY inventory_count_automation_logs_authenticated_insert ON public.inventory_count_automation_logs
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.inventory_count_automation_rules r WHERE r.id = rule_id AND r.company_id = public.current_company_id()));

-- 15. Fulfillment & Shipment direct `company_id` tables
DO $$
DECLARE
  t TEXT;
  ff_company_tables TEXT[] := ARRAY[
    'fulfillments',
    'picking_tasks',
    'quality_inspection_records',
    'packages',
    'shipments',
    'fulfillment_status_histories',
    'shipment_status_histories',
    'fulfillment_exceptions',
    'external_delivery_mappings',
    'external_delivery_events',
    'fulfillment_configurations'
  ];
BEGIN
  FOREACH t IN ARRAY ff_company_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (company_id = public.current_company_id() AND public.has_permission(''sales.fulfillment.view'', NULL, NULL));',
      t || '_authenticated_select', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (company_id = public.current_company_id());',
      t || '_authenticated_insert', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (company_id = public.current_company_id()) WITH CHECK (company_id = public.current_company_id());',
      t || '_authenticated_update', t
    );
  END LOOP;
END $$;

-- 16. Fulfillment & Shipment child tables scoped via parent FK -> `company_id`
CREATE POLICY fulfillment_line_items_authenticated_select ON public.fulfillment_line_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.fulfillments f WHERE f.id = fulfillment_id AND f.company_id = public.current_company_id()));
CREATE POLICY fulfillment_line_items_authenticated_insert ON public.fulfillment_line_items
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.fulfillments f WHERE f.id = fulfillment_id AND f.company_id = public.current_company_id()));
CREATE POLICY fulfillment_line_items_authenticated_update ON public.fulfillment_line_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.fulfillments f WHERE f.id = fulfillment_id AND f.company_id = public.current_company_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.fulfillments f WHERE f.id = fulfillment_id AND f.company_id = public.current_company_id()));

CREATE POLICY picking_task_items_authenticated_select ON public.picking_task_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.picking_tasks pt WHERE pt.id = picking_task_id AND pt.company_id = public.current_company_id()));
CREATE POLICY picking_task_items_authenticated_insert ON public.picking_task_items
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.picking_tasks pt WHERE pt.id = picking_task_id AND pt.company_id = public.current_company_id()));
CREATE POLICY picking_task_items_authenticated_update ON public.picking_task_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.picking_tasks pt WHERE pt.id = picking_task_id AND pt.company_id = public.current_company_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.picking_tasks pt WHERE pt.id = picking_task_id AND pt.company_id = public.current_company_id()));

CREATE POLICY picking_item_serials_authenticated_select ON public.picking_item_serials
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.picking_task_items pti
    JOIN public.picking_tasks pt ON pt.id = pti.picking_task_id
    WHERE pti.id = picking_task_item_id AND pt.company_id = public.current_company_id()
  ));
CREATE POLICY picking_item_serials_authenticated_insert ON public.picking_item_serials
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.picking_task_items pti
    JOIN public.picking_tasks pt ON pt.id = pti.picking_task_id
    WHERE pti.id = picking_task_item_id AND pt.company_id = public.current_company_id()
  ));

CREATE POLICY quality_inspection_items_authenticated_select ON public.quality_inspection_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quality_inspection_records q WHERE q.id = quality_inspection_id AND q.company_id = public.current_company_id()));
CREATE POLICY quality_inspection_items_authenticated_insert ON public.quality_inspection_items
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.quality_inspection_records q WHERE q.id = quality_inspection_id AND q.company_id = public.current_company_id()));
CREATE POLICY quality_inspection_items_authenticated_update ON public.quality_inspection_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quality_inspection_records q WHERE q.id = quality_inspection_id AND q.company_id = public.current_company_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.quality_inspection_records q WHERE q.id = quality_inspection_id AND q.company_id = public.current_company_id()));

CREATE POLICY package_items_authenticated_select ON public.package_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.packages p WHERE p.id = package_id AND p.company_id = public.current_company_id()));
CREATE POLICY package_items_authenticated_insert ON public.package_items
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.packages p WHERE p.id = package_id AND p.company_id = public.current_company_id()));
CREATE POLICY package_items_authenticated_update ON public.package_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.packages p WHERE p.id = package_id AND p.company_id = public.current_company_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.packages p WHERE p.id = package_id AND p.company_id = public.current_company_id()));

DO $$
DECLARE
  t TEXT;
  ff_shipment_child_tables TEXT[] := ARRAY[
    'shipment_address_snapshots',
    'shipment_items',
    'shipment_handovers',
    'proof_of_deliveries',
    'delivery_reviews'
  ];
BEGIN
  FOREACH t IN ARRAY ff_shipment_child_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_select', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_insert', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.company_id = public.current_company_id())) WITH CHECK (EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.company_id = public.current_company_id()));',
      t || '_authenticated_update', t
    );
  END LOOP;
END $$;
