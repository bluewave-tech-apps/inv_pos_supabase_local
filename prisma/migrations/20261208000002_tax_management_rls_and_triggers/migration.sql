-- =============================================================================
-- Migration: 20261208000002_tax_management_rls_and_triggers
-- Feature: 023-tax-management-module
-- Description: PostgreSQL RLS policies, REVOKE UPDATE/DELETE on tax_audit_logs,
--              immutability triggers, historical tax deletion prevention,
--              and cross-company FK consistency triggers across all 11 tax tables.
-- =============================================================================

-- 1. Revoke unsafe mutations on append-only audit table
REVOKE UPDATE, DELETE ON public.tax_audit_logs FROM PUBLIC, authenticated;

-- 2. Trigger Functions

-- 2.1 Immutable append-only tax_audit_logs
CREATE OR REPLACE FUNCTION public.prevent_tax_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and immutable; % operations are prohibited.', TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_tax_audit_mutation ON public.tax_audit_logs;
CREATE TRIGGER trg_prevent_tax_audit_mutation
  BEFORE UPDATE OR DELETE ON public.tax_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_tax_audit_mutation();

-- 2.2 Immutable locked transaction_line_taxes snapshots
CREATE OR REPLACE FUNCTION public.prevent_locked_tax_snapshot_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_locked = true THEN
    RAISE EXCEPTION 'Locked tax snapshot % on % cannot be modified or deleted (%).', OLD.id, TG_TABLE_NAME, TG_OP;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_locked_tax_snapshot_mutation ON public.transaction_line_taxes;
CREATE TRIGGER trg_prevent_locked_tax_snapshot_mutation
  BEFORE UPDATE OR DELETE ON public.transaction_line_taxes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_locked_tax_snapshot_mutation();

-- 2.3 Historical deletion guard on taxes and tax_rates
CREATE OR REPLACE FUNCTION public.prevent_referenced_tax_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'taxes' THEN
    IF EXISTS (SELECT 1 FROM public.transaction_line_taxes WHERE tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.product_taxes WHERE tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.variant_taxes WHERE tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.products WHERE default_tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.product_variants WHERE tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.tax_group_items WHERE tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.tax_rules WHERE target_tax_id = OLD.id LIMIT 1)
       OR EXISTS (SELECT 1 FROM public.tax_exemptions WHERE tax_id = OLD.id LIMIT 1)
    THEN
      RAISE EXCEPTION 'Tax % is historically referenced and cannot be deleted; deactivate instead.', OLD.id;
    END IF;
  ELSIF TG_TABLE_NAME = 'tax_rates' THEN
    IF EXISTS (SELECT 1 FROM public.transaction_line_taxes WHERE tax_rate_id = OLD.id LIMIT 1) THEN
      RAISE EXCEPTION 'Tax rate % is historically referenced by transaction snapshots and cannot be deleted.', OLD.id;
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_referenced_tax_deletion ON public.taxes;
CREATE TRIGGER trg_prevent_referenced_tax_deletion
  BEFORE DELETE ON public.taxes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_referenced_tax_deletion();

DROP TRIGGER IF EXISTS trg_prevent_referenced_tax_rate_deletion ON public.tax_rates;
CREATE TRIGGER trg_prevent_referenced_tax_rate_deletion
  BEFORE DELETE ON public.tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_referenced_tax_deletion();

