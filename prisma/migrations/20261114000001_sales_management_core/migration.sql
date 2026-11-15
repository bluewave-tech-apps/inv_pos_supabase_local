-- =============================================================================
-- Migration: 20261114000001_sales_management_core
-- Description: Sales Management core tables (sales_types, sales_policies,
--              customer_credit_profiles, customer_credit_holds) and additive
--              extensions to sales_orders, sales_order_lines, sales_invoices.
-- =============================================================================

-- 1. Extend SalesOrderStatus enum safely
ALTER TYPE "SalesOrderStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';
ALTER TYPE "SalesOrderStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "SalesOrderStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';

-- 2. Create sales_types table
CREATE TABLE IF NOT EXISTS public.sales_types (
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

CREATE INDEX IF NOT EXISTS idx_sales_types_company ON public.sales_types(company_id, is_active);

-- 3. Create sales_policies table
CREATE TABLE IF NOT EXISTS public.sales_policies (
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

CREATE INDEX IF NOT EXISTS idx_sales_policies_lookup ON public.sales_policies(company_id, sales_channel_id, sales_type_id);

-- 4. Create customer_credit_profiles table
CREATE TABLE IF NOT EXISTS public.customer_credit_profiles (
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

CREATE INDEX IF NOT EXISTS idx_customer_credit_lookup ON public.customer_credit_profiles(company_id, customer_id, is_credit_hold);

-- 5. Create customer_credit_holds table
CREATE TABLE IF NOT EXISTS public.customer_credit_holds (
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

CREATE INDEX IF NOT EXISTS idx_credit_holds_customer ON public.customer_credit_holds(company_id, customer_id, status);

-- 6. Extend existing sales_orders, sales_order_lines, and sales_invoices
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

ALTER TABLE public.sales_order_lines
    ADD COLUMN IF NOT EXISTS invoiced_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS returned_quantity NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS unit_of_measure_id BIGINT REFERENCES public.units_of_measure(id) ON DELETE RESTRICT;

ALTER TABLE public.sales_invoices
    ADD COLUMN IF NOT EXISTS due_date DATE;
