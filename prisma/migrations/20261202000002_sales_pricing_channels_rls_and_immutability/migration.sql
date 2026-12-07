-- =============================================================================
-- Migration: 20261202000002_sales_pricing_channels_rls_and_immutability
-- Feature: 022-sales-pricing-channels
-- Description: Row-Level Security (RLS) policies, REVOKE UPDATE/DELETE grants,
--              and BEFORE UPDATE OR DELETE immutability triggers for
--              price_change_audit_logs and customer_pricing_rule_versions.
-- =============================================================================

-- 1. Revoke unsafe write privileges on append-only immutable tables
REVOKE UPDATE, DELETE ON public.price_change_audit_logs FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.customer_pricing_rule_versions FROM PUBLIC, authenticated;

-- 2. Database-level immutability trigger function (enforced even against superuser/service_role accidents)
CREATE OR REPLACE FUNCTION public.prevent_pricing_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and immutable; % operations are prohibited.', TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_price_audit_mutation ON public.price_change_audit_logs;
CREATE TRIGGER trg_prevent_price_audit_mutation
  BEFORE UPDATE OR DELETE ON public.price_change_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_pricing_audit_mutation();

DROP TRIGGER IF EXISTS trg_prevent_customer_pricing_version_mutation ON public.customer_pricing_rule_versions;
CREATE TRIGGER trg_prevent_customer_pricing_version_mutation
  BEFORE UPDATE OR DELETE ON public.customer_pricing_rule_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_pricing_audit_mutation();

-- 3. Enable RLS on all 7 new tables
ALTER TABLE public.role_sales_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_sales_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_override_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_pricing_rule_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.minimum_selling_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_change_audit_logs ENABLE ROW LEVEL SECURITY;

-- 4. Service Role bypass policies
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'role_sales_channels',
    'employee_sales_channels',
    'price_override_policies',
    'customer_pricing_rules',
    'customer_pricing_rule_versions',
    'minimum_selling_prices',
    'price_change_audit_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 5. Authenticated User RLS Policies

-- 5.1 role_sales_channels
DROP POLICY IF EXISTS "role_sales_channels_select" ON public.role_sales_channels;
CREATE POLICY "role_sales_channels_select" ON public.role_sales_channels
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS "role_sales_channels_modify" ON public.role_sales_channels;
CREATE POLICY "role_sales_channels_modify" ON public.role_sales_channels
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('roles.sales_channel.manage')
      OR public.has_permission('sales.channels.assign_roles')
      OR public.has_permission('sales.settings.default_channel.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('roles.sales_channel.manage')
      OR public.has_permission('sales.channels.assign_roles')
      OR public.has_permission('sales.settings.default_channel.manage')
    )
  );

-- 5.2 employee_sales_channels
DROP POLICY IF EXISTS "employee_sales_channels_select" ON public.employee_sales_channels;
CREATE POLICY "employee_sales_channels_select" ON public.employee_sales_channels
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      employee_id = public.current_employee_id()
      OR public.has_permission('users.sales_channel.manage')
      OR public.has_permission('sales.channels.assign_users')
      OR public.has_permission('sales.settings.channels.view')
    )
  );

DROP POLICY IF EXISTS "employee_sales_channels_modify" ON public.employee_sales_channels;
CREATE POLICY "employee_sales_channels_modify" ON public.employee_sales_channels
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('users.sales_channel.manage')
      OR public.has_permission('sales.channels.assign_users')
      OR public.has_permission('sales.settings.default_channel.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('users.sales_channel.manage')
      OR public.has_permission('sales.channels.assign_users')
      OR public.has_permission('sales.settings.default_channel.manage')
    )
  );

-- 5.3 price_override_policies
DROP POLICY IF EXISTS "price_override_policies_select" ON public.price_override_policies;
CREATE POLICY "price_override_policies_select" ON public.price_override_policies
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.settings.view')
      OR public.has_permission('sales.pricing.view')
      OR public.has_permission('sales.pricing.resolve')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_override_policies_modify" ON public.price_override_policies;
CREATE POLICY "price_override_policies_modify" ON public.price_override_policies
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.settings.override_limits.manage')
      OR public.has_permission('users.pricing_policy.manage')
      OR public.has_permission('roles.pricing_policy.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.settings.override_limits.manage')
      OR public.has_permission('users.pricing_policy.manage')
      OR public.has_permission('roles.pricing_policy.manage')
    )
  );

