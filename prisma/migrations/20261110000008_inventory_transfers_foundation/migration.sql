-- =============================================================================
-- Migration: 20261110000008_inventory_transfers_foundation
-- Description: Core Inventory Balance Transfer Module tables, enums, CHECK
--              constraints, foreign keys, indexes, and immutability triggers
--              (Phase 11 / 011-inventory-transfers)
-- =============================================================================

-- 1. Enumerations
DO $$ BEGIN
  CREATE TYPE "TransferStatus" AS ENUM (
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'PARTIALLY_PICKED',
    'PICKED',
    'PARTIALLY_DISPATCHED',
    'IN_TRANSIT',
    'PARTIALLY_RECEIVED',
    'RECEIVED',
    'UNDER_INVESTIGATION',
    'COMPLETED',
    'CANCELLED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "TransferPriority" AS ENUM (
    'LOW',
    'NORMAL',
    'HIGH',
    'URGENT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PickingStatus" AS ENUM (
    'ASSIGNED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "DispatchStatus" AS ENUM (
    'DISPATCHED',
    'PARTIALLY_RECEIVED',
    'FULLY_RECEIVED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReceiptStatus" AS ENUM (
    'RECEIVED',
    'EXCEPTION_PENDING',
    'RECONCILED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "TransferExceptionCategory" AS ENUM (
    'SHORTAGE',
    'OVERAGE',
    'DAMAGED_GOODS',
    'WRONG_PRODUCT',
    'WRONG_BATCH',
    'WRONG_SERIAL'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ExceptionStatus" AS ENUM (
    'OPEN',
    'UNDER_INVESTIGATION',
    'RESOLUTION_PROPOSED',
    'RESOLVED',
    'CLOSED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ExceptionResolution" AS ENUM (
    'CONFIRMED_CARRIER_LOSS',
    'CONFIRMED_TRANSIT_THEFT',
    'LATE_DELIVERY_LOCATED',
    'RETURN_TO_SOURCE',
    'RECEIVING_COUNT_ERROR',
    'INVENTORY_WRITE_OFF'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. Company Transfer Settings (inventory_transfer_settings)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_settings (
  id SERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  transit_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  allow_partial_dispatch BOOLEAN NOT NULL DEFAULT TRUE,
  allow_partial_receipt BOOLEAN NOT NULL DEFAULT TRUE,
  allow_over_receipt BOOLEAN NOT NULL DEFAULT FALSE,
  require_photo_on_damage BOOLEAN NOT NULL DEFAULT TRUE,
  default_aging_sla_hours INTEGER NOT NULL DEFAULT 48 CHECK (default_aging_sla_hours > 0),
  approval_policy_id UUID REFERENCES public.approval_policies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- 3. Inventory Transfer Header (inventory_transfers)
CREATE TABLE IF NOT EXISTS public.inventory_transfers (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  transfer_number VARCHAR(50) NOT NULL UNIQUE,
  source_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  destination_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  status "TransferStatus" NOT NULL DEFAULT 'DRAFT',
  priority "TransferPriority" NOT NULL DEFAULT 'NORMAL',
  reason TEXT,
  notes TEXT,
  expected_dispatch_date TIMESTAMPTZ(6),
  expected_receipt_date TIMESTAMPTZ(6),
  requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  submitted_at TIMESTAMPTZ(6),
  approved_at TIMESTAMPTZ(6),
  completed_at TIMESTAMPTZ(6),
  cancelled_at TIMESTAMPTZ(6),
  cancellation_reason TEXT,
  idempotency_key VARCHAR(100) UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_transfer_warehouses_distinct CHECK (source_warehouse_id <> destination_warehouse_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfers_company_status ON public.inventory_transfers(company_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfers_source_status ON public.inventory_transfers(source_warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfers_dest_status ON public.inventory_transfers(destination_warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfers_created_at ON public.inventory_transfers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_transfers_active_partial ON public.inventory_transfers(company_id, status)
  WHERE status NOT IN ('COMPLETED', 'CANCELLED', 'REJECTED');

-- 4. Inventory Transfer Items (inventory_transfer_items)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_items (
  id BIGSERIAL PRIMARY KEY,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  product_variant_id BIGINT NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  uom_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  quantity_requested DECIMAL(18, 4) NOT NULL CHECK (quantity_requested > 0),
  quantity_approved DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_approved >= 0),
  quantity_picked DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_picked >= 0),
  quantity_dispatched DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_dispatched >= 0),
  quantity_received_good DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_received_good >= 0),
  quantity_received_damaged DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_received_damaged >= 0),
  quantity_reconciled_loss DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_reconciled_loss >= 0),
  quantity_cancelled DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_cancelled >= 0),
  unit_cost DECIMAL(18, 4) CHECK (unit_cost IS NULL OR unit_cost >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_transfer_item_unique UNIQUE (transfer_id, inventory_item_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_items_item ON public.inventory_transfer_items(inventory_item_id);

-- 5. Warehouse Picking Tasks & Items (inventory_transfer_pickings & inventory_transfer_picking_items)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_pickings (
  id BIGSERIAL PRIMARY KEY,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  picking_number VARCHAR(50) NOT NULL UNIQUE,
  assigned_picker_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  status "PickingStatus" NOT NULL DEFAULT 'ASSIGNED',
  started_at TIMESTAMPTZ(6),
  completed_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_pickings_transfer ON public.inventory_transfer_pickings(transfer_id, status);

CREATE TABLE IF NOT EXISTS public.inventory_transfer_picking_items (
  id BIGSERIAL PRIMARY KEY,
  picking_id BIGINT NOT NULL REFERENCES public.inventory_transfer_pickings(id) ON DELETE CASCADE,
  transfer_item_id BIGINT NOT NULL REFERENCES public.inventory_transfer_items(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  quantity_to_pick DECIMAL(18, 4) NOT NULL CHECK (quantity_to_pick > 0),
  quantity_picked DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_picked >= 0),
  barcode_scanned VARCHAR(100),
  serial_numbers JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_picking_items_picking ON public.inventory_transfer_picking_items(picking_id);

-- 6. Dispatch Notes & Items (inventory_transfer_dispatches & inventory_transfer_dispatch_items)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_dispatches (
  id BIGSERIAL PRIMARY KEY,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  dispatch_number VARCHAR(50) NOT NULL UNIQUE,
  dispatched_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  carrier_name VARCHAR(150),
  driver_name VARCHAR(100),
  driver_phone VARCHAR(30),
  vehicle_plate_number VARCHAR(30),
  manifest_number VARCHAR(50),
  tracking_number VARCHAR(100),
  tracking_url TEXT,
  inventory_transaction_id BIGINT REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  status "DispatchStatus" NOT NULL DEFAULT 'DISPATCHED',
  dispatched_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  notes TEXT,
  idempotency_key VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_dispatches_transfer ON public.inventory_transfer_dispatches(transfer_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfer_dispatches_in_transit ON public.inventory_transfer_dispatches(dispatched_at ASC)
  WHERE status IN ('DISPATCHED', 'PARTIALLY_RECEIVED');

CREATE TABLE IF NOT EXISTS public.inventory_transfer_dispatch_items (
  id BIGSERIAL PRIMARY KEY,
  dispatch_id BIGINT NOT NULL REFERENCES public.inventory_transfer_dispatches(id) ON DELETE CASCADE,
  transfer_item_id BIGINT NOT NULL REFERENCES public.inventory_transfer_items(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  quantity_dispatched DECIMAL(18, 4) NOT NULL CHECK (quantity_dispatched > 0),
  unit_cost DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (unit_cost >= 0),
  serial_numbers JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_dispatch_items_dispatch ON public.inventory_transfer_dispatch_items(dispatch_id);

-- 7. Goods Receipt Notes & Items (inventory_transfer_receipts & inventory_transfer_receipt_items)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_receipts (
  id BIGSERIAL PRIMARY KEY,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  dispatch_id BIGINT NOT NULL REFERENCES public.inventory_transfer_dispatches(id) ON DELETE RESTRICT,
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  received_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  inventory_transaction_id BIGINT REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  status "ReceiptStatus" NOT NULL DEFAULT 'RECEIVED',
  received_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  notes TEXT,
  proof_document_urls JSONB,
  idempotency_key VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_receipts_transfer ON public.inventory_transfer_receipts(transfer_id);
CREATE INDEX IF NOT EXISTS idx_inventory_transfer_receipts_dispatch ON public.inventory_transfer_receipts(dispatch_id);

CREATE TABLE IF NOT EXISTS public.inventory_transfer_receipt_items (
  id BIGSERIAL PRIMARY KEY,
  receipt_id BIGINT NOT NULL REFERENCES public.inventory_transfer_receipts(id) ON DELETE CASCADE,
  transfer_item_id BIGINT NOT NULL REFERENCES public.inventory_transfer_items(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  destination_location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  damaged_location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  quantity_received_good DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_received_good >= 0),
  quantity_received_damaged DECIMAL(18, 4) NOT NULL DEFAULT 0.0000 CHECK (quantity_received_damaged >= 0),
  serial_numbers_good JSONB,
  serial_numbers_damaged JSONB,
  damage_reason TEXT,
  damage_photo_urls JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_receipt_line_positive CHECK ((quantity_received_good + quantity_received_damaged) >= 0)
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_receipt_items_receipt ON public.inventory_transfer_receipt_items(receipt_id);

-- 8. Transfer Exceptions & Investigation Cases (inventory_transfer_exceptions)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_exceptions (
  id BIGSERIAL PRIMARY KEY,
  exception_number VARCHAR(50) NOT NULL UNIQUE,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  dispatch_id BIGINT,
  receipt_id BIGINT,
  transfer_item_id BIGINT NOT NULL REFERENCES public.inventory_transfer_items(id) ON DELETE CASCADE,
  category "TransferExceptionCategory" NOT NULL,
  quantity_expected DECIMAL(18, 4) NOT NULL CHECK (quantity_expected >= 0),
  quantity_actual DECIMAL(18, 4) NOT NULL CHECK (quantity_actual >= 0),
  quantity_discrepancy DECIMAL(18, 4) NOT NULL CHECK (quantity_discrepancy >= 0),
  status "ExceptionStatus" NOT NULL DEFAULT 'OPEN',
  assigned_investigator_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  investigation_notes TEXT,
  evidence_document_urls JSONB,
  proposed_resolution "ExceptionResolution",
  resolution_notes TEXT,
  resolution_proposed_at TIMESTAMPTZ(6),
  resolved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ(6),
  adjustment_transaction_id BIGINT REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_exceptions_transfer_status ON public.inventory_transfer_exceptions(transfer_id, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfer_exceptions_category_status ON public.inventory_transfer_exceptions(category, status);
CREATE INDEX IF NOT EXISTS idx_inventory_transfer_exceptions_open_partial ON public.inventory_transfer_exceptions(transfer_id)
  WHERE status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED');

-- 9. Transfer Lifecycle Status History (inventory_transfer_status_history)
CREATE TABLE IF NOT EXISTS public.inventory_transfer_status_history (
  id BIGSERIAL PRIMARY KEY,
  transfer_id BIGINT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
  from_status VARCHAR(40),
  to_status VARCHAR(40) NOT NULL,
  action VARCHAR(50) NOT NULL,
  actor_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  comments TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transfer_status_history_transfer ON public.inventory_transfer_status_history(transfer_id, created_at ASC);

-- 10. Immutability Triggers for Audit History and Posted Dispatches/Receipts
CREATE OR REPLACE FUNCTION public.prevent_transfer_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'inventory_transfer_status_history is an immutable append-only audit log; UPDATE and DELETE are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_transfer_history_mutation ON public.inventory_transfer_status_history;
CREATE TRIGGER trg_prevent_transfer_history_mutation
  BEFORE UPDATE OR DELETE ON public.inventory_transfer_status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_transfer_history_mutation();

CREATE OR REPLACE FUNCTION public.prevent_posted_dispatch_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Posted dispatch documents (%) are immutable and cannot be deleted.', OLD.dispatch_number;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_posted_dispatch_deletion ON public.inventory_transfer_dispatches;
CREATE TRIGGER trg_prevent_posted_dispatch_deletion
  BEFORE DELETE ON public.inventory_transfer_dispatches
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_posted_dispatch_deletion();

CREATE OR REPLACE FUNCTION public.prevent_posted_receipt_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Posted transfer receipt documents (%) are immutable and cannot be deleted.', OLD.receipt_number;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_posted_receipt_deletion ON public.inventory_transfer_receipts;
CREATE TRIGGER trg_prevent_posted_receipt_deletion
  BEFORE DELETE ON public.inventory_transfer_receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_posted_receipt_deletion();

