-- =============================================================================
-- Migration: 20261119000001_fulfillment_shipment_foundation
-- Description: Core schema, enums, tables, foreign keys, constraints and indexes
--   for Fulfillment & Shipment Management Module (Feature 020).
-- =============================================================================

-- 1. Extend Existing Enums
ALTER TYPE public."InventoryTransactionType" ADD VALUE IF NOT EXISTS 'STATUS_TRANSFER';
ALTER TYPE public."ReservationReferenceType" ADD VALUE IF NOT EXISTS 'FULFILLMENT';

-- 2. Create Enums
DO $$ BEGIN
  CREATE TYPE public."FulfillmentStatus" AS ENUM (
    'DRAFT', 'PENDING_ALLOCATION', 'ALLOCATED', 'WAITING_STOCK', 'RESERVED',
    'PICKING', 'PICKED', 'QUALITY_CHECK', 'QUALITY_FAILED', 'QUALITY_PASSED',
    'PACKING', 'PACKED', 'READY_FOR_DISPATCH', 'READY_FOR_PICKUP', 'DISPATCHED',
    'PARTIALLY_FULFILLED', 'COMPLETED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."FulfillmentPriority" AS ENUM (
    'LOW', 'NORMAL', 'HIGH', 'URGENT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."PickingTaskStatus" AS ENUM (
    'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."QualityInspectionOutcome" AS ENUM (
    'PASSED', 'PARTIALLY_PASSED', 'FAILED', 'PENDING_REINSPECTION'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."PackageType" AS ENUM (
    'BOX', 'PALLET', 'ENVELOPE', 'CRATE', 'CUSTOM'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."ShipmentType" AS ENUM (
    'COURIER_DELIVERY', 'COMPANY_DELIVERY', 'CUSTOMER_PICKUP', 'INTERNAL_TRANSFER_DELIVERY'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."ShipmentStatus" AS ENUM (
    'DRAFT', 'READY_FOR_DISPATCH', 'PENDING_PROVIDER', 'DISPATCHED', 'IN_TRANSIT',
    'DELIVERY_FAILED', 'DELIVERED', 'AWAITING_REVIEW', 'RETURNED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."ExceptionType" AS ENUM (
    'PICKING_SHORTAGE', 'DAMAGED_STOCK', 'QUALITY_FAILURE', 'RESERVATION_CONFLICT',
    'DELIVERY_FAILED', 'FLEETBASE_SYNC_FAILED', 'COUNT_LOCK_BLOCKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."ExceptionSeverity" AS ENUM (
    'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."FulfillmentExceptionStatus" AS ENUM (
    'OPEN', 'INVESTIGATING', 'RESOLVED', 'IGNORED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."DeliveryReviewStatus" AS ENUM (
    'APPROVED', 'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Create Tables

-- 3.1 fulfillments
CREATE TABLE IF NOT EXISTS public.fulfillments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  sales_order_id BIGINT NOT NULL REFERENCES public.sales_orders(id) ON DELETE RESTRICT,
  fulfillment_number VARCHAR(50) NOT NULL,
  status public."FulfillmentStatus" NOT NULL DEFAULT 'DRAFT',
  priority public."FulfillmentPriority" NOT NULL DEFAULT 'NORMAL',
  source_channel VARCHAR(50),
  pos_session_id BIGINT,
  shipping_address_id BIGINT REFERENCES public.addresses(id) ON DELETE RESTRICT,
  cross_branch_approved BOOLEAN NOT NULL DEFAULT FALSE,
  cross_branch_approved_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  cross_branch_approved_at TIMESTAMPTZ(6),
  notes TEXT,
  allocated_at TIMESTAMPTZ(6),
  picked_at TIMESTAMPTZ(6),
  packed_at TIMESTAMPTZ(6),
  completed_at TIMESTAMPTZ(6),
  cancelled_at TIMESTAMPTZ(6),
  cancelled_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fulfillments_company_number UNIQUE (company_id, fulfillment_number)
);

CREATE INDEX IF NOT EXISTS idx_fulfillments_so_status ON public.fulfillments(sales_order_id, status);
CREATE INDEX IF NOT EXISTS idx_fulfillments_wh_status ON public.fulfillments(warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_fulfillments_branch_status ON public.fulfillments(branch_id, status);

-- 3.2 fulfillment_line_items
CREATE TABLE IF NOT EXISTS public.fulfillment_line_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  sales_order_line_id BIGINT NOT NULL REFERENCES public.sales_order_lines(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  base_unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  conversion_factor DECIMAL(18, 4) NOT NULL DEFAULT 1.0000,
  stock_reservation_id BIGINT REFERENCES public.stock_reservations(id) ON DELETE SET NULL,
  requested_quantity DECIMAL(18, 4) NOT NULL,
  reserved_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  picked_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  accepted_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  packed_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  issued_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  cancelled_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_lines_fulfillment_id ON public.fulfillment_line_items(fulfillment_id);
CREATE INDEX IF NOT EXISTS idx_fulfillment_lines_so_line_id ON public.fulfillment_line_items(sales_order_line_id);
CREATE INDEX IF NOT EXISTS idx_fulfillment_lines_inv_item_id ON public.fulfillment_line_items(inventory_item_id);

-- 3.3 picking_tasks
CREATE TABLE IF NOT EXISTS public.picking_tasks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  task_number VARCHAR(50) NOT NULL UNIQUE,
  status public."PickingTaskStatus" NOT NULL DEFAULT 'PENDING',
  assigned_to_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ(6),
  completed_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_picking_tasks_wh_status ON public.picking_tasks(warehouse_id, status);
CREATE INDEX IF NOT EXISTS idx_picking_tasks_assignee_status ON public.picking_tasks(assigned_to_employee_id, status);

-- 3.4 picking_task_items
CREATE TABLE IF NOT EXISTS public.picking_task_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  picking_task_id BIGINT NOT NULL REFERENCES public.picking_tasks(id) ON DELETE CASCADE,
  fulfillment_line_id BIGINT NOT NULL REFERENCES public.fulfillment_line_items(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  requested_quantity DECIMAL(18, 4) NOT NULL,
  picked_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  shortage_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  damaged_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_picking_task_items_task_id ON public.picking_task_items(picking_task_id);
CREATE INDEX IF NOT EXISTS idx_picking_task_items_line_id ON public.picking_task_items(fulfillment_line_id);

-- 3.5 picking_item_serials
CREATE TABLE IF NOT EXISTS public.picking_item_serials (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  picking_task_item_id BIGINT NOT NULL REFERENCES public.picking_task_items(id) ON DELETE CASCADE,
  inventory_serial_number_id BIGINT NOT NULL REFERENCES public.inventory_serial_numbers(id) ON DELETE RESTRICT,
  serial_number VARCHAR(100) NOT NULL,
  scanned_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_picking_item_serials UNIQUE (picking_task_item_id, inventory_serial_number_id)
);

-- 3.6 quality_inspection_records
CREATE TABLE IF NOT EXISTS public.quality_inspection_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  inspection_number VARCHAR(50) NOT NULL UNIQUE,
  round_number INT NOT NULL DEFAULT 1,
  inspector_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  overall_outcome public."QualityInspectionOutcome" NOT NULL DEFAULT 'PASSED',
  is_manager_override BOOLEAN NOT NULL DEFAULT FALSE,
  override_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  override_reason TEXT,
  notes TEXT,
  inspected_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quality_inspections_ful_round ON public.quality_inspection_records(fulfillment_id, round_number);

-- 3.7 quality_inspection_items
CREATE TABLE IF NOT EXISTS public.quality_inspection_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quality_inspection_id BIGINT NOT NULL REFERENCES public.quality_inspection_records(id) ON DELETE CASCADE,
  fulfillment_line_id BIGINT NOT NULL REFERENCES public.fulfillment_line_items(id) ON DELETE RESTRICT,
  checked_quantity DECIMAL(18, 4) NOT NULL,
  passed_quantity DECIMAL(18, 4) NOT NULL,
  failed_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  failure_reason_code VARCHAR(50),
  defect_description TEXT
);

CREATE INDEX IF NOT EXISTS idx_quality_inspection_items_inspection_id ON public.quality_inspection_items(quality_inspection_id);

-- 3.8 packages
CREATE TABLE IF NOT EXISTS public.packages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  shipment_id BIGINT,
  package_number VARCHAR(50) NOT NULL UNIQUE,
  package_barcode VARCHAR(100) NOT NULL UNIQUE,
  package_type public."PackageType" NOT NULL DEFAULT 'BOX',
  gross_weight_kg DECIMAL(10, 3),
  net_weight_kg DECIMAL(10, 3),
  length_cm DECIMAL(10, 2),
  width_cm DECIMAL(10, 2),
  height_cm DECIMAL(10, 2),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  packed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  packed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_packages_fulfillment_id ON public.packages(fulfillment_id);
CREATE INDEX IF NOT EXISTS idx_packages_shipment_id ON public.packages(shipment_id);

-- 3.9 package_items
CREATE TABLE IF NOT EXISTS public.package_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  package_id BIGINT NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  fulfillment_line_id BIGINT NOT NULL REFERENCES public.fulfillment_line_items(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  packed_quantity DECIMAL(18, 4) NOT NULL,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_package_items_package_id ON public.package_items(package_id);

-- 3.10 shipments
CREATE TABLE IF NOT EXISTS public.shipments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE RESTRICT,
  shipment_number VARCHAR(50) NOT NULL UNIQUE,
  shipment_type public."ShipmentType" NOT NULL DEFAULT 'COMPANY_DELIVERY',
  status public."ShipmentStatus" NOT NULL DEFAULT 'DRAFT',
  delivery_method_code VARCHAR(50),
  carrier_code VARCHAR(50),
  tracking_number VARCHAR(100),
  fleetbase_order_id VARCHAR(100),
  assigned_driver_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  goods_issue_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  delivery_fee DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_verification_code VARCHAR(20),
  dispatched_at TIMESTAMPTZ(6),
  delivered_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- Add foreign key from packages to shipments
ALTER TABLE public.packages ADD CONSTRAINT fk_packages_shipment_id FOREIGN KEY (shipment_id) REFERENCES public.shipments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_shipments_fulfillment_id ON public.shipments(fulfillment_id);
CREATE INDEX IF NOT EXISTS idx_shipments_company_status ON public.shipments(company_id, status);
CREATE INDEX IF NOT EXISTS idx_shipments_branch_status ON public.shipments(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_shipments_fleetbase_order_id ON public.shipments(fleetbase_order_id);

-- 3.11 shipment_address_snapshots
CREATE TABLE IF NOT EXISTS public.shipment_address_snapshots (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id BIGINT NOT NULL UNIQUE REFERENCES public.shipments(id) ON DELETE CASCADE,
  recipient_name VARCHAR(150) NOT NULL,
  recipient_phone VARCHAR(50) NOT NULL,
  secondary_phone VARCHAR(50),
  country VARCHAR(100) NOT NULL,
  region VARCHAR(100),
  city VARCHAR(100) NOT NULL,
  district VARCHAR(100),
  street VARCHAR(255) NOT NULL,
  building VARCHAR(100),
  floor VARCHAR(50),
  apartment VARCHAR(50),
  postal_code VARCHAR(30),
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  delivery_instructions TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- 3.12 shipment_items
CREATE TABLE IF NOT EXISTS public.shipment_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id BIGINT NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  fulfillment_line_id BIGINT NOT NULL REFERENCES public.fulfillment_line_items(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  shipped_quantity DECIMAL(18, 4) NOT NULL,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_shipment_items_shipment_id ON public.shipment_items(shipment_id);

-- 3.13 shipment_handovers
CREATE TABLE IF NOT EXISTS public.shipment_handovers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id BIGINT NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  handover_type VARCHAR(50) NOT NULL,
  recipient_type VARCHAR(50) NOT NULL,
  recipient_name VARCHAR(150) NOT NULL,
  recipient_identifier VARCHAR(100),
  verification_code_verified BOOLEAN NOT NULL DEFAULT FALSE,
  handover_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  handover_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_shipment_handovers_shipment_id ON public.shipment_handovers(shipment_id);

-- 3.14 proof_of_deliveries
CREATE TABLE IF NOT EXISTS public.proof_of_deliveries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id BIGINT NOT NULL UNIQUE REFERENCES public.shipments(id) ON DELETE CASCADE,
  recipient_name VARCHAR(150),
  signature_asset_url TEXT,
  photo_asset_url TEXT,
  otp_code VARCHAR(20),
  is_otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_manual_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  delivery_latitude DECIMAL(10, 8),
  delivery_longitude DECIMAL(11, 8),
  delivery_notes TEXT,
  recorded_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- 3.15 delivery_reviews
CREATE TABLE IF NOT EXISTS public.delivery_reviews (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id BIGINT NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  reviewer_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  review_status public."DeliveryReviewStatus" NOT NULL,
  rejection_reason_code VARCHAR(50),
  rejection_notes TEXT,
  reviewed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_reviews_shipment_id ON public.delivery_reviews(shipment_id);

-- 3.16 fulfillment_status_histories
CREATE TABLE IF NOT EXISTS public.fulfillment_status_histories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  previous_status public."FulfillmentStatus" NOT NULL,
  new_status public."FulfillmentStatus" NOT NULL,
  changed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reason TEXT,
  operation_type VARCHAR(50) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_status_histories_id_date ON public.fulfillment_status_histories(fulfillment_id, created_at);

-- 3.17 shipment_status_histories
CREATE TABLE IF NOT EXISTS public.shipment_status_histories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  shipment_id BIGINT NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  previous_status public."ShipmentStatus" NOT NULL,
  new_status public."ShipmentStatus" NOT NULL,
  changed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  external_event_id VARCHAR(100),
  reason TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipment_status_histories_id_date ON public.shipment_status_histories(shipment_id, created_at);

-- 3.18 fulfillment_exceptions
CREATE TABLE IF NOT EXISTS public.fulfillment_exceptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  fulfillment_id BIGINT NOT NULL REFERENCES public.fulfillments(id) ON DELETE CASCADE,
  exception_type public."ExceptionType" NOT NULL,
  severity public."ExceptionSeverity" NOT NULL DEFAULT 'MEDIUM',
  status public."FulfillmentExceptionStatus" NOT NULL DEFAULT 'OPEN',
  reported_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  resolved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ(6)
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_exceptions_ful_status ON public.fulfillment_exceptions(fulfillment_id, status);
CREATE INDEX IF NOT EXISTS idx_fulfillment_exceptions_comp_type_status ON public.fulfillment_exceptions(company_id, exception_type, status);

-- 3.19 external_delivery_mappings
CREATE TABLE IF NOT EXISTS public.external_delivery_mappings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  internal_entity_type VARCHAR(50) NOT NULL,
  internal_entity_id BIGINT NOT NULL,
  external_system VARCHAR(50) NOT NULL DEFAULT 'FLEETBASE',
  external_entity_id VARCHAR(100) NOT NULL,
  external_metadata JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_external_delivery_mapping UNIQUE (company_id, internal_entity_type, internal_entity_id, external_system)
);

CREATE INDEX IF NOT EXISTS idx_external_delivery_mappings_ext_id ON public.external_delivery_mappings(external_system, external_entity_id);

-- 3.20 external_delivery_events
CREATE TABLE IF NOT EXISTS public.external_delivery_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  external_system VARCHAR(50) NOT NULL DEFAULT 'FLEETBASE',
  external_event_id VARCHAR(100) NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED',
  raw_payload JSONB NOT NULL,
  processing_error TEXT,
  received_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ(6),
  CONSTRAINT uq_external_delivery_event UNIQUE (external_system, external_event_id)
);

CREATE INDEX IF NOT EXISTS idx_external_delivery_events_status_recv ON public.external_delivery_events(status, received_at);

-- 3.21 fulfillment_configurations
CREATE TABLE IF NOT EXISTS public.fulfillment_configurations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT REFERENCES public.branches(id) ON DELETE CASCADE,
  warehouse_id BIGINT REFERENCES public.warehouses(id) ON DELETE CASCADE,
  allow_partial_fulfillment BOOLEAN NOT NULL DEFAULT TRUE,
  auto_allocate_on_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  require_quality_inspection BOOLEAN NOT NULL DEFAULT FALSE,
  require_multi_package_packing BOOLEAN NOT NULL DEFAULT FALSE,
  require_delivery_review BOOLEAN NOT NULL DEFAULT FALSE,
  pod_require_recipient_name BOOLEAN NOT NULL DEFAULT TRUE,
  pod_require_signature BOOLEAN NOT NULL DEFAULT FALSE,
  pod_require_photo BOOLEAN NOT NULL DEFAULT FALSE,
  pod_require_otp BOOLEAN NOT NULL DEFAULT FALSE,
  pod_allow_manual_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  fleetbase_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  fleetbase_auto_dispatch BOOLEAN NOT NULL DEFAULT FALSE,
  fleetbase_host VARCHAR(255),
  allocation_precedence JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fulfillment_config UNIQUE (company_id, branch_id, warehouse_id)
);
