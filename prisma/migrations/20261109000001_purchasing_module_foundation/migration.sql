-- Migration: 20261109000001_purchasing_module_foundation
-- Description: Core purchasing tables, CHECK constraints, and immutability triggers

-- Enums
DO $$ BEGIN
  CREATE TYPE "PurchaseOrderStatus" AS ENUM (
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED',
    'PARTIALLY_RECEIVED',
    'FULLY_RECEIVED',
    'CLOSED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseReceiptStatus" AS ENUM (
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'POSTED',
    'REJECTED',
    'CANCELLED',
    'REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "QualityInspectionStatus" AS ENUM (
    'NOT_REQUIRED',
    'PENDING',
    'PASSED',
    'FAILED',
    'CONDITIONALLY_PASSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "DiscountType" AS ENUM (
    'PERCENTAGE',
    'FIXED_AMOUNT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "OverReceivingPolicy" AS ENUM (
    'STRICT_PROHIBIT',
    'ALLOW_WITHIN_TOLERANCE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1. purchase_orders
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  po_number VARCHAR(50) NOT NULL,
  status "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
  order_date DATE NOT NULL,
  expected_delivery_date DATE,
  currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE SET NULL,
  exchange_rate DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  payment_terms VARCHAR(100),
  reference_number VARCHAR(100),
  subtotal DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  grand_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  revision_number INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  closure_reason TEXT,
  created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6),
  submitted_at TIMESTAMPTZ(6),
  closed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_po_company_po_number UNIQUE (company_id, po_number),
  CONSTRAINT chk_po_warehouse_branch CHECK (warehouse_id IS NOT NULL AND branch_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_po_company_status ON public.purchase_orders (company_id, status);
CREATE INDEX IF NOT EXISTS idx_po_branch_warehouse ON public.purchase_orders (branch_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_po_supplier_order_date ON public.purchase_orders (supplier_id, order_date);
CREATE INDEX IF NOT EXISTS idx_po_dates ON public.purchase_orders (order_date, expected_delivery_date);

-- 2. purchase_order_lines
CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id BIGSERIAL PRIMARY KEY,
  purchase_order_id BIGINT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  inventory_item_id BIGINT REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  purchase_uom_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  conversion_factor DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  ordered_quantity DECIMAL(18, 4) NOT NULL,
  ordered_base_quantity DECIMAL(18, 4) NOT NULL,
  received_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  remaining_base_quantity DECIMAL(18, 4) NOT NULL,
  unit_price DECIMAL(18, 4) NOT NULL,
  discount_type "DiscountType",
  discount_value DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  tax_rate_percent DECIMAL(8, 4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18, 4) NOT NULL,
  is_inspection_required BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_po_line_number UNIQUE (purchase_order_id, line_number),
  CONSTRAINT chk_po_ordered_base_qty_positive CHECK (ordered_base_quantity > 0.0000),
  CONSTRAINT chk_po_unit_price_non_negative CHECK (unit_price >= 0.0000),
  CONSTRAINT chk_po_conversion_factor_positive CHECK (conversion_factor > 0.000000)
);

CREATE INDEX IF NOT EXISTS idx_po_lines_po_product ON public.purchase_order_lines (purchase_order_id, product_id, variant_id);
CREATE INDEX IF NOT EXISTS idx_po_lines_inventory_item ON public.purchase_order_lines (inventory_item_id);

-- 3. purchase_order_approvals
CREATE TABLE IF NOT EXISTS public.purchase_order_approvals (
  id BIGSERIAL PRIMARY KEY,
  purchase_order_id BIGINT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL DEFAULT 1,
  approver_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  decision VARCHAR(50) NOT NULL,
  comments TEXT,
  decided_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_po_approvals_po_step ON public.purchase_order_approvals (purchase_order_id, step_number);

-- 4. purchase_order_revisions
CREATE TABLE IF NOT EXISTS public.purchase_order_revisions (
  id BIGSERIAL PRIMARY KEY,
  purchase_order_id BIGINT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  snapshot_json JSONB NOT NULL,
  revision_reason TEXT NOT NULL,
  revised_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_po_revisions_po_rev UNIQUE (purchase_order_id, revision_number)
);

-- 5. purchase_receipts
CREATE TABLE IF NOT EXISTS public.purchase_receipts (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  purchase_order_id BIGINT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  receipt_number VARCHAR(50) NOT NULL,
  status "PurchaseReceiptStatus" NOT NULL DEFAULT 'DRAFT',
  delivery_note_number VARCHAR(100),
  received_date DATE NOT NULL,
  idempotency_key VARCHAR(100) NOT NULL,
  inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  received_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  posted_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  posted_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_receipt_company_receipt_number UNIQUE (company_id, receipt_number),
  CONSTRAINT uq_receipt_idempotency UNIQUE (company_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_receipts_company_status ON public.purchase_receipts (company_id, status);
CREATE INDEX IF NOT EXISTS idx_receipts_po_status ON public.purchase_receipts (purchase_order_id, status);
CREATE INDEX IF NOT EXISTS idx_receipts_warehouse_date ON public.purchase_receipts (warehouse_id, received_date);

-- 6. purchase_receipt_lines
CREATE TABLE IF NOT EXISTS public.purchase_receipt_lines (
  id BIGSERIAL PRIMARY KEY,
  purchase_receipt_id BIGINT NOT NULL REFERENCES public.purchase_receipts(id) ON DELETE CASCADE,
  purchase_order_line_id BIGINT NOT NULL REFERENCES public.purchase_order_lines(id) ON DELETE RESTRICT,
  line_number INTEGER NOT NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  inventory_item_id BIGINT REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  receiving_uom_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  conversion_factor_snapshot DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  received_quantity DECIMAL(18, 4) NOT NULL,
  received_base_quantity DECIMAL(18, 4) NOT NULL,
  accepted_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  damaged_stock_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  damaged_rejected_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  rejected_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  quarantine_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  reversed_base_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  po_unit_price_base DECIMAL(18, 4) NOT NULL,
  actual_supplier_price_base DECIMAL(18, 4) NOT NULL,
  price_variance_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  price_variance_percent DECIMAL(8, 4) NOT NULL DEFAULT 0.0000,
  destination_location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  damaged_location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  inspection_status "QualityInspectionStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_receipt_lines_receipt_line_number UNIQUE (purchase_receipt_id, line_number),
  CONSTRAINT chk_receipt_reconciliation CHECK (
    received_base_quantity = (
      accepted_base_quantity + 
      damaged_stock_base_quantity + 
      damaged_rejected_base_quantity + 
      rejected_base_quantity + 
      quarantine_base_quantity
    )
  ),
  CONSTRAINT chk_receipt_quantities_non_negative CHECK (
    received_quantity > 0.0000 AND
    received_base_quantity > 0.0000 AND
    accepted_base_quantity >= 0.0000 AND
    damaged_stock_base_quantity >= 0.0000 AND
    damaged_rejected_base_quantity >= 0.0000 AND
    rejected_base_quantity >= 0.0000 AND
    quarantine_base_quantity >= 0.0000 AND
    reversed_base_quantity >= 0.0000
  ),
  CONSTRAINT chk_reversal_limit CHECK (reversed_base_quantity <= received_base_quantity)
);

CREATE INDEX IF NOT EXISTS idx_receipt_lines_receipt_product ON public.purchase_receipt_lines (purchase_receipt_id, product_id, variant_id);
CREATE INDEX IF NOT EXISTS idx_receipt_lines_po_line ON public.purchase_receipt_lines (purchase_order_line_id);
CREATE INDEX IF NOT EXISTS idx_receipt_lines_inventory_item ON public.purchase_receipt_lines (inventory_item_id);

-- 7. purchase_receipt_inspections
CREATE TABLE IF NOT EXISTS public.purchase_receipt_inspections (
  id BIGSERIAL PRIMARY KEY,
  purchase_receipt_line_id BIGINT NOT NULL REFERENCES public.purchase_receipt_lines(id) ON DELETE CASCADE,
  inspector_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  inspection_date DATE NOT NULL,
  status "QualityInspectionStatus" NOT NULL,
  inspected_quantity DECIMAL(18, 4) NOT NULL,
  accepted_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  damaged_stock_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  damaged_rejected_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  rejected_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  quarantine_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  reason_code VARCHAR(100),
  notes TEXT,
  attachments JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_receipt_inspections_line_date ON public.purchase_receipt_inspections (purchase_receipt_line_id, inspection_date);

-- 8. purchase_receipt_tracking_items
CREATE TABLE IF NOT EXISTS public.purchase_receipt_tracking_items (
  id BIGSERIAL PRIMARY KEY,
  purchase_receipt_line_id BIGINT NOT NULL REFERENCES public.purchase_receipt_lines(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  tracking_type VARCHAR(20) NOT NULL,
  serial_number VARCHAR(100),
  batch_number VARCHAR(100),
  manufacture_date DATE,
  expiry_date DATE,
  quantity DECIMAL(18, 4) NOT NULL DEFAULT 1.0000,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_receipt_tracking_line_type ON public.purchase_receipt_tracking_items (purchase_receipt_line_id, tracking_type);
CREATE INDEX IF NOT EXISTS idx_receipt_tracking_item_serial ON public.purchase_receipt_tracking_items (inventory_item_id, serial_number);
CREATE INDEX IF NOT EXISTS idx_receipt_tracking_item_batch ON public.purchase_receipt_tracking_items (inventory_item_id, batch_number);

-- 9. purchase_receipt_reversals
CREATE TABLE IF NOT EXISTS public.purchase_receipt_reversals (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  purchase_receipt_id BIGINT NOT NULL REFERENCES public.purchase_receipts(id) ON DELETE RESTRICT,
  purchase_order_id BIGINT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  reversal_number VARCHAR(50) NOT NULL,
  reversal_date DATE NOT NULL,
  inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  reversed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reversal_reason TEXT NOT NULL,
  idempotency_key VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_reversal_company_reversal_number UNIQUE (company_id, reversal_number),
  CONSTRAINT uq_reversal_idempotency UNIQUE (company_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_reversals_company_date ON public.purchase_receipt_reversals (company_id, reversal_date);
CREATE INDEX IF NOT EXISTS idx_reversals_receipt ON public.purchase_receipt_reversals (purchase_receipt_id);

-- 10. purchase_receipt_reversal_lines
CREATE TABLE IF NOT EXISTS public.purchase_receipt_reversal_lines (
  id BIGSERIAL PRIMARY KEY,
  purchase_receipt_reversal_id BIGINT NOT NULL REFERENCES public.purchase_receipt_reversals(id) ON DELETE CASCADE,
  purchase_receipt_line_id BIGINT NOT NULL REFERENCES public.purchase_receipt_lines(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  reversed_base_quantity DECIMAL(18, 4) NOT NULL,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_reversal_lines_reversal ON public.purchase_receipt_reversal_lines (purchase_receipt_reversal_id);

-- 11. purchase_price_variances
CREATE TABLE IF NOT EXISTS public.purchase_price_variances (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  purchase_order_line_id BIGINT NOT NULL REFERENCES public.purchase_order_lines(id) ON DELETE RESTRICT,
  purchase_receipt_line_id BIGINT NOT NULL REFERENCES public.purchase_receipt_lines(id) ON DELETE RESTRICT,
  po_price_base DECIMAL(18, 4) NOT NULL,
  actual_price_base DECIMAL(18, 4) NOT NULL,
  variance_unit_amount DECIMAL(18, 4) NOT NULL,
  variance_total_amount DECIMAL(18, 4) NOT NULL,
  variance_percent DECIMAL(8, 4) NOT NULL,
  recorded_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  recorded_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_price_variances_company_supplier ON public.purchase_price_variances (company_id, supplier_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_price_variances_product ON public.purchase_price_variances (product_id, recorded_at);

-- 12. purchasing_settings
CREATE TABLE IF NOT EXISTS public.purchasing_settings (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT UNIQUE NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  po_number_prefix VARCHAR(10) NOT NULL DEFAULT 'PO',
  receipt_number_prefix VARCHAR(10) NOT NULL DEFAULT 'GRN',
  reversal_number_prefix VARCHAR(10) NOT NULL DEFAULT 'REV',
  allow_partial_receiving BOOLEAN NOT NULL DEFAULT true,
  over_receiving_policy "OverReceivingPolicy" NOT NULL DEFAULT 'STRICT_PROHIBIT',
  over_receiving_tolerance_percent DECIMAL(8, 4) NOT NULL DEFAULT 0.0000,
  require_receipt_approval BOOLEAN NOT NULL DEFAULT false,
  default_payment_terms VARCHAR(100),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- T007: Document Immutability Trigger for Posted Receipts
CREATE OR REPLACE FUNCTION public.fn_prevent_posted_receipt_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'POSTED' AND NEW.status != 'REVERSED' THEN
    RAISE EXCEPTION 'Cannot update or modify a POSTED purchase receipt (ID: %). Reversals must be executed via PurchaseReceiptReversal.', OLD.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_posted_purchase_receipts ON public.purchase_receipts;

CREATE TRIGGER trg_protect_posted_purchase_receipts
  BEFORE UPDATE OR DELETE ON public.purchase_receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_posted_receipt_mutation();

