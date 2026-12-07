# Advanced Sales, Pricing & Channels Governance Guide

**Feature**: `022-sales-pricing-channels`
**Primary Entry Hub**: `/sales/settings` (`src/routes/sales/settings.tsx`)

---

## 1. Architecture Overview

Feature 022 unifies **Default Sales Channel Resolution**, **Customer-Specific Pricing**, **Price Override Governance**, **Minimum Selling Price Floor Protection**, **Channel-Specific Promotions & Coupons**, and **Immutable Price Change Auditing** into a single deterministic commercial pipeline shared across **Sales Orders** (`SalesOrderService`) and **POS Checkouts** (`PosSalesService`).

Core shared modules:
- **Channel Resolution**: `src/modules/sales-channels/services/sales-channel-resolution.service.ts`
- **Unified Cart Pricing Engine**: `src/modules/pricing/services/pricing-resolution.service.ts` (`resolveUnifiedCartPricing`)
- **Customer Pricing Agreements**: `src/modules/pricing/services/customer-pricing-rule.service.ts`
- **Price Override Limits & Context Hash**: `src/modules/pricing/services/price-override-policy.service.ts` & `src/modules/pricing/utils/pricing-governance-math.ts`
- **Minimum Selling Price Protection**: `src/modules/pricing/services/minimum-selling-price.service.ts`
- **Channel Promotions & Coupons**: `src/modules/promotions/services/promotion-calculation.service.ts`, `condition-evaluator.service.ts`, `coupon-lifecycle.service.ts`
- **Immutable Price Change Audit**: `src/modules/pricing/services/price-change-audit.service.ts`
- **Unified Settings Hub**: `src/modules/sales/services/sales-settings.service.ts`

---

## 2. Business Rules & Precedence Hierarchies

### 2.1 Default Sales Channel Resolution
1. **User Default** (`employees.default_sales_channel_id` or `employee_sales_channels.is_default = true`)
2. **Role Default** (`roles.default_sales_channel_id` ordered by `channel_priority DESC`)
3. **Company Default** (`companies.default_sales_channel_id`)

> Multiple conflicting active role defaults with distinct channels are surfaced with `needsConfirmation: true` rather than silently guessing. Manual channel selection and POS checkout are validated against `employee_sales_channels` / `role_sales_channels` via `assertUserChannelAccess` and POS terminal lock rules.

### 2.2 Centralized Price Resolution Precedence (`PricingResolutionService.resolveUnifiedCartPricing`)
For every line, batched in O(1) database queries:
1. **Customer Pricing Rule** (`customer_pricing_rules` with precedence: `Customer+Variant` > `Customer+Product` > `CustomerGroup+Variant` > `CustomerGroup+Product`; tie-breakers: `priority DESC`, channel-scoped > global, `valid_from DESC`; differing active prices at equal rank trigger `CONFLICT` instead of silent winner selection).
2. **Scoped Active Price List** (`Channel` / `CustomerGroup` / `Customer` / `Branch` > `Company Default Price List`) -> Variant > Product fallback -> Quantity Tiers -> UOM Conversion -> FX Conversion.
3. **Customer Group Discount Fallback** (`CustomerGroup.discountPercent`) if no Customer Rule or Price List override supersedes it.

Historical confirmed documents (`SalesOrderLine`, `SalesInvoiceLine`) persist `originalUnitPrice`, `minimumSellingPriceSnapshot`, `pricingSnapshot`, and `pricingCalculationVersion` so later price list/rule updates never alter historical orders/invoices.

### 2.3 Manual Price Override Governance & Context-Hash Binding
- Multi-scope precedence: `PRODUCT_VARIANT` > `PRODUCT` > `PRODUCT_CATEGORY` > `USER` > `ROLE` > `SALES_CHANNEL` > `COMPANY`.
- Policies marked `isHardCap = true` enforce ceiling monotonicity across lower scopes.
- Any override above permitted limits or violating policy creates a line-bound approval (`SalesOrderApproval` / `PosActionApproval`) stamped with SHA-256 `approvalContextHash` over `(companyId, customerId, salesChannelId, productId, variantId, quantity, unitOfMeasureId, currencyId, requestedUnitPrice)` plus `consumedAt` single-use tracking and atomic `updateMany({ where: { id, status: 'PENDING' } })` concurrency locking.

