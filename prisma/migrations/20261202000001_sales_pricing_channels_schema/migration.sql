-- =============================================================================
-- Migration: 20261202000001_sales_pricing_channels_schema
-- Feature: 022-sales-pricing-channels
-- Description: Additive schema extensions for Default Sales Channels per User/Role,
--              Price Override Policies, Customer-Specific Pricing Rules + Versions,
--              Minimum Selling Prices, Immutable Price Change Audit Logs,
--              Line-Bound Approvals, and Channel-Specific Promotion Scopes.
-- =============================================================================

-- 1. Enum extensions (strictly additive & idempotent)
ALTER TYPE public."PosApprovalOperationType" ADD VALUE IF NOT EXISTS 'MINIMUM_PRICE_EXCEPTION';
ALTER TYPE public."PromotionScopeType" ADD VALUE IF NOT EXISTS 'SALES_CHANNEL';

-- 2. Additive columns on existing tables

-- 2.1 companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.companies.default_sales_channel_id IS 'Company-wide fallback default sales channel when no User or Role default applies.';
CREATE INDEX IF NOT EXISTS idx_companies_default_sales_channel_id ON public.companies(default_sales_channel_id);

-- 2.2 roles
ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel_priority SMALLINT NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.roles.default_sales_channel_id IS 'Default sales channel assigned to employees holding this role.';
COMMENT ON COLUMN public.roles.channel_priority IS 'Deterministic tie-breaker when an employee holds multiple active roles with different default channels (higher wins).';
CREATE INDEX IF NOT EXISTS idx_roles_default_sales_channel_id ON public.roles(default_sales_channel_id);

-- 2.3 employees
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.employees.default_sales_channel_id IS 'Explicit user-level default sales channel (highest resolution priority).';
CREATE INDEX IF NOT EXISTS idx_employees_default_sales_channel_id ON public.employees(default_sales_channel_id);

-- 2.4 pricing_settings
ALTER TABLE public.pricing_settings
  ADD COLUMN IF NOT EXISTS customer_pricing_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS customer_pricing_requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS default_recalculation_policy VARCHAR(40) NOT NULL DEFAULT 'PROMPT_ON_OVERRIDE',
  ADD COLUMN IF NOT EXISTS missing_min_price_behavior VARCHAR(30) NOT NULL DEFAULT 'ALLOW',
  ADD COLUMN IF NOT EXISTS min_price_promo_interaction VARCHAR(40) NOT NULL DEFAULT 'BLOCK_REQUIRE_APPROVAL',
  ADD COLUMN IF NOT EXISTS free_item_min_price_policy VARCHAR(40) NOT NULL DEFAULT 'EXEMPT_APPROVED_PROMO',
  ADD COLUMN IF NOT EXISTS allow_self_approval_override BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS allow_self_approval_min_price BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS price_audit_retention_days INT NOT NULL DEFAULT 2555;

COMMENT ON COLUMN public.pricing_settings.customer_pricing_enabled IS 'Enables customer-specific pricing rules inside centralized Pricing Engine.';
COMMENT ON COLUMN public.pricing_settings.customer_pricing_requires_approval IS 'Whether new or modified customer-specific pricing rules require approval before activation.';
COMMENT ON COLUMN public.pricing_settings.default_recalculation_policy IS 'AUTO_RECALCULATE | PROMPT_ON_OVERRIDE | MANUAL_ONLY when customer or channel changes.';
COMMENT ON COLUMN public.pricing_settings.missing_min_price_behavior IS 'ALLOW | WARN | BLOCK when an item has no configured minimum selling price.';
COMMENT ON COLUMN public.pricing_settings.min_price_promo_interaction IS 'CAP_AT_MINIMUM | BLOCK_REQUIRE_APPROVAL | EXCLUDE_PROMO when a promotion reduces net unit price below minimum.';
COMMENT ON COLUMN public.pricing_settings.free_item_min_price_policy IS 'EXEMPT_APPROVED_PROMO | BLOCK_REQUIRE_APPROVAL for zero-revenue free-gift promotion lines.';
COMMENT ON COLUMN public.pricing_settings.allow_self_approval_override IS 'Dual-control toggle for manual price override approvals (default false).';
COMMENT ON COLUMN public.pricing_settings.allow_self_approval_min_price IS 'Dual-control toggle for minimum selling price exception approvals (default false).';
COMMENT ON COLUMN public.pricing_settings.price_audit_retention_days IS 'Minimum retention period in days for immutable price change audit logs (~7 years default).';

