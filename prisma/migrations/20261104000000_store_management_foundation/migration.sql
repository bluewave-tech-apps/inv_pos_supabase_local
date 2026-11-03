-- =============================================================================
-- Migration: 20261104000000_store_management_foundation
-- Description: Store Management & Warehouse Assignment Foundation Layer
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- 1. ENUMS
DO $$ BEGIN
    CREATE TYPE "StoreType" AS ENUM ('RETAIL', 'ONLINE', 'WHOLESALE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "AssignmentApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. EVOLVE WAREHOUSES TABLE
ALTER TABLE public.warehouses
    ADD COLUMN IF NOT EXISTS is_central BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_warehouses_is_central ON public.warehouses(is_central);

-- 3. EVOLVE STORES TABLE
-- Drop old unique constraint on code if exists and make it nullable
ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_code_key;
ALTER TABLE public.stores ALTER COLUMN code DROP NOT NULL;

-- Evolve columns on public.stores
ALTER TABLE public.stores
    ADD COLUMN IF NOT EXISTS branch_id BIGINT REFERENCES public.branches(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS store_code VARCHAR(40),
    ADD COLUMN IF NOT EXISTS store_type "StoreType" NOT NULL DEFAULT 'RETAIL',
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS address_id BIGINT REFERENCES public.addresses(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS email VARCHAR(150),
    ADD COLUMN IF NOT EXISTS currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS allow_pos_sales BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS allow_online_orders BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS allow_returns BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6);

-- Populate store_code from code if store_code is null and code column exists
DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'code'
    ) THEN
        UPDATE public.stores SET store_code = code WHERE store_code IS NULL;
    END IF;
END $$;

-- Drop old code column constraint and make branch_id + store_code unique
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_stores_branch_code'
    ) THEN
        ALTER TABLE public.stores ADD CONSTRAINT uq_stores_branch_code UNIQUE (branch_id, store_code);
    END IF;
END $$;

-- Indexes on stores
CREATE INDEX IF NOT EXISTS idx_stores_branch_id ON public.stores(branch_id);
CREATE INDEX IF NOT EXISTS idx_stores_store_type ON public.stores(store_type);
CREATE INDEX IF NOT EXISTS idx_stores_is_active ON public.stores(is_active);
CREATE INDEX IF NOT EXISTS idx_stores_deleted_at ON public.stores(deleted_at) WHERE deleted_at IS NULL;

-- 4. WAREHOUSE SERVICE BRANCHES TABLE
CREATE TABLE IF NOT EXISTS public.warehouse_service_branches (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
    approval_status "AssignmentApprovalStatus" NOT NULL DEFAULT 'PENDING',
    approved_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ(6),
    rejection_reason TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    updated_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_warehouse_service_branch UNIQUE (warehouse_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_wsb_warehouse_id ON public.warehouse_service_branches(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_wsb_branch_id ON public.warehouse_service_branches(branch_id);
CREATE INDEX IF NOT EXISTS idx_wsb_approval_status ON public.warehouse_service_branches(approval_status);

-- 5. STORE WAREHOUSES JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.store_warehouses (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    can_sell BOOLEAN NOT NULL DEFAULT true,
    can_fulfill BOOLEAN NOT NULL DEFAULT true,
    can_replenish BOOLEAN NOT NULL DEFAULT true,
    can_receive_returns BOOLEAN NOT NULL DEFAULT true,
    is_default_sales_source BOOLEAN NOT NULL DEFAULT false,
    is_default_fulfillment_source BOOLEAN NOT NULL DEFAULT false,
    is_default_replenishment_source BOOLEAN NOT NULL DEFAULT false,
    priority SMALLINT NOT NULL DEFAULT 1,
    approval_status "AssignmentApprovalStatus" NOT NULL DEFAULT 'PENDING',
    approved_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ(6),
    rejection_reason TEXT,
    effective_from TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    effective_to TIMESTAMPTZ(6),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    updated_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_store_warehouse UNIQUE (store_id, warehouse_id),
    CONSTRAINT chk_store_warehouses_priority CHECK (priority > 0),
    CONSTRAINT chk_store_warehouses_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
    CONSTRAINT chk_default_sales_capability CHECK (
        is_default_sales_source = false OR (can_sell = true AND approval_status = 'APPROVED')
    ),
    CONSTRAINT chk_default_fulfillment_capability CHECK (
        is_default_fulfillment_source = false OR (can_fulfill = true AND approval_status = 'APPROVED')
    ),
    CONSTRAINT chk_default_replenishment_capability CHECK (
        is_default_replenishment_source = false OR (can_replenish = true AND approval_status = 'APPROVED')
    )
);

-- Partial unique indexes ensuring single active default per operational function per store
CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_sales_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_sales_source = true AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_fulfillment_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_fulfillment_source = true AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_replenishment_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_replenishment_source = true AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_sw_store_id ON public.store_warehouses(store_id);
CREATE INDEX IF NOT EXISTS idx_sw_warehouse_id ON public.store_warehouses(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sw_priority ON public.store_warehouses(store_id, priority);
CREATE INDEX IF NOT EXISTS idx_sw_approval_status ON public.store_warehouses(approval_status);
CREATE INDEX IF NOT EXISTS idx_sw_effective_dates ON public.store_warehouses(effective_from, effective_to);
