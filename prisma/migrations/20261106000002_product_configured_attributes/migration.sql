-- =============================================================================
-- Migration: 20261106000002_product_configured_attributes
-- Description: Product-Configured Attributes, UOM Category Tagging & RLS Policies
-- =============================================================================

-- 1. Add uom_category_id to product_attributes
ALTER TABLE public.product_attributes
ADD COLUMN IF NOT EXISTS uom_category_id SMALLINT REFERENCES public.unit_categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_product_attributes_uom_category
ON public.product_attributes(company_id, uom_category_id);

-- 2. Create product_configured_attributes table
CREATE TABLE IF NOT EXISTS public.product_configured_attributes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    attribute_id BIGINT NOT NULL REFERENCES public.product_attributes(id) ON DELETE CASCADE,
    sort_order SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_configured_attr UNIQUE (product_id, attribute_id)
);

CREATE INDEX IF NOT EXISTS idx_product_configured_attr_product
ON public.product_configured_attributes(product_id);

-- 3. Create product_configured_attribute_values table
CREATE TABLE IF NOT EXISTS public.product_configured_attribute_values (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    configured_attribute_id BIGINT NOT NULL REFERENCES public.product_configured_attributes(id) ON DELETE CASCADE,
    attribute_value_id BIGINT NOT NULL REFERENCES public.product_attribute_values(id) ON DELETE CASCADE,
    CONSTRAINT uq_product_configured_attr_value UNIQUE (configured_attribute_id, attribute_value_id)
);

CREATE INDEX IF NOT EXISTS idx_product_configured_attr_val_conf
ON public.product_configured_attribute_values(configured_attribute_id);

-- 4. Enable RLS and Policies
ALTER TABLE public.product_configured_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_configured_attribute_values ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_configured_attributes_service_role_all" ON public.product_configured_attributes;
CREATE POLICY "product_configured_attributes_service_role_all" ON public.product_configured_attributes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_configured_attributes_select_policy" ON public.product_configured_attributes;
CREATE POLICY "product_configured_attributes_select_policy" ON public.product_configured_attributes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_configured_attributes.product_id
        AND p.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "product_configured_attributes_modify_policy" ON public.product_configured_attributes;
CREATE POLICY "product_configured_attributes_modify_policy" ON public.product_configured_attributes
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_configured_attributes.product_id
        AND p.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_configured_attributes.product_id
        AND p.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  );

DROP POLICY IF EXISTS "product_configured_values_service_role_all" ON public.product_configured_attribute_values;
CREATE POLICY "product_configured_values_service_role_all" ON public.product_configured_attribute_values
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_configured_values_select_policy" ON public.product_configured_attribute_values;
CREATE POLICY "product_configured_values_select_policy" ON public.product_configured_attribute_values
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_configured_attributes pca
      JOIN public.products p ON p.id = pca.product_id
      WHERE pca.id = product_configured_attribute_values.configured_attribute_id
        AND p.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "product_configured_values_modify_policy" ON public.product_configured_attribute_values;
CREATE POLICY "product_configured_values_modify_policy" ON public.product_configured_attribute_values
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_configured_attributes pca
      JOIN public.products p ON p.id = pca.product_id
      WHERE pca.id = product_configured_attribute_values.configured_attribute_id
        AND p.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.product_configured_attributes pca
      JOIN public.products p ON p.id = pca.product_id
      WHERE pca.id = product_configured_attribute_values.configured_attribute_id
        AND p.company_id = public.current_company_id()
        AND (public.has_permission('products.product.create') OR public.has_permission('products.product.update'))
    )
  );

