-- =============================================================================
-- Migration: 20261109000005_suppliers_rls_and_permissions
-- Description: Row-Level Security Policies for Supplier Management Module Tables
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- 1. Enable RLS on all Supplier Extension Tables
ALTER TABLE public.supplier_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_product_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_price_breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_document_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_evaluation_items ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DROP POLICY IF EXISTS "supplier_categories_service_role_all" ON public.supplier_categories;
CREATE POLICY "supplier_categories_service_role_all" ON public.supplier_categories FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_status_history_service_role_all" ON public.supplier_status_history;
CREATE POLICY "supplier_status_history_service_role_all" ON public.supplier_status_history FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_addresses_service_role_all" ON public.supplier_addresses;
CREATE POLICY "supplier_addresses_service_role_all" ON public.supplier_addresses FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_bank_accounts_service_role_all" ON public.supplier_bank_accounts;
CREATE POLICY "supplier_bank_accounts_service_role_all" ON public.supplier_bank_accounts FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_products_service_role_all" ON public.supplier_products;
CREATE POLICY "supplier_products_service_role_all" ON public.supplier_products FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_product_prices_service_role_all" ON public.supplier_product_prices;
CREATE POLICY "supplier_product_prices_service_role_all" ON public.supplier_product_prices FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_price_breaks_service_role_all" ON public.supplier_price_breaks;
CREATE POLICY "supplier_price_breaks_service_role_all" ON public.supplier_price_breaks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_documents_service_role_all" ON public.supplier_documents;
CREATE POLICY "supplier_documents_service_role_all" ON public.supplier_documents FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_document_alerts_service_role_all" ON public.supplier_document_alerts;
CREATE POLICY "supplier_document_alerts_service_role_all" ON public.supplier_document_alerts FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_evaluations_service_role_all" ON public.supplier_evaluations;
CREATE POLICY "supplier_evaluations_service_role_all" ON public.supplier_evaluations FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "supplier_evaluation_items_service_role_all" ON public.supplier_evaluation_items;
CREATE POLICY "supplier_evaluation_items_service_role_all" ON public.supplier_evaluation_items FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. AUTHENTICATED SELECT & MUTATION POLICIES

-- Supplier Categories
DROP POLICY IF EXISTS "supplier_categories_select_policy" ON public.supplier_categories;
CREATE POLICY "supplier_categories_select_policy" ON public.supplier_categories
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
  );

DROP POLICY IF EXISTS "supplier_categories_write_policy" ON public.supplier_categories;
CREATE POLICY "supplier_categories_write_policy" ON public.supplier_categories
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('suppliers.category.manage') OR public.has_permission('suppliers.supplier.manage'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('suppliers.category.manage') OR public.has_permission('suppliers.supplier.manage'))
  );

-- Update Suppliers Master Policy for Granular Supplier Permissions
DROP POLICY IF EXISTS "suppliers_write_policy" ON public.suppliers;
CREATE POLICY "suppliers_write_policy" ON public.suppliers
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('suppliers.supplier.create')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('suppliers.supplier.create')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

-- Supplier Contacts
DROP POLICY IF EXISTS "supplier_contacts_write_policy" ON public.supplier_contacts;
CREATE POLICY "supplier_contacts_write_policy" ON public.supplier_contacts
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_contacts.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.contact.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_contacts.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.contact.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

-- Supplier Status History
DROP POLICY IF EXISTS "supplier_status_history_select_policy" ON public.supplier_status_history;
CREATE POLICY "supplier_status_history_select_policy" ON public.supplier_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_status_history.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_status_history_insert_policy" ON public.supplier_status_history;
CREATE POLICY "supplier_status_history_insert_policy" ON public.supplier_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_status_history.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

-- Supplier Addresses
DROP POLICY IF EXISTS "supplier_addresses_select_policy" ON public.supplier_addresses;
CREATE POLICY "supplier_addresses_select_policy" ON public.supplier_addresses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_addresses.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_addresses_write_policy" ON public.supplier_addresses;
CREATE POLICY "supplier_addresses_write_policy" ON public.supplier_addresses
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_addresses.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.address.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_addresses.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.address.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

