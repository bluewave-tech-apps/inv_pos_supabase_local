-- ============================================================================
-- Feature 014: POS Management Module - Migration 4 (T011)
-- Non-recursive SECURITY DEFINER terminal access helper, Supabase RLS policies,
-- zero client access to employee_pos_credentials, and POS module/screens/permissions/roles seeds.
-- ============================================================================

-- 1. Non-recursive SECURITY DEFINER helper: public.has_pos_terminal_access(TEXT)
CREATE OR REPLACE FUNCTION public.has_pos_terminal_access(p_terminal_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_company_id BIGINT;
  v_branch_id BIGINT;
  v_deleted_at TIMESTAMPTZ;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT t.company_id, t.branch_id, t.deleted_at
  INTO v_company_id, v_branch_id, v_deleted_at
  FROM public.pos_terminals t
  WHERE t.id = p_terminal_id;

  IF v_company_id IS NULL OR v_deleted_at IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  IF v_company_id <> public.current_company_id() THEN
    RETURN FALSE;
  END IF;

  IF NOT public.has_branch_scope(v_branch_id) THEN
    RETURN FALSE;
  END IF;

  -- Admins or managers with terminal management authority and branch scope can govern terminals
  IF public.has_permission('pos.terminal.manage', v_branch_id, NULL)
     OR public.has_permission('pos.admin.view', v_branch_id, NULL) THEN
    RETURN TRUE;
  END IF;

  -- Operational users must hold an active, time-valid assignment on that specific terminal
  RETURN EXISTS (
    SELECT 1
    FROM public.pos_terminal_employees pte
    WHERE pte.pos_terminal_id = p_terminal_id
      AND pte.employee_id = v_employee_id
      AND pte.is_active = TRUE
      AND pte.valid_from <= CURRENT_TIMESTAMP
      AND (pte.valid_until IS NULL OR pte.valid_until > CURRENT_TIMESTAMP)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.has_pos_terminal_access(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_pos_terminal_access(TEXT) TO authenticated, service_role;

-- 2. Enable RLS & configure policies on all new POS tables (+ employee_pos_credentials zero-client rule)
ALTER TABLE public.pos_terminal_warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_terminal_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_pos_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_terminal_printers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_terminal_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_register_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_employee_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_terminal_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_suspended_carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_suspended_cart_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_action_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_offline_operations ENABLE ROW LEVEL SECURITY;

-- Service role full bypass on all 15 new tables
DO $$
DECLARE
  v_tbl TEXT;
  v_tables TEXT[] := ARRAY[
    'pos_terminal_warehouses',
    'pos_terminal_employees',
    'employee_pos_credentials',
    'pos_devices',
    'pos_terminal_printers',
    'pos_cash_registers',
    'pos_terminal_registers',
    'pos_register_sessions',
    'pos_employee_shifts',
    'pos_terminal_payment_methods',
    'pos_settings',
    'pos_suspended_carts',
    'pos_suspended_cart_lines',
    'pos_action_approvals',
    'pos_offline_operations'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "service_role_all_%s" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format('CREATE POLICY "service_role_all_%s" ON public.%I FOR ALL TO service_role USING (TRUE) WITH CHECK (TRUE);', v_tbl, v_tbl);
  END LOOP;
END $$;

-- CRITICAL: employee_pos_credentials -> ZERO client SELECT / INSERT / UPDATE / DELETE access
DROP POLICY IF EXISTS "deny_client_employee_pos_credentials" ON public.employee_pos_credentials;
CREATE POLICY "deny_client_employee_pos_credentials"
  ON public.employee_pos_credentials
  FOR ALL
  TO authenticated, anon
  USING (FALSE)
  WITH CHECK (FALSE);

-- Terminal-scoped operational & admin tables
DROP POLICY IF EXISTS "auth_select_pos_terminal_warehouses" ON public.pos_terminal_warehouses;
CREATE POLICY "auth_select_pos_terminal_warehouses"
  ON public.pos_terminal_warehouses FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

DROP POLICY IF EXISTS "auth_select_pos_terminal_employees" ON public.pos_terminal_employees;
CREATE POLICY "auth_select_pos_terminal_employees"
  ON public.pos_terminal_employees FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (employee_id = public.current_employee_id() OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_devices" ON public.pos_devices;
CREATE POLICY "auth_select_pos_devices"
  ON public.pos_devices FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND (pos_terminal_id IS NULL OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_terminal_printers" ON public.pos_terminal_printers;
CREATE POLICY "auth_select_pos_terminal_printers"
  ON public.pos_terminal_printers FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

DROP POLICY IF EXISTS "auth_select_pos_cash_registers" ON public.pos_cash_registers;
CREATE POLICY "auth_select_pos_cash_registers"
  ON public.pos_cash_registers FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_branch_scope(branch_id));

DROP POLICY IF EXISTS "auth_select_pos_terminal_registers" ON public.pos_terminal_registers;
CREATE POLICY "auth_select_pos_terminal_registers"
  ON public.pos_terminal_registers FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

DROP POLICY IF EXISTS "auth_select_pos_register_sessions" ON public.pos_register_sessions;
CREATE POLICY "auth_select_pos_register_sessions"
  ON public.pos_register_sessions FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND (pos_terminal_id IS NULL OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_employee_shifts" ON public.pos_employee_shifts;
CREATE POLICY "auth_select_pos_employee_shifts"
  ON public.pos_employee_shifts FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND (employee_id = public.current_employee_id() OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_terminal_payment_methods" ON public.pos_terminal_payment_methods;
CREATE POLICY "auth_select_pos_terminal_payment_methods"
  ON public.pos_terminal_payment_methods FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

DROP POLICY IF EXISTS "auth_select_pos_settings" ON public.pos_settings;
CREATE POLICY "auth_select_pos_settings"
  ON public.pos_settings FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (branch_id IS NULL OR public.has_branch_scope(branch_id))
    AND (pos_terminal_id IS NULL OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_suspended_carts" ON public.pos_suspended_carts;
CREATE POLICY "auth_select_pos_suspended_carts"
  ON public.pos_suspended_carts FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

DROP POLICY IF EXISTS "auth_select_pos_suspended_cart_lines" ON public.pos_suspended_cart_lines;
CREATE POLICY "auth_select_pos_suspended_cart_lines"
  ON public.pos_suspended_cart_lines FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pos_suspended_carts c
      WHERE c.id = suspended_cart_id
        AND c.company_id = public.current_company_id()
        AND public.has_pos_terminal_access(c.pos_terminal_id)
    )
  );

DROP POLICY IF EXISTS "auth_select_pos_action_approvals" ON public.pos_action_approvals;
CREATE POLICY "auth_select_pos_action_approvals"
  ON public.pos_action_approvals FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND (requested_by_employee_id = public.current_employee_id() OR public.has_pos_terminal_access(pos_terminal_id))
  );

DROP POLICY IF EXISTS "auth_select_pos_offline_operations" ON public.pos_offline_operations;
CREATE POLICY "auth_select_pos_offline_operations"
  ON public.pos_offline_operations FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_pos_terminal_access(pos_terminal_id));

-- 3. Seed POS Module, 41 Screens, 88+ Permissions & 7 Role Templates (idempotent)
INSERT INTO public.modules (key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
VALUES ('pos', 'Point of Sale (POS)', 'Enterprise POS terminal governance, registers, cashier shifts, checkout, returns, approvals, and offline sync', 'MonitorSmartphone', '/pos', 30, TRUE, TRUE)
ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, route_prefix = EXCLUDED.route_prefix;

DO $$
DECLARE
  v_pos_mod_id SMALLINT;
BEGIN
  SELECT id INTO v_pos_mod_id FROM public.modules WHERE key = 'pos';

  -- Permissions catalog (all 10 existing keys preserved + 80 new keys = 90 POS keys)
  INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
  VALUES
    -- Group 1: Admin & Dashboard (6)
    (gen_random_uuid(), 'pos.admin.view', v_pos_mod_id, 'admin', 'view', 'View POS Admin Control Center', 'Access POS administrative overview and KPIs', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.admin.dashboard.view', v_pos_mod_id, 'admin_dashboard', 'view', 'View POS Operational Dashboard', 'Inspect live terminal, register, and conflict metrics', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.admin.audit.view', v_pos_mod_id, 'admin_audit', 'view', 'View POS Security Audit Logs', 'Read immutable POS action and security audit history', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.admin.audit.export', v_pos_mod_id, 'admin_audit', 'export', 'Export POS Audit Logs', 'Export POS audit logs to CSV/JSON', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.admin.roles.view', v_pos_mod_id, 'admin_roles', 'view', 'View POS Roles Matrix', 'Inspect POS role templates and permission mappings', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.admin.roles.manage', v_pos_mod_id, 'admin_roles', 'manage', 'Manage POS Roles', 'Update role templates or user POS overrides', 'CRITICAL', TRUE),

    -- Group 2: Terminals & Warehouses (11)
    (gen_random_uuid(), 'pos.terminal.view', v_pos_mod_id, 'terminal', 'view', 'View POS Terminals', 'View POS terminals and status', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.terminal.create', v_pos_mod_id, 'terminal', 'create', 'Create POS Terminal', 'Create new POS terminal in Draft status', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.terminal.update', v_pos_mod_id, 'terminal', 'update', 'Update POS Terminal', 'Edit terminal settings and policies', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.terminal.manage', v_pos_mod_id, 'terminal', 'manage', 'Manage All POS Terminals', 'Cross-terminal administrative authority within branch', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.terminal.activate', v_pos_mod_id, 'terminal', 'activate', 'Activate POS Terminal', 'Transition terminal to ACTIVE status', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.terminal.deactivate', v_pos_mod_id, 'terminal', 'deactivate', 'Deactivate POS Terminal', 'Transition terminal to INACTIVE or MAINTENANCE', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.terminal.suspend', v_pos_mod_id, 'terminal', 'suspend', 'Suspend POS Terminal', 'Suspend active POS terminal immediately', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.terminal.decommission', v_pos_mod_id, 'terminal', 'decommission', 'Decommission POS Terminal', 'Permanently retire unused/old POS terminal', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.terminal.delete', v_pos_mod_id, 'terminal', 'delete', 'Delete Unused Draft Terminal', 'Soft-delete unused draft POS terminals', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.terminal.warehouses.view', v_pos_mod_id, 'terminal_warehouses', 'view', 'View Terminal Warehouses', 'View warehouse mappings for POS terminals', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.terminal.warehouses.manage', v_pos_mod_id, 'terminal_warehouses', 'manage', 'Manage Terminal Warehouses', 'Assign default and allowed fulfillment warehouses', 'SENSITIVE', TRUE),

    -- Group 3: Employees & PIN Security (8)
    (gen_random_uuid(), 'pos.employee.view', v_pos_mod_id, 'employee', 'view', 'View Assigned POS Operators', 'List employees assigned to POS terminals', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.employee.assign', v_pos_mod_id, 'employee', 'assign', 'Assign Employee to Terminal', 'Assign or extend operator terminal authorization', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.employee.revoke', v_pos_mod_id, 'employee', 'revoke', 'Revoke Terminal Employee Assignment', 'Revoke operator access to a terminal', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.pin.set_own', v_pos_mod_id, 'pin', 'set_own', 'Set Own POS PIN', 'Configure or rotate personal 4-12 digit POS PIN', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.pin.reset_others', v_pos_mod_id, 'pin', 'reset_others', 'Reset Other Employee POS PIN', 'Admin reset and unlock employee POS PIN credentials', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.pin.verify', v_pos_mod_id, 'pin', 'verify', 'Verify POS Operator PIN', 'Perform PIN challenge for cashier switch or re-auth', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.pin.unlock', v_pos_mod_id, 'pin', 'unlock', 'Unlock Locked POS PIN', 'Clear brute-force PIN lockout counter', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.operator.switch', v_pos_mod_id, 'operator', 'switch', 'Switch Active POS Operator', 'Switch active operator on shared terminal via PIN', 'STANDARD', TRUE),

    -- Group 4: Devices, Printers & Payment Methods (10)
    (gen_random_uuid(), 'pos.device.view', v_pos_mod_id, 'device', 'view', 'View POS Devices', 'View registered hardware devices and heartbeats', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.device.register', v_pos_mod_id, 'device', 'register', 'Register POS Device', 'Register scanners, card readers, kiosks, and tablets', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.device.update', v_pos_mod_id, 'device', 'update', 'Update POS Device Status', 'Toggle device ACTIVE/INACTIVE/MAINTENANCE status', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.device.revoke', v_pos_mod_id, 'device', 'revoke', 'Revoke POS Device', 'Revoke compromised or retired POS hardware', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.printer.view', v_pos_mod_id, 'printer', 'view', 'View Terminal Printers', 'View thermal and A4 printer bindings', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.printer.manage', v_pos_mod_id, 'printer', 'manage', 'Manage Terminal Printers', 'Configure default printers and paper formats', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.payment_method.view', v_pos_mod_id, 'payment_method', 'view', 'View Terminal Payment Methods', 'View configured tender options per terminal', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.payment_method.manage', v_pos_mod_id, 'payment_method', 'manage', 'Configure Terminal Payment Methods', 'Enable/disable payment methods, limits, and gateway metadata', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.receipt.print', v_pos_mod_id, 'receipt', 'print', 'Print POS Receipt', 'Print original receipt upon checkout', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.receipt.reprint', v_pos_mod_id, 'receipt', 'reprint', 'Reprint POS Receipt', 'Reprint historical POS receipts with audit logging', 'SENSITIVE', TRUE),

    -- Group 5: Cash Registers & Register Sessions (11)
    (gen_random_uuid(), 'pos.register.view', v_pos_mod_id, 'register', 'view', 'View Cash Registers', 'View store cash drawers and terminal pairings', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.register.create', v_pos_mod_id, 'register', 'create', 'Create Cash Register', 'Create cash registers under a store', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.register.update', v_pos_mod_id, 'register', 'update', 'Update Cash Register', 'Edit cash register details and lifecycle status', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.register.pair', v_pos_mod_id, 'register', 'pair', 'Pair Register to Terminal', 'Assign store cash registers to terminals', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.register_session.view', v_pos_mod_id, 'register_session', 'view', 'View Register Sessions', 'View drawer balances and cash variance history', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.register_session.open', v_pos_mod_id, 'register_session', 'open', 'Open Cash Register Session', 'Open a drawer session with opening float', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.register_session.close', v_pos_mod_id, 'register_session', 'close', 'Close Cash Register Session', 'Submit counted cash and compute variance', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.register_session.reconcile', v_pos_mod_id, 'register_session', 'reconcile', 'Reconcile Register Session', 'Reconcile closed register session and variance', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.register_session.approve_variance', v_pos_mod_id, 'register_session', 'approve_variance', 'Approve Register Cash Variance', 'Approve closing variance outside tolerance', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.register_session.force_close', v_pos_mod_id, 'register_session', 'force_close', 'Force-Close Register Session', 'Force-close stale or abandoned register sessions', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.register.blind_count_view', v_pos_mod_id, 'register', 'blind_count_view', 'View Expected Cash Before Close', 'Bypass blind-close restriction during closing', 'SENSITIVE', TRUE),

    -- Group 6: POS Sessions, Shifts & Cash Movements (10)
    (gen_random_uuid(), 'pos.session.view', v_pos_mod_id, 'session', 'view', 'View POS Sessions', 'View POS operating sessions and shift totals', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.session.open', v_pos_mod_id, 'session', 'open', 'Open POS Session', 'Open an active operational terminal session', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.session.close', v_pos_mod_id, 'session', 'close', 'Close POS Session', 'Close active POS terminal session', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.session.reconcile', v_pos_mod_id, 'session', 'reconcile', 'Reconcile POS Session', 'Reconcile completed POS session', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.session.force_close', v_pos_mod_id, 'session', 'force_close', 'Force-Close POS Session', 'Force-close an unresponsive cashier session', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.session.cash_movement', v_pos_mod_id, 'session', 'cash_movement', 'Record Cash In / Cash Out', 'Record paid-in/paid-out drawer movements', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.session.cash_adjustment', v_pos_mod_id, 'session', 'cash_adjustment', 'Record Cash Adjustment', 'Post compensating adjustment movement', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.shift.view', v_pos_mod_id, 'shift', 'view', 'View Employee Shifts', 'View cashier shift schedule and handover logs', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.shift.start', v_pos_mod_id, 'shift', 'start', 'Start Employee Shift', 'Start working shift on assigned terminal', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.shift.handover', v_pos_mod_id, 'shift', 'handover', 'Handover Employee Shift', 'Hand over active terminal shift via target PIN', 'SENSITIVE', TRUE),

    -- Group 7: Checkout, Pricing, Stock & Discounts (13)
    (gen_random_uuid(), 'pos.sale.create', v_pos_mod_id, 'sale', 'create', 'Execute POS Checkout', 'Create and complete POS customer sales', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.sale.void', v_pos_mod_id, 'sale', 'void', 'Void Sale Line / Order', 'Void active checkout item or draft invoice', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.sale.history.view', v_pos_mod_id, 'sale_history', 'view', 'View Terminal Order History', 'Inspect posted POS invoices on authorized terminals', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.product.lookup', v_pos_mod_id, 'product', 'lookup', 'POS Barcode & Catalog Lookup', 'Search items and stock availability in terminal warehouses', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.warehouse.switch', v_pos_mod_id, 'warehouse', 'switch', 'Switch Line Fulfillment Warehouse', 'Select alternate authorized warehouse during checkout', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.stock.override', v_pos_mod_id, 'stock', 'override', 'Override Out-of-Stock / Negative Stock', 'Authorize negative stock checkout per policy', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.customer.select', v_pos_mod_id, 'customer', 'select', 'Select / Attach Customer', 'Attach customer profile to POS sale', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.customer.quick_create', v_pos_mod_id, 'customer', 'quick_create', 'Quick-Create Customer at POS', 'Create walk-in customer account at POS checkout', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.discount.apply', v_pos_mod_id, 'discount', 'apply', 'Apply Allowed Line Discount', 'Apply manual discount within role percentage cap', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.discount.override', v_pos_mod_id, 'discount', 'override', 'Override Discount Cap', 'Authorize discount exceeding cashier threshold', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.price.override', v_pos_mod_id, 'price', 'override', 'Override Item Unit Price', 'Manually adjust authoritative unit price at POS', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.cart.suspend', v_pos_mod_id, 'cart', 'suspend', 'Hold / Suspend POS Cart', 'Park an active customer cart without stock reservation', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.cart.resume', v_pos_mod_id, 'cart', 'resume', 'Resume / Cancel Suspended Cart', 'Resume or cancel suspended carts on store terminals', 'STANDARD', TRUE),

    -- Group 8: Returns, Exchanges & Approvals (8)
    (gen_random_uuid(), 'pos.return.create', v_pos_mod_id, 'return', 'create', 'Create POS Return', 'Process invoice returns within policy limits', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.return.override', v_pos_mod_id, 'return', 'override', 'Override Return Policy / Limit', 'Authorize expired window or high-value refunds', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.exchange.create', v_pos_mod_id, 'exchange', 'create', 'Process POS Product Exchange', 'Process return-and-replacement exchange transaction', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.refund.cash', v_pos_mod_id, 'refund', 'cash', 'Issue Cash Refund', 'Dispense cash refund from open register session', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.approval.view', v_pos_mod_id, 'approval', 'view', 'View POS Approvals Queue', 'Inspect pending and historical POS overrides', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.approval.request', v_pos_mod_id, 'approval', 'request', 'Request POS Action Approval', 'Submit an action for async supervisor approval', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.approval.decide', v_pos_mod_id, 'approval', 'decide', 'Approve / Reject POS Action', 'Approve or reject POS overrides (SoD enforced)', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.approval.pin_override', v_pos_mod_id, 'approval', 'pin_override', 'Inline Supervisor PIN Override', 'Verify PIN inline to approve sensitive cashier action', 'CRITICAL', TRUE),

    -- Group 9: Hierarchical Settings & Offline Sync (7)
    (gen_random_uuid(), 'pos.settings.view', v_pos_mod_id, 'settings', 'view', 'View POS Settings', 'Inspect company/branch/store/terminal POS settings', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.settings.manage', v_pos_mod_id, 'settings', 'manage', 'Manage POS Settings', 'Edit scoped POS rules, limits, and receipt defaults', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.offline.transact', v_pos_mod_id, 'offline', 'transact', 'Execute Offline POS Sales', 'Queue offline CASH/CARD sales on allowed terminals', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.offline.queue.view', v_pos_mod_id, 'offline_queue', 'view', 'View Offline Sync Queue', 'Inspect queued, failed, and conflicting offline operations', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.offline.sync', v_pos_mod_id, 'offline', 'sync', 'Synchronize Offline Queue', 'Push local offline operations idempotently to server', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.offline.conflict.resolve', v_pos_mod_id, 'offline_conflict', 'resolve', 'Resolve Offline Sync Conflict', 'Approve stock override, backorder, or discard conflict', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'pos.offline.conflict.discard', v_pos_mod_id, 'offline_conflict', 'discard', 'Discard Offline Conflict Operation', 'Discard stale unrecoverable offline operation', 'CRITICAL', TRUE),

    -- Group 10: Reports & Analytics (6)
    (gen_random_uuid(), 'pos.reports.view', v_pos_mod_id, 'reports', 'view', 'View POS Reports', 'View Z-reports, payment breakdowns, and terminal summaries', 'STANDARD', TRUE),
    (gen_random_uuid(), 'pos.reports.export', v_pos_mod_id, 'reports', 'export', 'Export POS Reports', 'Export POS sales, variance, and shift data', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.reports.performance.view', v_pos_mod_id, 'reports_performance', 'view', 'View Employee Performance Report', 'Inspect cashier ticket size, voids, returns, and variances', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.reports.register_variance.view', v_pos_mod_id, 'reports_variance', 'view', 'View Register Variance Report', 'Inspect cash over/short discrepancies across registers', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.reports.z_report.generate', v_pos_mod_id, 'z_report', 'generate', 'Generate End-of-Day Z-Report', 'Compile shift & register settlement Z-Report', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'pos.reports.x_report.view', v_pos_mod_id, 'x_report', 'view', 'View Mid-Shift X-Report', 'Inspect non-closing mid-shift register summary', 'STANDARD', TRUE)
  ON CONFLICT (key) DO NOTHING;

  -- 41 Screens (20 Admin + 21 Operational; updates existing pos.terminal / pos.sessions cleanly)
  INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
  VALUES
    -- Admin 1-20
    (v_pos_mod_id, 'pos.admin.dashboard', 'POS Control Center', 'Executive overview of terminals, sessions, variances, and conflicts', '/pos/admin', 'pos.admin.view', 100, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.terminals.list', 'POS Terminals List', 'Searchable inventory of POS terminals and status actions', '/pos/admin/terminals', 'pos.terminal.view', 110, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.terminals.create', 'Create POS Terminal', 'Register a new POS terminal linked to store and warehouses', '/pos/admin/terminals/create', 'pos.terminal.create', 120, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.terminals.edit', 'Edit POS Terminal', 'Update terminal capabilities and inventory policies', '/pos/admin/terminals/$terminalId/edit', 'pos.terminal.update', 125, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.terminals.detail', 'Terminal Detail & Activity', 'Inspect terminal configuration and immutable activity timeline', '/pos/admin/terminals/$terminalId', 'pos.terminal.view', 130, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.terminals.warehouses', 'Terminal Warehouses', 'Assign default and allowed fulfillment warehouses', '/pos/admin/terminals/$terminalId/warehouses', 'pos.terminal.warehouses.manage', 135, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.terminals.employees', 'Terminal Assigned Employees', 'Assign time-bounded operators and reset PIN lockouts', '/pos/admin/terminals/$terminalId/employees', 'pos.employee.view', 140, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.roles', 'POS Roles & Permission Matrix', 'Review and assign 7 specialized POS business roles', '/pos/admin/roles', 'pos.admin.roles.view', 150, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.registers', 'Cash Registers', 'Manage store cash registers and terminal pairings', '/pos/admin/registers', 'pos.register.view', 160, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.register_sessions', 'Register Sessions & Reconciliation', 'Monitor and reconcile financial drawer sessions', '/pos/admin/register-sessions', 'pos.register_session.view', 170, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.approvals', 'POS Approvals Queue', 'Approve or reject overrides, refunds, and register variances', '/pos/admin/approvals', 'pos.approval.view', 180, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.devices', 'POS Devices & Printers', 'Register hardware devices, monitor heartbeats, and configure printers', '/pos/admin/devices', 'pos.device.view', 190, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.payment_methods', 'Terminal Payment Methods', 'Configure payment methods, limits, and gateway metadata', '/pos/admin/payment-methods', 'pos.payment_method.view', 200, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.settings.general', 'POS General & Register Settings', 'Configure General and Cash Register settings by hierarchy scope', '/pos/admin/settings/general', 'pos.settings.view', 210, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.settings.checkout', 'POS Checkout & Payment Settings', 'Configure checkout, discount limits, and offline payment policies', '/pos/admin/settings/checkout', 'pos.settings.view', 220, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.settings.inventory', 'POS Inventory & Return Settings', 'Configure availability policies, returns, and warehouse defaults', '/pos/admin/settings/inventory', 'pos.settings.view', 230, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.settings.receipt', 'POS Receipt & Printing Settings', 'Configure thermal/A4 receipt layouts and auto-print rules', '/pos/admin/settings/receipt', 'pos.settings.view', 240, TRUE, FALSE),
    (v_pos_mod_id, 'pos.admin.reports', 'POS Sales & Z-Reports', 'Daily sales, tender breakdown, and register settlement reports', '/pos/admin/reports', 'pos.reports.view', 250, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.employee_performance', 'Employee Performance Analytics', 'Cashier KPIs, voids, returns, and cash variance analysis', '/pos/admin/employee-performance', 'pos.reports.performance.view', 260, TRUE, TRUE),
    (v_pos_mod_id, 'pos.admin.audit_logs', 'POS Security Audit Logs', 'Immutable ledger of POS configuration, PIN, override, and session events', '/pos/admin/audit-logs', 'pos.admin.audit.view', 270, TRUE, TRUE),

    -- Operational 21-41 (preserving & evolving /pos and /pos/sessions)
    (v_pos_mod_id, 'pos.ops.login', 'POS Operator Login & Terminal Pick', 'Select assigned active terminal and unlock shift', '/pos/login', 'pos.terminal.view', 300, TRUE, TRUE),
    (v_pos_mod_id, 'pos.ops.pin', 'POS PIN Switch & Lock', 'Lock screen or switch active cashier via PIN challenge', '/pos/pin', 'pos.pin.verify', 310, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.open_register', 'Open Cash Register', 'Count opening float and open store register session', '/pos/open-register', 'pos.register_session.open', 320, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.close_register', 'Close Cash Register', 'Count closing drawer cash and submit variance notes', '/pos/close-register', 'pos.register_session.close', 330, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.cash_movements', 'Drawer Cash Movements', 'Record Cash In / Cash Out paid-in/out drawer events', '/pos/cash-movements', 'pos.session.cash_movement', 340, TRUE, FALSE),
    (v_pos_mod_id, 'pos.sessions', 'POS Sessions & Employee Shifts', 'Manage active POS session and cashier shift handover', '/pos/sessions', 'pos.session.view', 350, TRUE, TRUE),
    (v_pos_mod_id, 'pos.terminal', 'Cashier Checkout Workspace', 'Main POS retail checkout screen with scan, promotions, and tenders', '/pos', 'pos.sale.create', 360, TRUE, TRUE),
    (v_pos_mod_id, 'pos.ops.catalog', 'POS Quick Product Search', 'Fast SKU, barcode, and attribute catalog lookup', '/pos/catalog', 'pos.product.lookup', 370, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.barcode', 'Barcode & Stock Check', 'Scan barcode and inspect multi-warehouse real-time stock', '/pos/barcode', 'pos.product.lookup', 380, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.warehouses', 'Checkout Fulfillment Warehouse', 'Switch line or order fulfillment warehouse per terminal policy', '/pos/warehouses', 'pos.warehouse.switch', 390, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.customers', 'POS Customer Selector', 'Search walk-in or credit customers and quick-create profiles', '/pos/customers', 'pos.customer.select', 400, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.promotions', 'Promotions & Coupon Drawer', 'Preview automatic offers and validate/reserve coupon codes', '/pos/promotions', 'pos.sale.create', 410, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.discounts', 'Line & Cart Discounts', 'Apply percentage/amount discounts with cap enforcement', '/pos/discounts', 'pos.discount.apply', 420, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.price_override', 'Manual Price Override', 'Authorize unit price override with supervisor PIN', '/pos/price-override', 'pos.price.override', 430, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.hold_cart', 'Suspend / Hold Cart', 'Park current customer basket with reference tag', '/pos/hold-cart', 'pos.cart.suspend', 440, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.suspended_carts', 'Suspended Carts Queue', 'Resume or cancel suspended store carts', '/pos/suspended-carts', 'pos.cart.resume', 450, TRUE, TRUE),
    (v_pos_mod_id, 'pos.ops.checkout', 'Split-Tender Checkout Review', 'Apply multiple payment tenders including cash, card, and gift card', '/pos/checkout', 'pos.sale.create', 460, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.receipt', 'Receipt Preview & Reprint', 'Render and reprint thermal 80mm/58mm/A4 receipt', '/pos/receipt/$invoiceId', 'pos.receipt.print', 470, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.returns', 'POS Returns & Exchanges', 'Process returned items with inspection disposition and exchange checkout', '/pos/returns', 'pos.return.create', 480, TRUE, TRUE),
    (v_pos_mod_id, 'pos.ops.approvals', 'Inline Supervisor PIN Override', 'Enter supervisor credentials inline to unlock restricted action', '/pos/approvals', 'pos.approval.request', 490, TRUE, FALSE),
    (v_pos_mod_id, 'pos.ops.history', 'Cashier Order History', 'Inspect historical POS invoices and trigger reprints or returns', '/pos/history', 'pos.sale.history.view', 500, TRUE, TRUE),
    (v_pos_mod_id, 'pos.ops.offline_queue', 'Offline Sync Queue', 'Monitor local offline queue, sync status, and resolve conflicts', '/pos/offline-queue', 'pos.offline.queue.view', 510, TRUE, TRUE)
  ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    route_path = EXCLUDED.route_path,
    required_permission_key = EXCLUDED.required_permission_key;

  -- Seed the 7 POS business role templates
  INSERT INTO public.roles (id, key, name, description, role_type, is_system_protected, is_active)
  VALUES
    (gen_random_uuid(), 'pos_administrator', 'POS Administrator', 'Full governance over POS terminals, hardware, payment methods, settings, and security', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'pos_manager', 'POS Manager / Store Supervisor', 'Store/branch operations supervisor approving overrides, reconciliations, returns, and conflicts', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'senior_cashier', 'Senior Cashier / Head Cashier', 'Senior operator able to open/close registers, handle shift handovers, returns, and mid-tier discounts', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'cashier', 'Cashier / POS Operator', 'Conducts customer checkout sales, receives payments, manages own drawer/shift within caps', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'sales_associate', 'Sales Associate', 'Assists customers, scans items, selects customers, and parks suspended carts without cash handling', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'stock_controller', 'POS Stock Controller', 'Monitors warehouse stock availability, return dispositions, and offline inventory conflicts', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'pos_auditor', 'POS Auditor', 'Read-only auditor inspecting POS sessions, register variances, sales reports, and audit logs', 'BUSINESS', FALSE, TRUE)
  ON CONFLICT (key) DO NOTHING;

  -- Super Admin & POS Administrator: all pos.* permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  CROSS JOIN public.permissions p
  WHERE r.key IN ('super_admin', 'system_owner', 'pos_administrator')
    AND p.module_id = v_pos_mod_id
  ON CONFLICT DO NOTHING;

  -- POS Manager: all operational + supervision + reports + register governance
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.module_id = v_pos_mod_id
  WHERE r.key = 'pos_manager'
    AND p.key NOT IN ('pos.admin.roles.manage', 'pos.terminal.decommission', 'pos.terminal.delete')
  ON CONFLICT DO NOTHING;

  -- Senior Cashier
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'pos.terminal.view','pos.terminal.warehouses.view','pos.employee.view',
    'pos.pin.set_own','pos.pin.verify','pos.operator.switch',
    'pos.device.view','pos.printer.view','pos.payment_method.view',
    'pos.receipt.print','pos.receipt.reprint',
    'pos.register.view','pos.register_session.view','pos.register_session.open','pos.register_session.close',
    'pos.session.view','pos.session.open','pos.session.close','pos.session.cash_movement',
    'pos.shift.view','pos.shift.start','pos.shift.handover',
    'pos.sale.create','pos.sale.void','pos.sale.history.view','pos.product.lookup',
    'pos.warehouse.switch','pos.customer.select','pos.customer.quick_create',
    'pos.discount.apply','pos.cart.suspend','pos.cart.resume',
    'pos.return.create','pos.exchange.create','pos.refund.cash',
    'pos.approval.view','pos.approval.request',
    'pos.offline.transact','pos.offline.queue.view','pos.offline.sync','pos.reports.x_report.view'
  ])
  WHERE r.key = 'senior_cashier'
  ON CONFLICT DO NOTHING;

  -- Cashier (Standard)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'pos.terminal.view','pos.terminal.warehouses.view',
    'pos.pin.set_own','pos.pin.verify','pos.operator.switch',
    'pos.payment_method.view','pos.receipt.print',
    'pos.register.view','pos.register_session.view','pos.register_session.open','pos.register_session.close',
    'pos.session.view','pos.session.open','pos.session.close','pos.session.cash_movement',
    'pos.shift.view','pos.shift.start','pos.shift.handover',
    'pos.sale.create','pos.sale.history.view','pos.product.lookup',
    'pos.customer.select','pos.customer.quick_create',
    'pos.discount.apply','pos.cart.suspend','pos.cart.resume',
    'pos.approval.request','pos.offline.transact','pos.offline.queue.view','pos.offline.sync'
  ])
  WHERE r.key = 'cashier'
  ON CONFLICT DO NOTHING;

  -- Sales Associate
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'pos.terminal.view','pos.terminal.warehouses.view','pos.pin.set_own','pos.pin.verify',
    'pos.product.lookup','pos.warehouse.switch','pos.customer.select','pos.customer.quick_create',
    'pos.discount.apply','pos.cart.suspend','pos.cart.resume','pos.approval.request'
  ])
  WHERE r.key = 'sales_associate'
  ON CONFLICT DO NOTHING;

  -- Stock Controller
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'pos.terminal.view','pos.terminal.warehouses.view','pos.terminal.warehouses.manage',
    'pos.product.lookup','pos.warehouse.switch','pos.stock.override',
    'pos.return.create','pos.offline.queue.view','pos.offline.conflict.resolve','pos.reports.view'
  ])
  WHERE r.key = 'stock_controller'
  ON CONFLICT DO NOTHING;

  -- POS Auditor (Read-only)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'pos.admin.view','pos.admin.dashboard.view','pos.admin.audit.view','pos.admin.audit.export','pos.admin.roles.view',
    'pos.terminal.view','pos.terminal.warehouses.view','pos.employee.view','pos.device.view','pos.printer.view','pos.payment_method.view',
    'pos.register.view','pos.register_session.view','pos.register.blind_count_view',
    'pos.session.view','pos.shift.view','pos.sale.history.view','pos.approval.view','pos.settings.view',
    'pos.offline.queue.view','pos.reports.view','pos.reports.export','pos.reports.performance.view','pos.reports.register_variance.view'
  ])
  WHERE r.key = 'pos_auditor'
  ON CONFLICT DO NOTHING;
END $$;

