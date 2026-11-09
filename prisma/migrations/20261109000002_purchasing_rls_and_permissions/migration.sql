-- =============================================================================
-- Migration: 20261109000002_purchasing_rls_and_permissions
-- Description: Row-Level Security Policies for Purchasing & Goods Receiving
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- 1. Enable RLS on all 15 purchasing tables
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_product_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipt_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipt_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipt_tracking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipt_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_receipt_reversal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_price_variances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchasing_settings ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DROP POLICY IF EXISTS "suppliers_service_role_all" ON public.suppliers;
CREATE POLICY "suppliers_service_role_all" ON public.suppliers FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_contacts_service_role_all" ON public.supplier_contacts;
CREATE POLICY "supplier_contacts_service_role_all" ON public.supplier_contacts FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_pricing_service_role_all" ON public.supplier_product_pricing;
CREATE POLICY "supplier_pricing_service_role_all" ON public.supplier_product_pricing FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_orders_service_role_all" ON public.purchase_orders;
CREATE POLICY "purchase_orders_service_role_all" ON public.purchase_orders FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_order_lines_service_role_all" ON public.purchase_order_lines;
CREATE POLICY "purchase_order_lines_service_role_all" ON public.purchase_order_lines FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_order_approvals_service_role_all" ON public.purchase_order_approvals;
CREATE POLICY "purchase_order_approvals_service_role_all" ON public.purchase_order_approvals FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_order_revisions_service_role_all" ON public.purchase_order_revisions;
CREATE POLICY "purchase_order_revisions_service_role_all" ON public.purchase_order_revisions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipts_service_role_all" ON public.purchase_receipts;
CREATE POLICY "purchase_receipts_service_role_all" ON public.purchase_receipts FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipt_lines_service_role_all" ON public.purchase_receipt_lines;
CREATE POLICY "purchase_receipt_lines_service_role_all" ON public.purchase_receipt_lines FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipt_inspections_service_role_all" ON public.purchase_receipt_inspections;
CREATE POLICY "purchase_receipt_inspections_service_role_all" ON public.purchase_receipt_inspections FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipt_tracking_items_service_role_all" ON public.purchase_receipt_tracking_items;
CREATE POLICY "purchase_receipt_tracking_items_service_role_all" ON public.purchase_receipt_tracking_items FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipt_reversals_service_role_all" ON public.purchase_receipt_reversals;
CREATE POLICY "purchase_receipt_reversals_service_role_all" ON public.purchase_receipt_reversals FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_receipt_reversal_lines_service_role_all" ON public.purchase_receipt_reversal_lines;
CREATE POLICY "purchase_receipt_reversal_lines_service_role_all" ON public.purchase_receipt_reversal_lines FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_price_variances_service_role_all" ON public.purchase_price_variances;
CREATE POLICY "purchase_price_variances_service_role_all" ON public.purchase_price_variances FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchasing_settings_service_role_all" ON public.purchasing_settings;
CREATE POLICY "purchasing_settings_service_role_all" ON public.purchasing_settings FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. AUTHENTICATED SELECT & MUTATION POLICIES

-- Suppliers & Contacts
DROP POLICY IF EXISTS "suppliers_select_policy" ON public.suppliers;
CREATE POLICY "suppliers_select_policy" ON public.suppliers
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
  );

DROP POLICY IF EXISTS "suppliers_write_policy" ON public.suppliers;
CREATE POLICY "suppliers_write_policy" ON public.suppliers
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('purchasing.supplier.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('purchasing.supplier.manage')
  );

DROP POLICY IF EXISTS "supplier_contacts_select_policy" ON public.supplier_contacts;
CREATE POLICY "supplier_contacts_select_policy" ON public.supplier_contacts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_contacts.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_pricing_select_policy" ON public.supplier_product_pricing;
CREATE POLICY "supplier_pricing_select_policy" ON public.supplier_product_pricing
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_product_pricing.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

-- Purchase Orders
DROP POLICY IF EXISTS "purchase_orders_select_policy" ON public.purchase_orders;
CREATE POLICY "purchase_orders_select_policy" ON public.purchase_orders
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "purchase_orders_insert_policy" ON public.purchase_orders;
CREATE POLICY "purchase_orders_insert_policy" ON public.purchase_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "purchase_orders_update_policy" ON public.purchase_orders;
CREATE POLICY "purchase_orders_update_policy" ON public.purchase_orders
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND public.has_warehouse_scope(warehouse_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

-- Purchase Order Lines
DROP POLICY IF EXISTS "purchase_order_lines_all_policy" ON public.purchase_order_lines;
CREATE POLICY "purchase_order_lines_all_policy" ON public.purchase_order_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_lines.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  );

