-- =============================================================================
-- Feature 015: Sales Channels Management Module - Migration 2 (T010)
-- Product & variant listings, branch/warehouse fulfillment locations,
-- strict non-negative inventory policies, and soft allocations.
-- =============================================================================

-- 1. sales_channel_listings
CREATE TABLE IF NOT EXISTS public.sales_channel_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  external_product_id VARCHAR(150),
  external_sku VARCHAR(150),
  display_name VARCHAR(255),
  description_override TEXT,
  listing_status "SalesChannelListingStatus" NOT NULL DEFAULT 'DRAFT',
  published_at TIMESTAMPTZ(6),
  unpublished_at TIMESTAMPTZ(6),
  created_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sc_listings_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_channel_listings_product_level
  ON public.sales_channel_listings (sales_channel_id, product_id)
  WHERE product_variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_channel_listings_variant_level
  ON public.sales_channel_listings (sales_channel_id, product_variant_id)
  WHERE product_variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_channel_listings_lookup
  ON public.sales_channel_listings (company_id, sales_channel_id, listing_status);

CREATE INDEX IF NOT EXISTS idx_channel_listings_product
  ON public.sales_channel_listings (product_id);

CREATE INDEX IF NOT EXISTS idx_channel_listings_variant
  ON public.sales_channel_listings (product_variant_id);

CREATE OR REPLACE FUNCTION public.sc_validate_listing_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_prod_company BIGINT;
  v_prod_status "ProductStatus";
  v_prod_deleted TIMESTAMPTZ(6);
  v_var_company BIGINT;
  v_var_product BIGINT;
  v_var_active BOOLEAN;
  v_var_deleted TIMESTAMPTZ(6);
BEGIN
  SELECT p.company_id, p.status, p.deleted_at
  INTO v_prod_company, v_prod_status, v_prod_deleted
  FROM public.products p
  WHERE p.id = NEW.product_id;

  IF v_prod_company IS NULL THEN
    RAISE EXCEPTION 'PRODUCT_NOT_FOUND: Product % does not exist', NEW.product_id;
  END IF;

  IF v_prod_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Product % belongs to another company', NEW.product_id;
  END IF;

  IF NEW.product_variant_id IS NOT NULL THEN
    SELECT pv.company_id, pv.product_id, pv.is_active, pv.deleted_at
    INTO v_var_company, v_var_product, v_var_active, v_var_deleted
    FROM public.product_variants pv
    WHERE pv.id = NEW.product_variant_id;

    IF v_var_company IS NULL THEN
      RAISE EXCEPTION 'VARIANT_NOT_FOUND: Product variant % does not exist', NEW.product_variant_id;
    END IF;

    IF v_var_company <> NEW.company_id THEN
      RAISE EXCEPTION 'TENANT_MISMATCH: Product variant % belongs to another company', NEW.product_variant_id;
    END IF;

    IF v_var_product <> NEW.product_id THEN
      RAISE EXCEPTION 'VARIANT_PRODUCT_MISMATCH: Variant % does not belong to product %', NEW.product_variant_id, NEW.product_id;
    END IF;
  END IF;

  IF NEW.listing_status = 'PUBLISHED' THEN
    IF v_prod_status <> 'ACTIVE' OR v_prod_deleted IS NOT NULL THEN
      RAISE EXCEPTION 'PRODUCT_NOT_ACTIVE: Only ACTIVE catalog products may be published to a sales channel';
    END IF;

    IF NEW.product_variant_id IS NOT NULL AND (NOT COALESCE(v_var_active, FALSE) OR v_var_deleted IS NOT NULL) THEN
      RAISE EXCEPTION 'VARIANT_NOT_ACTIVE: Only active variants may be published to a sales channel';
    END IF;

    IF NEW.published_at IS NULL THEN
      NEW.published_at := CURRENT_TIMESTAMP;
    END IF;
  ELSIF NEW.listing_status IN ('UNPUBLISHED', 'SUSPENDED') AND TG_OP = 'UPDATE' AND OLD.listing_status = 'PUBLISHED' THEN
    IF NEW.unpublished_at IS NULL THEN
      NEW.unpublished_at := CURRENT_TIMESTAMP;
    END IF;
  END IF;

  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_sales_channel_listing ON public.sales_channel_listings;
CREATE TRIGGER trg_validate_sales_channel_listing
  BEFORE INSERT OR UPDATE ON public.sales_channel_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_validate_listing_integrity();

-- 2. sales_channel_fulfillment_locations
CREATE TABLE IF NOT EXISTS public.sales_channel_fulfillment_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  priority SMALLINT NOT NULL DEFAULT 100 CHECK (priority >= 1),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_fulfillment_channel_branch_wh UNIQUE (sales_channel_id, branch_id, warehouse_id),
  CONSTRAINT fk_sc_fulfillment_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_channel_default_fulfillment
  ON public.sales_channel_fulfillment_locations (sales_channel_id)
  WHERE is_default = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_sc_fulfillment_lookup
  ON public.sales_channel_fulfillment_locations (company_id, sales_channel_id, is_active, priority);

CREATE OR REPLACE FUNCTION public.sc_validate_fulfillment_location()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_branch_company BIGINT;
  v_branch_active BOOLEAN;
  v_wh_branch BIGINT;
  v_wh_company BIGINT;
  v_wh_is_central BOOLEAN;
  v_wh_status_code VARCHAR(30);
  v_has_approved_service BOOLEAN;
