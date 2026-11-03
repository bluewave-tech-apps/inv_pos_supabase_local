-- =============================================================================
-- Migration: 20261103000001_products_module_foundation
-- Description: Enterprise Products Module Foundation Layer
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- Drop legacy foreign keys referencing old products table
ALTER TABLE IF EXISTS stock_movements DROP CONSTRAINT IF EXISTS stock_movements_product_id_fkey;
ALTER TABLE IF EXISTS order_items DROP CONSTRAINT IF EXISTS order_items_product_id_fkey;
DROP TABLE IF EXISTS products CASCADE;

-- -----------------------------------------------------------------------------
-- 1. ENUMS
-- -----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE "ProductType" AS ENUM ('STOCKABLE', 'CONSUMABLE', 'SERVICE', 'DIGITAL', 'BUNDLE', 'KIT');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "ProductStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'INACTIVE', 'ARCHIVED', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "BarcodeType" AS ENUM ('EAN13', 'UPC_A', 'CODE128', 'QR_CODE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "AttributeDisplayType" AS ENUM ('SELECT', 'COLOR_SWATCH', 'RADIO', 'BUTTON_GROUP');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "ApprovalActionType" AS ENUM ('SUBMIT', 'APPROVE', 'REJECT', 'ACTIVATE', 'DEACTIVATE', 'ARCHIVE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- -----------------------------------------------------------------------------
-- 2. PRODUCT CATEGORIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    parent_category_id BIGINT REFERENCES product_categories(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(150) NOT NULL,
    name_ar VARCHAR(150),
    description TEXT,
    image_url VARCHAR(500),
    sort_order SMALLINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ(6),
    CONSTRAINT uq_product_categories_company_code UNIQUE (company_id, code),
    CONSTRAINT chk_categories_no_self_parent CHECK (id <> parent_category_id)
);

CREATE INDEX IF NOT EXISTS idx_product_categories_parent ON product_categories(company_id, parent_category_id);
CREATE INDEX IF NOT EXISTS idx_product_categories_lookup ON product_categories(company_id, is_active, sort_order);

-- -----------------------------------------------------------------------------
-- 3. BRANDS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS brands (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(150) NOT NULL,
    name_ar VARCHAR(150),
    description TEXT,
    logo_url VARCHAR(500),
    website VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ(6),
    CONSTRAINT uq_brands_company_code UNIQUE (company_id, code)
);

CREATE INDEX IF NOT EXISTS idx_brands_company_active ON brands(company_id, is_active);

