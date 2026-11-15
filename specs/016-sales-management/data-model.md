# Data Model & Schema Specification: Sales Management Module

**Feature**: `016-sales-management`  
**Date**: 2026-11-14  
**Author**: Antigravity Principal Architecture Team  

---

## 1. Entity-Relationship Overview (ERD)

```mermaid
erDiagram
    COMPANY ||--o{ SALES_ORDER : "owns"
    BRANCH ||--o{ SALES_ORDER : "originates"
    CUSTOMER ||--o{ SALES_ORDER : "places"
    CUSTOMER ||--|| CUSTOMER_CREDIT_PROFILE : "has"
    CUSTOMER_CREDIT_PROFILE ||--o{ CUSTOMER_CREDIT_HOLD : "incurs"
    SALES_CHANNEL ||--o{ SALES_ORDER : "routes"

    SALES_ORDER ||--|{ SALES_ORDER_LINE : "contains"
    SALES_ORDER ||--o{ SALES_ORDER_APPROVAL : "requires"
    SALES_ORDER ||--o{ STOCK_RESERVATION : "locks stock via"
    SALES_ORDER ||--o{ SALES_FULFILLMENT : "fulfilled via"
    SALES_ORDER ||--o{ SALES_INVOICE : "billed via"

    SALES_FULFILLMENT ||--|{ SALES_FULFILLMENT_LINE : "contains"
    SALES_FULFILLMENT ||--o| INVENTORY_TRANSACTION : "triggers Goods Issue"
    INVENTORY_TRANSACTION ||--|{ INVENTORY_LEDGER_ENTRY : "posts"

    SALES_INVOICE ||--|{ SALES_INVOICE_LINE : "contains"
    SALES_INVOICE ||--o{ PAYMENT_ALLOCATION : "settled via"
    PAYMENT_TRANSACTION ||--|{ PAYMENT_ALLOCATION : "allocates"

    SALES_ORDER ||--o{ SALES_AUDIT_LOG : "audited by"
    SALES_ORDER ||--o{ SALES_OUTBOX_EVENT : "publishes"
```

---

## 2. Table Schemas & Data Dictionaries

### 2.1 Configuration & Policies

#### Table: `sales_types`
Defines commercial sales classification categories (e.g. Cash, Credit, Wholesale, COD, B2B, Prepaid).

```sql
CREATE TABLE public.sales_types (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    requires_customer BOOLEAN NOT NULL DEFAULT true,
    requires_credit_check BOOLEAN NOT NULL DEFAULT false,
    default_payment_terms_days INTEGER NOT NULL DEFAULT 0,
    allow_partial_fulfillment BOOLEAN NOT NULL DEFAULT true,
    allow_partial_payment BOOLEAN NOT NULL DEFAULT true,
    allow_multiple_invoices BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_sales_types_company_code UNIQUE (company_id, code)
);

CREATE INDEX idx_sales_types_company ON public.sales_types(company_id, is_active);
COMMENT ON TABLE public.sales_types IS 'Configurable commercial sales types (e.g. CASH, CREDIT, WHOLESALE, COD, B2B).';
```

#### Table: `sales_policies`
Policy configuration binding sales channels and sales types to operational rules.

