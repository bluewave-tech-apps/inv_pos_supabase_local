-- =============================================================================
-- Migration: 20261103000002_products_rls_policies
-- Description: Row-Level Security Policies & Security Functions for Products Module
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. HELPER FUNCTIONS & TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_company_id()
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_company_id BIGINT;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT b.company_id INTO v_company_id
  FROM public.employees e
  JOIN public.branches b ON b.id = e.primary_branch_id
  WHERE e.id = v_employee_id
  LIMIT 1;

  RETURN v_company_id;
END;
$$;

-- Hierarchy loop detection trigger for product categories
CREATE OR REPLACE FUNCTION public.check_category_no_circular_parent()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_parent BIGINT;
  v_visited BIGINT[];
BEGIN
  IF NEW.parent_category_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT NULL AND NEW.parent_category_id = NEW.id THEN
    RAISE EXCEPTION 'Category cannot be its own parent (id=%)', NEW.id;
  END IF;

  v_current_parent := NEW.parent_category_id;
  v_visited := ARRAY[COALESCE(NEW.id, 0)];

  WHILE v_current_parent IS NOT NULL LOOP
    IF v_current_parent = ANY(v_visited) OR (NEW.id IS NOT NULL AND v_current_parent = NEW.id) THEN
      RAISE EXCEPTION 'Circular parent category reference detected (category id=%)', NEW.id;
    END IF;
    v_visited := array_append(v_visited, v_current_parent);
    
    SELECT parent_category_id INTO v_current_parent
    FROM public.product_categories
    WHERE id = v_current_parent;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_category_cycle ON public.product_categories;
CREATE TRIGGER trg_check_category_cycle
  BEFORE INSERT OR UPDATE OF parent_category_id ON public.product_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.check_category_no_circular_parent();

-- -----------------------------------------------------------------------------
-- 1. PRODUCT CATEGORIES RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_categories_service_role_all" ON public.product_categories;
CREATE POLICY "product_categories_service_role_all" ON public.product_categories
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_categories_select_policy" ON public.product_categories;
CREATE POLICY "product_categories_select_policy" ON public.product_categories
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.view') OR public.has_permission('products.category.view') OR public.has_permission('products.category.manage'))
  );

DROP POLICY IF EXISTS "product_categories_modify_policy" ON public.product_categories;
CREATE POLICY "product_categories_modify_policy" ON public.product_categories
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.category.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.category.manage')
  );

-- -----------------------------------------------------------------------------
-- 2. BRANDS RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brands_service_role_all" ON public.brands;
CREATE POLICY "brands_service_role_all" ON public.brands
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "brands_select_policy" ON public.brands;
CREATE POLICY "brands_select_policy" ON public.brands
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.view') OR public.has_permission('products.category.view'))
  );

DROP POLICY IF EXISTS "brands_modify_policy" ON public.brands;
CREATE POLICY "brands_modify_policy" ON public.brands
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.category.manage') OR public.has_permission('products.product.create'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.category.manage') OR public.has_permission('products.product.create'))
  );

-- -----------------------------------------------------------------------------
-- 3. PRODUCTS RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "products_service_role_all" ON public.products;
CREATE POLICY "products_service_role_all" ON public.products
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "products_select_policy" ON public.products;
CREATE POLICY "products_select_policy" ON public.products
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "products_insert_policy" ON public.products;
CREATE POLICY "products_insert_policy" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.create')
  );

DROP POLICY IF EXISTS "products_update_policy" ON public.products;
CREATE POLICY "products_update_policy" ON public.products
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.update')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.update')
  );

DROP POLICY IF EXISTS "products_delete_policy" ON public.products;
CREATE POLICY "products_delete_policy" ON public.products
  FOR DELETE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.delete')
  );

-- -----------------------------------------------------------------------------
-- 4. PRODUCT VARIANTS RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_variants_service_role_all" ON public.product_variants;
CREATE POLICY "product_variants_service_role_all" ON public.product_variants
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_variants_select_policy" ON public.product_variants;
CREATE POLICY "product_variants_select_policy" ON public.product_variants
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_variants_modify_policy" ON public.product_variants;
CREATE POLICY "product_variants_modify_policy" ON public.product_variants
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
  );

-- -----------------------------------------------------------------------------
-- 5. ATTRIBUTES & VALUES RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variant_attribute_values ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_attributes_service_role_all" ON public.product_attributes;
CREATE POLICY "product_attributes_service_role_all" ON public.product_attributes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_attributes_select_policy" ON public.product_attributes;
CREATE POLICY "product_attributes_select_policy" ON public.product_attributes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_attributes_modify_policy" ON public.product_attributes;
CREATE POLICY "product_attributes_modify_policy" ON public.product_attributes
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
  );