-- -----------------------------------------------------------------------------
-- 4. PRODUCTS (Master Catalog Entity)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_code VARCHAR(40) NOT NULL,
    name VARCHAR(200) NOT NULL,
    name_ar VARCHAR(200),
    description TEXT,
    category_id BIGINT NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
    brand_id BIGINT REFERENCES brands(id) ON DELETE SET NULL,
    product_type "ProductType" NOT NULL DEFAULT 'STOCKABLE',
    status "ProductStatus" NOT NULL DEFAULT 'DRAFT',
    has_variants BOOLEAN NOT NULL DEFAULT false,
    base_uom_id BIGINT NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT,
    default_tax_id BIGINT REFERENCES taxes(id) ON DELETE SET NULL,
    storage_condition_id SMALLINT REFERENCES storage_conditions(id) ON DELETE SET NULL,
    is_fragile BOOLEAN NOT NULL DEFAULT false,
    requires_refrigeration BOOLEAN NOT NULL DEFAULT false,
    min_storage_temp DECIMAL(5, 2),
    max_storage_temp DECIMAL(5, 2),
    track_expiration BOOLEAN NOT NULL DEFAULT false,
    track_batch_lot BOOLEAN NOT NULL DEFAULT false,
    track_serial_number BOOLEAN NOT NULL DEFAULT false,
    primary_sku VARCHAR(50) NOT NULL,
    image_url VARCHAR(500),
    gallery_urls TEXT[] NOT NULL DEFAULT '{}',
    created_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    updated_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ(6),
    CONSTRAINT uq_products_company_code UNIQUE (company_id, product_code),
    CONSTRAINT uq_products_company_primary_sku UNIQUE (company_id, primary_sku),
    CONSTRAINT chk_products_temp_range CHECK (min_storage_temp IS NULL OR max_storage_temp IS NULL OR min_storage_temp <= max_storage_temp)
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(company_id, category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(company_id, brand_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(company_id, status);
CREATE INDEX IF NOT EXISTS idx_products_type ON products(company_id, product_type);
CREATE INDEX IF NOT EXISTS idx_products_base_uom ON products(base_uom_id);

-- -----------------------------------------------------------------------------
-- 5. PRODUCT VARIANTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_variants (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    variant_code VARCHAR(40) NOT NULL,
    variant_name VARCHAR(200) NOT NULL,
    variant_name_ar VARCHAR(200),
    sku VARCHAR(50) NOT NULL,
    tax_id BIGINT REFERENCES taxes(id) ON DELETE SET NULL,
    base_uom_id BIGINT REFERENCES units_of_measure(id) ON DELETE SET NULL,
    image_url VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ(6),
    CONSTRAINT uq_product_variants_company_code UNIQUE (company_id, variant_code),
    CONSTRAINT uq_product_variants_company_sku UNIQUE (company_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_parent ON product_variants(product_id, is_active);

-- -----------------------------------------------------------------------------
-- 6. PRODUCT ATTRIBUTES & VALUES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_attributes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(100) NOT NULL,
    name_ar VARCHAR(100),
    display_type "AttributeDisplayType" NOT NULL DEFAULT 'BUTTON_GROUP',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_attributes_company_code UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS product_attribute_values (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    attribute_id BIGINT NOT NULL REFERENCES product_attributes(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    value VARCHAR(100) NOT NULL,
    value_ar VARCHAR(100),
    color_hex VARCHAR(7),
    sort_order SMALLINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_attr_values_attr_code UNIQUE (attribute_id, code)
);

CREATE INDEX IF NOT EXISTS idx_product_attr_values_attr ON product_attribute_values(attribute_id, sort_order);

-- Junction table for Variant -> Attribute Values
CREATE TABLE IF NOT EXISTS product_variant_attribute_values (
    variant_id BIGINT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    attribute_id BIGINT NOT NULL REFERENCES product_attributes(id) ON DELETE RESTRICT,
    attribute_value_id BIGINT NOT NULL REFERENCES product_attribute_values(id) ON DELETE RESTRICT,
    PRIMARY KEY (variant_id, attribute_id)
);

CREATE INDEX IF NOT EXISTS idx_pvav_lookup ON product_variant_attribute_values(attribute_id, attribute_value_id);

-- -----------------------------------------------------------------------------
-- 7. PRODUCT SKU HISTORY (Immutable Registry)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_sku_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id BIGINT REFERENCES product_variants(id) ON DELETE CASCADE,
    sku VARCHAR(50) NOT NULL,
    normalized_sku VARCHAR(50) NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT true,
    effective_from TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    effective_to TIMESTAMPTZ(6),
    change_reason TEXT,
    changed_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sku_history_normalized ON product_sku_history(company_id, normalized_sku);
CREATE INDEX IF NOT EXISTS idx_sku_history_product ON product_sku_history(product_id, is_current);

-- -----------------------------------------------------------------------------
-- 8. PRODUCT BARCODES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_barcodes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id BIGINT REFERENCES product_variants(id) ON DELETE CASCADE,
    barcode VARCHAR(80) NOT NULL,
    barcode_type "BarcodeType" NOT NULL DEFAULT 'EAN13',
    uom_id BIGINT REFERENCES units_of_measure(id) ON DELETE SET NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_barcodes_company_barcode UNIQUE (company_id, barcode)
);

CREATE INDEX IF NOT EXISTS idx_product_barcodes_item ON product_barcodes(company_id, product_id, variant_id);

-- -----------------------------------------------------------------------------
-- 9. PRODUCT UNIT CONVERSIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_unit_conversions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id BIGINT REFERENCES product_variants(id) ON DELETE CASCADE,
    from_uom_id BIGINT NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT,
    to_uom_id BIGINT NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT,
    conversion_factor DECIMAL(24, 12) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_puc_positive_factor CHECK (conversion_factor > 0),
    CONSTRAINT chk_puc_distinct_uoms CHECK (from_uom_id <> to_uom_id)
);

CREATE INDEX IF NOT EXISTS idx_puc_lookup ON product_unit_conversions(company_id, product_id, variant_id);

-- -----------------------------------------------------------------------------
-- 10. PRODUCT APPROVAL HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_approval_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    action "ApprovalActionType" NOT NULL,
    from_status "ProductStatus" NOT NULL,
    to_status "ProductStatus" NOT NULL,
    performed_by_employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    comments TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_approval_hist_prod ON product_approval_history(product_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. UPDATE LEGACY STOCK MOVEMENTS & ORDER ITEMS
-- -----------------------------------------------------------------------------
ALTER TABLE stock_movements ALTER COLUMN product_id TYPE BIGINT USING (product_id::bigint);
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

ALTER TABLE order_items ALTER COLUMN product_id TYPE BIGINT USING (product_id::bigint);
ALTER TABLE order_items ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;

