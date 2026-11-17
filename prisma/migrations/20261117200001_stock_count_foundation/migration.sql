-- =============================================================================
-- Migration: 20261117200001_stock_count_foundation
-- Description: Core schema, enums, tables, foreign keys, constraints and indexes
--   for Stock Count & Stocktaking Management Module (Feature 019).
-- =============================================================================

-- 1. Create Enums
DO $$ BEGIN
  CREATE TYPE public."InventoryCountType" AS ENUM (
    'FULL_PHYSICAL', 'PARTIAL', 'CYCLE', 'SURPRISE', 'LOCATION', 'BATCH', 'SERIAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."StockCountLockMode" AS ENUM (
    'HARD_FREEZE', 'SOFT_LOCK', 'SNAPSHOT_COUNT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."StockCountLockStatus" AS ENUM (
    'ACTIVE', 'RELEASED', 'OVERRIDDEN'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."StockCountSessionStatus" AS ENUM (
    'DRAFT', 'SCHEDULED', 'RELEASED', 'IN_PROGRESS', 'PAUSED',
    'COUNT_COMPLETED', 'UNDER_REVIEW', 'RECOUNT_REQUIRED',
    'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'CLOSED', 'CANCELLED', 'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."StockCountRecountStatus" AS ENUM (
    'NONE', 'REQUESTED', 'IN_PROGRESS', 'COMPLETED', 'RESOLVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."VarianceInvestigationStatus" AS ENUM (
    'NOT_REQUIRED', 'PENDING', 'INVESTIGATING', 'RESOLVED_NORMAL', 'RESOLVED_SHRINKAGE', 'RESOLVED_DATA_ERROR'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."CountAutomationTriggerType" AS ENUM (
    'SCHEDULED_RECURRING', 'ABC_CLASSIFICATION', 'REPEATED_ADJUSTMENT_TRIGGER',
    'HIGH_VALUE_MOVEMENT_TRIGGER', 'SAFETY_STOCK_VIOLATION_TRIGGER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Create Tables

-- 2.1 inventory_count_plans
CREATE TABLE IF NOT EXISTS public.inventory_count_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  plan_number VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  count_type public."InventoryCountType" NOT NULL,
  default_lock_mode public."StockCountLockMode" NOT NULL DEFAULT 'SOFT_LOCK',
  is_blind_count BOOLEAN NOT NULL DEFAULT TRUE,
  variance_threshold_qty DECIMAL(18, 4),
  variance_threshold_pct DECIMAL(5, 2),
  variance_threshold_val DECIMAL(18, 4),
  recount_threshold_pct DECIMAL(5, 2),
  recount_threshold_val DECIMAL(18, 4),
  require_segregation_of_duties BOOLEAN NOT NULL DEFAULT TRUE,
  cron_schedule VARCHAR(100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_plans_lookup ON public.inventory_count_plans (company_id, is_active, count_type);

-- 2.2 inventory_count_plan_scopes
CREATE TABLE IF NOT EXISTS public.inventory_count_plan_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.inventory_count_plans(id) ON DELETE CASCADE,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  zone_id BIGINT REFERENCES public.warehouse_zones(id) ON DELETE SET NULL,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES public.product_categories(id) ON DELETE SET NULL,
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_plan_scopes ON public.inventory_count_plan_scopes (plan_id, warehouse_id);

-- 2.3 inventory_count_sessions
CREATE TABLE IF NOT EXISTS public.inventory_count_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  plan_id UUID REFERENCES public.inventory_count_plans(id) ON DELETE SET NULL,
  session_number VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  count_type public."InventoryCountType" NOT NULL,
  lock_mode public."StockCountLockMode" NOT NULL DEFAULT 'SOFT_LOCK',
  status public."StockCountSessionStatus" NOT NULL DEFAULT 'DRAFT',
  is_blind_count BOOLEAN NOT NULL DEFAULT TRUE,
  scheduled_start_date TIMESTAMPTZ(6),
  scheduled_end_date TIMESTAMPTZ(6),
  started_at TIMESTAMPTZ(6),
  completed_at TIMESTAMPTZ(6),
  approved_at TIMESTAMPTZ(6),
  posted_at TIMESTAMPTZ(6),
  snapshot_captured_at TIMESTAMPTZ(6),
  total_items_counted INTEGER NOT NULL DEFAULT 0,
  discrepant_items_count INTEGER NOT NULL DEFAULT 0,
  total_variance_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  total_variance_value DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  adjustment_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  supervisor_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  posted_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  cancelled_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reopened_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  notes TEXT,
  cancellation_reason TEXT,
  reopen_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_sessions_status ON public.inventory_count_sessions (company_id, warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_count_sessions_timeline ON public.inventory_count_sessions (warehouse_id, started_at DESC);

-- 2.4 inventory_count_session_scopes
CREATE TABLE IF NOT EXISTS public.inventory_count_session_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES public.product_categories(id) ON DELETE SET NULL,
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_session_scopes ON public.inventory_count_session_scopes (count_session_id);

-- 2.5 inventory_count_snapshot_items
CREATE TABLE IF NOT EXISTS public.inventory_count_snapshot_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE RESTRICT,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  stock_status public."StockStatus" NOT NULL DEFAULT 'AVAILABLE',
  snapshot_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  unit_cost DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  valuation_value DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  captured_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_count_snapshot_dimensions ON public.inventory_count_snapshot_items (
  count_session_id,
  inventory_item_id,
  warehouse_id,
  COALESCE(location_id, 0),
  COALESCE(batch_id, 0),
  stock_status
);

CREATE INDEX IF NOT EXISTS idx_count_snapshot_item ON public.inventory_count_snapshot_items (count_session_id, inventory_item_id);

-- 2.6 inventory_count_entries
CREATE TABLE IF NOT EXISTS public.inventory_count_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  snapshot_item_id UUID REFERENCES public.inventory_count_snapshot_items(id) ON DELETE SET NULL,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE RESTRICT,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  round_number SMALLINT NOT NULL DEFAULT 1,
  physical_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  scanned_barcode VARCHAR(100),
  serial_numbers_scanned TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  device_info VARCHAR(150),
  notes TEXT,
  counter_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_entries_item_round ON public.inventory_count_entries (count_session_id, inventory_item_id, round_number);
CREATE INDEX IF NOT EXISTS idx_count_entries_counter ON public.inventory_count_entries (count_session_id, counter_employee_id);

-- 2.7 inventory_count_assignments
CREATE TABLE IF NOT EXISTS public.inventory_count_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  assignee_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  assigned_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  zone_id BIGINT REFERENCES public.warehouse_zones(id) ON DELETE SET NULL,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES public.product_categories(id) ON DELETE SET NULL,
  round_number SMALLINT NOT NULL DEFAULT 1,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_assignments ON public.inventory_count_assignments (count_session_id, assignee_employee_id);

-- 2.8 inventory_count_variances
CREATE TABLE IF NOT EXISTS public.inventory_count_variances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  snapshot_item_id UUID NOT NULL UNIQUE REFERENCES public.inventory_count_snapshot_items(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE RESTRICT,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
  stock_status public."StockStatus" NOT NULL DEFAULT 'AVAILABLE',
  snapshot_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  subsequent_movements DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  expected_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  final_counted_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  variance_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  variance_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  unit_cost DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  variance_value DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  requires_recount BOOLEAN NOT NULL DEFAULT FALSE,
  recount_status public."StockCountRecountStatus" NOT NULL DEFAULT 'NONE',
  investigation_status public."VarianceInvestigationStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  investigation_notes TEXT,
  investigator_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  resolution_reason VARCHAR(200),
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_variances_qty ON public.inventory_count_variances (count_session_id, variance_quantity);
CREATE INDEX IF NOT EXISTS idx_count_variances_recount ON public.inventory_count_variances (count_session_id, requires_recount);

-- 2.9 inventory_count_recounts
CREATE TABLE IF NOT EXISTS public.inventory_count_recounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  variance_id UUID NOT NULL REFERENCES public.inventory_count_variances(id) ON DELETE CASCADE,
  round_number SMALLINT NOT NULL DEFAULT 2,
  assignee_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  requested_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  recount_reason TEXT NOT NULL,
  is_blind_recount BOOLEAN NOT NULL DEFAULT TRUE,
  status public."StockCountRecountStatus" NOT NULL DEFAULT 'REQUESTED',
  resolved_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_recounts ON public.inventory_count_recounts (count_session_id, variance_id);

-- 2.10 inventory_count_operational_locks
CREATE TABLE IF NOT EXISTS public.inventory_count_operational_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  count_session_id UUID NOT NULL REFERENCES public.inventory_count_sessions(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  inventory_item_id BIGINT REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  lock_mode public."StockCountLockMode" NOT NULL DEFAULT 'SOFT_LOCK',
  status public."StockCountLockStatus" NOT NULL DEFAULT 'ACTIVE',
  activated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  released_at TIMESTAMPTZ(6),
  activated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  released_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  release_reason TEXT,
  is_emergency_release BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_count_locks_active ON public.inventory_count_operational_locks (company_id, warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_count_locks_scope ON public.inventory_count_operational_locks (warehouse_id, location_id, inventory_item_id, status);

-- 2.11 inventory_count_automation_rules
CREATE TABLE IF NOT EXISTS public.inventory_count_automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  trigger_type public."CountAutomationTriggerType" NOT NULL,
  plan_id UUID NOT NULL REFERENCES public.inventory_count_plans(id) ON DELETE CASCADE,
  target_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  cron_schedule VARCHAR(100),
  conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ(6),
  last_run_status VARCHAR(20),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_automation_rules ON public.inventory_count_automation_rules (company_id, is_active, trigger_type);

-- 2.12 inventory_count_automation_logs
CREATE TABLE IF NOT EXISTS public.inventory_count_automation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id UUID NOT NULL REFERENCES public.inventory_count_automation_rules(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL,
  generated_session_id UUID,
  message TEXT,
  executed_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_count_automation_logs ON public.inventory_count_automation_logs (rule_id, executed_at DESC);
