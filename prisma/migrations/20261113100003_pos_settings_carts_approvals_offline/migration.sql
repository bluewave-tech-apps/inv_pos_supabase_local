-- ============================================================================
-- Feature 014: POS Management Module - Migration 3 (T010)
-- Payment methods, hierarchical settings, suspended carts, action approvals,
-- offline operations queue, and sales_invoices attribution columns.
-- ============================================================================

-- 1. pos_terminal_payment_methods
CREATE TABLE IF NOT EXISTS public.pos_terminal_payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE CASCADE,
  payment_method "PaymentMethod" NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_reference BOOLEAN NOT NULL DEFAULT FALSE,
  allow_refund BOOLEAN NOT NULL DEFAULT TRUE,
  min_amount DECIMAL(18, 4),
  max_amount DECIMAL(18, 4),
  gateway_provider VARCHAR(60),
  gateway_config JSONB,
  display_order SMALLINT NOT NULL DEFAULT 0,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_terminal_payment_methods UNIQUE (pos_terminal_id, payment_method),
  CONSTRAINT chk_pos_pm_min_max CHECK (min_amount IS NULL OR max_amount IS NULL OR max_amount >= min_amount)
);

-- 2. pos_settings (Hierarchical Company -> Branch -> Store -> Terminal settings)
CREATE TABLE IF NOT EXISTS public.pos_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  scope_type "PosSettingScope" NOT NULL,
  branch_id BIGINT REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  setting_group "PosSettingGroup" NOT NULL,
  setting_key VARCHAR(100) NOT NULL,
  setting_value JSONB NOT NULL,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_settings_scope CHECK (
    (scope_type = 'COMPANY'::"PosSettingScope" AND branch_id IS NULL AND store_id IS NULL AND pos_terminal_id IS NULL)
    OR (scope_type = 'BRANCH'::"PosSettingScope" AND branch_id IS NOT NULL AND store_id IS NULL AND pos_terminal_id IS NULL)
    OR (scope_type = 'STORE'::"PosSettingScope" AND store_id IS NOT NULL AND pos_terminal_id IS NULL)
    OR (scope_type = 'TERMINAL'::"PosSettingScope" AND pos_terminal_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_settings_hierarchy_key
  ON public.pos_settings (
    company_id,
    scope_type,
    COALESCE(branch_id, 0),
    COALESCE(store_id, ''),
    COALESCE(pos_terminal_id, ''),
    setting_group,
    setting_key
  );

-- 3. pos_suspended_carts & pos_suspended_cart_lines
CREATE TABLE IF NOT EXISTS public.pos_suspended_carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  pos_session_id BIGINT REFERENCES public.pos_sessions(id) ON DELETE SET NULL,
  customer_id BIGINT REFERENCES public.customers(id) ON DELETE SET NULL,
  created_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  resumed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  cart_reference VARCHAR(50) NOT NULL,
  status "PosSuspendedCartStatus" NOT NULL DEFAULT 'SUSPENDED',
  coupon_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notes TEXT,
  expires_at TIMESTAMPTZ(6),
  resumed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pos_suspended_carts_terminal_status
  ON public.pos_suspended_carts (company_id, pos_terminal_id, status);

CREATE TABLE IF NOT EXISTS public.pos_suspended_cart_lines (
  id BIGSERIAL PRIMARY KEY,
  suspended_cart_id UUID NOT NULL REFERENCES public.pos_suspended_carts(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  quantity DECIMAL(18, 4) NOT NULL,
  manual_unit_price DECIMAL(18, 4),
  manual_discount_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  CONSTRAINT chk_pos_suspended_line_qty CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_pos_suspended_cart_lines_header
  ON public.pos_suspended_cart_lines (suspended_cart_id);

-- 4. pos_action_approvals
CREATE TABLE IF NOT EXISTS public.pos_action_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  pos_session_id BIGINT REFERENCES public.pos_sessions(id) ON DELETE SET NULL,
  register_session_id BIGINT REFERENCES public.pos_register_sessions(id) ON DELETE SET NULL,
  approval_policy_id UUID REFERENCES public.approval_policies(id) ON DELETE SET NULL,
  operation_type "PosApprovalOperationType" NOT NULL,
  reference_entity_type VARCHAR(60) NOT NULL,
  reference_entity_id VARCHAR(100) NOT NULL,
  requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approver_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  status "PosApprovalStatus" NOT NULL DEFAULT 'PENDING',
  requested_amount DECIMAL(18, 4),
  requested_percent DECIMAL(5, 2),
  reason TEXT NOT NULL,
  decision_notes TEXT,
  metadata JSONB,
  requested_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TIMESTAMPTZ(6),
  expires_at TIMESTAMPTZ(6),
  CONSTRAINT chk_pos_approval_no_self CHECK (
    approver_employee_id IS NULL OR approver_employee_id <> requested_by_employee_id
  )
);

CREATE INDEX IF NOT EXISTS idx_pos_action_approvals_queue
  ON public.pos_action_approvals (company_id, branch_id, status, requested_at DESC);

-- 5. pos_offline_operations
CREATE TABLE IF NOT EXISTS public.pos_offline_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  pos_device_id UUID REFERENCES public.pos_devices(id) ON DELETE SET NULL,
  cashier_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  local_operation_id VARCHAR(128) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  operation_type VARCHAR(40) NOT NULL,
  offline_created_at TIMESTAMPTZ(6) NOT NULL,
  status "PosOfflineOperationStatus" NOT NULL DEFAULT 'PENDING',
  synced_invoice_id BIGINT REFERENCES public.sales_invoices(id) ON DELETE SET NULL,
  conflict_type VARCHAR(50),
  conflict_details JSONB,
  payload JSONB NOT NULL,
  error_message TEXT,
  resolved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ(6),
  synced_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_offline_company_idemp UNIQUE (company_id, idempotency_key),
  CONSTRAINT uq_pos_offline_terminal_local UNIQUE (pos_terminal_id, local_operation_id)
);

CREATE INDEX IF NOT EXISTS idx_pos_offline_ops_queue
  ON public.pos_offline_operations (company_id, pos_terminal_id, status, offline_created_at DESC);

-- 6. sales_invoices attribution columns
ALTER TABLE public.sales_invoices
  ADD COLUMN IF NOT EXISTS register_session_id BIGINT REFERENCES public.pos_register_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS employee_shift_id BIGINT REFERENCES public.pos_employee_shifts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pos_device_id UUID REFERENCES public.pos_devices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sales_invoices_pos_attribution
  ON public.sales_invoices (company_id, pos_terminal_id, register_session_id, posted_at DESC);

-- 7. Comments
COMMENT ON TABLE public.pos_terminal_payment_methods IS 'Terminal-level allowed payment methods, limits, and reference requirements';
COMMENT ON TABLE public.pos_settings IS 'Multi-scope hierarchical POS policy settings across Company, Branch, Store, Terminal';
COMMENT ON TABLE public.pos_suspended_carts IS 'Normalized held/parked POS cart headers without creating stock reservations';
COMMENT ON TABLE public.pos_suspended_cart_lines IS 'Normalized line items belonging to suspended POS carts';
COMMENT ON TABLE public.pos_action_approvals IS 'POS approval queue supporting inline supervisor PIN overrides and async review';
COMMENT ON TABLE public.pos_offline_operations IS 'Idempotent offline checkout and cash movement sync queue with conflict detection';