-- 2.4 Cross-company consistency trigger
CREATE OR REPLACE FUNCTION public.enforce_tax_company_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_company_id BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'tax_rates' THEN
    SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
    IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Cross-company tax_rate reference forbidden: tax % belongs to company %, not %.', NEW.tax_id, v_parent_company_id, NEW.company_id;
    END IF;

  ELSIF TG_TABLE_NAME = 'tax_group_items' THEN
    SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.tax_group_id;
    IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Cross-company tax_group_item forbidden for group %.', NEW.tax_group_id;
    END IF;
    SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
    IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Cross-company tax_group_item forbidden for tax %.', NEW.tax_id;
    END IF;

  ELSIF TG_TABLE_NAME = 'tax_settings' THEN
    IF NEW.default_tax_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.default_tax_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company default_tax_group_id forbidden in tax_settings.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'product_taxes' THEN
    SELECT company_id INTO v_parent_company_id FROM public.products WHERE id = NEW.product_id;
    IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Cross-company product_taxes forbidden for product %.', NEW.product_id;
    END IF;
    IF NEW.tax_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company product_taxes forbidden for tax %.', NEW.tax_id;
      END IF;
    END IF;
    IF NEW.tax_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.tax_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company product_taxes forbidden for tax_group %.', NEW.tax_group_id;
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'variant_taxes' THEN
    SELECT company_id INTO v_parent_company_id FROM public.product_variants WHERE id = NEW.product_variant_id;
    IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
      RAISE EXCEPTION 'Cross-company variant_taxes forbidden for variant %.', NEW.product_variant_id;
    END IF;
    IF NEW.tax_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company variant_taxes forbidden for tax %.', NEW.tax_id;
      END IF;
    END IF;
    IF NEW.tax_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.tax_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company variant_taxes forbidden for tax_group %.', NEW.tax_group_id;
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'tax_rules' THEN
    IF NEW.target_tax_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.target_tax_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company tax_rules forbidden for target_tax_id %.', NEW.target_tax_id;
      END IF;
    END IF;
    IF NEW.target_tax_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.target_tax_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company tax_rules forbidden for target_tax_group_id %.', NEW.target_tax_group_id;
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'tax_exemptions' THEN
    IF NEW.customer_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.customers WHERE id = NEW.customer_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company tax_exemptions forbidden for customer %.', NEW.customer_id;
      END IF;
    END IF;
    IF NEW.customer_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.customer_groups WHERE id = NEW.customer_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company tax_exemptions forbidden for customer_group %.', NEW.customer_group_id;
      END IF;
    END IF;
    IF NEW.tax_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company tax_exemptions forbidden for tax %.', NEW.tax_id;
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'transaction_line_taxes' THEN
    IF NEW.sales_order_line_id IS NOT NULL THEN
      SELECT so.company_id INTO v_parent_company_id
      FROM public.sales_order_lines sol
      JOIN public.sales_orders so ON so.id = sol.sales_order_id
      WHERE sol.id = NEW.sales_order_line_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for sales_order_line %.', NEW.sales_order_line_id;
      END IF;
    END IF;
    IF NEW.sales_invoice_line_id IS NOT NULL THEN
      SELECT si.company_id INTO v_parent_company_id
      FROM public.sales_invoice_lines sil
      JOIN public.sales_invoices si ON si.id = sil.sales_invoice_id
      WHERE sil.id = NEW.sales_invoice_line_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for sales_invoice_line %.', NEW.sales_invoice_line_id;
      END IF;
    END IF;
    IF NEW.sales_return_line_id IS NOT NULL THEN
      SELECT sr.company_id INTO v_parent_company_id
      FROM public.sales_return_lines srl
      JOIN public.sales_returns sr ON sr.id = srl.sales_return_id
      WHERE srl.id = NEW.sales_return_line_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for sales_return_line %.', NEW.sales_return_line_id;
      END IF;
    END IF;
    IF NEW.refund_item_id IS NOT NULL THEN
      SELECT rr.company_id INTO v_parent_company_id
      FROM public.refund_items ri
      JOIN public.refund_requests rr ON rr.id = ri.refund_id
      WHERE ri.id = NEW.refund_item_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for refund_item %.', NEW.refund_item_id;
      END IF;
    END IF;
    IF NEW.tax_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.taxes WHERE id = NEW.tax_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for tax %.', NEW.tax_id;
      END IF;
    END IF;
    IF NEW.tax_group_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_groups WHERE id = NEW.tax_group_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for tax_group %.', NEW.tax_group_id;
      END IF;
    END IF;
    IF NEW.tax_rule_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_rules WHERE id = NEW.tax_rule_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for tax_rule %.', NEW.tax_rule_id;
      END IF;
    END IF;
    IF NEW.tax_exemption_id IS NOT NULL THEN
      SELECT company_id INTO v_parent_company_id FROM public.tax_exemptions WHERE id = NEW.tax_exemption_id;
      IF v_parent_company_id IS NULL OR v_parent_company_id <> NEW.company_id THEN
        RAISE EXCEPTION 'Cross-company transaction_line_taxes forbidden for tax_exemption %.', NEW.tax_exemption_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
  consistency_tables TEXT[] := ARRAY[
    'tax_rates',
    'tax_group_items',
    'tax_settings',
    'product_taxes',
    'variant_taxes',
    'tax_rules',
    'tax_exemptions',
    'transaction_line_taxes'
  ];
BEGIN
  FOREACH t IN ARRAY consistency_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_enforce_tax_company_consistency ON public.%I;', t);
    EXECUTE format(
      'CREATE TRIGGER trg_enforce_tax_company_consistency BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_tax_company_consistency();',
      t
    );
  END LOOP;
END $$;

-- 3. Enable Row-Level Security on all 11 company-owned tax tables
ALTER TABLE public.taxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_group_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_exemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_taxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variant_taxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_line_taxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_audit_logs ENABLE ROW LEVEL SECURITY;

-- 4. Service Role full access policies
DO $$
DECLARE
  t TEXT;
  all_tax_tables TEXT[] := ARRAY[
    'taxes',
    'tax_rates',
    'tax_groups',
    'tax_group_items',
    'tax_settings',
    'tax_rules',
    'tax_exemptions',
    'product_taxes',
    'variant_taxes',
    'transaction_line_taxes',
    'tax_audit_logs'
  ];