DROP POLICY IF EXISTS "product_attr_values_service_role_all" ON public.product_attribute_values;
CREATE POLICY "product_attr_values_service_role_all" ON public.product_attribute_values
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_attr_values_select_policy" ON public.product_attribute_values;
CREATE POLICY "product_attr_values_select_policy" ON public.product_attribute_values
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_attributes pa
      WHERE pa.id = product_attribute_values.attribute_id
        AND pa.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "product_attr_values_modify_policy" ON public.product_attribute_values;
CREATE POLICY "product_attr_values_modify_policy" ON public.product_attribute_values
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_attributes pa
      WHERE pa.id = product_attribute_values.attribute_id
        AND pa.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.product_attributes pa
      WHERE pa.id = product_attribute_values.attribute_id
        AND pa.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  );

DROP POLICY IF EXISTS "pvav_service_role_all" ON public.product_variant_attribute_values;
CREATE POLICY "pvav_service_role_all" ON public.product_variant_attribute_values
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "pvav_select_policy" ON public.product_variant_attribute_values;
CREATE POLICY "pvav_select_policy" ON public.product_variant_attribute_values
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_variants pv
      WHERE pv.id = product_variant_attribute_values.variant_id
        AND pv.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "pvav_modify_policy" ON public.product_variant_attribute_values;
CREATE POLICY "pvav_modify_policy" ON public.product_variant_attribute_values
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_variants pv
      WHERE pv.id = product_variant_attribute_values.variant_id
        AND pv.company_id = public.current_company_id()
        AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.product_variants pv
      WHERE pv.id = product_variant_attribute_values.variant_id
        AND pv.company_id = public.current_company_id()
        AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
    )
  );

-- -----------------------------------------------------------------------------
-- 6. PRODUCT SKU HISTORY RLS (Append-Only)
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_sku_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_sku_history_service_role_all" ON public.product_sku_history;
CREATE POLICY "product_sku_history_service_role_all" ON public.product_sku_history
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_sku_history_select_policy" ON public.product_sku_history;
CREATE POLICY "product_sku_history_select_policy" ON public.product_sku_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_sku_history_insert_policy" ON public.product_sku_history;
CREATE POLICY "product_sku_history_insert_policy" ON public.product_sku_history
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.sku.change') OR public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
  );

-- -----------------------------------------------------------------------------
-- 7. PRODUCT BARCODES RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_barcodes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_barcodes_service_role_all" ON public.product_barcodes;
CREATE POLICY "product_barcodes_service_role_all" ON public.product_barcodes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_barcodes_select_policy" ON public.product_barcodes;
CREATE POLICY "product_barcodes_select_policy" ON public.product_barcodes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_barcodes_modify_policy" ON public.product_barcodes;
CREATE POLICY "product_barcodes_modify_policy" ON public.product_barcodes
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
  );

-- -----------------------------------------------------------------------------
-- 8. PRODUCT UNIT CONVERSIONS RLS
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_unit_conversions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_unit_conversions_service_role_all" ON public.product_unit_conversions;
CREATE POLICY "product_unit_conversions_service_role_all" ON public.product_unit_conversions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_unit_conversions_select_policy" ON public.product_unit_conversions;
CREATE POLICY "product_unit_conversions_select_policy" ON public.product_unit_conversions
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_unit_conversions_modify_policy" ON public.product_unit_conversions;
CREATE POLICY "product_unit_conversions_modify_policy" ON public.product_unit_conversions
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.update')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.update')
  );

-- -----------------------------------------------------------------------------
-- 9. PRODUCT APPROVAL HISTORY RLS (Append-Only)
-- -----------------------------------------------------------------------------
ALTER TABLE public.product_approval_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_approval_history_service_role_all" ON public.product_approval_history;
CREATE POLICY "product_approval_history_service_role_all" ON public.product_approval_history
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_approval_history_select_policy" ON public.product_approval_history;
CREATE POLICY "product_approval_history_select_policy" ON public.product_approval_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS "product_approval_history_insert_policy" ON public.product_approval_history;
CREATE POLICY "product_approval_history_insert_policy" ON public.product_approval_history
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('products.approval.approve') OR public.has_permission('products.product.update') OR public.has_permission('products.product.create'))
  );