-- Supplier Bank Accounts
DROP POLICY IF EXISTS "supplier_bank_accounts_select_policy" ON public.supplier_bank_accounts;
CREATE POLICY "supplier_bank_accounts_select_policy" ON public.supplier_bank_accounts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_bank_accounts.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_bank_accounts_write_policy" ON public.supplier_bank_accounts;
CREATE POLICY "supplier_bank_accounts_write_policy" ON public.supplier_bank_accounts
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_bank_accounts.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.bank.manage')
      OR public.has_permission('suppliers.financial.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_bank_accounts.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.bank.manage')
      OR public.has_permission('suppliers.financial.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  );

-- Supplier Products
DROP POLICY IF EXISTS "supplier_products_select_policy" ON public.supplier_products;
CREATE POLICY "supplier_products_select_policy" ON public.supplier_products
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_products.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_products_write_policy" ON public.supplier_products;
CREATE POLICY "supplier_products_write_policy" ON public.supplier_products
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_products.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.product.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_products.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.product.manage')
      OR public.has_permission('suppliers.supplier.edit')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

-- Supplier Product Prices & Breaks
DROP POLICY IF EXISTS "supplier_product_prices_select_policy" ON public.supplier_product_prices;
CREATE POLICY "supplier_product_prices_select_policy" ON public.supplier_product_prices
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_products sp
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE sp.id = supplier_product_prices.supplier_product_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_product_prices_write_policy" ON public.supplier_product_prices;
CREATE POLICY "supplier_product_prices_write_policy" ON public.supplier_product_prices
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_products sp
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE sp.id = supplier_product_prices.supplier_product_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.price.manage')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.supplier_products sp
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE sp.id = supplier_product_prices.supplier_product_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.price.manage')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

DROP POLICY IF EXISTS "supplier_price_breaks_select_policy" ON public.supplier_price_breaks;
CREATE POLICY "supplier_price_breaks_select_policy" ON public.supplier_price_breaks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_product_prices spp
      JOIN public.supplier_products sp ON sp.id = spp.supplier_product_id
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE spp.id = supplier_price_breaks.price_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_price_breaks_write_policy" ON public.supplier_price_breaks;
CREATE POLICY "supplier_price_breaks_write_policy" ON public.supplier_price_breaks
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_product_prices spp
      JOIN public.supplier_products sp ON sp.id = spp.supplier_product_id
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE spp.id = supplier_price_breaks.price_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.price.manage')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.supplier_product_prices spp
      JOIN public.supplier_products sp ON sp.id = spp.supplier_product_id
      JOIN public.suppliers s ON s.id = sp.supplier_id
      WHERE spp.id = supplier_price_breaks.price_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.price.manage')
      OR public.has_permission('suppliers.supplier.manage')
      OR public.has_permission('purchasing.supplier.manage')
    )
  );

-- Compliance Documents & Alerts
DROP POLICY IF EXISTS "supplier_documents_select_policy" ON public.supplier_documents;
CREATE POLICY "supplier_documents_select_policy" ON public.supplier_documents
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_documents.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_documents_write_policy" ON public.supplier_documents;
CREATE POLICY "supplier_documents_write_policy" ON public.supplier_documents
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_documents.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.document.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_documents.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.document.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  );

DROP POLICY IF EXISTS "supplier_document_alerts_select_policy" ON public.supplier_document_alerts;
CREATE POLICY "supplier_document_alerts_select_policy" ON public.supplier_document_alerts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_documents sd
      JOIN public.suppliers s ON s.id = sd.supplier_id
      WHERE sd.id = supplier_document_alerts.document_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_document_alerts_write_policy" ON public.supplier_document_alerts;
CREATE POLICY "supplier_document_alerts_write_policy" ON public.supplier_document_alerts
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_documents sd
      JOIN public.suppliers s ON s.id = sd.supplier_id
      WHERE sd.id = supplier_document_alerts.document_id
        AND s.company_id = public.current_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.supplier_documents sd
      JOIN public.suppliers s ON s.id = sd.supplier_id
      WHERE sd.id = supplier_document_alerts.document_id
        AND s.company_id = public.current_company_id()
    )
  );

-- Supplier Evaluations & Items
DROP POLICY IF EXISTS "supplier_evaluations_select_policy" ON public.supplier_evaluations;
CREATE POLICY "supplier_evaluations_select_policy" ON public.supplier_evaluations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_evaluations.supplier_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_evaluations_write_policy" ON public.supplier_evaluations;
CREATE POLICY "supplier_evaluations_write_policy" ON public.supplier_evaluations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_evaluations.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.evaluation.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.suppliers s
      WHERE s.id = supplier_evaluations.supplier_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.evaluation.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  );

DROP POLICY IF EXISTS "supplier_evaluation_items_select_policy" ON public.supplier_evaluation_items;
CREATE POLICY "supplier_evaluation_items_select_policy" ON public.supplier_evaluation_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_evaluations se
      JOIN public.suppliers s ON s.id = se.supplier_id
      WHERE se.id = supplier_evaluation_items.evaluation_id
        AND s.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "supplier_evaluation_items_write_policy" ON public.supplier_evaluation_items;
CREATE POLICY "supplier_evaluation_items_write_policy" ON public.supplier_evaluation_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supplier_evaluations se
      JOIN public.suppliers s ON s.id = se.supplier_id
      WHERE se.id = supplier_evaluation_items.evaluation_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.evaluation.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.supplier_evaluations se
      JOIN public.suppliers s ON s.id = se.supplier_id
      WHERE se.id = supplier_evaluation_items.evaluation_id
        AND s.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('suppliers.evaluation.manage')
      OR public.has_permission('suppliers.supplier.manage')
    )
  );

