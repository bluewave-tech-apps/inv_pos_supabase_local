-- =============================================================================
-- Migration: 20261112000001_price_list_engine_foundation
-- Description: Core Price Lists & Centralized Pricing Engine Module tables,
--              constraints, foreign keys, and indexes (Feature 012)
-- =============================================================================

-- 1. Create Table: price_lists
CREATE TABLE IF NOT EXISTS "price_lists" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "company_id" BIGINT NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "type" VARCHAR(30) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "allow_manual_override" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_by_employee_id" BIGINT,
  "updated_by_employee_id" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "archived_at" TIMESTAMPTZ(6),

  CONSTRAINT "uq_price_lists_company_code" UNIQUE ("company_id", "code"),
  CONSTRAINT "fk_price_lists_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_lists_created_by" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_price_lists_updated_by" FOREIGN KEY ("updated_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL,
  CONSTRAINT "chk_price_lists_type" CHECK ("type" IN ('RETAIL', 'WHOLESALE', 'CUSTOMER', 'CHANNEL', 'PROMOTION', 'BRANCH', 'STORE')),
  CONSTRAINT "chk_price_lists_status" CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'))
);

CREATE INDEX IF NOT EXISTS "idx_price_lists_company_status" ON "price_lists"("company_id", "status");
CREATE INDEX IF NOT EXISTS "idx_price_lists_type" ON "price_lists"("company_id", "type");

-- 2. Create Table: price_list_versions
CREATE TABLE IF NOT EXISTS "price_list_versions" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "price_list_id" BIGINT NOT NULL,
  "version_number" INTEGER NOT NULL,
  "currency_id" SMALLINT NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "tax_inclusive" BOOLEAN NOT NULL DEFAULT FALSE,
  "notes" TEXT,
  "created_by_employee_id" BIGINT,
  "submitted_by_employee_id" BIGINT,
  "submitted_at" TIMESTAMPTZ(6),
  "approved_by_employee_id" BIGINT,
  "approved_at" TIMESTAMPTZ(6),
  "published_by_employee_id" BIGINT,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "uq_price_list_versions_number" UNIQUE ("price_list_id", "version_number"),
  CONSTRAINT "chk_price_list_version_number" CHECK ("version_number" > 0),
  CONSTRAINT "chk_price_list_version_status" CHECK ("status" IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'RETIRED')),
  CONSTRAINT "fk_price_list_versions_list" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_versions_currency" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_versions_created_by" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_price_list_versions_submitted_by" FOREIGN KEY ("submitted_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_price_list_versions_approved_by" FOREIGN KEY ("approved_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_price_list_versions_published_by" FOREIGN KEY ("published_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_price_list_versions_resolution" ON "price_list_versions"("price_list_id", "status", "effective_from" DESC);

-- 3. Create Table: price_list_items
CREATE TABLE IF NOT EXISTS "price_list_items" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "price_list_version_id" BIGINT NOT NULL,
  "product_id" BIGINT NOT NULL,
  "product_variant_id" BIGINT,
  "unit_of_measure_id" BIGINT NOT NULL,
  "unit_price" DECIMAL(18, 4) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "uq_price_list_items_exact" UNIQUE NULLS NOT DISTINCT ("price_list_version_id", "product_id", "product_variant_id", "unit_of_measure_id"),
  CONSTRAINT "chk_price_list_items_price" CHECK ("unit_price" >= 0.0000),
  CONSTRAINT "fk_price_list_items_version" FOREIGN KEY ("price_list_version_id") REFERENCES "price_list_versions"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_items_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_items_variant" FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_items_uom" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "idx_price_list_items_variant" ON "price_list_items"("price_list_version_id", "product_id", "product_variant_id", "unit_of_measure_id");
CREATE INDEX IF NOT EXISTS "idx_price_list_items_product" ON "price_list_items"("price_list_version_id", "product_id", "unit_of_measure_id");

-- 4. Create Table: price_list_quantity_tiers
CREATE TABLE IF NOT EXISTS "price_list_quantity_tiers" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "price_list_item_id" BIGINT NOT NULL,
  "tier_sequence" INTEGER NOT NULL DEFAULT 1,
  "min_quantity" DECIMAL(18, 4) NOT NULL,
  "max_quantity" DECIMAL(18, 4),
  "unit_price" DECIMAL(18, 4) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "uq_price_list_quantity_tiers_item_min" UNIQUE ("price_list_item_id", "min_quantity"),
  CONSTRAINT "chk_price_list_quantity_tiers_min" CHECK ("min_quantity" > 0.0000),
  CONSTRAINT "chk_price_list_quantity_tiers_max" CHECK ("max_quantity" IS NULL OR "max_quantity" > "min_quantity"),
  CONSTRAINT "chk_price_list_quantity_tiers_price" CHECK ("unit_price" >= 0.0000),
  CONSTRAINT "fk_price_list_quantity_tiers_item" FOREIGN KEY ("price_list_item_id") REFERENCES "price_list_items"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_price_list_quantity_tiers_lookup" ON "price_list_quantity_tiers"("price_list_item_id", "min_quantity", "max_quantity");

