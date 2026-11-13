# Data Model & Database Architecture: Enterprise Promotion & Coupon Management Module

**Feature Branch**: `013-promotion-coupon-engine`  
**Date**: 2026-11-13  
**Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

---

## 1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    Company ||--o{ Promotion : owns
    Company ||--o{ CouponCampaign : owns
    Company ||--o| PromotionSetting : configures
    Promotion ||--o{ PromotionVersion : has_versions
    PromotionVersion ||--o{ PromotionConditionGroup : defines_groups
    PromotionConditionGroup ||--o{ PromotionConditionGroup : nests
    PromotionConditionGroup ||--o{ PromotionCondition : contains
    PromotionVersion ||--o{ PromotionReward : grants
    PromotionVersion ||--o{ PromotionScope : targets
    PromotionVersion ||--o{ PromotionChannel : allows_channels
    PromotionVersion ||--o{ PromotionExclusion : excludes
    PromotionVersion ||--o{ PromotionStackingRule : stacking
    PromotionVersion ||--o{ PromotionSchedule : schedules
    PromotionVersion ||--o{ CouponCampaign : powers
    PriceList ||--o{ PromotionVersion : fixed_promo_price_ref

    CouponCampaign ||--o{ Coupon : issues
    Coupon ||--o{ CouponAssignment : assigned_to
    Coupon ||--o{ CouponReservation : locks
    Coupon ||--o{ CouponRedemption : redeems
    Customer ||--o{ CouponAssignment : receives
    Customer ||--o{ CouponRedemption : consumes

    SalesOrder ||--o{ PromotionApplication : snapshots
    SalesInvoice ||--o{ PromotionApplication : snapshots
    PromotionApplication ||--o{ PromotionApplicationLine : allocates
    SalesInvoiceLine ||--o{ PromotionApplicationLine : receives
    SalesOrderLine ||--o{ PromotionApplicationLine : receives
    Promotion ||--o{ PromotionUsage : tracks_usage
    SalesReturn ||--o{ PromotionReturnAdjustment : evaluates
```

---

## 2. Enums

```prisma
enum SalesChannel {
  POS
  ONLINE
  MOBILE_APP
  INTERNAL_SALES
  PHONE_ORDER
  MARKETPLACE
  B2B
  SOCIAL_COMMERCE
}

enum PromotionType {
  PERCENTAGE_DISCOUNT
  FIXED_AMOUNT_DISCOUNT
  FIXED_PROMOTIONAL_PRICE
  BUY_X_GET_Y
  QUANTITY_VOLUME_DISCOUNT
  SPEND_X_GET_Y
  BUNDLE_COMBO
  FREE_SHIPPING
  DELIVERY_DISCOUNT
  PAYMENT_METHOD_DISCOUNT
  NEW_CUSTOMER_DISCOUNT
  FIRST_ORDER_DISCOUNT
  VIP_DISCOUNT
  CUSTOMER_GROUP_DISCOUNT
  EMPLOYEE_DISCOUNT
  HAPPY_HOUR
  SEASONAL_PROMOTION
  CASHBACK
  LOYALTY_POINTS_MULTIPLIER
}

enum PromotionStatus {
  DRAFT
  PENDING_APPROVAL
  APPROVED
  SCHEDULED
  ACTIVE
  PAUSED
  EXPIRED
  REJECTED
  ARCHIVED
}

enum ConditionGroupOperator {
  ALL
  ANY
  NONE
}

enum ScopeRuleMode {
  ALL
  INCLUDE
  EXCLUDE
}

enum ScopeTargetType {
  COMPANY
  BRANCH
  STORE
  POS_TERMINAL
  WAREHOUSE
  CUSTOMER
  CUSTOMER_GROUP
  PRODUCT
  PRODUCT_VARIANT
  CATEGORY
  BRAND
}

enum StackingPolicy {
  EXCLUSIVE
  STACKABLE
  SAME_GROUP_EXCLUSIVE
  PRODUCT_LEVEL
  ORDER_LEVEL
  SHIPPING_LEVEL
}

enum StackingTieBreaker {
  BEST_DISCOUNT
  HIGHEST_PRIORITY
  FIRST_ELIGIBLE
  COMBINE_WHEN_ALLOWED
}

enum CouponType {
  PUBLIC_COUPON
  PRIVATE_COUPON
  UNIQUE_COUPON
  SINGLE_USE
  MULTI_USE
  FIRST_ORDER
  REFERRAL
  GIFT_COUPON
  EMPLOYEE_COUPON
  CAMPAIGN_COUPON
}

enum CouponGenerationStrategy {
  MANUAL
  AUTOMATIC
  BULK_RANDOM
  BULK_PATTERN
}

enum CouponStatus {
  ACTIVE
  DISABLED
  EXPIRED
  DEPLETED
}

enum CouponReservationStatus {
  RESERVED
  REDEEMED
  RELEASED
  EXPIRED
}

enum PromotionReturnPolicy {
  RETURN_ALL
  RECALCULATE_ELIGIBILITY
  KEEP_GIFT
  DEDUCT_GIFT_VALUE
}
```

---

## 3. Core Domain Tables

### 3.1 Promotion Domain

#### `promotions`
Master identity for each promotional campaign.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`, `ON DELETE RESTRICT`)
- `code` (`VARCHAR(60)`, unique per company: `UNIQUE(company_id, code)`)
- `name` (`VARCHAR(180)`)
- `description` (`TEXT NULL`)
- `internal_notes` (`TEXT NULL`)
- `promotion_type` (`PromotionType`)
- `status` (`PromotionStatus`, default `DRAFT`)
- `current_version_id` (`BIGINT NULL FK -> promotion_versions.id`)
- `published_version_id` (`BIGINT NULL FK -> promotion_versions.id`)
- `priority` (`INT`, default `100`)
- `is_automatic` (`BOOLEAN`, default `true`) — `false` = coupon-based
- `requires_approval` (`BOOLEAN`, default `true`)
- `currency_id` (`SMALLINT FK -> currencies.id`)
- `created_by_employee_id` (`BIGINT FK -> employees.id`)
- `approved_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `published_at` (`TIMESTAMPTZ NULL`)
- `archived_at` (`TIMESTAMPTZ NULL`)
- `created_at` (`TIMESTAMPTZ`, default `now()`)
- `updated_at` (`TIMESTAMPTZ`)

**Indexes**: `(company_id, status, priority DESC)`, `(company_id, promotion_type)`, `(company_id, created_by_employee_id)`

#### `promotion_versions`
Immutable versioned configuration snapshot. Once `is_locked = true` (published), configuration children cannot be mutated.
- `id` (`BIGINT PK`)
- `promotion_id` (`BIGINT FK -> promotions.id`, `ON DELETE CASCADE`)
- `version_number` (`INT`, `UNIQUE(promotion_id, version_number)`)
- `status` (`PromotionStatus`, default `DRAFT`)
- `is_locked` (`BOOLEAN`, default `false`)
- `start_at` (`TIMESTAMPTZ`)
- `end_at` (`TIMESTAMPTZ`, `CHECK (end_at > start_at)`)
- `timezone` (`VARCHAR(64)`, default `'UTC'`)
- `priority` (`INT`, default `100`)
- `is_automatic` (`BOOLEAN`, default `true`)
- `max_usage_total` (`INT NULL`, `CHECK (max_usage_total IS NULL OR max_usage_total > 0)`)
- `max_usage_per_customer` (`INT NULL`, `CHECK (max_usage_per_customer IS NULL OR max_usage_per_customer > 0)`)
- `max_discount_amount` (`DECIMAL(18, 4) NULL`, `CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0)`)
- `spend_threshold_basis` (`VARCHAR(30)`, default `'AFTER_PRODUCT_DISCOUNTS'`)
- `linked_price_list_id` (`BIGINT NULL FK -> price_lists.id`) — for `FIXED_PROMOTIONAL_PRICE`
- `linked_price_list_version_id` (`BIGINT NULL FK -> price_list_versions.id`)
- `config_metadata` (`JSONB NULL`) — strictly validated typed extension parameters for extensible promotion types
- `created_by_employee_id` (`BIGINT FK -> employees.id`)
- `submitted_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `submitted_at` (`TIMESTAMPTZ NULL`)
- `approved_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `approved_at` (`TIMESTAMPTZ NULL`)
- `rejected_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `rejected_at` (`TIMESTAMPTZ NULL`)
- `rejection_reason` (`TEXT NULL`)
- `published_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `published_at` (`TIMESTAMPTZ NULL`)
- `created_at` (`TIMESTAMPTZ`)
- `updated_at` (`TIMESTAMPTZ`)

**Indexes**: `(promotion_id, version_number DESC)`, `(status, start_at, end_at)`

#### `promotion_condition_groups`
Recursive boolean logic groups (`ALL`, `ANY`, `NONE`).
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `parent_group_id` (`BIGINT NULL FK -> promotion_condition_groups.id`, `ON DELETE CASCADE`)
- `logical_operator` (`ConditionGroupOperator`, default `ALL`)
- `sort_order` (`INT`, default `0`)

**Indexes**: `(promotion_version_id, parent_group_id, sort_order)`

#### `promotion_conditions`
Typed leaf conditions evaluated by the condition engine (never dynamic SQL).
- `id` (`BIGINT PK`)
- `condition_group_id` (`BIGINT FK -> promotion_condition_groups.id`, `ON DELETE CASCADE`)
- `condition_category` (`VARCHAR(40)`) — `PRODUCT`, `QUANTITY`, `CART`, `CUSTOMER`, `CHANNEL`, `ORGANIZATION`, `DATETIME`, `PAYMENT`, `DELIVERY`, `COUPON`
- `field_key` (`VARCHAR(60)`) — e.g. `cart.subtotal`, `customer.group_id`, `product.category_id`, `datetime.day_of_week`, `payment.method`
- `operator` (`VARCHAR(30)`) — `EQ`, `NEQ`, `GT`, `GTE`, `LT`, `LTE`, `BETWEEN`, `IN`, `NOT_IN`, `CONTAINS`, `IS_TRUE`, `IS_FALSE`
- `value_json` (`JSONB`) — typed scalar/array/range validated by Zod against `field_key` + `operator`
- `sort_order` (`INT`, default `0`)

#### `promotion_rewards`
Structured reward definitions and tiers.
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `reward_kind` (`VARCHAR(40)`) — `PERCENTAGE`, `FIXED_AMOUNT`, `FIXED_UNIT_PRICE`, `BUY_X_GET_Y`, `VOLUME_TIER`, `SPEND_THRESHOLD`, `BUNDLE`, `SHIPPING_DISCOUNT`, `PAYMENT_DISCOUNT`, `CASHBACK`, `LOYALTY_MULTIPLIER`
- `application_level` (`VARCHAR(20)`) — `ITEM`, `QUANTITY`, `ORDER`, `SHIPPING`, `GIFT`
- `discount_percent` (`DECIMAL(7, 4) NULL`, `CHECK (discount_percent IS NULL OR (discount_percent > 0 AND discount_percent <= 100))`)
- `discount_amount` (`DECIMAL(18, 4) NULL`, `CHECK (discount_amount IS NULL OR discount_amount >= 0)`)
- `max_reward_amount` (`DECIMAL(18, 4) NULL`)
- `min_quantity` (`DECIMAL(18, 4) NULL`)
- `max_quantity` (`DECIMAL(18, 4) NULL`)
- `min_spend_amount` (`DECIMAL(18, 4) NULL`)
- `buy_quantity` (`DECIMAL(18, 4) NULL`)
- `get_quantity` (`DECIMAL(18, 4) NULL`)
- `reward_discount_type` (`VARCHAR(20) NULL`) — `FREE`, `PERCENTAGE`, `FIXED_AMOUNT`, `FIXED_PRICE`
- `reward_discount_value` (`DECIMAL(18, 4) NULL`)
- `is_repeatable` (`BOOLEAN`, default `false`)
- `max_rewards_per_order` (`INT NULL`)
- `max_rewards_per_customer` (`INT NULL`)
- `selection_policy` (`VARCHAR(30) NULL`) — `CHEAPEST`, `HIGHEST_PRICED`, `EXACT_MATCH`
- `same_product_only` (`BOOLEAN`, default `false`)
- `include_already_discounted` (`BOOLEAN`, default `false`)
- `target_product_id` (`BIGINT NULL FK -> products.id`)
- `target_variant_id` (`BIGINT NULL FK -> product_variants.id`)
- `target_category_id` (`BIGINT NULL FK -> product_categories.id`)
- `target_brand_id` (`BIGINT NULL FK -> brands.id`)
- `reward_product_id` (`BIGINT NULL FK -> products.id`)
- `reward_variant_id` (`BIGINT NULL FK -> product_variants.id`)
- `reward_category_id` (`BIGINT NULL FK -> product_categories.id`)
- `bundle_group_config` (`JSONB NULL`) — validated component list with `{ productId?, variantId?, categoryId?, minQty, isOptional }`
- `sort_order` (`INT`, default `0`)

#### `promotion_scopes`
Relational `ALL` / `INCLUDE` / `EXCLUDE` targeting with strict PostgreSQL foreign keys (zero unconstrained polymorphic IDs).
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `rule_mode` (`ScopeRuleMode`)
- `target_type` (`ScopeTargetType`)
- `branch_id` (`BIGINT NULL FK -> branches.id`, `ON DELETE CASCADE`)
- `store_id` (`VARCHAR(64) NULL FK -> stores.id`, `ON DELETE CASCADE`)
- `pos_terminal_id` (`VARCHAR(64) NULL FK -> pos_terminals.id`, `ON DELETE CASCADE`)
- `warehouse_id` (`BIGINT NULL FK -> warehouses.id`, `ON DELETE CASCADE`)
- `customer_id` (`BIGINT NULL FK -> customers.id`, `ON DELETE CASCADE`)
- `customer_group_id` (`BIGINT NULL FK -> customer_groups.id`, `ON DELETE CASCADE`)
- `product_id` (`BIGINT NULL FK -> products.id`, `ON DELETE CASCADE`)
- `product_variant_id` (`BIGINT NULL FK -> product_variants.id`, `ON DELETE CASCADE`)
- `category_id` (`BIGINT NULL FK -> product_categories.id`, `ON DELETE CASCADE`)
- `brand_id` (`BIGINT NULL FK -> brands.id`, `ON DELETE CASCADE`)
- `CHECK` constraint verifying only the FK matching `target_type` is populated.

**Indexes**: `(promotion_version_id, target_type, rule_mode)`

#### `promotion_channels`
Explicit channel eligibility per promotion version.
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `channel` (`SalesChannel`)
- `is_allowed` (`BOOLEAN`, default `true`)
- `UNIQUE(promotion_version_id, channel)`

#### `promotion_exclusions`
Explicit product/category/brand exclusions (e.g., excluding clearance SKUs or already-discounted items).
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `product_id` (`BIGINT NULL FK -> products.id`, `ON DELETE CASCADE`)
- `product_variant_id` (`BIGINT NULL FK -> product_variants.id`, `ON DELETE CASCADE`)
- `category_id` (`BIGINT NULL FK -> product_categories.id`, `ON DELETE CASCADE`)
- `brand_id` (`BIGINT NULL FK -> brands.id`, `ON DELETE CASCADE`)

#### `promotion_stacking_rules`
Stacking behavior, group exclusivity, and combination limits.
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT UNIQUE FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `stacking_policy` (`StackingPolicy`, default `STACKABLE`)
- `stacking_group` (`VARCHAR(60) NULL`)
- `tie_breaker` (`StackingTieBreaker`, default `BEST_DISCOUNT`)
- `max_promotions_per_order` (`INT NULL`)
- `max_promotions_per_line` (`INT NULL`)
- `allow_with_manual_discount` (`BOOLEAN`, default `false`)
- `allow_gift_additional_discount` (`BOOLEAN`, default `false`)

#### `promotion_schedules`
Recurring day-of-week / happy-hour time windows within the version's start/end dates.
- `id` (`BIGINT PK`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE CASCADE`)
- `days_of_week` (`SMALLINT[]`) — e.g. `[1,2,3,4,5]`
- `start_time_local` (`VARCHAR(8) NULL`) — `HH:mm:ss` in version timezone
- `end_time_local` (`VARCHAR(8) NULL`)
- `holiday_tag` (`VARCHAR(60) NULL`)

---

### 3.2 Coupon Domain

#### `coupon_campaigns`
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `promotion_id` (`BIGINT FK -> promotions.id`, `ON DELETE RESTRICT`)
- `name` (`VARCHAR(180)`)
- `description` (`TEXT NULL`)
- `coupon_type` (`CouponType`)
- `generation_strategy` (`CouponGenerationStrategy`)
- `code_prefix` (`VARCHAR(20) NULL`)
- `code_length` (`INT`, default `10`)
- `planned_quantity` (`INT`, default `1`)
- `global_usage_limit` (`INT NULL`)
- `per_customer_limit` (`INT default 1`)
- `valid_from` (`TIMESTAMPTZ`)
- `valid_to` (`TIMESTAMPTZ`)
- `status` (`VARCHAR(30)`, default `'ACTIVE'`) — `DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED`
- `eligible_channels` (`SalesChannel[]`)
- `eligible_branch_ids` (`BIGINT[]`)
- `eligible_customer_group_ids` (`BIGINT[]`)
- `created_by_employee_id` (`BIGINT FK -> employees.id`)
- `approved_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `created_at` (`TIMESTAMPTZ`)
- `updated_at` (`TIMESTAMPTZ`)

#### `coupons`
Authoritative individual coupon records with PostgreSQL-enforced uniqueness and usage caps.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `campaign_id` (`BIGINT FK -> coupon_campaigns.id`, `ON DELETE RESTRICT`)
- `promotion_id` (`BIGINT FK -> promotions.id`, `ON DELETE RESTRICT`)
- `code` (`VARCHAR(64)`)
- `normalized_code` (`VARCHAR(64)`) — uppercase trimmed; `UNIQUE(company_id, normalized_code)`
- `coupon_type` (`CouponType`)
- `status` (`CouponStatus`, default `ACTIVE`)
- `max_uses` (`INT`, default `1`, `CHECK (max_uses >= 1)`)
- `used_count` (`INT`, default `0`, `CHECK (used_count >= 0 AND used_count <= max_uses)`)
- `reserved_count` (`INT`, default `0`, `CHECK (reserved_count >= 0 AND used_count + reserved_count <= max_uses)`)
- `per_customer_limit` (`INT`, default `1`)
- `valid_from` (`TIMESTAMPTZ`)
- `valid_to` (`TIMESTAMPTZ`)
- `assigned_customer_id` (`BIGINT NULL FK -> customers.id`)
- `allow_reassignment` (`BOOLEAN`, default `false`)
- `disabled_at` (`TIMESTAMPTZ NULL`)
- `disabled_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `created_at` (`TIMESTAMPTZ`)
- `updated_at` (`TIMESTAMPTZ`)

**Indexes**: `UNIQUE(company_id, normalized_code)`, `(campaign_id, status)`, `(assigned_customer_id, status)`

#### `coupon_assignments`
Tracks customer assignment and reassignment history.
- `id` (`BIGINT PK`)
- `coupon_id` (`BIGINT FK -> coupons.id`, `ON DELETE CASCADE`)
- `customer_id` (`BIGINT FK -> customers.id`, `ON DELETE RESTRICT`)
- `assigned_by_employee_id` (`BIGINT FK -> employees.id`)
- `is_active` (`BOOLEAN`, default `true`)
- `assigned_at` (`TIMESTAMPTZ`)
- `revoked_at` (`TIMESTAMPTZ NULL`)

#### `coupon_reservations`
Time-bounded atomic locks during active checkouts.
- `id` (`UUID PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `coupon_id` (`BIGINT FK -> coupons.id`, `ON DELETE RESTRICT`)
- `customer_id` (`BIGINT NULL FK -> customers.id`)
- `checkout_session_key` (`VARCHAR(128)`)
- `sales_channel` (`SalesChannel`)
- `idempotency_key` (`VARCHAR(128) UNIQUE`)
- `status` (`CouponReservationStatus`, default `RESERVED`)
- `expires_at` (`TIMESTAMPTZ`)
- `released_at` (`TIMESTAMPTZ NULL`)
- `release_reason` (`VARCHAR(100) NULL`)
- `created_at` (`TIMESTAMPTZ`)

**Indexes**: `(coupon_id, status, expires_at)`, `(checkout_session_key, status)`

#### `coupon_redemptions`
Finalized atomic consumption linked to confirmed sales transactions.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `coupon_id` (`BIGINT FK -> coupons.id`, `ON DELETE RESTRICT`)
- `reservation_id` (`UUID NULL UNIQUE FK -> coupon_reservations.id`)
- `promotion_id` (`BIGINT FK -> promotions.id`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`)
- `customer_id` (`BIGINT NULL FK -> customers.id`)
- `sales_order_id` (`BIGINT NULL FK -> sales_orders.id`)
- `sales_invoice_id` (`BIGINT NULL FK -> sales_invoices.id`)
- `sales_channel` (`SalesChannel`)
- `branch_id` (`BIGINT FK -> branches.id`)
- `discount_amount` (`DECIMAL(18, 4)`)
- `idempotency_key` (`VARCHAR(128) UNIQUE`)
- `redeemed_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `redeemed_at` (`TIMESTAMPTZ`, default `now()`)

**Indexes**: `(coupon_id, customer_id)`, `(sales_invoice_id)`, `(company_id, redeemed_at DESC)`

---

### 3.3 Application, Usage, Settings & Audit Domain

#### `promotion_applications`
Immutable snapshot of every promotion applied to a sales transaction.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `calculation_ref` (`UUID`)
- `promotion_id` (`BIGINT FK -> promotions.id`, `ON DELETE RESTRICT`)
- `promotion_version_id` (`BIGINT FK -> promotion_versions.id`, `ON DELETE RESTRICT`)
- `coupon_id` (`BIGINT NULL FK -> coupons.id`, `ON DELETE RESTRICT`)
- `sales_order_id` (`BIGINT NULL FK -> sales_orders.id`, `ON DELETE CASCADE`)
- `sales_invoice_id` (`BIGINT NULL FK -> sales_invoices.id`, `ON DELETE CASCADE`)
- `sales_channel` (`SalesChannel`)
- `branch_id` (`BIGINT FK -> branches.id`)
- `customer_id` (`BIGINT NULL FK -> customers.id`)
- `application_level` (`VARCHAR(20)`)
- `total_discount_amount` (`DECIMAL(18, 4)`)
- `snapshot_payload` (`JSONB`) — frozen promotion rule, conditions met, and return policy snapshot
- `applied_at` (`TIMESTAMPTZ`, default `now()`)

#### `promotion_application_lines`
Exact penny-reconciled line-level allocation & gift line tracking.
- `id` (`BIGINT PK`)
- `promotion_application_id` (`BIGINT FK -> promotion_applications.id`, `ON DELETE CASCADE`)
- `sales_order_line_id` (`BIGINT NULL FK -> sales_order_lines.id`, `ON DELETE CASCADE`)
- `sales_invoice_line_id` (`BIGINT NULL FK -> sales_invoice_lines.id`, `ON DELETE CASCADE`)
- `inventory_item_id` (`BIGINT FK -> inventory_items.id`)
- `qualifying_quantity` (`DECIMAL(18, 4)`)
- `allocated_discount` (`DECIMAL(18, 4)`)
- `is_gift_line` (`BOOLEAN`, default `false`)
- `gift_unit_value` (`DECIMAL(18, 4) NULL`)

#### `promotion_usage`
Authoritative counter table for promotion-level global & per-customer caps (locked `FOR UPDATE` during finalization).
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `promotion_id` (`BIGINT FK -> promotions.id`, `ON DELETE RESTRICT`)
- `customer_id` (`BIGINT NULL FK -> customers.id`, `ON DELETE RESTRICT`)
- `usage_count` (`INT`, default `0`)
- `total_discount_granted` (`DECIMAL(18, 4)`, default `0`)
- `last_used_at` (`TIMESTAMPTZ`)
- `UNIQUE(company_id, promotion_id, customer_id)` (plus partial unique index `WHERE customer_id IS NULL` for anonymous/global aggregate)

#### `promotion_return_adjustments`
Audit record of return policy evaluation and discount/gift clawbacks on `SalesReturn`.
- `id` (`BIGINT PK`)
- `sales_return_id` (`BIGINT FK -> sales_returns.id`, `ON DELETE CASCADE`)
- `promotion_application_id` (`BIGINT FK -> promotion_applications.id`)
- `return_policy_applied` (`PromotionReturnPolicy`)
- `clawback_amount` (`DECIMAL(18, 4)`, default `0`)
- `gift_deduction_amount` (`DECIMAL(18, 4)`, default `0`)
- `gift_returned` (`BOOLEAN`, default `false`)
- `calculation_notes` (`TEXT NULL`)
- `created_at` (`TIMESTAMPTZ`)

#### `promotion_settings`
Company-wide governance & fallback policy settings.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT UNIQUE FK -> companies.id`)
- `promotions_enabled` (`BOOLEAN`, default `true`)
- `coupons_enabled` (`BOOLEAN`, default `true`)
- `default_timezone` (`VARCHAR(64)`, default `'Africa/Cairo'`)
- `default_priority` (`INT`, default `100`)
- `max_discount_percent` (`DECIMAL(5, 2)`, default `80.00`)
- `max_discount_amount` (`DECIMAL(18, 4) NULL`)
- `allow_stacking` (`BOOLEAN`, default `true`)
- `default_stacking_policy` (`StackingPolicy`, default `STACKABLE`)
- `allow_discount_on_discounted_items` (`BOOLEAN`, default `false`)
- `require_approval` (`BOOLEAN`, default `true`)
- `allow_self_approval` (`BOOLEAN`, default `false`)
- `approval_discount_threshold` (`DECIMAL(18, 4)`, default `0.0000`)
- `coupon_reservation_ttl_minutes` (`INT`, default `15`)
- `coupon_brute_force_max_attempts` (`INT`, default `10`)
- `coupon_brute_force_window_minutes` (`INT`, default `5`)
- `free_gifts_enabled` (`BOOLEAN`, default `true`)
- `require_gift_stock` (`BOOLEAN`, default `true`)
- `allow_gift_substitution` (`BOOLEAN`, default `false`)
- `default_return_policy` (`PromotionReturnPolicy`, default `RECALCULATE_ELIGIBILITY`)
- `default_gift_return_policy` (`PromotionReturnPolicy`, default `RETURN_ALL`)
- `pos_unavailable_fallback` (`VARCHAR(40)`, default `'ALLOW_SALE_WITHOUT_PROMOS'`)
- `updated_by_employee_id` (`BIGINT NULL FK -> employees.id`)
- `updated_at` (`TIMESTAMPTZ`)

#### `promotion_audit_logs`
Append-only immutable audit trail (`REVOKE UPDATE, DELETE` from `PUBLIC` and `authenticated`).
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `actor_employee_id` (`BIGINT NULL FK -> employees.id`)
- `action` (`VARCHAR(60)`)
- `entity_type` (`VARCHAR(60)`)
- `entity_id` (`VARCHAR(100)`)
- `previous_value` (`JSONB NULL`)
- `new_value` (`JSONB NULL`)
- `reason` (`TEXT NULL`)
- `ip_address` (`VARCHAR(45) NULL`)
- `user_agent` (`TEXT NULL`)
- `created_at` (`TIMESTAMPTZ`, default `now()`)

#### `promotion_calculation_logs`
Non-blocking observability log for calculation latency, failures, and diagnostic traces.
- `id` (`BIGINT PK`)
- `company_id` (`BIGINT FK -> companies.id`)
- `calculation_ref` (`UUID`)
- `sales_channel` (`SalesChannel`)
- `branch_id` (`BIGINT NULL`)
- `is_simulation` (`BOOLEAN`, default `false`)
- `duration_ms` (`INT`)
- `applied_count` (`INT`)
- `rejected_count` (`INT`)
- `total_discount` (`DECIMAL(18, 4)`)
- `status` (`VARCHAR(20)`) — `SUCCESS`, `ERROR`, `FALLBACK`
- `error_message` (`TEXT NULL`)
- `created_at` (`TIMESTAMPTZ`, default `now()`)

---

## 4. Extensions to Existing Transaction Tables

To preserve backward compatibility and avoid duplicating core entities:
- **`sales_orders`**: Add `sales_channel` (`SalesChannel`, default `'INTERNAL_SALES'`), `promotion_discount_total` (`DECIMAL(18,4)`, default `0`), `coupon_discount_total` (`DECIMAL(18,4)`, default `0`), `manual_discount_total` (`DECIMAL(18,4)`, default `0`).
- **`sales_order_lines`**: Add `is_gift_line` (`BOOLEAN`, default `false`), `source_promotion_id` (`BIGINT NULL FK -> promotions.id`), `source_promotion_version_id` (`BIGINT NULL FK -> promotion_versions.id`), `promotion_discount_amount` (`DECIMAL(18,4)`, default `0`), `manual_discount_amount` (`DECIMAL(18,4)`, default `0`).
- **`sales_invoices`**: Add `sales_channel` (`SalesChannel`, default `'POS'`), `promotion_discount_total` (`DECIMAL(18,4)`, default `0`), `coupon_discount_total` (`DECIMAL(18,4)`, default `0`), `manual_discount_total` (`DECIMAL(18,4)`, default `0`), `promotion_fallback_used` (`BOOLEAN`, default `false`).
- **`sales_invoice_lines`**: Add `is_gift_line` (`BOOLEAN`, default `false`), `source_promotion_id` (`BIGINT NULL FK -> promotions.id`), `source_promotion_version_id` (`BIGINT NULL FK -> promotion_versions.id`), `promotion_discount_amount` (`DECIMAL(18,4)`, default `0`), `manual_discount_amount` (`DECIMAL(18,4)`, default `0`).
- **`sales_returns`**: Add `promotion_clawback_total` (`DECIMAL(18,4)`, default `0`), `gift_deduction_total` (`DECIMAL(18,4)`, default `0`).
- **`sales_return_lines`**: Add `is_gift_line` (`BOOLEAN`, default `false`), `original_promotion_discount` (`DECIMAL(18,4)`, default `0`).

---

## 5. Security, Immutability Triggers & RLS Design

1. **PostgreSQL Immutability Triggers**:
   - Prevent `UPDATE` / `DELETE` on `promotion_condition_groups`, `promotion_conditions`, `promotion_rewards`, `promotion_scopes`, `promotion_channels`, `promotion_exclusions`, `promotion_stacking_rules`, and `promotion_schedules` whenever parent `promotion_versions.is_locked = true`.
   - Prevent modification of structural fields on `promotion_versions` when `is_locked = true` (allowing only lifecycle state transitions `ACTIVE <-> PAUSED -> EXPIRED -> ARCHIVED`).
   - `REVOKE UPDATE, DELETE ON promotion_audit_logs, promotion_applications, promotion_application_lines, coupon_redemptions FROM PUBLIC, authenticated`.
2. **Row-Level Security (RLS)**:
   - Enable RLS on all 19 new tables with `service_role` full-access bypass and authenticated policies using `public.current_company_id()`, `public.has_permission(...)`, and branch-scoped access checks (`public.current_employee_has_branch_access(...)` / `assignment_scopes`) so Branch Managers only see company-wide or assigned-branch promotions, coupon usages, and reports.
   - `coupons` SELECT policy hides `PRIVATE_COUPON` / `UNIQUE_COUPON` codes from employees lacking `coupons.view` or `coupons.view_usage`.
3. **RBAC Registry Seeds**:
   - Register Module `promotions` and all 13 `screens` in `modules` & `screens`.
   - Seed all granular `module.action` permissions from Spec Section 16.2 (`promotions.*`, `promotion_conditions.*`, `promotion_rewards.*`, `coupons.*`, `coupon_campaigns.*`, `pos_promotions.*`, `promotion_reports.*`, `promotion_settings.*`, `promotion_audit.*`).
   - Map all 11 business roles (`system_owner`, `marketing_manager`, `marketing_specialist`, `promotion_approver`, `sales_manager`, `branch_manager`, `pos_cashier`, `pos_supervisor`, `inventory_manager`, `accountant`, `auditor`) in `roles` + `role_permissions` + `DEFAULT_ROLES` and configure default `approval_policies` for `PROMOTION` and `POS_MANUAL_DISCOUNT`.

