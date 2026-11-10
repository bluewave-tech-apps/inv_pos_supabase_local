-- =============================================================================
-- Migration: 20261109000007_enterprise_transactions_rls
-- Description: Supabase Row-Level Security (RLS) policies and helper functions
--              for Enterprise Transactions Management tables (Phase 10)
-- =============================================================================

-- 1. Enable RLS on all 23 Phase 10 transaction tables
ALTER TABLE public.transaction_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_terminals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_session_cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoice_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_return_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_return_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_return_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_print_logs ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'transaction_types',
    'document_sequences',
    'customer_groups',
    'customers',
    'customer_credits',
    'pos_terminals',
    'pos_sessions',
    'pos_session_cash_movements',
    'sales_orders',
    'sales_order_lines',
    'sales_invoices',
    'sales_invoice_lines',
    'sales_returns',
    'sales_return_lines',
    'sales_return_inspections',
    'sales_exchanges',
    'purchase_returns',
    'purchase_return_lines',
    'payment_transactions',
    'payment_allocations',
    'refund_transactions',
    'invoice_templates',
    'document_print_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. AUTHENTICATED POLICIES

-- Company-scoped configuration & master tables
DROP POLICY IF EXISTS "transaction_types_auth_all" ON public.transaction_types;
CREATE POLICY "transaction_types_auth_all" ON public.transaction_types
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "document_sequences_auth_all" ON public.document_sequences;
CREATE POLICY "document_sequences_auth_all" ON public.document_sequences
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "customer_groups_auth_all" ON public.customer_groups;
CREATE POLICY "customer_groups_auth_all" ON public.customer_groups
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "customers_auth_all" ON public.customers;
CREATE POLICY "customers_auth_all" ON public.customers
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "customer_credits_auth_all" ON public.customer_credits;
CREATE POLICY "customer_credits_auth_all" ON public.customer_credits
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "invoice_templates_auth_all" ON public.invoice_templates;
CREATE POLICY "invoice_templates_auth_all" ON public.invoice_templates
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "document_print_logs_auth_select" ON public.document_print_logs;
CREATE POLICY "document_print_logs_auth_select" ON public.document_print_logs
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS "document_print_logs_auth_insert" ON public.document_print_logs;
CREATE POLICY "document_print_logs_auth_insert" ON public.document_print_logs
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id());

-- POS Terminals & Sessions (Branch & Warehouse Scoped)
DROP POLICY IF EXISTS "pos_terminals_auth_all" ON public.pos_terminals;
CREATE POLICY "pos_terminals_auth_all" ON public.pos_terminals
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "pos_sessions_auth_all" ON public.pos_sessions;
CREATE POLICY "pos_sessions_auth_all" ON public.pos_sessions
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "pos_session_cash_movements_auth_all" ON public.pos_session_cash_movements;
CREATE POLICY "pos_session_cash_movements_auth_all" ON public.pos_session_cash_movements
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pos_sessions ps
      WHERE ps.id = pos_session_cash_movements.pos_session_id
        AND ps.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pos_sessions ps
      WHERE ps.id = pos_session_cash_movements.pos_session_id
        AND ps.company_id = public.current_company_id()
    )
  );

-- Sales Orders & Lines
DROP POLICY IF EXISTS "sales_orders_auth_all" ON public.sales_orders;
CREATE POLICY "sales_orders_auth_all" ON public.sales_orders
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "sales_order_lines_auth_all" ON public.sales_order_lines;
CREATE POLICY "sales_order_lines_auth_all" ON public.sales_order_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales_orders so
      WHERE so.id = sales_order_lines.sales_order_id
        AND so.company_id = public.current_company_id()
        AND public.has_branch_scope(so.branch_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sales_orders so
      WHERE so.id = sales_order_lines.sales_order_id
        AND so.company_id = public.current_company_id()
        AND public.has_branch_scope(so.branch_id)
    )
  );

-- Sales Invoices & Lines
DROP POLICY IF EXISTS "sales_invoices_auth_all" ON public.sales_invoices;
CREATE POLICY "sales_invoices_auth_all" ON public.sales_invoices
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "sales_invoice_lines_auth_all" ON public.sales_invoice_lines;
CREATE POLICY "sales_invoice_lines_auth_all" ON public.sales_invoice_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales_invoices si
      WHERE si.id = sales_invoice_lines.sales_invoice_id
        AND si.company_id = public.current_company_id()
        AND public.has_branch_scope(si.branch_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sales_invoices si
      WHERE si.id = sales_invoice_lines.sales_invoice_id
        AND si.company_id = public.current_company_id()
        AND public.has_branch_scope(si.branch_id)
    )
  );

-- Sales Returns, Lines, Inspections & Exchanges
DROP POLICY IF EXISTS "sales_returns_auth_all" ON public.sales_returns;
CREATE POLICY "sales_returns_auth_all" ON public.sales_returns
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "sales_return_lines_auth_all" ON public.sales_return_lines;
CREATE POLICY "sales_return_lines_auth_all" ON public.sales_return_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales_returns sr
      WHERE sr.id = sales_return_lines.sales_return_id
        AND sr.company_id = public.current_company_id()
        AND public.has_branch_scope(sr.branch_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sales_returns sr
      WHERE sr.id = sales_return_lines.sales_return_id
        AND sr.company_id = public.current_company_id()
        AND public.has_branch_scope(sr.branch_id)
    )
  );

DROP POLICY IF EXISTS "sales_return_inspections_auth_all" ON public.sales_return_inspections;
CREATE POLICY "sales_return_inspections_auth_all" ON public.sales_return_inspections
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales_returns sr
      WHERE sr.id = sales_return_inspections.sales_return_id
        AND sr.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sales_returns sr
      WHERE sr.id = sales_return_inspections.sales_return_id
        AND sr.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "sales_exchanges_auth_all" ON public.sales_exchanges;
CREATE POLICY "sales_exchanges_auth_all" ON public.sales_exchanges
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

-- Purchase Returns & Lines
DROP POLICY IF EXISTS "purchase_returns_auth_all" ON public.purchase_returns;
CREATE POLICY "purchase_returns_auth_all" ON public.purchase_returns
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "purchase_return_lines_auth_all" ON public.purchase_return_lines;
CREATE POLICY "purchase_return_lines_auth_all" ON public.purchase_return_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_returns pr
      WHERE pr.id = purchase_return_lines.purchase_return_id
        AND pr.company_id = public.current_company_id()
        AND public.has_branch_scope(pr.branch_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_returns pr
      WHERE pr.id = purchase_return_lines.purchase_return_id
        AND pr.company_id = public.current_company_id()
        AND public.has_branch_scope(pr.branch_id)
    )
  );

-- Payments, Allocations & Refunds
DROP POLICY IF EXISTS "payment_transactions_auth_all" ON public.payment_transactions;
CREATE POLICY "payment_transactions_auth_all" ON public.payment_transactions
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

DROP POLICY IF EXISTS "payment_allocations_auth_all" ON public.payment_allocations;
CREATE POLICY "payment_allocations_auth_all" ON public.payment_allocations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.payment_transactions pt
      WHERE pt.id = payment_allocations.payment_transaction_id
        AND pt.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.payment_transactions pt
      WHERE pt.id = payment_allocations.payment_transaction_id
        AND pt.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "refund_transactions_auth_all" ON public.refund_transactions;
CREATE POLICY "refund_transactions_auth_all" ON public.refund_transactions
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