### 2.4 Minimum Selling Price Protection
- Precedence: `Channel+Variant` > `Global+Variant` (only when parent product rule allows `allowVariantOverride`) > `Channel+Product` > `Global+Product`.
- Validated on the **post-discount, pre-tax net unit selling price**, allocating order-level, coupon, BOGO, and bundle discounts proportionally.
- Violations obey `min_price_promo_interaction` (`BLOCK_REQUIRE_APPROVAL`, `CAP_AT_MINIMUM`, `EXCLUDE_PROMO`) and route below-floor manual overrides through `MINIMUM_PRICE_EXCEPTION` approvals.
- Price Lists scan for configured prices below active minimum floors via `MinimumSellingPriceService.scanPriceListConflicts`.

---

## 3. RBAC Permissions Catalog (34 Keys)

Registered in `src/modules/rbac/registry/permissions.catalog.ts` and seeded idempotently via `prisma/seeds/sales-pricing-channels.seed.ts`:
- **Sales Settings Hub**: `sales.settings.view`, `sales.settings.general.manage`, `sales.settings.channels.manage`, `sales.settings.default_channel.manage`, `sales.settings.price_override.manage`, `sales.settings.minimum_price.manage`, `sales.settings.customer_pricing.manage`, `sales.settings.promotions.manage`, `sales.settings.approvals.manage`
- **Channel Assignments**: `sales.channels.default.view`, `sales.channels.default.assign_company`, `sales.channels.default.assign_role`, `sales.channels.default.assign_user`, `sales.channels.switch`
- **Customer Pricing**: `sales.pricing.customer_rules.view`, `sales.pricing.customer_rules.create`, `sales.pricing.customer_rules.update`, `sales.pricing.customer_rules.delete`, `sales.pricing.customer_rules.approve`
- **Override Governance**: `sales.pricing.override_policy.view`, `sales.pricing.override_policy.manage`, `sales.pricing.override.within_limit`, `sales.pricing.override.approve`, `sales.pricing.price_increase`
- **Minimum Selling Price**: `sales.pricing.minimum_price.view`, `sales.pricing.minimum_price.manage`, `sales.pricing.minimum_price.override`, `sales.pricing.minimum_price.approve`
- **Promotions & Audit**: `sales.pricing.audit.view`, `sales.pricing.audit.export`, `sales.pricing.recalculate`, `sales.pricing.snapshot.view`, `promotions.channel_scope.manage`, `promotions.coupon.channel_validate`

Conservative grants apply by default: standard `sales_rep` and `pos_cashier` roles do **not** receive approval, minimum-price override, policy configuration, or CSV export permissions.

---

## 4. Row-Level Security & Append-Only Triggers

Migrations:
- `prisma/migrations/20261202000001_sales_pricing_channels_schema/migration.sql` (additive schema extensions & 7 new tables)
- `prisma/migrations/20261202000002_sales_pricing_channels_rls_and_immutability/migration.sql` (RLS enabled across all 7 tables + `BEFORE UPDATE OR DELETE` PostgreSQL triggers rejecting mutation on `price_change_audit_logs` and `customer_pricing_rule_versions`)
- `prisma/migrations/20261202000003_sales_pricing_channels_rbac_seed/migration.sql` (permission metadata sync)

### Rollback Guidance
All schema migrations are strictly additive:
1. Disable enforcement toggles cleanly at runtime via `/sales/settings` (`allowSelfApprovalOverride`, `missingMinPriceBehavior = 'ALLOW'`, `customerPricingEnabled = false`).
2. If database rollback is required, drop Feature 022 triggers/tables in reverse migration order (`000003` -> `000002` -> `000001`) only on non-production backups; production audit logs should remain archived for compliance.

---

## 5. Verification Commands

```bash
# Run Feature 022 automated tests
pnpm vitest run src/test/sales-pricing-channels

# Re-run idempotent RBAC & settings seed (requires Postgres reachable)
pnpm tsx prisma/seeds/sales-pricing-channels.seed.ts

# TypeScript & Production Build
pnpm typecheck
pnpm build
```
