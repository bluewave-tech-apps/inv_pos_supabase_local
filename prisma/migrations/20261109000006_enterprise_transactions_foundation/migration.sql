-- =============================================================================
-- Migration: 20261109000006_enterprise_transactions_foundation
-- Description: Core Enterprise Transactions Management tables, enums, CHECK
--              constraints, indexes, and immutability triggers (Phase 10)
-- =============================================================================

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE "TransactionCategory" AS ENUM (
    'SALES',
    'PURCHASING',
    'INVENTORY',
    'FINANCIAL',
    'RETURN',
    'TRANSFER'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "FinancialImpact" AS ENUM (
    'DEBIT',
    'CREDIT',
    'NONE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PosSessionStatus" AS ENUM (
    'OPEN',
    'CLOSED',
    'RECONCILED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "CashMovementType" AS ENUM (
    'OPENING_FLOAT',
    'CASH_SALE',
    'CASH_REFUND',
    'CASH_IN',
    'CASH_OUT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SalesOrderStatus" AS ENUM (
    'DRAFT',
    'CONFIRMED',
    'PARTIALLY_FULFILLED',
    'FULFILLED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SalesInvoiceStatus" AS ENUM (
    'DRAFT',
    'POSTED',
    'CANCELLED',
    'REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "InvoicePaymentStatus" AS ENUM (
    'UNPAID',
    'PARTIALLY_PAID',
    'PAID',
    'REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SalesReturnStatus" AS ENUM (
    'DRAFT',
    'SUBMITTED',
    'APPROVED',
    'POSTED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnProductCondition" AS ENUM (
    'GOOD',
    'DAMAGED',
    'DEFECTIVE',
    'QUARANTINE',
    'EXPIRED',
    'MISSING_PARTS'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnDisposition" AS ENUM (
    'RESTOCK_SELLABLE',
    'RESTOCK_DAMAGED',
    'MOVE_TO_QUARANTINE',
    'RETURN_TO_SUPPLIER',
    'WRITE_OFF_PENDING',
    'SCRAP_AFTER_APPROVAL'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseReturnStatus" AS ENUM (
    'DRAFT',
    'SUBMITTED',
    'APPROVED',
    'POSTED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM (
    'CASH',
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_WALLET',
    'STORE_CREDIT',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentTransactionType" AS ENUM (
    'CUSTOMER_PAYMENT',
    'SUPPLIER_PAYMENT',
    'CUSTOMER_REFUND',
    'SUPPLIER_REFUND'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentTransactionStatus" AS ENUM (
    'PENDING',
    'COMPLETED',
    'FAILED',
    'REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "DocumentLayoutFormat" AS ENUM (
    'A4',
    'A5',
    'THERMAL_80MM',
    'THERMAL_58MM'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "PrintType" AS ENUM (
    'ORIGINAL',
    'REPRINT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. transaction_types
CREATE TABLE IF NOT EXISTS public.transaction_types (
  id SERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  category "TransactionCategory" NOT NULL,
  source_module VARCHAR(50) NOT NULL,
  inventory_impact VARCHAR(10) NOT NULL DEFAULT 'NONE',
  financial_impact "FinancialImpact" NOT NULL DEFAULT 'NONE',
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  approval_threshold DECIMAL(18, 4),
  supports_reversal BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_transaction_types_company_code UNIQUE (company_id, code),
  CONSTRAINT chk_transaction_types_inv_impact CHECK (inventory_impact IN ('IN', 'OUT', 'NONE'))
);

CREATE INDEX IF NOT EXISTS idx_transaction_types_category ON public.transaction_types (company_id, category, is_active);

-- 3. customer_groups
CREATE TABLE IF NOT EXISTS public.customer_groups (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  discount_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  priority INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_customer_groups_company_code UNIQUE (company_id, code),
  CONSTRAINT chk_customer_groups_discount CHECK (discount_percent >= 0 AND discount_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_customer_groups_company_active ON public.customer_groups (company_id, is_active);

-- 4. customers
CREATE TABLE IF NOT EXISTS public.customers (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_group_id BIGINT REFERENCES public.customer_groups(id) ON DELETE SET NULL,
  customer_code VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  tax_id VARCHAR(50),
  phone VARCHAR(30),
  email VARCHAR(150),
  payment_terms VARCHAR(100),
  credit_limit DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  current_balance DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  allow_credit_sales BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_customers_company_code UNIQUE (company_id, customer_code),
  CONSTRAINT chk_customers_credit_limit CHECK (credit_limit >= 0)
);

CREATE INDEX IF NOT EXISTS idx_customers_company_active ON public.customers (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers (email);

-- 5. customer_credits
CREATE TABLE IF NOT EXISTS public.customer_credits (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  source_document_type VARCHAR(50) NOT NULL,
  source_document_id BIGINT NOT NULL,
  original_amount DECIMAL(18, 4) NOT NULL,
  remaining_amount DECIMAL(18, 4) NOT NULL,
  expiry_date DATE,
  status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_customer_credits_amounts CHECK (original_amount > 0 AND remaining_amount >= 0 AND remaining_amount <= original_amount)
);

CREATE INDEX IF NOT EXISTS idx_customer_credits_lookup ON public.customer_credits (company_id, customer_id, status);

-- 6. pos_terminals
CREATE TABLE IF NOT EXISTS public.pos_terminals (
  id TEXT PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  assigned_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  terminal_code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  receipt_header TEXT,
  receipt_footer TEXT,
  ip_address VARCHAR(45),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_terminals_store_code UNIQUE (store_id, terminal_code)
);

CREATE INDEX IF NOT EXISTS idx_pos_terminals_branch ON public.pos_terminals (company_id, branch_id, is_active);

-- 7. document_sequences
CREATE TABLE IF NOT EXISTS public.document_sequences (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT REFERENCES public.branches(id) ON DELETE RESTRICT,
  terminal_id TEXT REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  document_type VARCHAR(50) NOT NULL,
  prefix VARCHAR(20) NOT NULL,
  suffix VARCHAR(20),
  current_val BIGINT NOT NULL DEFAULT 0,
  padding_length INTEGER NOT NULL DEFAULT 6,
  yearly_reset BOOLEAN NOT NULL DEFAULT true,
  last_reset_year INTEGER,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_document_sequences_scope UNIQUE (company_id, branch_id, terminal_id, document_type),
  CONSTRAINT chk_document_sequences_val CHECK (current_val >= 0 AND padding_length >= 1)
);

CREATE INDEX IF NOT EXISTS idx_document_sequences_type ON public.document_sequences (company_id, document_type);

-- 8. pos_sessions
CREATE TABLE IF NOT EXISTS public.pos_sessions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  cashier_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  opened_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMPTZ(6),
  status "PosSessionStatus" NOT NULL DEFAULT 'OPEN',
  opening_float DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  expected_cash DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  actual_cash DECIMAL(18, 4),
  cash_variance DECIMAL(18, 4),
  total_sales DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  total_returns DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  closing_notes TEXT,
  reconciled_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reconciled_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_sessions_float CHECK (opening_float >= 0)
);

CREATE INDEX IF NOT EXISTS idx_pos_sessions_terminal_status ON public.pos_sessions (terminal_id, status);
CREATE INDEX IF NOT EXISTS idx_pos_sessions_cashier_opened ON public.pos_sessions (cashier_employee_id, opened_at);

-- 9. sales_orders
CREATE TABLE IF NOT EXISTS public.sales_orders (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_number VARCHAR(50) NOT NULL,
  order_date DATE NOT NULL,
  delivery_date DATE,
  status "SalesOrderStatus" NOT NULL DEFAULT 'DRAFT',
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  exchange_rate DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  subtotal DECIMAL(18, 4) NOT NULL,
  discount_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  tax_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  grand_total DECIMAL(18, 4) NOT NULL,
  notes TEXT,
  created_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_orders_company_number UNIQUE (company_id, order_number),
  CONSTRAINT chk_sales_orders_totals CHECK (subtotal >= 0 AND discount_total >= 0 AND tax_total >= 0 AND grand_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_orders_company_branch_status ON public.sales_orders (company_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer_date ON public.sales_orders (customer_id, order_date);

-- 10. sales_order_lines
CREATE TABLE IF NOT EXISTS public.sales_order_lines (
  id BIGSERIAL PRIMARY KEY,
  sales_order_id BIGINT NOT NULL REFERENCES public.sales_orders(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  ordered_quantity DECIMAL(18, 4) NOT NULL,
  fulfilled_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  reserved_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  unit_price DECIMAL(18, 4) NOT NULL,
  discount_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(18, 4) NOT NULL,
  CONSTRAINT chk_sales_order_lines_qty CHECK (ordered_quantity > 0 AND fulfilled_quantity >= 0 AND reserved_quantity >= 0 AND unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_order_lines_order ON public.sales_order_lines (sales_order_id);
CREATE INDEX IF NOT EXISTS idx_sales_order_lines_item_wh ON public.sales_order_lines (inventory_item_id, warehouse_id);

-- 11. sales_invoices
CREATE TABLE IF NOT EXISTS public.sales_invoices (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT REFERENCES public.stores(id) ON DELETE SET NULL,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT REFERENCES public.pos_terminals(id) ON DELETE SET NULL,
  pos_session_id BIGINT REFERENCES public.pos_sessions(id) ON DELETE SET NULL,
  sales_order_id BIGINT REFERENCES public.sales_orders(id) ON DELETE SET NULL,
  customer_id BIGINT REFERENCES public.customers(id) ON DELETE RESTRICT,
  invoice_number VARCHAR(50) NOT NULL,
  invoice_date DATE NOT NULL,
  status "SalesInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  payment_status "InvoicePaymentStatus" NOT NULL DEFAULT 'UNPAID',
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  exchange_rate DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  subtotal DECIMAL(18, 4) NOT NULL,
  discount_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  grand_total DECIMAL(18, 4) NOT NULL,
  paid_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  outstanding_amount DECIMAL(18, 4) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE,
  inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  cashier_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  notes TEXT,
  posted_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_invoices_company_number UNIQUE (company_id, invoice_number),
  CONSTRAINT chk_sales_invoices_totals CHECK (subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND grand_total >= 0 AND paid_amount >= 0 AND outstanding_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_invoices_company_branch_date ON public.sales_invoices (company_id, branch_id, invoice_date);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_customer_payment ON public.sales_invoices (customer_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_pos_session ON public.sales_invoices (pos_session_id);

-- 12. sales_invoice_lines
CREATE TABLE IF NOT EXISTS public.sales_invoice_lines (
  id BIGSERIAL PRIMARY KEY,
  sales_invoice_id BIGINT NOT NULL REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  batch_id BIGINT REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  quantity DECIMAL(18, 4) NOT NULL,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  unit_price DECIMAL(18, 4) NOT NULL,
  unit_cost_snapshot DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  discount_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  tax_amount DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  line_total DECIMAL(18, 4) NOT NULL,
  returned_quantity DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  CONSTRAINT chk_sales_invoice_lines_qty CHECK (quantity > 0 AND unit_price >= 0 AND returned_quantity >= 0 AND returned_quantity <= quantity)
);

CREATE INDEX IF NOT EXISTS idx_sales_invoice_lines_invoice ON public.sales_invoice_lines (sales_invoice_id);
CREATE INDEX IF NOT EXISTS idx_sales_invoice_lines_item_wh ON public.sales_invoice_lines (inventory_item_id, warehouse_id);

-- 13. sales_returns
CREATE TABLE IF NOT EXISTS public.sales_returns (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  original_sales_invoice_id BIGINT NOT NULL REFERENCES public.sales_invoices(id) ON DELETE RESTRICT,
  customer_id BIGINT REFERENCES public.customers(id) ON DELETE RESTRICT,
  return_number VARCHAR(50) NOT NULL,
  return_date DATE NOT NULL,
  status "SalesReturnStatus" NOT NULL DEFAULT 'DRAFT',
  total_refund_amount DECIMAL(18, 4) NOT NULL,
  is_refunded BOOLEAN NOT NULL DEFAULT false,
  idempotency_key VARCHAR(128) UNIQUE,
  inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  created_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_returns_company_number UNIQUE (company_id, return_number),
  CONSTRAINT chk_sales_returns_total CHECK (total_refund_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_returns_company_branch_status ON public.sales_returns (company_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_returns_original_invoice ON public.sales_returns (original_sales_invoice_id);

-- 14. sales_return_lines
CREATE TABLE IF NOT EXISTS public.sales_return_lines (
  id BIGSERIAL PRIMARY KEY,
  sales_return_id BIGINT NOT NULL REFERENCES public.sales_returns(id) ON DELETE CASCADE,
  sales_invoice_line_id BIGINT NOT NULL REFERENCES public.sales_invoice_lines(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  quantity DECIMAL(18, 4) NOT NULL,
  condition "ReturnProductCondition" NOT NULL,
  disposition "ReturnDisposition" NOT NULL,
  destination_warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  destination_location_id BIGINT REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  original_unit_price DECIMAL(18, 4) NOT NULL,
  refund_tax_amount DECIMAL(18, 4) NOT NULL,
  refund_line_total DECIMAL(18, 4) NOT NULL,
  reason_notes TEXT,
  CONSTRAINT chk_sales_return_lines_qty CHECK (quantity > 0 AND original_unit_price >= 0 AND refund_line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_return_lines_return ON public.sales_return_lines (sales_return_id);
CREATE INDEX IF NOT EXISTS idx_sales_return_lines_invoice_line ON public.sales_return_lines (sales_invoice_line_id);

-- 15. sales_return_inspections
CREATE TABLE IF NOT EXISTS public.sales_return_inspections (
  id BIGSERIAL PRIMARY KEY,
  sales_return_id BIGINT NOT NULL REFERENCES public.sales_returns(id) ON DELETE CASCADE,
  sales_return_line_id BIGINT NOT NULL REFERENCES public.sales_return_lines(id) ON DELETE CASCADE,
  inspector_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  inspection_date TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  condition "ReturnProductCondition" NOT NULL,
  recommended_disposition "ReturnDisposition" NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sales_return_inspections_return ON public.sales_return_inspections (sales_return_id);
CREATE INDEX IF NOT EXISTS idx_sales_return_inspections_line ON public.sales_return_inspections (sales_return_line_id);

-- 16. sales_exchanges
CREATE TABLE IF NOT EXISTS public.sales_exchanges (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_return_id BIGINT NOT NULL UNIQUE REFERENCES public.sales_returns(id) ON DELETE RESTRICT,
  replacement_invoice_id BIGINT NOT NULL UNIQUE REFERENCES public.sales_invoices(id) ON DELETE RESTRICT,
  return_credit_amount DECIMAL(18, 4) NOT NULL,
  replacement_total_amount DECIMAL(18, 4) NOT NULL,
  net_difference DECIMAL(18, 4) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sales_exchanges_company_created ON public.sales_exchanges (company_id, created_at);

-- 17. purchase_returns
CREATE TABLE IF NOT EXISTS public.purchase_returns (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  purchase_order_id BIGINT REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  purchase_receipt_id BIGINT NOT NULL REFERENCES public.purchase_receipts(id) ON DELETE RESTRICT,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  return_number VARCHAR(50) NOT NULL,
  return_date DATE NOT NULL,
  status "PurchaseReturnStatus" NOT NULL DEFAULT 'DRAFT',
  total_cost DECIMAL(18, 4) NOT NULL,
  supplier_credit_note_ref VARCHAR(100),
  idempotency_key VARCHAR(128) UNIQUE,
  inventory_transaction_id BIGINT UNIQUE REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
  created_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_purchase_returns_company_number UNIQUE (company_id, return_number),
  CONSTRAINT chk_purchase_returns_total CHECK (total_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_purchase_returns_company_branch_status ON public.purchase_returns (company_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_receipt ON public.purchase_returns (purchase_receipt_id);
CREATE INDEX IF NOT EXISTS idx_purchase_returns_supplier_date ON public.purchase_returns (supplier_id, return_date);

-- 18. purchase_return_lines
CREATE TABLE IF NOT EXISTS public.purchase_return_lines (
  id BIGSERIAL PRIMARY KEY,
  purchase_return_id BIGINT NOT NULL REFERENCES public.purchase_returns(id) ON DELETE CASCADE,
  purchase_receipt_line_id BIGINT NOT NULL REFERENCES public.purchase_receipt_lines(id) ON DELETE RESTRICT,
  inventory_item_id BIGINT NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  quantity DECIMAL(18, 4) NOT NULL,
  unit_cost DECIMAL(18, 4) NOT NULL,
  line_total DECIMAL(18, 4) NOT NULL,
  reason TEXT,
  CONSTRAINT chk_purchase_return_lines_qty CHECK (quantity > 0 AND unit_cost >= 0 AND line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_purchase_return_lines_return ON public.purchase_return_lines (purchase_return_id);
CREATE INDEX IF NOT EXISTS idx_purchase_return_lines_receipt_line ON public.purchase_return_lines (purchase_receipt_line_id);

-- 19. payment_transactions
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  payment_number VARCHAR(50) NOT NULL,
  payment_type "PaymentTransactionType" NOT NULL,
  payment_method "PaymentMethod" NOT NULL,
  customer_id BIGINT REFERENCES public.customers(id) ON DELETE RESTRICT,
  supplier_id BIGINT REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  pos_session_id BIGINT REFERENCES public.pos_sessions(id) ON DELETE SET NULL,
  amount DECIMAL(18, 4) NOT NULL,
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  exchange_rate DECIMAL(18, 6) NOT NULL DEFAULT 1.000000,
  payment_reference VARCHAR(100),
  status "PaymentTransactionStatus" NOT NULL DEFAULT 'COMPLETED',
  idempotency_key VARCHAR(128) UNIQUE,
  reversed_payment_id BIGINT UNIQUE REFERENCES public.payment_transactions(id) ON DELETE RESTRICT,
  received_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_payment_transactions_company_number UNIQUE (company_id, payment_number),
  CONSTRAINT chk_payment_transactions_amount CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_branch_type_created ON public.payment_transactions (company_id, branch_id, payment_type, created_at);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_customer_status ON public.payment_transactions (customer_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_supplier_status ON public.payment_transactions (supplier_id, status);

-- 20. pos_session_cash_movements (created after payment_transactions for FK)
CREATE TABLE IF NOT EXISTS public.pos_session_cash_movements (
  id BIGSERIAL PRIMARY KEY,
  pos_session_id BIGINT NOT NULL REFERENCES public.pos_sessions(id) ON DELETE CASCADE,
  movement_type "CashMovementType" NOT NULL,
  amount DECIMAL(18, 4) NOT NULL,
  payment_transaction_id BIGINT REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  reason TEXT,
  authorized_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_session_cash_movements_amount CHECK (amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_pos_session_cash_movements_session ON public.pos_session_cash_movements (pos_session_id, created_at);

-- 21. payment_allocations
CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id BIGSERIAL PRIMARY KEY,
  payment_transaction_id BIGINT NOT NULL REFERENCES public.payment_transactions(id) ON DELETE CASCADE,
  sales_invoice_id BIGINT REFERENCES public.sales_invoices(id) ON DELETE RESTRICT,
  purchase_return_id BIGINT REFERENCES public.purchase_returns(id) ON DELETE RESTRICT,
  allocated_amount DECIMAL(18, 4) NOT NULL,
  allocated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_payment_allocations_amount CHECK (allocated_amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment ON public.payment_allocations (payment_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_invoice ON public.payment_allocations (sales_invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_purchase_return ON public.payment_allocations (purchase_return_id);

-- 22. refund_transactions
CREATE TABLE IF NOT EXISTS public.refund_transactions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  payment_transaction_id BIGINT NOT NULL UNIQUE REFERENCES public.payment_transactions(id) ON DELETE RESTRICT,
  sales_return_id BIGINT REFERENCES public.sales_returns(id) ON DELETE SET NULL,
  refund_reason TEXT,
  approved_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approved_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_refund_transactions_company_approved ON public.refund_transactions (company_id, approved_at);
CREATE INDEX IF NOT EXISTS idx_refund_transactions_return ON public.refund_transactions (sales_return_id);

-- 23. invoice_templates
CREATE TABLE IF NOT EXISTS public.invoice_templates (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  template_name VARCHAR(100) NOT NULL,
  document_type VARCHAR(50) NOT NULL,
  layout_format "DocumentLayoutFormat" NOT NULL,
  logo_url VARCHAR(255),
  header_text TEXT,
  footer_text TEXT,
  return_policy_text TEXT,
  show_tax_breakdown BOOLEAN NOT NULL DEFAULT true,
  show_qr_code BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invoice_templates_company_type ON public.invoice_templates (company_id, document_type, is_default);

-- 24. document_print_logs
CREATE TABLE IF NOT EXISTS public.document_print_logs (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  document_type VARCHAR(50) NOT NULL,
  document_id BIGINT NOT NULL,
  template_id BIGINT REFERENCES public.invoice_templates(id) ON DELETE SET NULL,
  print_type "PrintType" NOT NULL,
  copy_count INTEGER NOT NULL DEFAULT 1,
  printer_name VARCHAR(100),
  printed_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  printed_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  print_status VARCHAR(30) NOT NULL DEFAULT 'SUCCESS',
  CONSTRAINT chk_document_print_logs_copies CHECK (copy_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_document_print_logs_doc ON public.document_print_logs (document_type, document_id);
CREATE INDEX IF NOT EXISTS idx_document_print_logs_printed_at ON public.document_print_logs (printed_at);

-- 25. Immutability Trigger on document_print_logs
CREATE OR REPLACE FUNCTION public.prevent_document_print_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'document_print_logs is an append-only immutable audit table. UPDATE and DELETE are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_document_print_log_mutation ON public.document_print_logs;
CREATE TRIGGER trg_prevent_document_print_log_mutation
  BEFORE UPDATE OR DELETE ON public.document_print_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_document_print_log_mutation();