-- Purchase Order Approvals & Revisions
DROP POLICY IF EXISTS "purchase_order_approvals_all_policy" ON public.purchase_order_approvals;
CREATE POLICY "purchase_order_approvals_all_policy" ON public.purchase_order_approvals
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_approvals.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_approvals.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  );

DROP POLICY IF EXISTS "purchase_order_revisions_all_policy" ON public.purchase_order_revisions;
CREATE POLICY "purchase_order_revisions_all_policy" ON public.purchase_order_revisions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_revisions.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_revisions.purchase_order_id
        AND po.company_id = public.current_company_id()
        AND public.has_branch_scope(po.branch_id)
        AND public.has_warehouse_scope(po.warehouse_id)
    )
  );

-- Purchase Receipts
DROP POLICY IF EXISTS "purchase_receipts_select_policy" ON public.purchase_receipts;
CREATE POLICY "purchase_receipts_select_policy" ON public.purchase_receipts
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "purchase_receipts_insert_policy" ON public.purchase_receipts;
CREATE POLICY "purchase_receipts_insert_policy" ON public.purchase_receipts
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "purchase_receipts_update_policy" ON public.purchase_receipts;
CREATE POLICY "purchase_receipts_update_policy" ON public.purchase_receipts
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  );

-- Purchase Receipt Lines
DROP POLICY IF EXISTS "purchase_receipt_lines_all_policy" ON public.purchase_receipt_lines;
CREATE POLICY "purchase_receipt_lines_all_policy" ON public.purchase_receipt_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_receipts pr
      WHERE pr.id = purchase_receipt_lines.purchase_receipt_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_receipts pr
      WHERE pr.id = purchase_receipt_lines.purchase_receipt_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  );

-- Inspections & Tracking Items
DROP POLICY IF EXISTS "purchase_receipt_inspections_all_policy" ON public.purchase_receipt_inspections;
CREATE POLICY "purchase_receipt_inspections_all_policy" ON public.purchase_receipt_inspections
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_lines prl
      JOIN public.purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      WHERE prl.id = purchase_receipt_inspections.purchase_receipt_line_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_lines prl
      JOIN public.purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      WHERE prl.id = purchase_receipt_inspections.purchase_receipt_line_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  );

DROP POLICY IF EXISTS "purchase_receipt_tracking_all_policy" ON public.purchase_receipt_tracking_items;
CREATE POLICY "purchase_receipt_tracking_all_policy" ON public.purchase_receipt_tracking_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_lines prl
      JOIN public.purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      WHERE prl.id = purchase_receipt_tracking_items.purchase_receipt_line_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_lines prl
      JOIN public.purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      WHERE prl.id = purchase_receipt_tracking_items.purchase_receipt_line_id
        AND pr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(pr.warehouse_id)
    )
  );

-- Reversals
DROP POLICY IF EXISTS "purchase_receipt_reversals_all_policy" ON public.purchase_receipt_reversals;
CREATE POLICY "purchase_receipt_reversals_all_policy" ON public.purchase_receipt_reversals
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "purchase_receipt_reversal_lines_all_policy" ON public.purchase_receipt_reversal_lines;
CREATE POLICY "purchase_receipt_reversal_lines_all_policy" ON public.purchase_receipt_reversal_lines
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_reversals prr
      WHERE prr.id = purchase_receipt_reversal_lines.purchase_receipt_reversal_id
        AND prr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(prr.warehouse_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_receipt_reversals prr
      WHERE prr.id = purchase_receipt_reversal_lines.purchase_receipt_reversal_id
        AND prr.company_id = public.current_company_id()
        AND public.has_warehouse_scope(prr.warehouse_id)
    )
  );

-- Price Variances
DROP POLICY IF EXISTS "purchase_price_variances_all_policy" ON public.purchase_price_variances;
CREATE POLICY "purchase_price_variances_all_policy" ON public.purchase_price_variances
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
  )
  WITH CHECK (
    company_id = public.current_company_id()
  );

-- Purchasing Settings
DROP POLICY IF EXISTS "purchasing_settings_all_policy" ON public.purchasing_settings;
CREATE POLICY "purchasing_settings_all_policy" ON public.purchasing_settings
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
  )
  WITH CHECK (
    company_id = public.current_company_id()
  );
