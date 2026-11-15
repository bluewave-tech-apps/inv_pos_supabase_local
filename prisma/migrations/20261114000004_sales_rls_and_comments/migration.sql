-- =============================================================================
-- Migration: 20261114000004_sales_rls_and_comments
-- Description: Table/Column documentation comments and Supabase Row-Level
--              Security (RLS) policies for Sales Management tables.
-- =============================================================================

-- 1. Documentation Comments
COMMENT ON TABLE public.sales_types IS 'Configurable commercial sales types (CASH, CREDIT, WHOLESALE, COD, B2B).';
COMMENT ON TABLE public.sales_policies IS 'Multi-dimensional policy rules governing invoice timing, stock reservation, and credit enforcement.';
COMMENT ON TABLE public.customer_credit_profiles IS 'B2B credit profile managing credit limits, overdue grace periods, and credit holds.';
COMMENT ON TABLE public.customer_credit_holds IS 'Detailed audit trail of credit freeze triggers and management override decisions.';
COMMENT ON TABLE public.sales_order_approvals IS 'Stateful approval queue for commercial exceptions enforcing dual-control and auditability.';
COMMENT ON TABLE public.sales_fulfillments IS 'Physical fulfillment unit representing picking, packing, and Goods Issue dispatch per warehouse.';
COMMENT ON TABLE public.sales_fulfillment_lines IS 'Fulfillment items enforcing Dispatched <= Packed <= Picked <= Requested.';
COMMENT ON TABLE public.sales_invoice_allocations IS 'Immutable trace linking billed invoice quantities to sales order lines, preventing duplicate billing.';
COMMENT ON TABLE public.sales_audit_logs IS 'Immutable compliance audit log capturing state transitions and actor details.';

-- 2. Enable RLS on all new tables
ALTER TABLE public.sales_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_order_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillment_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillment_serials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillment_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoice_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. Service Role Bypass Policies
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'sales_types',
    'sales_policies',
    'customer_credit_profiles',
    'customer_credit_holds',
    'sales_order_approvals',
    'sales_fulfillments',
    'sales_fulfillment_lines',
    'sales_fulfillment_serials',
    'sales_fulfillment_batches',
    'sales_invoice_allocations',
    'sales_audit_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_service_all ON public.%I', t, t);
    EXECUTE format('CREATE POLICY %I_service_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- 4. Authenticated Read Policies enforcing RBAC + Branch/Warehouse Scope
CREATE POLICY sales_types_select_policy ON public.sales_types
    FOR SELECT TO authenticated
    USING (company_id = public.current_company_id());

CREATE POLICY sales_policies_select_policy ON public.sales_policies
    FOR SELECT TO authenticated
    USING (company_id = public.current_company_id());

CREATE POLICY customer_credit_profiles_select_policy ON public.customer_credit_profiles
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.credit.view') AND
        company_id = public.current_company_id()
    );

CREATE POLICY customer_credit_holds_select_policy ON public.customer_credit_holds
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.credit.view') AND
        company_id = public.current_company_id()
    );

CREATE POLICY sales_order_approvals_select_policy ON public.sales_order_approvals
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.orders.view') AND
        company_id = public.current_company_id()
    );

CREATE POLICY sales_fulfillments_select_policy ON public.sales_fulfillments
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.fulfillment.view') AND
        public.has_warehouse_scope(warehouse_id) AND
        public.has_branch_scope(branch_id)
    );

CREATE POLICY sales_fulfillment_lines_select_policy ON public.sales_fulfillment_lines
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales_fulfillments sf
            WHERE sf.id = fulfillment_id
              AND public.has_permission('sales.fulfillment.view')
              AND public.has_warehouse_scope(sf.warehouse_id)
        )
    );

CREATE POLICY sales_fulfillment_serials_select_policy ON public.sales_fulfillment_serials
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales_fulfillment_lines sfl
            JOIN public.sales_fulfillments sf ON sf.id = sfl.fulfillment_id
            WHERE sfl.id = fulfillment_line_id
              AND public.has_permission('sales.fulfillment.view')
              AND public.has_warehouse_scope(sf.warehouse_id)
        )
    );

CREATE POLICY sales_fulfillment_batches_select_policy ON public.sales_fulfillment_batches
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales_fulfillment_lines sfl
            JOIN public.sales_fulfillments sf ON sf.id = sfl.fulfillment_id
            WHERE sfl.id = fulfillment_line_id
              AND public.has_permission('sales.fulfillment.view')
              AND public.has_warehouse_scope(sf.warehouse_id)
        )
    );

CREATE POLICY sales_invoice_allocations_select_policy ON public.sales_invoice_allocations
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.invoices.view') AND
        company_id = public.current_company_id()
    );

CREATE POLICY sales_audit_logs_select_policy ON public.sales_audit_logs
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.audit.view') AND
        company_id = public.current_company_id()
    );