BEGIN
  FOREACH t IN ARRAY all_tax_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 5. Authenticated User RLS Policies

-- 5.1 taxes
DROP POLICY IF EXISTS "taxes_select" ON public.taxes;
CREATE POLICY "taxes_select" ON public.taxes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('taxes.view')
      OR public.has_permission('taxes.calculate')
      OR public.has_permission('tax_assignments.view')
      OR public.has_permission('products.product.view')
    )
  );

DROP POLICY IF EXISTS "taxes_insert" ON public.taxes;
CREATE POLICY "taxes_insert" ON public.taxes
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('taxes.create'));

DROP POLICY IF EXISTS "taxes_update" ON public.taxes;
CREATE POLICY "taxes_update" ON public.taxes
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND (public.has_permission('taxes.update') OR public.has_permission('taxes.deactivate')))
  WITH CHECK (company_id = public.current_company_id() AND (public.has_permission('taxes.update') OR public.has_permission('taxes.deactivate')));

DROP POLICY IF EXISTS "taxes_delete" ON public.taxes;
CREATE POLICY "taxes_delete" ON public.taxes
  FOR DELETE TO authenticated
  USING (false);

-- 5.2 tax_rates
DROP POLICY IF EXISTS "tax_rates_select" ON public.tax_rates;
CREATE POLICY "tax_rates_select" ON public.tax_rates
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('tax_rates.view')
      OR public.has_permission('taxes.view')
      OR public.has_permission('taxes.calculate')
    )
  );

DROP POLICY IF EXISTS "tax_rates_insert" ON public.tax_rates;
CREATE POLICY "tax_rates_insert" ON public.tax_rates
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_rates.create'));

DROP POLICY IF EXISTS "tax_rates_update" ON public.tax_rates;
CREATE POLICY "tax_rates_update" ON public.tax_rates
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_rates.update'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_rates.update'));

DROP POLICY IF EXISTS "tax_rates_delete" ON public.tax_rates;
CREATE POLICY "tax_rates_delete" ON public.tax_rates
  FOR DELETE TO authenticated
  USING (false);

-- 5.3 tax_groups & tax_group_items
DROP POLICY IF EXISTS "tax_groups_select" ON public.tax_groups;
CREATE POLICY "tax_groups_select" ON public.tax_groups
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('tax_groups.view') OR public.has_permission('taxes.calculate') OR public.has_permission('tax_assignments.view'))
  );

DROP POLICY IF EXISTS "tax_groups_modify" ON public.tax_groups;
CREATE POLICY "tax_groups_modify" ON public.tax_groups
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_groups.manage'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_groups.manage'));

DROP POLICY IF EXISTS "tax_group_items_select" ON public.tax_group_items;
CREATE POLICY "tax_group_items_select" ON public.tax_group_items
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('tax_groups.view') OR public.has_permission('taxes.calculate') OR public.has_permission('tax_assignments.view'))
  );

DROP POLICY IF EXISTS "tax_group_items_modify" ON public.tax_group_items;
CREATE POLICY "tax_group_items_modify" ON public.tax_group_items
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_groups.manage'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_groups.manage'));

-- 5.4 tax_settings
DROP POLICY IF EXISTS "tax_settings_select" ON public.tax_settings;
CREATE POLICY "tax_settings_select" ON public.tax_settings
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('tax_settings.view') OR public.has_permission('taxes.calculate'))
  );

DROP POLICY IF EXISTS "tax_settings_insert" ON public.tax_settings;
CREATE POLICY "tax_settings_insert" ON public.tax_settings
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_settings.update'));

DROP POLICY IF EXISTS "tax_settings_update" ON public.tax_settings;
CREATE POLICY "tax_settings_update" ON public.tax_settings
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_settings.update'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_settings.update'));

-- 5.5 tax_rules
DROP POLICY IF EXISTS "tax_rules_select" ON public.tax_rules;
CREATE POLICY "tax_rules_select" ON public.tax_rules
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('tax_rules.view') OR public.has_permission('taxes.calculate'))
  );

DROP POLICY IF EXISTS "tax_rules_insert" ON public.tax_rules;
CREATE POLICY "tax_rules_insert" ON public.tax_rules
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_rules.create'));

DROP POLICY IF EXISTS "tax_rules_update" ON public.tax_rules;
CREATE POLICY "tax_rules_update" ON public.tax_rules
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND (public.has_permission('tax_rules.update') OR public.has_permission('tax_rules.approve')))
  WITH CHECK (company_id = public.current_company_id() AND (public.has_permission('tax_rules.update') OR public.has_permission('tax_rules.approve')));