-- 2.5 promotion_scopes
ALTER TABLE public.promotion_scopes
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE;
COMMENT ON COLUMN public.promotion_scopes.sales_channel_id IS 'Optional specific SalesChannel UUID targeted or excluded when scope_type = SALES_CHANNEL.';
CREATE INDEX IF NOT EXISTS idx_promotion_scopes_version_type_channel
  ON public.promotion_scopes(promotion_version_id, scope_type, sales_channel_id);

-- 3. New Tables

-- 3.1 role_sales_channels
CREATE TABLE IF NOT EXISTS public.role_sales_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  sales_channel_id UUID NOT NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_role_sales_channels_company_role_channel UNIQUE (company_id, role_id, sales_channel_id)
);
COMMENT ON TABLE public.role_sales_channels IS 'Allowed and default sales channels assigned at the role level per company.';
CREATE INDEX IF NOT EXISTS idx_role_sales_channels_company_role ON public.role_sales_channels(company_id, role_id, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS uq_role_sales_channels_single_default
  ON public.role_sales_channels(company_id, role_id)
  WHERE is_default = TRUE AND is_active = TRUE;

-- 3.2 employee_sales_channels
CREATE TABLE IF NOT EXISTS public.employee_sales_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  sales_channel_id UUID NOT NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  valid_to TIMESTAMPTZ(6) NULL,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_employee_sales_channels_company_emp_channel UNIQUE (company_id, employee_id, sales_channel_id),
  CONSTRAINT chk_employee_sales_channels_validity CHECK (valid_to IS NULL OR valid_to > valid_from)
);
COMMENT ON TABLE public.employee_sales_channels IS 'Allowed and default sales channels assigned directly to an employee with optional validity window.';
CREATE INDEX IF NOT EXISTS idx_employee_sales_channels_company_emp ON public.employee_sales_channels(company_id, employee_id, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_sales_channels_single_default
  ON public.employee_sales_channels(company_id, employee_id)
  WHERE is_default = TRUE AND is_active = TRUE;

-- 3.3 price_override_policies
CREATE TABLE IF NOT EXISTS public.price_override_policies (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  scope_type VARCHAR(30) NOT NULL,
  sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE,
  role_id UUID NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  category_id BIGINT NULL REFERENCES public.product_categories(id) ON DELETE CASCADE,
  product_id BIGINT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  max_discount_percent DECIMAL(7, 4) NOT NULL DEFAULT 0.0000,
  max_absolute_reduction DECIMAL(18, 4) NULL,
  allow_price_increase BOOLEAN NOT NULL DEFAULT FALSE,
  allow_price_decrease BOOLEAN NOT NULL DEFAULT TRUE,
  is_hard_cap BOOLEAN NOT NULL DEFAULT FALSE,
  require_reason BOOLEAN NOT NULL DEFAULT TRUE,
  require_approval_above_limit BOOLEAN NOT NULL DEFAULT TRUE,
  approval_policy_id UUID NULL REFERENCES public.approval_policies(id) ON DELETE SET NULL,
  valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  valid_to TIMESTAMPTZ(6) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_price_override_scope_type CHECK (scope_type IN ('COMPANY', 'SALES_CHANNEL', 'ROLE', 'USER', 'PRODUCT_CATEGORY', 'PRODUCT', 'PRODUCT_VARIANT')),
  CONSTRAINT chk_price_override_max_pct CHECK (max_discount_percent >= 0 AND max_discount_percent <= 100),
  CONSTRAINT chk_price_override_max_abs CHECK (max_absolute_reduction IS NULL OR max_absolute_reduction >= 0),
  CONSTRAINT chk_price_override_validity CHECK (valid_to IS NULL OR valid_to > valid_from)
);
COMMENT ON TABLE public.price_override_policies IS 'Multi-scope price override limits with hard-cap monotonicity across Product/Variant, Category, User, Role, Channel, and Company.';
CREATE INDEX IF NOT EXISTS idx_price_override_policies_company_scope ON public.price_override_policies(company_id, scope_type, is_active);
CREATE INDEX IF NOT EXISTS idx_price_override_policies_company_emp ON public.price_override_policies(company_id, employee_id, is_active);
CREATE INDEX IF NOT EXISTS idx_price_override_policies_company_role ON public.price_override_policies(company_id, role_id, is_active);
CREATE INDEX IF NOT EXISTS idx_price_override_policies_company_product ON public.price_override_policies(company_id, product_id, product_variant_id, is_active);

-- 3.4 customer_pricing_rules & customer_pricing_rule_versions
CREATE TABLE IF NOT EXISTS public.customer_pricing_rules (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  customer_group_id BIGINT NULL REFERENCES public.customer_groups(id) ON DELETE CASCADE,
  price_list_id BIGINT NULL REFERENCES public.price_lists(id) ON DELETE SET NULL,
  sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  pricing_method VARCHAR(30) NOT NULL DEFAULT 'FIXED_PRICE',
  fixed_price DECIMAL(18, 4) NULL,
  discount_percent DECIMAL(7, 4) NULL,
  discount_amount DECIMAL(18, 4) NULL,
  min_quantity DECIMAL(18, 4) NOT NULL DEFAULT 1.0000,
  max_quantity DECIMAL(18, 4) NULL,
  priority INT NOT NULL DEFAULT 10,
  valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  valid_to TIMESTAMPTZ(6) NULL,
  approval_status VARCHAR(30) NOT NULL DEFAULT 'APPROVED',
  version_number INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NULL,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6) NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_customer_pricing_target CHECK (customer_id IS NOT NULL OR customer_group_id IS NOT NULL),
  CONSTRAINT chk_customer_pricing_method CHECK (pricing_method IN ('FIXED_PRICE', 'PERCENT_DISCOUNT', 'FIXED_DISCOUNT')),
  CONSTRAINT chk_customer_pricing_fixed_price CHECK (fixed_price IS NULL OR fixed_price > 0),
  CONSTRAINT chk_customer_pricing_discount_pct CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100)),
  CONSTRAINT chk_customer_pricing_discount_amt CHECK (discount_amount IS NULL OR discount_amount >= 0),
  CONSTRAINT chk_customer_pricing_min_qty CHECK (min_quantity > 0),
  CONSTRAINT chk_customer_pricing_max_qty CHECK (max_quantity IS NULL OR max_quantity >= min_quantity),
  CONSTRAINT chk_customer_pricing_validity CHECK (valid_to IS NULL OR valid_to > valid_from),
  CONSTRAINT chk_customer_pricing_approval_status CHECK (approval_status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'))
);
COMMENT ON TABLE public.customer_pricing_rules IS 'Negotiated customer and customer-group pricing rules evaluated inside centralized PricingResolutionService.';
CREATE INDEX IF NOT EXISTS idx_customer_pricing_rules_customer_prod
  ON public.customer_pricing_rules(company_id, customer_id, product_id, product_variant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_customer_pricing_rules_group_prod
  ON public.customer_pricing_rules(company_id, customer_group_id, product_id, product_variant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_customer_pricing_rules_channel_validity
  ON public.customer_pricing_rules(company_id, sales_channel_id, valid_from, valid_to);

CREATE TABLE IF NOT EXISTS public.customer_pricing_rule_versions (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  rule_id BIGINT NOT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE RESTRICT,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  version_number INT NOT NULL,
  change_action VARCHAR(30) NOT NULL,
  snapshot_payload JSONB NOT NULL,
  actor_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.customer_pricing_rule_versions IS 'Immutable append-only version history for every create, update, approval, or deactivation of customer_pricing_rules.';
CREATE INDEX IF NOT EXISTS idx_customer_pricing_rule_versions_rule ON public.customer_pricing_rule_versions(rule_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_customer_pricing_rule_versions_company ON public.customer_pricing_rule_versions(company_id, created_at DESC);

-- 3.5 minimum_selling_prices
CREATE TABLE IF NOT EXISTS public.minimum_selling_prices (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE,
  unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  min_selling_price DECIMAL(18, 4) NOT NULL,
  allow_variant_override BOOLEAN NOT NULL DEFAULT TRUE,
  requires_approval_below BOOLEAN NOT NULL DEFAULT TRUE,
  approval_policy_id UUID NULL REFERENCES public.approval_policies(id) ON DELETE SET NULL,
  effective_from TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ(6) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_minimum_selling_price_non_negative CHECK (min_selling_price >= 0),
  CONSTRAINT chk_minimum_selling_price_validity CHECK (effective_to IS NULL OR effective_to > effective_from)
);
COMMENT ON TABLE public.minimum_selling_prices IS 'Product, variant, and optional channel minimum selling price floors enforced on net post-discount pre-tax unit price.';
CREATE INDEX IF NOT EXISTS idx_minimum_selling_prices_lookup
  ON public.minimum_selling_prices(company_id, product_id, product_variant_id, sales_channel_id, is_active, effective_from DESC);

-- 3.6 Additive columns on sales_order_lines & sales_invoice_lines (after customer_pricing_rules exists)
ALTER TABLE public.sales_order_lines
  ADD COLUMN IF NOT EXISTS customer_pricing_rule_id BIGINT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS minimum_selling_price_snapshot DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS price_override_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS price_override_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS pricing_calculation_version VARCHAR(20) NOT NULL DEFAULT '2.0';

ALTER TABLE public.sales_invoice_lines
  ADD COLUMN IF NOT EXISTS customer_pricing_rule_id BIGINT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS minimum_selling_price_snapshot DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS price_override_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS price_override_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS pricing_calculation_version VARCHAR(20) NOT NULL DEFAULT '2.0';

-- 3.7 Additive columns on sales_order_approvals & pos_action_approvals
ALTER TABLE public.sales_order_approvals
  ADD COLUMN IF NOT EXISTS sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS expected_unit_price DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS minimum_selling_price DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS approval_context_hash VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ(6) NULL,
  ADD COLUMN IF NOT EXISTS consumed_at TIMESTAMPTZ(6) NULL;
CREATE INDEX IF NOT EXISTS idx_sales_order_approvals_line_hash
  ON public.sales_order_approvals(sales_order_line_id, approval_context_hash);

ALTER TABLE public.pos_action_approvals
  ADD COLUMN IF NOT EXISTS inventory_item_id BIGINT NULL REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expected_unit_price DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS minimum_selling_price DECIMAL(18, 4) NULL,
  ADD COLUMN IF NOT EXISTS approval_context_hash VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS consumed_at TIMESTAMPTZ(6) NULL;
CREATE INDEX IF NOT EXISTS idx_pos_action_approvals_item_hash
  ON public.pos_action_approvals(inventory_item_id, approval_context_hash);

-- 3.8 price_change_audit_logs (Immutable Append-Only)
CREATE TABLE IF NOT EXISTS public.price_change_audit_logs (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  event_type VARCHAR(60) NOT NULL,
  actor_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  actor_role_context JSONB NOT NULL DEFAULT '[]'::jsonb,
  sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL,
  customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  product_id BIGINT NULL REFERENCES public.products(id) ON DELETE SET NULL,
  product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE SET NULL,
  sales_order_id BIGINT NULL REFERENCES public.sales_orders(id) ON DELETE SET NULL,
  sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE SET NULL,
  sales_invoice_id BIGINT NULL REFERENCES public.sales_invoices(id) ON DELETE SET NULL,
  original_reference_price DECIMAL(18, 4) NULL,
  previous_price DECIMAL(18, 4) NULL,
  requested_price DECIMAL(18, 4) NULL,
  approved_price DECIMAL(18, 4) NULL,
  final_price DECIMAL(18, 4) NULL,
  discount_percent DECIMAL(7, 4) NULL,
  minimum_selling_price DECIMAL(18, 4) NULL,
  price_list_id BIGINT NULL REFERENCES public.price_lists(id) ON DELETE SET NULL,
  customer_pricing_rule_id BIGINT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE SET NULL,
  promotion_id BIGINT NULL REFERENCES public.promotions(id) ON DELETE SET NULL,
  override_reason TEXT NULL,
  approval_request_id VARCHAR(100) NULL,
  approval_source VARCHAR(30) NULL,
  approver_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL,
  pricing_snapshot JSONB NULL,
  correlation_id VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.price_change_audit_logs IS 'Tamper-evident append-only audit log for all manual price overrides, minimum price exceptions, approvals, repricing, customer pricing, and promotion pricing events.';
CREATE INDEX IF NOT EXISTS idx_price_change_audit_company_created ON public.price_change_audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_order_created ON public.price_change_audit_logs(sales_order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_invoice_created ON public.price_change_audit_logs(sales_invoice_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_company_event ON public.price_change_audit_logs(company_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_company_actor ON public.price_change_audit_logs(company_id, actor_employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_company_product ON public.price_change_audit_logs(company_id, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_change_audit_correlation ON public.price_change_audit_logs(correlation_id);