BEGIN
  SELECT b.company_id, b.is_active
  INTO v_branch_company, v_branch_active
  FROM public.branches b
  WHERE b.id = NEW.branch_id;

  IF v_branch_company IS NULL OR v_branch_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Branch % does not belong to company %', NEW.branch_id, NEW.company_id;
  END IF;

  IF NOT COALESCE(v_branch_active, FALSE) THEN
    RAISE EXCEPTION 'BRANCH_INACTIVE: Branch % is inactive', NEW.branch_id;
  END IF;

  SELECT w.branch_id, wb.company_id, w.is_central, ws.code
  INTO v_wh_branch, v_wh_company, v_wh_is_central, v_wh_status_code
  FROM public.warehouses w
  JOIN public.branches wb ON wb.id = w.branch_id
  JOIN public.warehouse_statuses ws ON ws.id = w.warehouse_status_id
  WHERE w.id = NEW.warehouse_id;

  IF v_wh_company IS NULL OR v_wh_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Warehouse % does not belong to company %', NEW.warehouse_id, NEW.company_id;
  END IF;

  IF v_wh_status_code <> 'ACTIVE' THEN
    RAISE EXCEPTION 'WAREHOUSE_NOT_ACTIVE: Warehouse % status is %', NEW.warehouse_id, v_wh_status_code;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.warehouse_service_branches wsb
    WHERE wsb.warehouse_id = NEW.warehouse_id
      AND wsb.branch_id = NEW.branch_id
      AND wsb.approval_status = 'APPROVED'
      AND wsb.is_active = TRUE
  ) INTO v_has_approved_service;

  IF NOT (v_wh_is_central OR v_wh_branch = NEW.branch_id OR v_has_approved_service) THEN
    RAISE EXCEPTION 'WAREHOUSE_NOT_AUTHORIZED_FOR_BRANCH: Warehouse % does not serve branch %', NEW.warehouse_id, NEW.branch_id;
  END IF;

  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_sc_fulfillment_location ON public.sales_channel_fulfillment_locations;
CREATE TRIGGER trg_validate_sc_fulfillment_location
  BEFORE INSERT OR UPDATE ON public.sales_channel_fulfillment_locations
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_validate_fulfillment_location();

-- 3. sales_channel_inventory_policies (strict non-negative stock enforced)
CREATE TABLE IF NOT EXISTS public.sales_channel_inventory_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  inventory_policy "SalesChannelInventoryPolicyType" NOT NULL DEFAULT 'SHARED',
  safety_stock DECIMAL(18, 4) NOT NULL DEFAULT 0 CHECK (safety_stock >= 0),
  buffer_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0 CHECK (buffer_quantity >= 0),
  max_sellable_quantity DECIMAL(18, 4) CHECK (max_sellable_quantity IS NULL OR max_sellable_quantity >= 0),
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE CHECK (allow_negative_stock = FALSE),
  updated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_inventory_policy_channel UNIQUE (sales_channel_id),
  CONSTRAINT uq_sc_inventory_policy_channel_company UNIQUE (sales_channel_id, company_id),
  CONSTRAINT fk_sc_inventory_policy_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sc_inventory_policies_company
  ON public.sales_channel_inventory_policies (company_id);

DROP TRIGGER IF EXISTS trg_sc_inventory_policies_updated_at ON public.sales_channel_inventory_policies;
CREATE TRIGGER trg_sc_inventory_policies_updated_at
  BEFORE UPDATE ON public.sales_channel_inventory_policies
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

-- 4. sales_channel_inventory_allocations
CREATE TABLE IF NOT EXISTS public.sales_channel_inventory_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  product_variant_id BIGINT NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  allocated_quantity DECIMAL(18, 4) NOT NULL CHECK (allocated_quantity >= 0),
  priority SMALLINT NOT NULL DEFAULT 100 CHECK (priority >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_inv_alloc_channel_wh_variant UNIQUE (sales_channel_id, warehouse_id, product_variant_id),
  CONSTRAINT fk_sc_inv_alloc_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sc_inv_alloc_company_channel_wh
  ON public.sales_channel_inventory_allocations (company_id, sales_channel_id, warehouse_id);

CREATE OR REPLACE FUNCTION public.sc_validate_inventory_allocation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_wh_company BIGINT;
  v_var_company BIGINT;
BEGIN
  SELECT wb.company_id INTO v_wh_company
  FROM public.warehouses w
  JOIN public.branches wb ON wb.id = w.branch_id
  WHERE w.id = NEW.warehouse_id;

  IF v_wh_company IS NULL OR v_wh_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Warehouse % does not belong to company %', NEW.warehouse_id, NEW.company_id;
  END IF;

  SELECT pv.company_id INTO v_var_company
  FROM public.product_variants pv
  WHERE pv.id = NEW.product_variant_id;

  IF v_var_company IS NULL OR v_var_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Product variant % does not belong to company %', NEW.product_variant_id, NEW.company_id;
  END IF;

  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_sc_inventory_allocation ON public.sales_channel_inventory_allocations;
CREATE TRIGGER trg_validate_sc_inventory_allocation
  BEFORE INSERT OR UPDATE ON public.sales_channel_inventory_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_validate_inventory_allocation();