-- 5.6 tax_exemptions
DROP POLICY IF EXISTS "tax_exemptions_select" ON public.tax_exemptions;
CREATE POLICY "tax_exemptions_select" ON public.tax_exemptions
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('tax_exemptions.view') OR public.has_permission('taxes.calculate'))
  );

DROP POLICY IF EXISTS "tax_exemptions_insert" ON public.tax_exemptions;
CREATE POLICY "tax_exemptions_insert" ON public.tax_exemptions
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_exemptions.manage'));

DROP POLICY IF EXISTS "tax_exemptions_update" ON public.tax_exemptions;
CREATE POLICY "tax_exemptions_update" ON public.tax_exemptions
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND (public.has_permission('tax_exemptions.manage') OR public.has_permission('tax_exemptions.approve')))
  WITH CHECK (company_id = public.current_company_id() AND (public.has_permission('tax_exemptions.manage') OR public.has_permission('tax_exemptions.approve')));

-- 5.7 product_taxes & variant_taxes
DROP POLICY IF EXISTS "product_taxes_select" ON public.product_taxes;
CREATE POLICY "product_taxes_select" ON public.product_taxes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('tax_assignments.view')
      OR public.has_permission('products.product.view')
      OR public.has_permission('taxes.calculate')
    )
  );

DROP POLICY IF EXISTS "product_taxes_modify" ON public.product_taxes;
CREATE POLICY "product_taxes_modify" ON public.product_taxes
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_assignments.manage'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_assignments.manage'));

DROP POLICY IF EXISTS "variant_taxes_select" ON public.variant_taxes;
CREATE POLICY "variant_taxes_select" ON public.variant_taxes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('tax_assignments.view')
      OR public.has_permission('products.product.view')
      OR public.has_permission('taxes.calculate')
    )
  );

DROP POLICY IF EXISTS "variant_taxes_modify" ON public.variant_taxes;
CREATE POLICY "variant_taxes_modify" ON public.variant_taxes
  FOR ALL TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_assignments.manage'))
  WITH CHECK (company_id = public.current_company_id() AND public.has_permission('tax_assignments.manage'));

-- 5.8 transaction_line_taxes
DROP POLICY IF EXISTS "transaction_line_taxes_select" ON public.transaction_line_taxes;
CREATE POLICY "transaction_line_taxes_select" ON public.transaction_line_taxes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('taxes.view')
      OR public.has_permission('sales.orders.view')
      OR public.has_permission('sales.invoices.view')
      OR public.has_permission('pos.sale.view')
      OR public.has_permission('tax_reports.view')
    )
  );

DROP POLICY IF EXISTS "transaction_line_taxes_insert" ON public.transaction_line_taxes;
CREATE POLICY "transaction_line_taxes_insert" ON public.transaction_line_taxes
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('taxes.calculate')
      OR public.has_permission('pos.sale.create')
      OR public.has_permission('sales.orders.create')
      OR public.has_permission('sales.invoices.create')
    )
  );

DROP POLICY IF EXISTS "transaction_line_taxes_update_unlocked" ON public.transaction_line_taxes;
CREATE POLICY "transaction_line_taxes_update_unlocked" ON public.transaction_line_taxes
  FOR UPDATE TO authenticated
  USING (company_id = public.current_company_id() AND is_locked = false)
  WITH CHECK (company_id = public.current_company_id());

DROP POLICY IF EXISTS "transaction_line_taxes_delete_unlocked" ON public.transaction_line_taxes;
CREATE POLICY "transaction_line_taxes_delete_unlocked" ON public.transaction_line_taxes
  FOR DELETE TO authenticated
  USING (company_id = public.current_company_id() AND is_locked = false);

-- 5.9 tax_audit_logs
DROP POLICY IF EXISTS "tax_audit_logs_select" ON public.tax_audit_logs;
CREATE POLICY "tax_audit_logs_select" ON public.tax_audit_logs
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('tax_audit.view'));

DROP POLICY IF EXISTS "tax_audit_logs_insert" ON public.tax_audit_logs;
CREATE POLICY "tax_audit_logs_insert" ON public.tax_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('taxes.create')
      OR public.has_permission('taxes.update')
      OR public.has_permission('taxes.deactivate')
      OR public.has_permission('tax_rates.create')
      OR public.has_permission('tax_rates.update')
      OR public.has_permission('tax_groups.manage')
      OR public.has_permission('tax_rules.create')
      OR public.has_permission('tax_rules.update')
      OR public.has_permission('tax_rules.approve')
      OR public.has_permission('tax_assignments.manage')
      OR public.has_permission('tax_exemptions.manage')
      OR public.has_permission('tax_exemptions.approve')
      OR public.has_permission('tax_settings.update')
      OR public.has_permission('tax_override.request')
      OR public.has_permission('tax_override.approve')
    )
  );
