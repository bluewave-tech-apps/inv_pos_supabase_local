-- Migration: 20261109000003_suppliers_module_foundation
-- Description: Supplier Management Module foundational schema, tables, foreign keys, and indexes.

-- 1. Supplier Categories
CREATE TABLE IF NOT EXISTS public.supplier_categories (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_supplier_categories_company_code UNIQUE (company_id, code)
);
CREATE INDEX IF NOT EXISTS idx_supplier_categories_company_active ON public.supplier_categories (company_id, is_active);

-- 2. Enhance Suppliers Master Table
ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS supplier_type VARCHAR(30) NOT NULL DEFAULT 'COMPANY',
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES public.supplier_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(20) NOT NULL DEFAULT 'CREDIT',
  ADD COLUMN IF NOT EXISTS credit_period_days INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS credit_rating VARCHAR(20),
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS compliance_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS evaluation_score DECIMAL(5, 2),
  ADD COLUMN IF NOT EXISTS evaluation_grade VARCHAR(5),
  ADD COLUMN IF NOT EXISTS website VARCHAR(255),
  ADD COLUMN IF NOT EXISTS email VARCHAR(150),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_suppliers_company_status ON public.suppliers (company_id, status);
CREATE INDEX IF NOT EXISTS idx_suppliers_company_category ON public.suppliers (company_id, category_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_company_compliance ON public.suppliers (company_id, compliance_status);

-- 3. Enhance Supplier Contacts Table
ALTER TABLE public.supplier_contacts
  ADD COLUMN IF NOT EXISTS department VARCHAR(100),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 4. Supplier Status History (Immutable lifecycle audit log)
CREATE TABLE IF NOT EXISTS public.supplier_status_history (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  from_status VARCHAR(30) NOT NULL,
  to_status VARCHAR(30) NOT NULL,
  reason TEXT NOT NULL,
  changed_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_status_history_supplier_created ON public.supplier_status_history (supplier_id, created_at);

-- 5. Supplier Categorized Addresses
CREATE TABLE IF NOT EXISTS public.supplier_addresses (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL,
  address_line_1 VARCHAR(255) NOT NULL,
  address_line_2 VARCHAR(255),
  city VARCHAR(100) NOT NULL,
  state_region VARCHAR(100),
  postal_code VARCHAR(30),
  country_id SMALLINT NOT NULL REFERENCES public.countries(id) ON DELETE RESTRICT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_addresses_supplier_type_default ON public.supplier_addresses (supplier_id, type, is_default);

-- 6. Supplier Encrypted Bank Accounts
CREATE TABLE IF NOT EXISTS public.supplier_bank_accounts (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  bank_name VARCHAR(150) NOT NULL,
  account_holder VARCHAR(150) NOT NULL,
  account_number_encrypted TEXT NOT NULL,
  account_number_masked VARCHAR(50) NOT NULL,
  iban_encrypted TEXT,
  iban_masked VARCHAR(50),
  swift_bic VARCHAR(20),
  branch_code VARCHAR(50),
  currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE SET NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  verified_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_bank_accounts_primary ON public.supplier_bank_accounts (supplier_id, is_primary);
CREATE INDEX IF NOT EXISTS idx_supplier_bank_accounts_verification ON public.supplier_bank_accounts (supplier_id, verification_status);

-- 7. Supplier Product Catalog Association
CREATE TABLE IF NOT EXISTS public.supplier_products (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE CASCADE,
  supplier_sku VARCHAR(100),
  supplier_barcode VARCHAR(100),
  purchase_uom_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  min_order_quantity DECIMAL(18, 4) NOT NULL DEFAULT 1.0000,
  lead_time_days INTEGER NOT NULL DEFAULT 7,
  is_preferred BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_supplier_products_supplier_product_variant UNIQUE (supplier_id, product_id, variant_id)
);
CREATE INDEX IF NOT EXISTS idx_supplier_products_product_preferred ON public.supplier_products (product_id, is_preferred);
CREATE INDEX IF NOT EXISTS idx_supplier_products_supplier_active ON public.supplier_products (supplier_id, is_active);

-- 8. Effective-Dated Tiered Pricing Schedules
CREATE TABLE IF NOT EXISTS public.supplier_product_prices (
  id BIGSERIAL PRIMARY KEY,
  supplier_product_id BIGINT NOT NULL REFERENCES public.supplier_products(id) ON DELETE CASCADE,
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  effective_from TIMESTAMPTZ(6) NOT NULL,
  effective_to TIMESTAMPTZ(6),
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_product_prices_active_range ON public.supplier_product_prices (supplier_product_id, effective_from, effective_to, is_active);

-- 9. Tiered Price Breaks
CREATE TABLE IF NOT EXISTS public.supplier_price_breaks (
  id BIGSERIAL PRIMARY KEY,
  price_id BIGINT NOT NULL REFERENCES public.supplier_product_prices(id) ON DELETE CASCADE,
  min_quantity DECIMAL(18, 4) NOT NULL,
  max_quantity DECIMAL(18, 4),
  unit_price DECIMAL(18, 4) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_price_breaks_price_min_qty ON public.supplier_price_breaks (price_id, min_quantity);

-- 10. Compliance Documents
CREATE TABLE IF NOT EXISTS public.supplier_documents (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  document_type VARCHAR(50) NOT NULL,
  document_number VARCHAR(100),
  file_key VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  issue_date DATE,
  expiration_date DATE,
  is_mandatory BOOLEAN NOT NULL DEFAULT false,
  verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  verified_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ(6),
  rejection_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_documents_supplier_type ON public.supplier_documents (supplier_id, document_type);
CREATE INDEX IF NOT EXISTS idx_supplier_documents_expiration_status ON public.supplier_documents (expiration_date, verification_status);

-- 11. Idempotent Expiration Alerts
CREATE TABLE IF NOT EXISTS public.supplier_document_alerts (
  id BIGSERIAL PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES public.supplier_documents(id) ON DELETE CASCADE,
  alert_type VARCHAR(30) NOT NULL,
  target_date DATE NOT NULL,
  sent_at TIMESTAMPTZ(6),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  error_details TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_supplier_document_alerts_document_type UNIQUE (document_id, alert_type)
);
CREATE INDEX IF NOT EXISTS idx_supplier_document_alerts_target_status ON public.supplier_document_alerts (target_date, status);

-- 12. Supplier Evaluations & Scorecards
CREATE TABLE IF NOT EXISTS public.supplier_evaluations (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  evaluation_type VARCHAR(30) NOT NULL DEFAULT 'AUTOMATED',
  overall_score DECIMAL(5, 2) NOT NULL,
  grade VARCHAR(5) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  evaluator_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  notes TEXT,
  completed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_evaluations_supplier_period ON public.supplier_evaluations (supplier_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_supplier_evaluations_score_grade ON public.supplier_evaluations (overall_score, grade);

-- 13. Evaluation Scoring Items
CREATE TABLE IF NOT EXISTS public.supplier_evaluation_items (
  id BIGSERIAL PRIMARY KEY,
  evaluation_id BIGINT NOT NULL REFERENCES public.supplier_evaluations(id) ON DELETE CASCADE,
  criterion_name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  weight_percent DECIMAL(5, 2) NOT NULL,
  target_score DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
  actual_score DECIMAL(5, 2) NOT NULL,
  weighted_score DECIMAL(5, 2) NOT NULL,
  commentary TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_supplier_evaluation_items_category ON public.supplier_evaluation_items (evaluation_id, category);

