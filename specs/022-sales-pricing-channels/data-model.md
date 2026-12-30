# Data Model: Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

**Feature**: `022-sales-pricing-channels`  
**Date**: 2026-12-01  
**Design Mode**: Additive-only PostgreSQL + Prisma 7 extensions (zero dropped/renamed columns, exact `DECIMAL` arithmetic, RLS + immutability triggers)

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    companies ||--o{ role_sales_channels : "scopes"
    companies ||--o{ employee_sales_channels : "scopes"
    companies ||--o{ price_override_policies : "configures"
    companies ||--o{ customer_pricing_rules : "owns"
    companies ||--o{ minimum_selling_prices : "enforces"
    companies ||--o{ price_change_audit_logs : "records"
    companies }o--o| sales_channels : "default_sales_channel"

    roles ||--o{ role_sales_channels : "allowed/default"
    employees ||--o{ employee_sales_channels : "allowed/default"
    sales_channels ||--o{ role_sales_channels : "assigned_to_role"
    sales_channels ||--o{ employee_sales_channels : "assigned_to_user"
    sales_channels ||--o{ promotion_scopes : "channel_scope"

    customers ||--o{ customer_pricing_rules : "negotiated_for"
    customer_groups ||--o{ customer_pricing_rules : "group_rule"
    products ||--o{ customer_pricing_rules : "priced_item"
    product_variants ||--o{ customer_pricing_rules : "priced_variant"
    customer_pricing_rules ||--o{ customer_pricing_rule_versions : "history"

    products ||--o{ minimum_selling_prices : "floor"
    product_variants ||--o{ minimum_selling_prices : "variant_floor"
    sales_channels ||--o{ minimum_selling_prices : "channel_floor"

    sales_orders ||--o{ price_change_audit_logs : "order_audit"
    sales_order_lines ||--o{ price_change_audit_logs : "line_audit"
    sales_invoices ||--o{ price_change_audit_logs : "pos_audit"
    sales_order_approvals }o--o| sales_order_lines : "line_bound"
```

---

## 2. Additive Alterations to Existing Tables

### 2.1 `companies`
- `default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL` — Company-wide fallback default sales channel when no User or Role default applies.

### 2.2 `roles`
- `default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL` — Default sales channel for employees holding this role.
- `channel_priority SMALLINT NOT NULL DEFAULT 0` — Deterministic tie-breaker when an employee holds multiple active roles with different default sales channels (higher value wins).

### 2.3 `employees`
- `default_sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL` — Explicit user-level default sales channel (highest resolution priority).

### 2.4 `pricing_settings`
- `customer_pricing_enabled BOOLEAN NOT NULL DEFAULT true`
- `customer_pricing_requires_approval BOOLEAN NOT NULL DEFAULT false`
- `default_recalculation_policy VARCHAR(40) NOT NULL DEFAULT 'PROMPT_ON_OVERRIDE'` (`AUTO_RECALCULATE` | `PROMPT_ON_OVERRIDE` | `MANUAL_ONLY`)
- `missing_min_price_behavior VARCHAR(30) NOT NULL DEFAULT 'ALLOW'` (`ALLOW` | `WARN` | `BLOCK`)
- `min_price_promo_interaction VARCHAR(40) NOT NULL DEFAULT 'BLOCK_REQUIRE_APPROVAL'` (`CAP_AT_MINIMUM` | `BLOCK_REQUIRE_APPROVAL` | `EXCLUDE_PROMO`)
- `free_item_min_price_policy VARCHAR(40) NOT NULL DEFAULT 'EXEMPT_APPROVED_PROMO'` (`EXEMPT_APPROVED_PROMO` | `BLOCK_REQUIRE_APPROVAL`)
- `allow_self_approval_override BOOLEAN NOT NULL DEFAULT false`
- `allow_self_approval_min_price BOOLEAN NOT NULL DEFAULT false`
- `price_audit_retention_days INT NOT NULL DEFAULT 2555` (~7 years)

### 2.5 `sales_order_lines` & `sales_invoice_lines`
- `customer_pricing_rule_id BIGINT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE SET NULL`
- `minimum_selling_price_snapshot DECIMAL(18, 4) NULL`
- `price_override_status VARCHAR(30) NOT NULL DEFAULT 'NONE'` (`NONE` | `WITHIN_LIMIT` | `APPROVAL_REQUIRED` | `PENDING_APPROVAL` | `APPROVED` | `REJECTED` | `EXPIRED`)
- `price_override_reason TEXT NULL`
- `pricing_calculation_version VARCHAR(20) NOT NULL DEFAULT '2.0'`

### 2.6 `sales_order_approvals` & `pos_action_approvals`
- On `sales_order_approvals`:
  - `sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE CASCADE`
  - `expected_unit_price DECIMAL(18, 4) NULL`
  - `minimum_selling_price DECIMAL(18, 4) NULL`
  - `approval_context_hash VARCHAR(64) NULL` — SHA-256 hash of `(companyId, customerId, salesChannelId, productId, variantId, quantity, uomId, currencyId, requestedUnitPrice)`
  - `expires_at TIMESTAMPTZ(6) NULL`
  - `consumed_at TIMESTAMPTZ(6) NULL`
- On `pos_action_approvals`:
  - `inventory_item_id BIGINT NULL REFERENCES public.inventory_items(id) ON DELETE SET NULL`
  - `expected_unit_price DECIMAL(18, 4) NULL`
  - `minimum_selling_price DECIMAL(18, 4) NULL`
  - `approval_context_hash VARCHAR(64) NULL`
  - `consumed_at TIMESTAMPTZ(6) NULL`
  - Extend `PosApprovalOperationType` enum with `MINIMUM_PRICE_EXCEPTION` (additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS`).

### 2.7 `promotion_scopes`
- Extend `PromotionScopeType` enum with `SALES_CHANNEL` (`ALTER TYPE ... ADD VALUE IF NOT EXISTS`).
- Add `sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE` + index `(promotion_version_id, scope_type, sales_channel_id)`.

---

## 3. New Tables

### 3.1 `role_sales_channels`
Allowed sales channels per role (and optional per-company channel assignment metadata).
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE`
- `sales_channel_id UUID NOT NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE`
- `is_default BOOLEAN NOT NULL DEFAULT false`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints**: `UNIQUE (company_id, role_id, sales_channel_id)`; partial unique index `WHERE is_default = true AND is_active = true` on `(company_id, role_id)`.

### 3.2 `employee_sales_channels`
Allowed sales channels per employee (with optional default override and validity window).
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE`
- `sales_channel_id UUID NOT NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE`
- `is_default BOOLEAN NOT NULL DEFAULT false`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `valid_to TIMESTAMPTZ(6) NULL`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints**: `UNIQUE (company_id, employee_id, sales_channel_id)`; `CHECK (valid_to IS NULL OR valid_to > valid_from)`.

### 3.3 `price_override_policies`
Multi-level override limit policies (`PRODUCT_VARIANT > PRODUCT > PRODUCT_CATEGORY > USER > ROLE > SALES_CHANNEL > COMPANY`).
- `id BigInt PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `scope_type VARCHAR(30) NOT NULL` (`COMPANY` | `SALES_CHANNEL` | `ROLE` | `USER` | `PRODUCT_CATEGORY` | `PRODUCT` | `PRODUCT_VARIANT`)
- `sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE`
- `role_id UUID NULL REFERENCES public.roles(id) ON DELETE CASCADE`
- `employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE CASCADE`
- `category_id BIGINT NULL REFERENCES public.product_categories(id) ON DELETE CASCADE`
- `product_id BIGINT NULL REFERENCES public.products(id) ON DELETE CASCADE`
- `product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE`
- `max_discount_percent DECIMAL(7, 4) NOT NULL DEFAULT 0.0000` (`CHECK >= 0 AND <= 100`)
- `max_absolute_reduction DECIMAL(18, 4) NULL` (`CHECK IS NULL OR >= 0`)
- `allow_price_increase BOOLEAN NOT NULL DEFAULT false`
- `allow_price_decrease BOOLEAN NOT NULL DEFAULT true`
- `is_hard_cap BOOLEAN NOT NULL DEFAULT false` — When `true`, lower-level policies cannot widen this limit.
- `require_reason BOOLEAN NOT NULL DEFAULT true`
- `require_approval_above_limit BOOLEAN NOT NULL DEFAULT true`
- `approval_policy_id UUID NULL REFERENCES public.approval_policies(id) ON DELETE SET NULL`
- `valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `valid_to TIMESTAMPTZ(6) NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL`, `updated_by_employee_id BIGINT NULL`, `created_at`, `updated_at`
- **Indexes**: `(company_id, scope_type, is_active)`, `(company_id, employee_id, is_active)`, `(company_id, role_id, is_active)`, `(company_id, product_id, product_variant_id, is_active)`.

### 3.4 `customer_pricing_rules` & `customer_pricing_rule_versions`
Negotiated customer and customer-group pricing rules integrated into `PricingResolutionService`.
- `id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE CASCADE`
- `customer_group_id BIGINT NULL REFERENCES public.customer_groups(id) ON DELETE CASCADE`
- `price_list_id BIGINT NULL REFERENCES public.price_lists(id) ON DELETE SET NULL`
- `sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL`
- `product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT`
- `product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT`
- `unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT`
- `currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT`
- `pricing_method VARCHAR(30) NOT NULL DEFAULT 'FIXED_PRICE'` (`FIXED_PRICE` | `PERCENT_DISCOUNT` | `FIXED_DISCOUNT`)
- `fixed_price DECIMAL(18, 4) NULL` (`CHECK IS NULL OR > 0`)
- `discount_percent DECIMAL(7, 4) NULL` (`CHECK IS NULL OR (>= 0 AND <= 100)`)
- `discount_amount DECIMAL(18, 4) NULL` (`CHECK IS NULL OR >= 0`)
- `min_quantity DECIMAL(18, 4) NOT NULL DEFAULT 1.0000` (`CHECK > 0`)
- `max_quantity DECIMAL(18, 4) NULL` (`CHECK IS NULL OR >= min_quantity`)
- `priority INT NOT NULL DEFAULT 10`
- `valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `valid_to TIMESTAMPTZ(6) NULL`
- `approval_status VARCHAR(30) NOT NULL DEFAULT 'APPROVED'` (`DRAFT` | `PENDING_APPROVAL` | `APPROVED` | `REJECTED`)
- `version_number INT NOT NULL DEFAULT 1`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `notes TEXT NULL`, `created_by_employee_id`, `updated_by_employee_id`, `approved_by_employee_id`, `approved_at`, `created_at`, `updated_at`
- **Constraints**: `CHECK (customer_id IS NOT NULL OR customer_group_id IS NOT NULL)`.
- **History Table (`customer_pricing_rule_versions`)**: Append-only snapshot of every create/update/approval/deactivation of a `customer_pricing_rules` row (`REVOKE UPDATE, DELETE`).

### 3.5 `minimum_selling_prices`
Product, variant, and optional channel minimum selling price floors.
- `id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE`
- `product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE`
- `sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE`
- `unit_of_measure_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT`
- `currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT`
- `min_selling_price DECIMAL(18, 4) NOT NULL` (`CHECK >= 0`)
- `allow_variant_override BOOLEAN NOT NULL DEFAULT true`
- `requires_approval_below BOOLEAN NOT NULL DEFAULT true`
- `approval_policy_id UUID NULL REFERENCES public.approval_policies(id) ON DELETE SET NULL`
- `effective_from TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `effective_to TIMESTAMPTZ(6) NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id`, `updated_by_employee_id`, `created_at`, `updated_at`
- **Indexes**: `(company_id, product_id, product_variant_id, sales_channel_id, is_active, effective_from DESC)`.

### 3.6 `price_change_audit_logs` (Immutable Append-Only)
- `id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `event_type VARCHAR(60) NOT NULL` (`MANUAL_PRICE_INCREASE` | `MANUAL_PRICE_DECREASE` | `DISCOUNT_OVERRIDE` | `MINIMUM_PRICE_VIOLATION` | `APPROVAL_REQUESTED` | `APPROVAL_GRANTED` | `APPROVAL_REJECTED` | `PRICE_RECALCULATION` | `CUSTOMER_PRICING_APPLIED` | `PROMOTION_APPLIED` | `PROMOTION_REMOVED` | `PRICING_RULE_CHANGED`)
- `actor_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT`
- `actor_role_context JSONB NOT NULL DEFAULT '[]'`
- `sales_channel_id UUID NULL REFERENCES public.sales_channels(id) ON DELETE SET NULL`
- `customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE SET NULL`
- `product_id BIGINT NULL REFERENCES public.products(id) ON DELETE SET NULL`
- `product_variant_id BIGINT NULL REFERENCES public.product_variants(id) ON DELETE SET NULL`
- `sales_order_id BIGINT NULL REFERENCES public.sales_orders(id) ON DELETE SET NULL`
- `sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE SET NULL`
- `sales_invoice_id BIGINT NULL REFERENCES public.sales_invoices(id) ON DELETE SET NULL`
- `original_reference_price DECIMAL(18, 4) NULL`
- `previous_price DECIMAL(18, 4) NULL`
- `requested_price DECIMAL(18, 4) NULL`
- `approved_price DECIMAL(18, 4) NULL`
- `final_price DECIMAL(18, 4) NULL`
- `discount_percent DECIMAL(7, 4) NULL`
- `minimum_selling_price DECIMAL(18, 4) NULL`
- `price_list_id BIGINT NULL REFERENCES public.price_lists(id) ON DELETE SET NULL`
- `customer_pricing_rule_id BIGINT NULL REFERENCES public.customer_pricing_rules(id) ON DELETE SET NULL`
- `promotion_id BIGINT NULL REFERENCES public.promotions(id) ON DELETE SET NULL`
- `override_reason TEXT NULL`
- `approval_request_id VARCHAR(100) NULL`
- `approval_source VARCHAR(30) NULL` (`SALES_ORDER_APPROVAL` | `POS_ACTION_APPROVAL`)
- `approver_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `pricing_snapshot JSONB NULL`
- `correlation_id VARCHAR(128) NOT NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Immutability**: `REVOKE UPDATE, DELETE ON public.price_change_audit_logs FROM PUBLIC, authenticated;` + trigger `trg_prevent_price_audit_mutation` raising exception on `UPDATE`/`DELETE`.
- **Indexes**: `(company_id, created_at DESC)`, `(sales_order_id, created_at DESC)`, `(sales_invoice_id, created_at DESC)`, `(company_id, event_type, created_at DESC)`, `(company_id, actor_employee_id, created_at DESC)`, `(company_id, product_id, created_at DESC)`, `(correlation_id)`.

---

## 4. State Transitions

### 4.1 Price Override / Minimum Price Approval Lifecycle
`NONE` → `WITHIN_LIMIT` (auto-accepted)  
`NONE` → `APPROVAL_REQUIRED` → `PENDING_APPROVAL` → `APPROVED` → `CONSUMED` (on order confirm / POS checkout)  
`PENDING_APPROVAL` → `REJECTED` (order returns to `DRAFT`)  
`APPROVED` → `EXPIRED` / `STALE` (if TTL passes OR any pricing context input changes `approval_context_hash`)

### 4.2 Customer Pricing Rule Lifecycle
`DRAFT` → (`PENDING_APPROVAL` if approval enabled) → `APPROVED` (active within `[valid_from, valid_to]`) → `INACTIVE` / `EXPIRED`  
Every mutation appends an immutable row to `customer_pricing_rule_versions`.