```sql
CREATE TABLE public.sales_policies (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE CASCADE,
    sales_type_id BIGINT REFERENCES public.sales_types(id) ON DELETE CASCADE,
    policy_name VARCHAR(100) NOT NULL,
    invoice_issuance_policy VARCHAR(50) NOT NULL DEFAULT 'ON_GOODS_DISPATCH'
        CHECK (invoice_issuance_policy IN ('ON_ORDER_CONFIRMATION', 'ON_PAYMENT_CONFIRMATION', 'ON_GOODS_DISPATCH', 'ON_DELIVERY', 'MANUAL')),
    stock_reservation_policy VARCHAR(50) NOT NULL DEFAULT 'ON_ORDER_CONFIRMATION'
        CHECK (stock_reservation_policy IN ('ON_ORDER_CREATE', 'ON_ORDER_CONFIRMATION', 'ON_PAYMENT', 'MANUAL')),
    insufficient_stock_policy VARCHAR(50) NOT NULL DEFAULT 'REJECT_ORDER'
        CHECK (insufficient_stock_policy IN ('REJECT_ORDER', 'ACCEPT_AVAILABLE_ONLY', 'BACKORDER_REMAINDER', 'ALLOW_SPLIT_WAREHOUSES')),
    payment_enforcement_policy VARCHAR(50) NOT NULL DEFAULT 'PAYMENT_BEFORE_DISPATCH'
        CHECK (payment_enforcement_policy IN ('FULL_PREPAYMENT', 'PARTIAL_DEPOSIT', 'PAYMENT_BEFORE_DISPATCH', 'DEFERRED_CREDIT', 'CASH_ON_DELIVERY')),
    minimum_deposit_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (minimum_deposit_percent >= 0.00 AND minimum_deposit_percent <= 100.00),
    reservation_expiry_minutes INTEGER NOT NULL DEFAULT 1440 CHECK (reservation_expiry_minutes > 0),
    allow_backorders BOOLEAN NOT NULL DEFAULT false,
    allow_split_fulfillment BOOLEAN NOT NULL DEFAULT true,
    requires_manager_approval_for_discount BOOLEAN NOT NULL DEFAULT true,
    max_unapproved_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_sales_policies_channel_type UNIQUE (company_id, sales_channel_id, sales_type_id)
);

CREATE INDEX idx_sales_policies_lookup ON public.sales_policies(company_id, sales_channel_id, sales_type_id);
COMMENT ON TABLE public.sales_policies IS 'Multi-dimensional policy rules governing invoice timing, inventory reservation, and credit enforcement.';
```

---

### 2.2 Customer Credit Governance

#### Table: `customer_credit_profiles`
Manages credit limits, payment terms, and credit exposure for B2B accounts.

```sql
CREATE TABLE public.customer_credit_profiles (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    customer_id BIGINT NOT NULL UNIQUE REFERENCES public.customers(id) ON DELETE RESTRICT,
    credit_limit NUMERIC(18, 4) NOT NULL DEFAULT 0.0000 CHECK (credit_limit >= 0.0000),
    payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
    grace_period_days INTEGER NOT NULL DEFAULT 5 CHECK (grace_period_days >= 0),
    max_overdue_days_allowed INTEGER NOT NULL DEFAULT 15 CHECK (max_overdue_days_allowed >= 0),
    is_credit_hold BOOLEAN NOT NULL DEFAULT false,
    credit_hold_reason TEXT,
    hold_placed_at TIMESTAMPTZ(6),
    hold_placed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_customer_credit_lookup ON public.customer_credit_profiles(company_id, customer_id, is_credit_hold);
COMMENT ON TABLE public.customer_credit_profiles IS 'B2B credit profile managing credit limits, overdue grace periods, and credit holds.';
```

#### Table: `customer_credit_holds`
Audit log of credit hold events and manager override authorizations.

```sql
CREATE TABLE public.customer_credit_holds (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    sales_order_id BIGINT REFERENCES public.sales_orders(id) ON DELETE SET NULL,
    hold_type VARCHAR(50) NOT NULL CHECK (hold_type IN ('LIMIT_EXCEEDED', 'OVERDUE_INVOICES', 'MANUAL_FREEZE', 'FRAUD_SUSPICION')),
    outstanding_balance NUMERIC(18, 4) NOT NULL,
    credit_limit NUMERIC(18, 4) NOT NULL,
    overdue_days INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'OVERRIDDEN', 'RESOLVED')),
    override_reason TEXT,
    overridden_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    overridden_at TIMESTAMPTZ(6),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_credit_holds_customer ON public.customer_credit_holds(company_id, customer_id, status);
COMMENT ON TABLE public.customer_credit_holds IS 'Detailed audit trail of credit freeze triggers and management override decisions.';
```

---

### 2.3 Commercial Orders & Approvals

#### Table Extensions: `sales_orders`
Extends the existing Phase 10 `sales_orders` model to include explicit sales type reference and credit hold tracking:

```sql
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS sales_type_id BIGINT REFERENCES public.sales_types(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS is_credit_hold BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS credit_hold_reason TEXT,
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) NOT NULL DEFAULT 'NONE'
        CHECK (approval_status IN ('NONE', 'PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) NOT NULL DEFAULT 'UNPAID'
        CHECK (payment_status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED')),
    ADD COLUMN IF NOT EXISTS fulfillment_status VARCHAR(30) NOT NULL DEFAULT 'UNFULFILLED'
        CHECK (fulfillment_status IN ('UNFULFILLED', 'PARTIALLY_FULFILLED', 'FULFILLED', 'CANCELLED'));
```

#### Table: `sales_order_approvals`
Tracks sensitive operational and financial approvals independent of RBAC role checks.

```sql
CREATE TABLE public.sales_order_approvals (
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

CREATE INDEX idx_order_approvals_pending ON public.sales_order_approvals(company_id, status, approval_type);
CREATE INDEX idx_order_approvals_order ON public.sales_order_approvals(sales_order_id);
COMMENT ON TABLE public.sales_order_approvals IS 'Stateful approval queue for commercial exceptions enforcing dual-control and auditability.';
```

---

### 2.4 Multi-Warehouse Fulfillment & Goods Issue Integration

#### Table: `sales_fulfillments`
Represents physical fulfillment batches per warehouse.

```sql
CREATE TABLE public.sales_fulfillments (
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

CREATE INDEX idx_fulfillments_order ON public.sales_fulfillments(sales_order_id, status);
CREATE INDEX idx_fulfillments_warehouse ON public.sales_fulfillments(warehouse_id, status);
COMMENT ON TABLE public.sales_fulfillments IS 'Physical fulfillment unit representing picking, packing, and Goods Issue dispatch per warehouse.';
```

#### Table: `sales_fulfillment_lines`
Individual items allocated for fulfillment.

```sql
CREATE TABLE public.sales_fulfillment_lines (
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

CREATE INDEX idx_fulfillment_lines_parent ON public.sales_fulfillment_lines(fulfillment_id);
CREATE INDEX idx_fulfillment_lines_order_line ON public.sales_fulfillment_lines(sales_order_line_id);
COMMENT ON TABLE public.sales_fulfillment_lines IS 'Fulfillment items enforcing Dispatched <= Packed <= Picked <= Requested.';
```

#### Table: `sales_fulfillment_serials` & `sales_fulfillment_batches`
Captures tracked serial and batch allocations prior to dispatch.

```sql
CREATE TABLE public.sales_fulfillment_serials (
    id BIGSERIAL PRIMARY KEY,
    fulfillment_line_id BIGINT NOT NULL REFERENCES public.sales_fulfillment_lines(id) ON DELETE CASCADE,
    inventory_serial_number_id BIGINT NOT NULL REFERENCES public.inventory_serial_numbers(id) ON DELETE RESTRICT,
    serial_number VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_fulfillment_line_serial UNIQUE (fulfillment_line_id, inventory_serial_number_id)
);

CREATE TABLE public.sales_fulfillment_batches (
    id BIGSERIAL PRIMARY KEY,
    fulfillment_line_id BIGINT NOT NULL REFERENCES public.sales_fulfillment_lines(id) ON DELETE CASCADE,
    inventory_batch_id BIGINT NOT NULL REFERENCES public.inventory_batches(id) ON DELETE RESTRICT,
    allocated_quantity NUMERIC(18, 4) NOT NULL CHECK (allocated_quantity > 0.0000),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp()
);
```

---

### 2.5 Invoicing & Document Line Allocations

#### Table: `sales_invoice_allocations`
Links invoice line quantities directly to sales order lines and fulfillment records to prevent over-invoicing.

```sql
CREATE TABLE public.sales_invoice_allocations (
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

CREATE INDEX idx_invoice_allocations_order_line ON public.sales_invoice_allocations(sales_order_line_id);
CREATE INDEX idx_invoice_allocations_invoice ON public.sales_invoice_allocations(sales_invoice_id);
COMMENT ON TABLE public.sales_invoice_allocations IS 'Immutable trace linking billed invoice quantities to sales order lines, preventing duplicate billing.';
```

---

### 2.6 Auditing & Outbox Events

#### Table: `sales_audit_logs`
Trigger-enforced immutable record of all commercial transactions.