-- 5.4 customer_pricing_rules
DROP POLICY IF EXISTS "customer_pricing_rules_select" ON public.customer_pricing_rules;
CREATE POLICY "customer_pricing_rules_select" ON public.customer_pricing_rules
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.view')
      OR public.has_permission('sales.pricing.resolve')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "customer_pricing_rules_insert" ON public.customer_pricing_rules;
CREATE POLICY "customer_pricing_rules_insert" ON public.customer_pricing_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.create')
      OR public.has_permission('sales.settings.customer_pricing.manage')
    )
  );

DROP POLICY IF EXISTS "customer_pricing_rules_update" ON public.customer_pricing_rules;
CREATE POLICY "customer_pricing_rules_update" ON public.customer_pricing_rules
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.update')
      OR public.has_permission('sales.pricing.customer_specific.delete')
      OR public.has_permission('sales.settings.customer_pricing.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.update')
      OR public.has_permission('sales.pricing.customer_specific.delete')
      OR public.has_permission('sales.settings.customer_pricing.manage')
    )
  );

-- 5.5 customer_pricing_rule_versions (append-only)
DROP POLICY IF EXISTS "customer_pricing_rule_versions_select" ON public.customer_pricing_rule_versions;
CREATE POLICY "customer_pricing_rule_versions_select" ON public.customer_pricing_rule_versions
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.view')
      OR public.has_permission('sales.pricing.audit.view')
    )
  );

DROP POLICY IF EXISTS "customer_pricing_rule_versions_insert" ON public.customer_pricing_rule_versions;
CREATE POLICY "customer_pricing_rule_versions_insert" ON public.customer_pricing_rule_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.customer_specific.create')
      OR public.has_permission('sales.pricing.customer_specific.update')
      OR public.has_permission('sales.pricing.customer_specific.delete')
      OR public.has_permission('sales.settings.customer_pricing.manage')
    )
  );

-- 5.6 minimum_selling_prices
DROP POLICY IF EXISTS "minimum_selling_prices_select" ON public.minimum_selling_prices;
CREATE POLICY "minimum_selling_prices_select" ON public.minimum_selling_prices
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.minimum_price.view')
      OR public.has_permission('sales.pricing.resolve')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "minimum_selling_prices_modify" ON public.minimum_selling_prices;
CREATE POLICY "minimum_selling_prices_modify" ON public.minimum_selling_prices
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.minimum_price.manage')
      OR public.has_permission('sales.settings.minimum_price.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.minimum_price.manage')
      OR public.has_permission('sales.settings.minimum_price.manage')
    )
  );

-- 5.7 price_change_audit_logs (append-only, view gated by permission)
DROP POLICY IF EXISTS "price_change_audit_logs_select" ON public.price_change_audit_logs;
CREATE POLICY "price_change_audit_logs_select" ON public.price_change_audit_logs
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales.pricing.audit.view')
      OR public.has_permission('sales.audit.view')
      OR actor_employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS "price_change_audit_logs_insert" ON public.price_change_audit_logs;
CREATE POLICY "price_change_audit_logs_insert" ON public.price_change_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND actor_employee_id = public.current_employee_id()
  );

-- 5.8 Align pricing_settings RLS so Sales Settings managers can read/update
DROP POLICY IF EXISTS "pricing_settings_select" ON public.pricing_settings;
CREATE POLICY "pricing_settings_select" ON public.pricing_settings
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.pricing.settings.view')
      OR public.has_permission('products.pricing.resolve')
      OR public.has_permission('sales.settings.view')
      OR public.has_permission('sales.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "pricing_settings_modify" ON public.pricing_settings;
CREATE POLICY "pricing_settings_modify" ON public.pricing_settings
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.pricing.settings.manage')
      OR public.has_permission('sales.settings.manage')
      OR public.has_permission('sales.settings.update')
      OR public.has_permission('sales.settings.pricing.manage')
      OR public.has_permission('sales.settings.general.manage')
      OR public.has_permission('sales.settings.minimum_price.manage')
      OR public.has_permission('sales.settings.customer_pricing.manage')
      OR public.has_permission('sales.settings.promotions.manage')
      OR public.has_permission('sales.settings.approvals.manage')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.pricing.settings.manage')
      OR public.has_permission('sales.settings.manage')
      OR public.has_permission('sales.settings.update')
      OR public.has_permission('sales.settings.pricing.manage')
      OR public.has_permission('sales.settings.general.manage')
      OR public.has_permission('sales.settings.minimum_price.manage')
      OR public.has_permission('sales.settings.customer_pricing.manage')
      OR public.has_permission('sales.settings.promotions.manage')
      OR public.has_permission('sales.settings.approvals.manage')
    )
  );