-- 5. Create Table: price_list_assignments
CREATE TABLE IF NOT EXISTS "price_list_assignments" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "company_id" BIGINT NOT NULL,
  "price_list_id" BIGINT NOT NULL,
  "scope_type" VARCHAR(30) NOT NULL,
  "target_id" VARCHAR(100),
  "specificity_rank" INTEGER NOT NULL,
  "priority" INTEGER NOT NULL DEFAULT 1,
  "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "valid_to" TIMESTAMPTZ(6),
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_by_employee_id" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "chk_assignments_scope_type" CHECK ("scope_type" IN ('CUSTOMER', 'CUSTOMER_GROUP', 'POS_TERMINAL', 'STORE', 'BRANCH', 'SALES_CHANNEL', 'COMPANY')),
  CONSTRAINT "chk_assignments_company_target" CHECK (("scope_type" = 'COMPANY' AND "target_id" IS NULL) OR ("scope_type" <> 'COMPANY' AND "target_id" IS NOT NULL)),
  CONSTRAINT "chk_assignments_valid_range" CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from"),
  CONSTRAINT "fk_price_list_assignments_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_assignments_list" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_price_list_assignments_created_by" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_price_list_assignments_resolution" ON "price_list_assignments"("company_id", "is_active", "scope_type", "specificity_rank" DESC, "priority" DESC);
CREATE INDEX IF NOT EXISTS "idx_price_list_assignments_target" ON "price_list_assignments"("company_id", "scope_type", "target_id", "is_active");

-- 6. Create Table: price_list_version_history
CREATE TABLE IF NOT EXISTS "price_list_version_history" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "price_list_id" BIGINT NOT NULL,
  "price_list_version_id" BIGINT,
  "action" VARCHAR(50) NOT NULL,
  "actor_employee_id" BIGINT,
  "notes" TEXT,
  "diff_payload" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "fk_price_list_version_history_list" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE CASCADE,
  CONSTRAINT "fk_price_list_version_history_version" FOREIGN KEY ("price_list_version_id") REFERENCES "price_list_versions"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_price_list_version_history_actor" FOREIGN KEY ("actor_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_price_list_version_history_list" ON "price_list_version_history"("price_list_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_price_list_version_history_version" ON "price_list_version_history"("price_list_version_id", "created_at");

-- 7. Create Table: pricing_settings
CREATE TABLE IF NOT EXISTS "pricing_settings" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "company_id" BIGINT NOT NULL,
  "variant_fallback_to_product" BOOLEAN NOT NULL DEFAULT TRUE,
  "missing_price_behavior" VARCHAR(30) NOT NULL DEFAULT 'BLOCK_SALE',
  "customer_group_pricing_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "quantity_tiers_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "require_customer_change_confirmation" BOOLEAN NOT NULL DEFAULT TRUE,
  "allow_price_override" BOOLEAN NOT NULL DEFAULT FALSE,
  "require_price_override_reason" BOOLEAN NOT NULL DEFAULT TRUE,
  "allow_zero_price" BOOLEAN NOT NULL DEFAULT FALSE,
  "offline_pricing_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "offline_pricing_ttl_hours" INTEGER NOT NULL DEFAULT 24,
  "default_price_list_id" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "uq_pricing_settings_company" UNIQUE ("company_id"),
  CONSTRAINT "fk_pricing_settings_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT,
  CONSTRAINT "fk_pricing_settings_default_list" FOREIGN KEY ("default_price_list_id") REFERENCES "price_lists"("id") ON DELETE SET NULL,
  CONSTRAINT "chk_pricing_settings_missing_behavior" CHECK ("missing_price_behavior" IN ('BLOCK_SALE', 'FALLBACK_TO_DEFAULT', 'ALLOW_MANUAL_PRICE'))
);

-- 8. Alter sales_order_lines with Pricing Snapshots
DO $$ BEGIN
  ALTER TABLE "sales_order_lines"
    ADD COLUMN IF NOT EXISTS "price_list_id" BIGINT REFERENCES "price_lists"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "price_list_version_id" BIGINT REFERENCES "price_list_versions"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "price_list_item_id" BIGINT REFERENCES "price_list_items"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "quantity_tier_id" BIGINT REFERENCES "price_list_quantity_tiers"("id") ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS "original_unit_price" DECIMAL(18, 4),
    ADD COLUMN IF NOT EXISTS "pricing_resolved_at" TIMESTAMPTZ(6),
    ADD COLUMN IF NOT EXISTS "pricing_snapshot" JSONB;
EXCEPTION WHEN others THEN null; END $$;

-- 9. Alter sales_invoice_lines with Pricing Snapshots
DO $$ BEGIN
  ALTER TABLE "sales_invoice_lines"
    ADD COLUMN IF NOT EXISTS "price_list_id" BIGINT REFERENCES "price_lists"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "price_list_version_id" BIGINT REFERENCES "price_list_versions"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "price_list_item_id" BIGINT REFERENCES "price_list_items"("id") ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS "quantity_tier_id" BIGINT REFERENCES "price_list_quantity_tiers"("id") ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS "original_unit_price" DECIMAL(18, 4),
    ADD COLUMN IF NOT EXISTS "pricing_resolved_at" TIMESTAMPTZ(6),
    ADD COLUMN IF NOT EXISTS "pricing_snapshot" JSONB;
EXCEPTION WHEN others THEN null; END $$;