```sql
CREATE TABLE public.sales_audit_logs (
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

CREATE INDEX idx_sales_audit_entity ON public.sales_audit_logs(entity_name, entity_id);
CREATE INDEX idx_sales_audit_company ON public.sales_audit_logs(company_id, created_at DESC);
COMMENT ON TABLE public.sales_audit_logs IS 'Immutable compliance audit log capturing state transitions and actor details.';
```

---

## 3. Database Triggers & Invariant Enforcement

### Trigger 1: Immutability of Issued Invoices
Prevent direct modifications (`UPDATE`) or deletions (`DELETE`) on posted invoices.

```sql
CREATE OR REPLACE FUNCTION public.fn_prevent_posted_invoice_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('POSTED', 'ISSUED') THEN
            RAISE EXCEPTION 'Cannot delete posted Sales Invoice % (ID: %). An issued invoice is an immutable legal record.', 
                OLD.invoice_number, OLD.id USING ERRCODE = 'check_violation';
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status IN ('POSTED', 'ISSUED') THEN
            -- Only payment reconciliation fields may update on posted invoices
            IF (OLD.subtotal <> NEW.subtotal OR 
                OLD.grand_total <> NEW.grand_total OR 
                OLD.customer_id <> NEW.customer_id OR 
                OLD.invoice_date <> NEW.invoice_date) THEN
                RAISE EXCEPTION 'Cannot modify financial or commercial figures on posted Sales Invoice %. Corrections require Credit Notes.',
                    OLD.invoice_number USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_posted_invoice_mutation ON public.sales_invoices;
CREATE TRIGGER trg_prevent_posted_invoice_mutation
    BEFORE UPDATE OR DELETE ON public.sales_invoices
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_prevent_posted_invoice_mutation();
```

### Trigger 2: Over-Invoicing Prevention
Enforce: $\sum(\text{Invoiced Quantity}) \le \text{Ordered Quantity}$ across all allocations for each order line.

```sql
CREATE OR REPLACE FUNCTION public.fn_validate_order_line_invoiced_quantity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_ordered_qty NUMERIC(18, 4);
    v_total_invoiced_qty NUMERIC(18, 4);
BEGIN
    SELECT ordered_quantity INTO v_ordered_qty
    FROM public.sales_order_lines
    WHERE id = NEW.sales_order_line_id;

    SELECT COALESCE(SUM(allocated_quantity), 0.0000) INTO v_total_invoiced_qty
    FROM public.sales_invoice_allocations
    WHERE sales_order_line_id = NEW.sales_order_line_id
      AND id <> COALESCE(NEW.id, -1);

    IF (v_total_invoiced_qty + NEW.allocated_quantity) > v_ordered_qty THEN
        RAISE EXCEPTION 'Over-invoicing rejected on Order Line %: Ordered %, already billed %, requested allocation %.',
            NEW.sales_order_line_id, v_ordered_qty, v_total_invoiced_qty, NEW.allocated_quantity
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_order_line_invoiced_quantity ON public.sales_invoice_allocations;
CREATE TRIGGER trg_validate_order_line_invoiced_quantity
    BEFORE INSERT OR UPDATE ON public.sales_invoice_allocations
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_validate_order_line_invoiced_quantity();
```

---

## 4. Row-Level Security (RLS) Policies

All sales tables enable RLS and leverage the established helper functions (`current_employee_id()`, `has_branch_scope()`, `has_warehouse_scope()`, `has_permission()`):

```sql
ALTER TABLE public.sales_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_order_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_fulfillment_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoice_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. Service Role Bypass
CREATE POLICY sales_fulfillments_service_all ON public.sales_fulfillments
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Authenticated Employee Scope: Sales Fulfillments
CREATE POLICY sales_fulfillments_select_policy ON public.sales_fulfillments
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.fulfillment.view') AND
        public.has_warehouse_scope(warehouse_id) AND
        public.has_branch_scope(branch_id)
    );

-- 3. Authenticated Employee Scope: Customer Credit Profiles
CREATE POLICY customer_credit_profiles_select_policy ON public.customer_credit_profiles
    FOR SELECT TO authenticated
    USING (
        public.has_permission('sales.credit.view') AND
        company_id = public.get_auth_company_id()
    );
```
