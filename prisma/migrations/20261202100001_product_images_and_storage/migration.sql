-- =============================================================================
-- Migration: 20261202100001_product_images_and_storage
-- Description: Product Images table, RLS policies, and public Supabase Storage
--              bucket ('product-images') with 1 MB size cap and JPEG/PNG/WebP.
-- =============================================================================

-- 1. Create product_images table
CREATE TABLE IF NOT EXISTS public.product_images (
  id                      BIGSERIAL PRIMARY KEY,
  company_id              BIGINT NOT NULL,
  product_id              BIGINT NOT NULL,
  storage_bucket          VARCHAR(80) NOT NULL DEFAULT 'product-images',
  file_key                VARCHAR(400) NOT NULL,
  public_url              VARCHAR(500) NOT NULL,
  file_name               VARCHAR(255) NOT NULL,
  mime_type               VARCHAR(60) NOT NULL,
  file_size_bytes         INTEGER NOT NULL,
  sort_order              SMALLINT NOT NULL DEFAULT 0,
  is_primary              BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by_employee_id BIGINT NULL,
  created_at              TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT product_images_file_size_check
    CHECK (file_size_bytes > 0 AND file_size_bytes <= 1048576),
  CONSTRAINT product_images_company_id_fkey
    FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT product_images_product_id_fkey
    FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT product_images_uploaded_by_employee_id_fkey
    FOREIGN KEY (uploaded_by_employee_id) REFERENCES public.employees(id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS product_images_file_key_key
  ON public.product_images(file_key);

CREATE INDEX IF NOT EXISTS product_images_company_id_product_id_sort_order_idx
  ON public.product_images(company_id, product_id, sort_order);

CREATE INDEX IF NOT EXISTS product_images_product_id_is_primary_idx
  ON public.product_images(product_id, is_primary);

-- 2. Enable Row-Level Security on product_images
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_images_service_role_all ON public.product_images;
CREATE POLICY product_images_service_role_all ON public.product_images
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS product_images_select_policy ON public.product_images;
CREATE POLICY product_images_select_policy ON public.product_images
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('products.product.view')
  );

DROP POLICY IF EXISTS product_images_modify_policy ON public.product_images;
CREATE POLICY product_images_modify_policy ON public.product_images
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.product.create')
      OR public.has_permission('products.product.update')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.product.create')
      OR public.has_permission('products.product.update')
    )
  );

-- 3. Public Supabase Storage bucket 'product-images' (1 MB max, JPEG/PNG/WebP)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  TRUE,
  1048576,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = TRUE,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access for objects in 'product-images'
DROP POLICY IF EXISTS product_images_storage_public_read ON storage.objects;
CREATE POLICY product_images_storage_public_read ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'product-images');
