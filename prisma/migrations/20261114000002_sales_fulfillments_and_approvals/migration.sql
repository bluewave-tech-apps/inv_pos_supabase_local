-- =============================================================================
-- Migration: 20261114000002_sales_fulfillments_and_approvals
-- Description: Multi-warehouse fulfillment tables (sales_fulfillments, lines,
--              serials, batches), invoice allocations, order approvals, and
--              immutable sales audit logs.
-- =============================================================================

-- 1. Create sales_order_approvals table
CREATE TABLE IF NOT EXISTS public.sales_order_approvals (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    sales_order_id BIGINT NOT NULL REFERENCES public.sales_orders(id) ON DELETE CASCADE,
    approval_type VARCHAR(50) NOT NULL CHECK (approval_type IN (
        'DISCOUNT_OVERRIDE', 'PRICE_OVERRIDE', 'CREDIT_LIMIT_OVERRIDE',
        'ORDER_CANCELLATION', 'WAREHOUSE_OVERRIDE', 'TAX_EXEMPTION'
    )),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE RESTRICT,
    original_value JSONB NOT NULL,
    requested_value JSONB NOT NULL,
    request_reason TEXT NOT NULL,
    decision_notes TEXT,
    requested_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    decided_at TIMESTAMPTZ(6),
    CONSTRAINT chk_no_self_approval CHECK (
        status = 'PENDING' OR
        requested_by_employee_id <> approved_by_employee_id
    )
);

CREATE INDEX IF NOT EXISTS idx_order_approvals_pending ON public.sales_order_approvals(company_id, status, approval_type);
CREATE INDEX IF NOT EXISTS idx_order_approvals_order ON public.sales_order_approvals(sales_order_id);

-- 2. Create sales_fulfillments table
CREATE TABLE IF NOT EXISTS public.sales_fulfillments (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
    warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    sales_order_id BIGINT NOT NULL REFERENCES public.sales_orders(id) ON DELETE RESTRICT,
    fulfillment_number VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN (
        'PENDING', 'PICKING', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'
    )),
    inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    carrier_code VARCHAR(50),
    tracking_number VARCHAR(100),
    delivery_contact_name VARCHAR(100),
    delivery_phone VARCHAR(50),
    shipping_address_id BIGINT REFERENCES public.addresses(id) ON DELETE RESTRICT,
    picked_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    packed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    dispatched_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    picked_at TIMESTAMPTZ(6),
    packed_at TIMESTAMPTZ(6),
    dispatched_at TIMESTAMPTZ(6),
    delivered_at TIMESTAMPTZ(6),
    notes TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_sales_fulfillments_number UNIQUE (company_id, fulfillment_number)
);

CREATE INDEX IF NOT EXISTS idx_fulfillments_order ON public.sales_fulfillments(sales_order_id, status);
CREATE INDEX IF NOT EXISTS idx_fulfillments_warehouse ON public.sales_fulfillments(warehouse_id, status);

-- 3. Create sales_fulfillment_lines table
CREATE TABLE IF NOT EXISTS public.sales_fulfillment_lines (
    id BIGSERIAL PRIMARY KEY,
    fulfillment_id BIGINT NOT NULL REFERENCES public.sales_fulfillments(id) ON DELETE CASCADE,
    sales_order_line_id BIGINT NOT NULL REFERENCES public.sales_order_lines(id) ON DELETE RESTRICT,
    inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    requested_quantity NUMERIC(18, 4) NOT NULL CHECK (requested_quantity > 0.0000),
    picked_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0.0000 CHECK (picked_quantity >= 0.0000),
    packed_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0.0000 CHECK (packed_quantity >= 0.0000),
    dispatched_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0.0000 CHECK (dispatched_quantity >= 0.0000),
    unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT chk_fulfillment_line_quantities CHECK (
        dispatched_quantity <= packed_quantity AND
        packed_quantity <= picked_quantity AND
        picked_quantity <= requested_quantity
    )
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_lines_parent ON public.sales_fulfillment_lines(fulfillment_id);
CREATE INDEX IF NOT EXISTS idx_fulfillment_lines_order_line ON public.sales_fulfillment_lines(sales_order_line_id);

-- 4. Create sales_fulfillment_serials & sales_fulfillment_batches
CREATE TABLE IF NOT EXISTS public.sales_fulfillment_serials (
    id BIGSERIAL PRIMARY KEY,
    fulfillment_line_id BIGINT NOT NULL REFERENCES public.sales_fulfillment_lines(id) ON DELETE CASCADE,
    inventory_serial_number_id BIGINT NOT NULL REFERENCES public.inventory_serial_numbers(id) ON DELETE RESTRICT,
    serial_number VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_fulfillment_line_serial UNIQUE (fulfillment_line_id, inventory_serial_number_id)
);

CREATE TABLE IF NOT EXISTS public.sales_fulfillment_batches (
    id BIGSERIAL PRIMARY KEY,
    fulfillment_line_id BIGINT NOT NULL REFERENCES public.sales_fulfillment_lines(id) ON DELETE CASCADE,
    inventory_batch_id BIGINT NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
    allocated_quantity NUMERIC(18, 4) NOT NULL CHECK (allocated_quantity > 0.0000),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_fulfillment_batches_line ON public.sales_fulfillment_batches(fulfillment_line_id);

-- 5. Create sales_invoice_allocations table
CREATE TABLE IF NOT EXISTS public.sales_invoice_allocations (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    sales_invoice_id BIGINT NOT NULL REFERENCES public.sales_invoices(id) ON DELETE RESTRICT,
    sales_invoice_line_id BIGINT NOT NULL REFERENCES public.sales_invoice_lines(id) ON DELETE RESTRICT,
    sales_order_id BIGINT NOT NULL REFERENCES public.sales_orders(id) ON DELETE RESTRICT,
    sales_order_line_id BIGINT NOT NULL REFERENCES public.sales_order_lines(id) ON DELETE RESTRICT,
    sales_fulfillment_id BIGINT REFERENCES public.sales_fulfillments(id) ON DELETE RESTRICT,
    allocated_quantity NUMERIC(18, 4) NOT NULL CHECK (allocated_quantity > 0.0000),
    unit_price_snapshot NUMERIC(18, 4) NOT NULL,
    line_total_snapshot NUMERIC(18, 4) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_invoice_allocations_order_line ON public.sales_invoice_allocations(sales_order_line_id);
CREATE INDEX IF NOT EXISTS idx_invoice_allocations_invoice ON public.sales_invoice_allocations(sales_invoice_id);

-- 6. Create sales_audit_logs table
CREATE TABLE IF NOT EXISTS public.sales_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    entity_name VARCHAR(50) NOT NULL,
    entity_id BIGINT NOT NULL,
    action VARCHAR(50) NOT NULL CHECK (action IN (
        'CREATE', 'UPDATE', 'CONFIRM', 'APPROVE', 'CANCEL',
        'PICK', 'PACK', 'DISPATCH', 'ISSUE', 'VOID', 'ALLOCATE_PAYMENT', 'CREDIT_OVERRIDE'
    )),
    employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    previous_state JSONB,
    new_state JSONB NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sales_audit_entity ON public.sales_audit_logs(entity_name, entity_id);
CREATE INDEX IF NOT EXISTS idx_sales_audit_company ON public.sales_audit_logs(company_id, created_at DESC);
