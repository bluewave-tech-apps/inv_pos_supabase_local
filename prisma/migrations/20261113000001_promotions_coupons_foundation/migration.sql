-- Feature 013: Enterprise Promotion & Coupon Engine Foundation Schema

-- 1. Enums (idempotent)
DO $$ BEGIN CREATE TYPE "PromotionType" AS ENUM ('PERCENTAGE_DISCOUNT','FIXED_DISCOUNT','BUY_X_GET_Y','BUY_X_GET_DISCOUNT','BUNDLE_DEAL','SPEND_X_GET_DISCOUNT','VOLUME_TIER_DISCOUNT','FREE_GIFT','COUPON_BASED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionStatus" AS ENUM ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','SCHEDULED','ACTIVE','PAUSED','EXPIRED','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionApprovalStatus" AS ENUM ('NOT_SUBMITTED','PENDING','APPROVED','REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionDiscountAllocationType" AS ENUM ('PER_LINE','PROPORTIONAL_INVOICE','HIGHEST_PRICE_ITEM','LOWEST_PRICE_ITEM'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionReturnPolicy" AS ENUM ('RETURN_ALL','RECALCULATE_ELIGIBILITY','KEEP_GIFT','DEDUCT_GIFT_VALUE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LogicalOperator" AS ENUM ('AND','OR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionConditionType" AS ENUM ('PRODUCT','VARIANT','CATEGORY','BRAND','CART_SUBTOTAL','MIN_QUANTITY','CUSTOMER','CUSTOMER_GROUP','BRANCH','CHANNEL','DAY_TIME','PRICE_LIST'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ConditionOperator" AS ENUM ('EQUALS','NOT_EQUALS','IN','NOT_IN','GREATER_THAN','GREATER_THAN_OR_EQUAL','LESS_THAN','LESS_THAN_OR_EQUAL','BETWEEN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionRewardType" AS ENUM ('PERCENTAGE','FIXED_AMOUNT','FIXED_UNIT_PRICE','FREE_QUANTITY','FREE_GIFT_ITEM','BUY_X_GET_Y_FREE','BUY_X_GET_PERCENT_OFF','VOLUME_TIER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionRewardTargetType" AS ENUM ('ENTIRE_CART','SPECIFIC_PRODUCTS','SPECIFIC_CATEGORIES','SPECIFIC_BRANDS','CHEAPEST_ITEM','MOST_EXPENSIVE_ITEM','MATCHING_CONDITION_ITEMS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionScopeType" AS ENUM ('ALL_BRANCHES','BRANCH','STORE','WAREHOUSE','POS_TERMINAL','CUSTOMER_GROUP','CUSTOMER','PRICE_LIST'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PromotionChannelType" AS ENUM ('POS','ONLINE_STORE','MOBILE_APP','DIRECT_SALES','B2B_WHOLESALE','ALL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CouponCampaignType" AS ENUM ('SINGLE_SHARED_CODE','UNIQUE_BULK_CODES','CUSTOMER_SPECIFIC','POS_INSTANT_COUPON'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CouponStatus" AS ENUM ('CREATED','ASSIGNED','RESERVED','REDEEMED','PARTIALLY_REDEEMED','EXPIRED','CANCELLED','DISABLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CouponReservationStatus" AS ENUM ('ACTIVE','CONSUMED','RELEASED','EXPIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "GiftOutOfStockBehavior" AS ENUM ('SKIP_GIFT','BLOCK_PROMOTION','SUBSTITUTE','ASK_CASHIER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "FallbackCalculationBehavior" AS ENUM ('BLOCK_PROMOTION','USE_LAST_SYNCED_SNAPSHOT','ALLOW_MANUAL_SUPERVISOR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CalculationResultStatus" AS ENUM ('SUCCESS','NO_PROMOTIONS_MATCHED','COUPON_INVALID','OUT_OF_STOCK_GIFT','FALLBACK_APPLIED','ERROR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Core Tables
CREATE TABLE IF NOT EXISTS promotions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  promotion_type "PromotionType" NOT NULL,
  status "PromotionStatus" NOT NULL DEFAULT 'DRAFT',
  approval_status "PromotionApprovalStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
  current_version_number INT NOT NULL DEFAULT 1,
  active_version_id BIGINT,
  priority INT NOT NULL DEFAULT 100,
  stacking_group VARCHAR(64),
  is_stackable BOOLEAN NOT NULL DEFAULT FALSE,
  is_exclusive BOOLEAN NOT NULL DEFAULT FALSE,
  valid_from TIMESTAMPTZ(6) NOT NULL,
  valid_to TIMESTAMPTZ(6) NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  currency_id SMALLINT REFERENCES currencies(id) ON DELETE SET NULL,
  max_total_uses INT,
  max_uses_per_customer INT,
  max_total_discount_budget DECIMAL(18,4),
  current_total_uses INT NOT NULL DEFAULT 0,
  current_discount_spent DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  return_policy "PromotionReturnPolicy" NOT NULL DEFAULT 'RECALCULATE_ELIGIBILITY',
  created_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  updated_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_promotions_company_code UNIQUE (company_id, code),
  CONSTRAINT chk_promotions_dates CHECK (valid_to > valid_from),
  CONSTRAINT chk_promotions_uses CHECK (current_total_uses >= 0 AND (max_total_uses IS NULL OR max_total_uses > 0)),
  CONSTRAINT chk_promotions_budget CHECK (current_discount_spent >= 0 AND (max_total_discount_budget IS NULL OR max_total_discount_budget >= 0))
);
CREATE INDEX IF NOT EXISTS idx_promotions_company_status_dates ON promotions (company_id, status, valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_promotions_company_priority ON promotions (company_id, priority);

CREATE TABLE IF NOT EXISTS promotion_versions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  status "PromotionStatus" NOT NULL DEFAULT 'DRAFT',
  approval_status "PromotionApprovalStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  allocation_type "PromotionDiscountAllocationType" NOT NULL DEFAULT 'PROPORTIONAL_INVOICE',
  discount_cap_amount DECIMAL(18,4),
  min_cart_subtotal DECIMAL(18,4),
  min_cart_quantity DECIMAL(18,4),
  apply_once_per_order BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  snapshot_json JSONB,
  created_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  submitted_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ(6),
  approved_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ(6),
  rejected_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ(6),
  rejection_reason TEXT,
  published_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_promotion_versions_num UNIQUE (promotion_id, version_number),
  CONSTRAINT chk_promotion_versions_cap CHECK (discount_cap_amount IS NULL OR discount_cap_amount >= 0)
);
CREATE INDEX IF NOT EXISTS idx_promotion_versions_locked ON promotion_versions (company_id, promotion_id, is_locked);

CREATE TABLE IF NOT EXISTS promotion_condition_groups (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE CASCADE,
  parent_group_id BIGINT REFERENCES promotion_condition_groups(id) ON DELETE CASCADE,
  logical_operator "LogicalOperator" NOT NULL DEFAULT 'AND',
  sort_order INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_promo_cond_groups_ver ON promotion_condition_groups (promotion_version_id);

CREATE TABLE IF NOT EXISTS promotion_conditions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  condition_group_id BIGINT NOT NULL REFERENCES promotion_condition_groups(id) ON DELETE CASCADE,
  condition_type "PromotionConditionType" NOT NULL,
  operator "ConditionOperator" NOT NULL,
  product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  variant_id BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
  inventory_item_id BIGINT REFERENCES inventory_items(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES product_categories(id) ON DELETE SET NULL,
  brand_id BIGINT REFERENCES brands(id) ON DELETE SET NULL,
  price_list_id BIGINT REFERENCES price_lists(id) ON DELETE SET NULL,
  numeric_value DECIMAL(18,4),
  numeric_max_value DECIMAL(18,4),
  string_value VARCHAR(255),
  json_values JSONB,
  min_quantity DECIMAL(18,4),
  min_amount DECIMAL(18,4),
  is_negated BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_promo_conds_group ON promotion_conditions (condition_group_id);

CREATE TABLE IF NOT EXISTS promotion_rewards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE CASCADE,
  reward_type "PromotionRewardType" NOT NULL,
  target_type "PromotionRewardTargetType" NOT NULL,
  target_product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  target_variant_id BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
  target_category_id BIGINT REFERENCES product_categories(id) ON DELETE SET NULL,
  target_brand_id BIGINT REFERENCES brands(id) ON DELETE SET NULL,
  discount_percent DECIMAL(7,4),
  discount_amount DECIMAL(18,4),
  fixed_unit_price DECIMAL(18,4),
  max_discount_cap DECIMAL(18,4),
  buy_quantity DECIMAL(18,4),
  get_quantity DECIMAL(18,4),
  gift_product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  gift_variant_id BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
  gift_inventory_item_id BIGINT REFERENCES inventory_items(id) ON DELETE SET NULL,
  gift_warehouse_id BIGINT REFERENCES warehouses(id) ON DELETE SET NULL,
  gift_quantity DECIMAL(18,4),
  tier_definition_json JSONB,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT chk_reward_percent CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100)),
  CONSTRAINT chk_reward_amounts CHECK ((discount_amount IS NULL OR discount_amount >= 0) AND (fixed_unit_price IS NULL OR fixed_unit_price >= 0))
);
CREATE INDEX IF NOT EXISTS idx_promo_rewards_ver ON promotion_rewards (promotion_version_id);

CREATE TABLE IF NOT EXISTS promotion_scopes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE CASCADE,
  scope_type "PromotionScopeType" NOT NULL,
  branch_id BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  store_id VARCHAR(64) REFERENCES stores(id) ON DELETE CASCADE,
  warehouse_id BIGINT REFERENCES warehouses(id) ON DELETE CASCADE,
  pos_terminal_id VARCHAR(64) REFERENCES pos_terminals(id) ON DELETE CASCADE,
  customer_group_id BIGINT REFERENCES customer_groups(id) ON DELETE CASCADE,
  customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE,
  price_list_id BIGINT REFERENCES price_lists(id) ON DELETE CASCADE,
  is_excluded BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_promo_scopes_ver_type ON promotion_scopes (promotion_version_id, scope_type);
CREATE INDEX IF NOT EXISTS idx_promo_scopes_branch ON promotion_scopes (branch_id);

CREATE TABLE IF NOT EXISTS promotion_channels (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE CASCADE,
  channel "PromotionChannelType" NOT NULL,
  is_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_promo_channels_ver_chan UNIQUE (promotion_version_id, channel)
);

CREATE TABLE IF NOT EXISTS promotion_exclusions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  excluded_promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  reason VARCHAR(255),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_promo_exclusions UNIQUE (promotion_id, excluded_promotion_id),
  CONSTRAINT chk_promo_exclusion_not_self CHECK (promotion_id <> excluded_promotion_id)
);

CREATE TABLE IF NOT EXISTS promotion_stacking_rules (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  compatible_promotion_id BIGINT REFERENCES promotions(id) ON DELETE CASCADE,
  stacking_group VARCHAR(64),
  max_combined_cap_percent DECIMAL(5,2),
  max_combined_cap_amount DECIMAL(18,4),
  execution_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_promo_stacking_promo ON promotion_stacking_rules (promotion_id);

CREATE TABLE IF NOT EXISTS promotion_schedules (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE CASCADE,
  day_of_week SMALLINT,
  start_time_local VARCHAR(8),
  end_time_local VARCHAR(8),
  is_recurring BOOLEAN NOT NULL DEFAULT TRUE,
  specific_date DATE,
  CONSTRAINT chk_schedule_dow CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6))
);
CREATE INDEX IF NOT EXISTS idx_promo_schedules_ver ON promotion_schedules (promotion_version_id);

CREATE TABLE IF NOT EXISTS coupon_campaigns (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  campaign_type "CouponCampaignType" NOT NULL,
  code_prefix VARCHAR(20),
  code_length INT NOT NULL DEFAULT 10,
  total_codes_count INT NOT NULL DEFAULT 0,
  max_uses_per_coupon INT NOT NULL DEFAULT 1,
  max_uses_per_customer INT NOT NULL DEFAULT 1,
  valid_from TIMESTAMPTZ(6) NOT NULL,
  valid_to TIMESTAMPTZ(6) NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  created_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_coupon_camp_dates CHECK (valid_to > valid_from),
  CONSTRAINT chk_coupon_camp_uses CHECK (max_uses_per_coupon >= 1 AND max_uses_per_customer >= 1)
);
CREATE INDEX IF NOT EXISTS idx_coupon_campaigns_comp_promo ON coupon_campaigns (company_id, promotion_id);

CREATE TABLE IF NOT EXISTS coupons (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  campaign_id BIGINT NOT NULL REFERENCES coupon_campaigns(id) ON DELETE CASCADE,
  code VARCHAR(64) NOT NULL,
  code_normalized VARCHAR(64) NOT NULL,
  status "CouponStatus" NOT NULL DEFAULT 'CREATED',
  max_redemptions INT NOT NULL DEFAULT 1,
  current_redemptions INT NOT NULL DEFAULT 0,
  reserved_count INT NOT NULL DEFAULT 0,
  assigned_customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  valid_from TIMESTAMPTZ(6) NOT NULL,
  valid_to TIMESTAMPTZ(6) NOT NULL,
  disabled_reason TEXT,
  disabled_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  disabled_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_coupons_company_code UNIQUE (company_id, code_normalized),
  CONSTRAINT chk_coupons_counts CHECK (
    max_redemptions >= 1
    AND current_redemptions >= 0
    AND reserved_count >= 0
    AND (current_redemptions + reserved_count) <= max_redemptions
  )
);
CREATE INDEX IF NOT EXISTS idx_coupons_comp_camp_stat ON coupons (company_id, campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_coupons_assigned_cust ON coupons (assigned_customer_id);

CREATE TABLE IF NOT EXISTS coupon_assignments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id BIGINT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  assigned_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_coupon_assignments UNIQUE (coupon_id, customer_id)
);

CREATE TABLE IF NOT EXISTS coupon_reservations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  coupon_id BIGINT NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  reservation_token VARCHAR(128) NOT NULL UNIQUE,
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  sales_order_id BIGINT REFERENCES sales_orders(id) ON DELETE SET NULL,
  sales_invoice_id BIGINT REFERENCES sales_invoices(id) ON DELETE SET NULL,
  channel "PromotionChannelType" NOT NULL,
  status "CouponReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  expires_at TIMESTAMPTZ(6) NOT NULL,
  released_at TIMESTAMPTZ(6),
  consumed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coupon_res_lookup ON coupon_reservations (coupon_id, status, expires_at);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  coupon_id BIGINT NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE RESTRICT,
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  sales_order_id BIGINT REFERENCES sales_orders(id) ON DELETE SET NULL,
  sales_invoice_id BIGINT REFERENCES sales_invoices(id) ON DELETE SET NULL,
  branch_id BIGINT REFERENCES branches(id) ON DELETE SET NULL,
  pos_terminal_id VARCHAR(64) REFERENCES pos_terminals(id) ON DELETE SET NULL,
  cashier_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  channel "PromotionChannelType" NOT NULL,
  discount_amount DECIMAL(18,4) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  redeemed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_coupon_redemptions_idemp UNIQUE (company_id, idempotency_key),
  CONSTRAINT chk_coupon_redemptions_amt CHECK (discount_amount >= 0)
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_dt ON coupon_redemptions (coupon_id, redeemed_at);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_cust ON coupon_redemptions (customer_id);

CREATE TABLE IF NOT EXISTS promotion_applications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE RESTRICT,
  promotion_version_id BIGINT NOT NULL REFERENCES promotion_versions(id) ON DELETE RESTRICT,
  sales_order_id BIGINT REFERENCES sales_orders(id) ON DELETE SET NULL,
  sales_invoice_id BIGINT REFERENCES sales_invoices(id) ON DELETE SET NULL,
  branch_id BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  pos_terminal_id VARCHAR(64) REFERENCES pos_terminals(id) ON DELETE SET NULL,
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  cashier_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  channel "PromotionChannelType" NOT NULL,
  coupon_code_used VARCHAR(64),
  original_subtotal DECIMAL(18,4) NOT NULL,
  discount_amount DECIMAL(18,4) NOT NULL,
  gift_value_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  final_net_total DECIMAL(18,4) NOT NULL,
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  manual_override_reason TEXT,
  fallback_applied BOOLEAN NOT NULL DEFAULT FALSE,
  snapshot_json JSONB NOT NULL,
  applied_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_promo_app_amts CHECK (original_subtotal >= 0 AND discount_amount >= 0 AND final_net_total >= 0)
);
CREATE INDEX IF NOT EXISTS idx_promo_app_comp_promo_dt ON promotion_applications (company_id, promotion_id, applied_at);
CREATE INDEX IF NOT EXISTS idx_promo_app_inv ON promotion_applications (sales_invoice_id);
CREATE INDEX IF NOT EXISTS idx_promo_app_ord ON promotion_applications (sales_order_id);

CREATE TABLE IF NOT EXISTS promotion_application_lines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_application_id BIGINT NOT NULL REFERENCES promotion_applications(id) ON DELETE CASCADE,
  sales_order_line_id BIGINT REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  sales_invoice_line_id BIGINT REFERENCES sales_invoice_lines(id) ON DELETE SET NULL,
  inventory_item_id BIGINT NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  quantity DECIMAL(18,4) NOT NULL,
  unit_price_before DECIMAL(18,4) NOT NULL,
  discount_allocated DECIMAL(18,4) NOT NULL,
  unit_price_after DECIMAL(18,4) NOT NULL,
  is_gift_line BOOLEAN NOT NULL DEFAULT FALSE,
  returned_quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  reversed_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000
);
CREATE INDEX IF NOT EXISTS idx_promo_app_lines_app ON promotion_application_lines (promotion_application_id);
CREATE INDEX IF NOT EXISTS idx_promo_app_lines_invline ON promotion_application_lines (sales_invoice_line_id);

CREATE TABLE IF NOT EXISTS promotion_usages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
  uses_count INT NOT NULL DEFAULT 0,
  discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  last_used_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_promo_usages UNIQUE (company_id, promotion_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_promo_usages_comp_promo ON promotion_usages (company_id, promotion_id);

CREATE TABLE IF NOT EXISTS promotion_return_adjustments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  sales_return_id BIGINT NOT NULL REFERENCES sales_returns(id) ON DELETE CASCADE,
  promotion_application_id BIGINT NOT NULL REFERENCES promotion_applications(id) ON DELETE RESTRICT,
  promotion_id BIGINT NOT NULL REFERENCES promotions(id) ON DELETE RESTRICT,
  applied_policy "PromotionReturnPolicy" NOT NULL,
  original_discount_amount DECIMAL(18,4) NOT NULL,
  discount_clawback_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  gift_returned BOOLEAN NOT NULL DEFAULT FALSE,
  gift_deduction_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  net_refund_adjustment DECIMAL(18,4) NOT NULL,
  processed_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_promo_return_adj_ret ON promotion_return_adjustments (company_id, sales_return_id);
CREATE INDEX IF NOT EXISTS idx_promo_return_adj_app ON promotion_return_adjustments (promotion_application_id);

CREATE TABLE IF NOT EXISTS promotion_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL UNIQUE REFERENCES companies(id) ON DELETE RESTRICT,
  max_stacking_depth INT NOT NULL DEFAULT 3,
  max_combined_discount_percent DECIMAL(5,2) NOT NULL DEFAULT 50.00,
  allow_manual_discount_with_promo BOOLEAN NOT NULL DEFAULT FALSE,
  manual_discount_requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  max_manual_discount_percent DECIMAL(5,2) NOT NULL DEFAULT 20.00,
  coupon_reservation_ttl_minutes INT NOT NULL DEFAULT 15,
  coupon_validation_rate_limit_per_min INT NOT NULL DEFAULT 30,
  gift_out_of_stock_behavior "GiftOutOfStockBehavior" NOT NULL DEFAULT 'SKIP_GIFT',
  default_return_policy "PromotionReturnPolicy" NOT NULL DEFAULT 'RECALCULATE_ELIGIBILITY',
  fallback_calculation_behavior "FallbackCalculationBehavior" NOT NULL DEFAULT 'USE_LAST_SYNCED_SNAPSHOT',
  require_promotion_approval BOOLEAN NOT NULL DEFAULT TRUE,
  auto_expire_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_promo_settings_limits CHECK (
    max_stacking_depth BETWEEN 1 AND 10
    AND max_combined_discount_percent BETWEEN 0 AND 100
    AND max_manual_discount_percent BETWEEN 0 AND 100
    AND coupon_reservation_ttl_minutes BETWEEN 1 AND 1440
    AND coupon_validation_rate_limit_per_min >= 1
  )
);

CREATE TABLE IF NOT EXISTS promotion_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  promotion_id BIGINT REFERENCES promotions(id) ON DELETE SET NULL,
  promotion_version_id BIGINT REFERENCES promotion_versions(id) ON DELETE SET NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  actor_employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  reason TEXT,
  before_state JSONB,
  after_state JSONB,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_promo_audit_comp_entity ON promotion_audit_logs (company_id, entity_type, created_at);
CREATE INDEX IF NOT EXISTS idx_promo_audit_promo_dt ON promotion_audit_logs (promotion_id, created_at);

CREATE TABLE IF NOT EXISTS promotion_calculation_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  branch_id BIGINT REFERENCES branches(id) ON DELETE SET NULL,
  channel "PromotionChannelType" NOT NULL,
  correlation_id VARCHAR(128) NOT NULL,
  is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
  result_status "CalculationResultStatus" NOT NULL,
  duration_ms INT NOT NULL,
  evaluated_promos_count INT NOT NULL DEFAULT 0,
  applied_promos_count INT NOT NULL DEFAULT 0,
  total_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  request_summary_json JSONB NOT NULL,
  response_summary_json JSONB NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_promo_calc_logs_comp_dt ON promotion_calculation_logs (company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_promo_calc_logs_corr ON promotion_calculation_logs (correlation_id);

-- 3. Transaction Table Extensions (6 tables)
ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS sales_channel VARCHAR(30) NOT NULL DEFAULT 'DIRECT_SALES',
  ADD COLUMN IF NOT EXISTS promotion_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS coupon_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS manual_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS promotion_fallback_used BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE sales_order_lines
  ADD COLUMN IF NOT EXISTS is_gift_line BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS source_promotion_id BIGINT REFERENCES promotions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_promotion_version_id BIGINT REFERENCES promotion_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS promotion_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS manual_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE sales_invoices
  ADD COLUMN IF NOT EXISTS sales_channel VARCHAR(30) NOT NULL DEFAULT 'POS',
  ADD COLUMN IF NOT EXISTS promotion_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS coupon_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS manual_discount_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS promotion_fallback_used BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE sales_invoice_lines
  ADD COLUMN IF NOT EXISTS is_gift_line BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS source_promotion_id BIGINT REFERENCES promotions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_promotion_version_id BIGINT REFERENCES promotion_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS promotion_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS manual_discount_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE sales_returns
  ADD COLUMN IF NOT EXISTS promotion_clawback_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS gift_deduction_total DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE sales_return_lines
  ADD COLUMN IF NOT EXISTS is_gift_line BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS original_promotion_discount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS promotion_clawback_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS gift_deduction_amount DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

