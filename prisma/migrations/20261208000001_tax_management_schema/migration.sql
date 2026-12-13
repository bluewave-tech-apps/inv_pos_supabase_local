-- =============================================================================
-- Migration: 20261208000001_tax_management_schema
-- Feature: 023-tax-management-module
-- Description: Additive schema extensions on taxes, tax_rates, product_variants,
--              sales_order_lines, sales_invoice_lines, sales_return_lines,
--              refund_items, plus 9 new UUID-PK Tax Management tables and
--              safe backfill of legacy product/variant tax assignments.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Create additive enums idempotently
DO $$ BEGIN CREATE TYPE public."TaxCalculationMethod" AS ENUM ('PERCENTAGE', 'FIXED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxAssignmentMode" AS ENUM ('INHERIT', 'OVERRIDE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxPricingMode" AS ENUM ('EXCLUSIVE', 'INCLUSIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxRoundingMethod" AS ENUM ('HALF_UP', 'HALF_EVEN', 'UP', 'DOWN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxRoundingLevel" AS ENUM ('LINE', 'DOCUMENT_TAX_SUMMARY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxZeroValueFixedPolicy" AS ENUM ('WAIVE', 'APPLY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxRuleActionType" AS ENUM ('ADD_TAX', 'REPLACE_TAXES', 'EXEMPT_TAX', 'EXEMPT_ALL', 'OVERRIDE_RATE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxRuleConflictPolicy" AS ENUM ('USE_HIGHEST_PRIORITY', 'COMBINE', 'STOP_ON_FIRST_MATCH', 'FAIL_ON_CONFLICT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxApprovalStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'REVOKED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxExemptionScope" AS ENUM ('ALL_TAXES', 'SPECIFIC_TAX', 'TAX_CATEGORY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public."TaxAuditAction" AS ENUM (
  'CREATE',
  'UPDATE',
  'DEACTIVATE',
  'RATE_ADD',
  'RATE_UPDATE',
  'GROUP_UPDATE',
  'ASSIGNMENT_UPDATE',
  'RULE_CREATE',
  'RULE_UPDATE',
  'RULE_APPROVE',
  'RULE_REJECT',
  'EXEMPTION_CREATE',
  'EXEMPTION_APPROVE',
  'EXEMPTION_REJECT',
  'EXEMPTION_REVOKE',
  'SETTINGS_UPDATE',
  'OVERRIDE_REQUEST',
  'OVERRIDE_APPROVE',
  'OVERRIDE_REJECT'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TYPE public."PosApprovalOperationType" ADD VALUE IF NOT EXISTS 'TAX_OVERRIDE';

-- 2. Extend existing `taxes` table in place
ALTER TABLE public.taxes
  ADD COLUMN IF NOT EXISTS public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS company_id BIGINT NULL,
  ADD COLUMN IF NOT EXISTS description TEXT NULL,
  ADD COLUMN IF NOT EXISTS calculation_method public."TaxCalculationMethod" NOT NULL DEFAULT 'PERCENTAGE',
  ADD COLUMN IF NOT EXISTS calculation_sequence INT NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6) NULL;

ALTER TABLE public.taxes ALTER COLUMN jurisdiction_id DROP NOT NULL;

-- Backfill company_id safely from referencing products/variants, falling back to first company
UPDATE public.taxes t
SET company_id = COALESCE(
  (SELECT p.company_id FROM public.products p WHERE p.default_tax_id = t.id ORDER BY p.id LIMIT 1),
  (SELECT pv.company_id FROM public.product_variants pv WHERE pv.tax_id = t.id ORDER BY pv.id LIMIT 1),
  (SELECT c.id FROM public.companies c ORDER BY c.id LIMIT 1)
)
WHERE t.company_id IS NULL;

-- Only enforce NOT NULL when rows exist or table is empty
ALTER TABLE public.taxes ALTER COLUMN company_id SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.taxes ADD CONSTRAINT fk_taxes_company FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.taxes ADD CONSTRAINT uq_taxes_public_id UNIQUE (public_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.taxes ADD CONSTRAINT chk_taxes_calculation_sequence CHECK (calculation_sequence >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.taxes DROP CONSTRAINT IF EXISTS uq_taxes_jurisdiction_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_taxes_company_code_active
  ON public.taxes(company_id, code)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_taxes_company_active_seq
  ON public.taxes(company_id, is_active, calculation_sequence);

-- 3. Extend existing `tax_rates` table in place
ALTER TABLE public.tax_rates
  ADD COLUMN IF NOT EXISTS public_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS company_id BIGINT NULL,
  ADD COLUMN IF NOT EXISTS fixed_amount NUMERIC(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS currency_id SMALLINT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now();

UPDATE public.tax_rates tr
SET company_id = t.company_id
FROM public.taxes t
WHERE tr.tax_id = t.id
  AND tr.company_id IS NULL;

ALTER TABLE public.tax_rates ALTER COLUMN company_id SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.tax_rates ADD CONSTRAINT fk_tax_rates_company FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.tax_rates ADD CONSTRAINT uq_tax_rates_public_id UNIQUE (public_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.tax_rates DROP CONSTRAINT IF EXISTS chk_tax_rates_percentage;
ALTER TABLE public.tax_rates ADD CONSTRAINT chk_tax_rates_percentage CHECK (rate >= 0.0 AND rate <= 100.0);

DO $$ BEGIN
  ALTER TABLE public.tax_rates ADD CONSTRAINT chk_tax_rates_fixed_amount CHECK (fixed_amount IS NULL OR fixed_amount >= 0.0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Recreate GiST overlap exclusion filtered to active rates only
ALTER TABLE public.tax_rates DROP CONSTRAINT IF EXISTS uq_tax_rate_period_exclude;
ALTER TABLE public.tax_rates
  ADD CONSTRAINT uq_tax_rate_period_exclude
  EXCLUDE USING gist (
    tax_id WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
  ) WHERE (is_active = true);

CREATE INDEX IF NOT EXISTS idx_tax_rates_company_tax_from
  ON public.tax_rates(company_id, tax_id, effective_from DESC);

-- 4. Additive columns on existing catalog and transaction tables
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS tax_assignment_mode public."TaxAssignmentMode" NOT NULL DEFAULT 'INHERIT';

ALTER TABLE public.sales_order_lines
  ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NULL;

ALTER TABLE public.sales_invoice_lines
  ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_rate_effective NUMERIC(9, 6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN IF NOT EXISTS tax_calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NULL;

ALTER TABLE public.sales_return_lines
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NULL;

ALTER TABLE public.refund_items
  ADD COLUMN IF NOT EXISTS tax_snapshot JSONB NULL;

-- 5. New UUID-PK Tax Management Tables

CREATE TABLE IF NOT EXISTS public.tax_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_tax_groups_company_code UNIQUE (company_id, code)
);

CREATE INDEX IF NOT EXISTS idx_tax_groups_company_active ON public.tax_groups(company_id, is_active);

CREATE TABLE IF NOT EXISTS public.tax_group_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  tax_group_id UUID NOT NULL REFERENCES public.tax_groups(id) ON DELETE CASCADE,
  tax_id BIGINT NOT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  sequence INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_tax_group_items_group_tax UNIQUE (tax_group_id, tax_id),
  CONSTRAINT chk_tax_group_items_sequence CHECK (sequence >= 0)
);

CREATE INDEX IF NOT EXISTS idx_tax_group_items_lookup ON public.tax_group_items(company_id, tax_group_id, sequence);

CREATE TABLE IF NOT EXISTS public.tax_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE RESTRICT,
  default_pricing_mode public."TaxPricingMode" NOT NULL DEFAULT 'EXCLUSIVE',
  rounding_method public."TaxRoundingMethod" NOT NULL DEFAULT 'HALF_UP',
  rounding_precision SMALLINT NOT NULL DEFAULT 2,
  rounding_level public."TaxRoundingLevel" NOT NULL DEFAULT 'LINE',
  zero_value_fixed_tax_policy public."TaxZeroValueFixedPolicy" NOT NULL DEFAULT 'WAIVE',
  rule_conflict_policy public."TaxRuleConflictPolicy" NOT NULL DEFAULT 'USE_HIGHEST_PRIORITY',
  allow_manual_tax_override BOOLEAN NOT NULL DEFAULT false,
  require_override_approval BOOLEAN NOT NULL DEFAULT true,
  require_exemption_approval BOOLEAN NOT NULL DEFAULT true,
  allow_self_approval_exemption BOOLEAN NOT NULL DEFAULT false,
  allow_self_approval_override BOOLEAN NOT NULL DEFAULT false,
  default_tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_tax_settings_rounding_precision CHECK (rounding_precision BETWEEN 0 AND 4)
);

CREATE TABLE IF NOT EXISTS public.tax_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  priority INT NOT NULL DEFAULT 100,
  action_type public."TaxRuleActionType" NOT NULL,
  target_tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  target_tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT,
  override_rate NUMERIC(9, 6) NULL,
  override_fixed_amount NUMERIC(18, 4) NULL,
  conditions JSONB NOT NULL,
  effective_from DATE NOT NULL,
  effective_to DATE NULL,
  approval_status public."TaxApprovalStatus" NOT NULL DEFAULT 'APPROVED',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6) NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_tax_rules_company_code UNIQUE (company_id, code),
  CONSTRAINT chk_tax_rules_dates CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT chk_tax_rules_override_rate CHECK (override_rate IS NULL OR (override_rate >= 0.0 AND override_rate <= 100.0)),
  CONSTRAINT chk_tax_rules_override_fixed CHECK (override_fixed_amount IS NULL OR override_fixed_amount >= 0.0)
);

CREATE INDEX IF NOT EXISTS idx_tax_rules_eval ON public.tax_rules(company_id, is_active, approval_status, priority DESC);
CREATE INDEX IF NOT EXISTS idx_tax_rules_conditions_gin ON public.tax_rules USING gin (conditions);

CREATE TABLE IF NOT EXISTS public.tax_exemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_group_id BIGINT NULL REFERENCES public.customer_groups(id) ON DELETE RESTRICT,
  certificate_number VARCHAR(100) NOT NULL,
  exemption_scope public."TaxExemptionScope" NOT NULL DEFAULT 'ALL_TAXES',
  tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  tax_category_id SMALLINT NULL REFERENCES public.tax_categories(id) ON DELETE RESTRICT,
  valid_from DATE NOT NULL,
  valid_to DATE NULL,
  approval_status public."TaxApprovalStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  reason TEXT NOT NULL,
  requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approved_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6) NULL,
  revoked_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ(6) NULL,
  revocation_reason TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_tax_exemptions_company_cert UNIQUE (company_id, certificate_number),
  CONSTRAINT chk_tax_exemptions_target CHECK (customer_id IS NOT NULL OR customer_group_id IS NOT NULL),
  CONSTRAINT chk_tax_exemptions_dates CHECK (valid_to IS NULL OR valid_to > valid_from),
  CONSTRAINT chk_tax_exemptions_scope CHECK (
    (exemption_scope = 'ALL_TAXES' AND tax_id IS NULL AND tax_category_id IS NULL)
    OR (exemption_scope = 'SPECIFIC_TAX' AND tax_id IS NOT NULL)
    OR (exemption_scope = 'TAX_CATEGORY' AND tax_category_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_tax_exemptions_customer ON public.tax_exemptions(company_id, customer_id, approval_status, is_active);
CREATE INDEX IF NOT EXISTS idx_tax_exemptions_group ON public.tax_exemptions(company_id, customer_group_id, approval_status, is_active);

CREATE TABLE IF NOT EXISTS public.product_taxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT,
  priority INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_product_taxes_xor CHECK ((tax_id IS NOT NULL AND tax_group_id IS NULL) OR (tax_id IS NULL AND tax_group_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_taxes_product_tax ON public.product_taxes(product_id, tax_id) WHERE tax_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_taxes_product_group ON public.product_taxes(product_id, tax_group_id) WHERE tax_group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_product_taxes_lookup ON public.product_taxes(company_id, product_id, is_active, priority);

CREATE TABLE IF NOT EXISTS public.variant_taxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  product_variant_id BIGINT NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT,
  priority INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_variant_taxes_xor CHECK ((tax_id IS NOT NULL AND tax_group_id IS NULL) OR (tax_id IS NULL AND tax_group_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_variant_taxes_variant_tax ON public.variant_taxes(product_variant_id, tax_id) WHERE tax_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_variant_taxes_variant_group ON public.variant_taxes(product_variant_id, tax_group_id) WHERE tax_group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_variant_taxes_lookup ON public.variant_taxes(company_id, product_variant_id, is_active, priority);

CREATE TABLE IF NOT EXISTS public.transaction_line_taxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  document_type VARCHAR(30) NOT NULL,
  sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE CASCADE,
  sales_invoice_line_id BIGINT NULL REFERENCES public.sales_invoice_lines(id) ON DELETE CASCADE,
  sales_return_line_id BIGINT NULL REFERENCES public.sales_return_lines(id) ON DELETE CASCADE,
  refund_item_id BIGINT NULL REFERENCES public.refund_items(id) ON DELETE CASCADE,
  source_transaction_line_tax_id UUID NULL REFERENCES public.transaction_line_taxes(id) ON DELETE RESTRICT,
  tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT,
  tax_rate_id BIGINT NULL REFERENCES public.tax_rates(id) ON DELETE RESTRICT,
  tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT,
  tax_rule_id UUID NULL REFERENCES public.tax_rules(id) ON DELETE RESTRICT,
  tax_exemption_id UUID NULL REFERENCES public.tax_exemptions(id) ON DELETE RESTRICT,
  tax_code VARCHAR(40) NOT NULL,
  tax_name VARCHAR(150) NOT NULL,
  tax_type_code VARCHAR(30) NOT NULL,
  applied_rate NUMERIC(9, 6) NOT NULL DEFAULT 0.000000,
  fixed_amount NUMERIC(18, 4) NULL,
  calculation_method public."TaxCalculationMethod" NOT NULL,
  is_compound BOOLEAN NOT NULL DEFAULT false,
  calculation_sequence INT NOT NULL DEFAULT 100,
  pricing_mode public."TaxPricingMode" NOT NULL,
  currency_code VARCHAR(10) NOT NULL,
  taxable_amount NUMERIC(18, 4) NOT NULL,
  tax_amount NUMERIC(18, 4) NOT NULL,
  exempted_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000,
  is_exempt BOOLEAN NOT NULL DEFAULT false,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0',
  is_locked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_transaction_line_taxes_single_parent CHECK (
    ((sales_order_line_id IS NOT NULL)::int
     + (sales_invoice_line_id IS NOT NULL)::int
     + (sales_return_line_id IS NOT NULL)::int
     + (refund_item_id IS NOT NULL)::int) = 1
  )
);

CREATE INDEX IF NOT EXISTS idx_tlt_company_doc_created ON public.transaction_line_taxes(company_id, document_type, created_at);
CREATE INDEX IF NOT EXISTS idx_tlt_sales_order_line ON public.transaction_line_taxes(sales_order_line_id);
CREATE INDEX IF NOT EXISTS idx_tlt_sales_invoice_line ON public.transaction_line_taxes(sales_invoice_line_id);
CREATE INDEX IF NOT EXISTS idx_tlt_sales_return_line ON public.transaction_line_taxes(sales_return_line_id);
CREATE INDEX IF NOT EXISTS idx_tlt_refund_item ON public.transaction_line_taxes(refund_item_id);
CREATE INDEX IF NOT EXISTS idx_tlt_tax ON public.transaction_line_taxes(tax_id);
CREATE INDEX IF NOT EXISTS idx_tlt_source_snapshot ON public.transaction_line_taxes(source_transaction_line_tax_id);

CREATE TABLE IF NOT EXISTS public.tax_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  actor_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  action public."TaxAuditAction" NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  before_state JSONB NULL,
  after_state JSONB NULL,
  reason TEXT NULL,
  correlation_id VARCHAR(100) NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tax_audit_entity ON public.tax_audit_logs(company_id, entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_audit_action ON public.tax_audit_logs(company_id, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_audit_actor ON public.tax_audit_logs(actor_employee_id, created_at DESC);

-- 6. Safe Backfill of legacy product/variant tax columns
INSERT INTO public.product_taxes (company_id, product_id, tax_id, priority, is_active)
SELECT p.company_id, p.id, p.default_tax_id, 1, true
FROM public.products p
JOIN public.taxes t ON t.id = p.default_tax_id
WHERE p.default_tax_id IS NOT NULL
  AND p.company_id = t.company_id
ON CONFLICT DO NOTHING;

UPDATE public.product_variants pv
SET tax_assignment_mode = 'OVERRIDE'
WHERE pv.tax_id IS NOT NULL;

INSERT INTO public.variant_taxes (company_id, product_variant_id, tax_id, priority, is_active)
SELECT pv.company_id, pv.id, pv.tax_id, 1, true
FROM public.product_variants pv
JOIN public.taxes t ON t.id = pv.tax_id
WHERE pv.tax_id IS NOT NULL
  AND pv.company_id = t.company_id
ON CONFLICT DO NOTHING;
