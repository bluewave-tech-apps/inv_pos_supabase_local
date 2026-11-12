-- =============================================================================
-- Migration: 20261112000003_price_list_rls
-- Description: Supabase Row-Level Security (RLS) policies for Price Lists &
--              Centralized Pricing Engine Module tables (Feature 012)
-- =============================================================================

-- 0. Revoke unsafe write privileges on immutable price_list_version_history
REVOKE UPDATE, DELETE ON public.price_list_version_history FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 7 pricing tables
ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_quantity_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_list_version_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_settings ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'price_lists',
    'price_list_versions',
    'price_list_items',
    'price_list_quantity_tiers',
    'price_list_assignments',
    'price_list_version_history',
    'pricing_settings'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. AUTHENTICATED USER POLICIES

-- 3.1 price_lists
DROP POLICY IF EXISTS "price_lists_select" ON public.price_lists;
CREATE POLICY "price_lists_select" ON public.price_lists
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.price_list.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_lists_insert" ON public.price_lists;
CREATE POLICY "price_lists_insert" ON public.price_lists
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.price_list.create')
  );

DROP POLICY IF EXISTS "price_lists_update" ON public.price_lists;
CREATE POLICY "price_lists_update" ON public.price_lists
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.price_list.update')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.price_list.update')
  );

-- 3.2 price_list_versions
DROP POLICY IF EXISTS "price_list_versions_select" ON public.price_list_versions;
CREATE POLICY "price_list_versions_select" ON public.price_list_versions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('products.price_list.version.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_list_versions_insert" ON public.price_list_versions;
CREATE POLICY "price_list_versions_insert" ON public.price_list_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.version.create')
  );

DROP POLICY IF EXISTS "price_list_versions_update" ON public.price_list_versions;
CREATE POLICY "price_list_versions_update" ON public.price_list_versions
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('products.price_list.version.update')
      OR public.has_permission('products.price_list.version.publish')
      OR public.has_permission('products.price_list.version.retire')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
  );

-- 3.3 price_list_items
DROP POLICY IF EXISTS "price_list_items_select" ON public.price_list_items;
CREATE POLICY "price_list_items_select" ON public.price_list_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_list_versions v
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE v.id = price_list_version_id
        AND pl.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('products.price_list.items.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_list_items_insert" ON public.price_list_items;
CREATE POLICY "price_list_items_insert" ON public.price_list_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_list_versions v
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE v.id = price_list_version_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.items.create')
  );

DROP POLICY IF EXISTS "price_list_items_update" ON public.price_list_items;
CREATE POLICY "price_list_items_update" ON public.price_list_items
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_list_versions v
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE v.id = price_list_version_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.items.update')
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_list_versions v
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE v.id = price_list_version_id
        AND pl.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "price_list_items_delete" ON public.price_list_items;
CREATE POLICY "price_list_items_delete" ON public.price_list_items
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_list_versions v
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE v.id = price_list_version_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.items.delete')
  );

-- 3.4 price_list_quantity_tiers
DROP POLICY IF EXISTS "price_list_quantity_tiers_select" ON public.price_list_quantity_tiers;
CREATE POLICY "price_list_quantity_tiers_select" ON public.price_list_quantity_tiers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_list_items i
      JOIN public.price_list_versions v ON v.id = i.price_list_version_id
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE i.id = price_list_item_id
        AND pl.company_id = public.current_company_id()
    )
    AND (
      public.has_permission('products.price_list.items.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_list_quantity_tiers_modify" ON public.price_list_quantity_tiers;
CREATE POLICY "price_list_quantity_tiers_modify" ON public.price_list_quantity_tiers
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_list_items i
      JOIN public.price_list_versions v ON v.id = i.price_list_version_id
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE i.id = price_list_item_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.tiers.manage')
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_list_items i
      JOIN public.price_list_versions v ON v.id = i.price_list_version_id
      JOIN public.price_lists pl ON pl.id = v.price_list_id
      WHERE i.id = price_list_item_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.price_list.tiers.manage')
  );

-- 3.5 price_list_assignments
DROP POLICY IF EXISTS "price_list_assignments_select" ON public.price_list_assignments;
CREATE POLICY "price_list_assignments_select" ON public.price_list_assignments
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.price_list.assignment.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "price_list_assignments_modify" ON public.price_list_assignments;
CREATE POLICY "price_list_assignments_modify" ON public.price_list_assignments
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.price_list.assign')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.price_list.assign')
  );

-- 3.6 price_list_version_history
DROP POLICY IF EXISTS "price_list_version_history_select" ON public.price_list_version_history;
CREATE POLICY "price_list_version_history_select" ON public.price_list_version_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
    AND public.has_permission('products.pricing.history.view')
  );

DROP POLICY IF EXISTS "price_list_version_history_insert" ON public.price_list_version_history;
CREATE POLICY "price_list_version_history_insert" ON public.price_list_version_history
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.price_lists pl
      WHERE pl.id = price_list_id
        AND pl.company_id = public.current_company_id()
    )
  );

-- 3.7 pricing_settings
DROP POLICY IF EXISTS "pricing_settings_select" ON public.pricing_settings;
CREATE POLICY "pricing_settings_select" ON public.pricing_settings
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.pricing.settings.view')
      OR public.has_permission('products.pricing.resolve')
    )
  );

DROP POLICY IF EXISTS "pricing_settings_modify" ON public.pricing_settings;
CREATE POLICY "pricing_settings_modify" ON public.pricing_settings
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.pricing.settings.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.pricing.settings.manage')
  );
