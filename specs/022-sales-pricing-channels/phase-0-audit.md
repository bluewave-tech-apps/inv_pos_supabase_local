# Phase 0 — Mandatory Existing Architecture Audit Report

**Feature**: `022-sales-pricing-channels` — Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements  
**Audit Date**: 2026-12-01  
**Mode**: Read-Only Codebase, Schema, Migration, RBAC/RLS, Services & UI Audit (zero schema, migration, or application code changes performed)

---

## 1. Existing Architecture Report

### 1.1 Verified Technology Stack
- **Package Manager**: `pnpm@10.26.1` (`package.json`)
- **Framework & Routing**: TanStack Start (`@tanstack/react-start@^1.112.0`), TanStack Router (`^1.112.0`), React `^19.0.0`, Vite `^6.2.0`, TypeScript `^5.7.3`
- **Database & ORM**: Prisma 7 (`prisma@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.13.3`) on PostgreSQL / Supabase Local (`prisma/schema.prisma`, `src/lib/db/prisma.ts`)
- **Auth & RLS**: `@supabase/supabase-js@^2.49.1`, `@supabase/ssr@^0.5.2` with PostgreSQL Row-Level Security (`public.current_company_id()`, `public.current_employee_id()`, `public.has_permission()`, `public.has_branch_scope()`, `public.has_warehouse_scope()`)
- **State, Queries, Forms, Validation, Math**: `@tanstack/react-query@^5.66.9`, `zustand@^5.0.3`, `react-hook-form@^7.54.2`, `zod@^3.24.2`, `decimal.js@^10.6.0` (`src/lib/math/decimal.ts`), `framer-motion@^12.4.7`, `i18next@^26.5.12` (EN + AR)
- **UI**: shadcn/ui (Radix UI + Tailwind CSS `^4.0.9`), `lucide-react`, `@tanstack/react-table@^8.21.2`
- **Testing**: `vitest@^3.0.7` (`src/test/`, `src/tests/`)

### 1.2 Backend Entry & Module Boundaries
- **Server Entry Patterns**:
  - TanStack Start Server Functions (`createServerFn`) in `src/modules/<domain>/api/*.ts` (used exclusively by `pricing` and `sales`, and also by `promotions` / `pos` / `sales-channels`).
  - HTTP REST API routes (`createFileRoute('/api/...')`) in `src/routes/api/` (present for `promotions`, `coupons`, `pos`, `sales-channels`, `customers`, etc.; **none** exist for `sales` or `pricing`).
- **Existing Domain Modules** (`src/modules/`):
  - `pricing` (47 files): Price lists, versions, items, quantity tiers, scope assignments, centralized `PricingResolutionService`, `PricingSettingsService`, `PriceOverrideAuthorizerService`, `PricingAuditService`.
  - `promotions` (52 files): Promotion rules, versioning, approval workflow, condition/reward/stacking/allocation engines, coupons (`CouponCampaign`, `Coupon`, reservation/redemption), `PromotionSetting`, `PromotionAuditLog`, `PromotionCalculationLog`.
  - `sales` (50 files): Commercial `SalesOrder`, `SalesType`, `SalesPolicy`, `SalesOrderApproval`, `SalesFulfillment`, `SalesGoodsIssueService`, `SalesInvoice`, `SalesCreditService`, `SalesPaymentAllocationService`, `SalesRepricingService`, `SalesAuditService`.
  - `pos` (111 files): `PosTerminal`, `PosSession`, `PosRegisterSession`, `PosEmployeeShift`, `PosSetting`, `PosActionApproval`, `PosPricingService`, `PosPromotionService`, `PosSalesService`, `PosCheckoutService`, `PosAuthorizationService`.
  - `sales-channels` (67 files): `SalesChannelType`, `SalesChannel`, `SalesChannelSettings`, `SalesChannelOrderSettings`, `SalesChannelListing`, `SalesChannelFulfillmentLocation`, `SalesChannelInventoryPolicy`, `SalesChannelInventoryAllocation`, `SalesChannelPaymentMethod`, `SalesChannelApprovalRequest`, `SalesChannelAuditLog`, `SalesChannelExecutionService`.
  - `finance` (`CurrencyService`, `TaxService`), `units` (`UnitsService`), `customers`, `products`, `employees`, `rbac`.

---

## 2. Existing Database & Relationship Map

### 2.1 Core Tables & Key Columns
| Logical Entity | Actual Table (`prisma/schema.prisma`) | PK Type | Key Columns & Relationships |
|---|---|---|---|
| Company | `companies` | `BigInt` | `code`, `default_currency_id`, `is_active` |
| Employee | `employees` | `BigInt` | `auth_user_id` (UUID), `primary_branch_id`, `status`; **no channel or pricing override fields** |
| Role | `roles` | `UUID` | `key`, `name`, `role_type`, `is_system_protected`, `is_active`; **no default channel or priority** |
| Role Assignment | `employee_role_assignments` | `UUID` | `employee_id`, `role_id`, `scope_type` (`COMPANY`/`BRANCH`/`WAREHOUSE`), `effective_from`, `effective_to`, `status` |
| Assignment Scope | `assignment_scopes` | `BigInt` | `assignment_id`, `scope_type`, `branch_id`, `warehouse_id`; **no `sales_channel_id`** |
| Permission Override | `user_permission_overrides` | `UUID` | `employee_id`, `permission_id`, `effect` (`GRANT`/`DENY`), `scope_type`, `branch_id`, `warehouse_id`, `status` |
| Approval Policy / Action | `approval_policies`, `approval_actions` | `UUID` | `document_type`, `min_amount`, `max_amount`, `branch_id`, `warehouse_id`, `required_permission_key`, `allow_self_approval` |
| Security Audit Log | `security_audit_logs` | `BigInt` | Immutable (`REVOKE UPDATE, DELETE`); `actor_employee_id`, `event_type`, `target_entity_type`, `target_entity_id`, `old_values`, `new_values`, `reason` |
| Product & Variant | `products`, `product_variants` | `BigInt` | `default_tax_id` / `tax_id`, `base_uom_id`, `status`/`is_active`; **no cost/price or `min_selling_price` columns exist** |
| Unit Conversion | `product_unit_conversions`, `units_of_measure` | `BigInt` | `product_id`, `variant_id?`, `from_uom_id`, `to_uom_id`, `conversion_factor` |
| Customer & Group | `customers`, `customer_groups` | `BigInt` | `customers.customer_group_id` (nullable single group), `customer_groups.default_price_list_id`, `customer_groups.discount_percent` (`Decimal(5,2)`), `customer_groups.priority` |
| Price List | `price_lists` | `BigInt` | `company_id`, `code`, `name`, `type`, `status`, `allow_manual_override`, `is_default`, `archived_at` |
| Price List Version | `price_list_versions` | `BigInt` | `price_list_id`, `version_number`, `currency_id`, `status` (`DRAFT`..`PUBLISHED`..`RETIRED`), `effective_from`, `tax_inclusive` |
| Price List Item | `price_list_items` | `BigInt` | `price_list_version_id`, `product_id`, `product_variant_id?`, `unit_of_measure_id`, `unit_price DECIMAL(18,4)`, `is_active` |
| Quantity Tiers | `price_list_quantity_tiers` | `BigInt` | `price_list_item_id`, `tier_sequence`, `min_quantity`, `max_quantity?`, `unit_price DECIMAL(18,4)` |
| Price List Assignment | `price_list_assignments` | `BigInt` | `scope_type`, `target_id VARCHAR(100)`, `sales_channel_id UUID?`, `is_default`, `specificity_rank`, `priority`, `valid_from`, `valid_to`, `is_active` |
| Price List History | `price_list_version_history` | `BigInt` | Immutable (`REVOKE UPDATE, DELETE`); `price_list_id`, `price_list_version_id?`, `action`, `actor_employee_id`, `diff_payload` |
| Pricing Settings | `pricing_settings` | `BigInt` | 1:1 per `company_id`: `variant_fallback_to_product`, `missing_price_behavior`, `customer_group_pricing_enabled`, `quantity_tiers_enabled`, `require_customer_change_confirmation`, `allow_price_override`, `require_price_override_reason`, `allow_zero_price`, `offline_pricing_enabled`, `offline_pricing_ttl_hours`, `default_price_list_id` |
| Sales Channel & Types | `sales_channels`, `sales_channel_types` | `UUID` | `sales_channel_types.promotion_channel_map` (`PromotionChannelType?`), `sales_channels.status`, `default_currency_id`; 1:1 `sales_channel_settings` (`allow_discount`, `minimum_order_amount`, `maximum_order_amount`), `sales_channel_order_settings`, `sales_channel_inventory_policies`; 1:N `sales_channel_fulfillment_locations`, `sales_channel_listings`, `sales_channel_payment_methods`, `sales_channel_approval_requests`, `sales_channel_audit_logs` |
| Sales Types & Policies | `sales_types`, `sales_policies` | `BigInt` | `sales_policies` scoped by `(company_id, sales_channel_id?, sales_type_id?)`; includes `requires_manager_approval_for_discount`, `max_unapproved_discount_percent DECIMAL(5,2)` |
| Sales Orders & Lines | `sales_orders`, `sales_order_lines` | `BigInt` | Order has `sales_channel`, `sales_channel_id UUID?`, `sales_type_id`, `approval_status`, `discount_total`, `promotion_discount_total`, `coupon_discount_total`, `manual_discount_total`; Line has `unit_price`, `discount_percent`, `tax_rate`, `price_list_id`, `price_list_version_id`, `price_list_item_id`, `quantity_tier_id`, `original_unit_price`, `pricing_resolved_at`, `pricing_snapshot JSONB`, `is_gift_line`, `source_promotion_id`, `promotion_discount_amount`, `manual_discount_amount` |
| Sales Invoices & Lines | `sales_invoices`, `sales_invoice_lines` | `BigInt` | Mirror pricing/promo snapshot columns + `pos_terminal_id`, `pos_session_id`, `sales_channel`, `sales_channel_id UUID?` |
| Sales Order Approvals & Audit | `sales_order_approvals`, `sales_audit_logs` | `BigInt` | `sales_order_approvals` (`approval_type`: `DISCOUNT_OVERRIDE`, `PRICE_OVERRIDE`, etc., `original_value JSONB`, `requested_value JSONB`, `status`); `sales_audit_logs` (`entity_name`, `entity_id`, `action`, `previous_state`, `new_state`) |
| POS Terminal, Settings, Approvals | `pos_terminals`, `pos_settings`, `pos_action_approvals` | `Text`/`UUID` | `pos_terminals.sales_channel` + `sales_channel_id`, `default_price_list_id`; `pos_settings` 4-tier (`COMPANY`/`BRANCH`/`STORE`/`TERMINAL`) including `max_cashier_discount_percent`, `allow_price_override`; `pos_action_approvals` (`PRICE_OVERRIDE`, `MANUAL_DISCOUNT`, `requested_amount`, `requested_percent`) |
| Promotions & Coupons | `promotions`, `promotion_versions`, `promotion_channels`, `promotion_scopes`, `promotion_settings`, `promotion_applications`, `promotion_application_lines`, `coupons`, `coupon_campaigns`, `coupon_redemptions` | `BigInt` | `promotion_channels` links `promotion_version_id` to `PromotionChannelType` enum (`POS`, `ONLINE_STORE`, `MOBILE_APP`, `DIRECT_SALES`, `B2B_WHOLESALE`, `ALL`); `promotion_scopes` has `branch_id`, `store_id`, `warehouse_id`, `pos_terminal_id`, `customer_group_id`, `customer_id`, `price_list_id` (**no `sales_channel_id`**); `promotion_settings` has `allow_manual_discount_with_promo`, `manual_discount_requires_approval`, `max_manual_discount_percent` |

> **Critical Schema Finding**: `PricingAuditService.logPriceAudit()` references `prisma.pricingAuditLog`, **which does not exist in `prisma/schema.prisma`**. Calls silently swallow the missing table (`try { if (p.pricingAuditLog) ... } catch {}`), meaning manual price overrides and repricing events are NOT persisted to a dedicated price audit table today!

---

## 3. Existing Pricing Flow

1. **Resolution (`PricingResolutionService.resolvePrice` in `src/modules/pricing/services/pricing-resolution.service.ts`)**:
   - **Shortcut bug**: If `context.allowManualOverride && context.manualPrice` is set, returns `priceSource: 'MANUAL'` immediately without loading `PricingSetting`, checking override limits, recording reference price, or validating minimum price. Also hardcodes `currencyCode: 'EGP'`.
   - **Candidate Assignments (`PriceListAssignmentService.getCandidateAssignmentsForContext`)**: Queries `price_list_assignments` + synthetic fallbacks (`CustomerGroup.defaultPriceListId`, `PosTerminal.defaultPriceListId`).
   - **Specificity Precedence (`ScopeSpecificityResolver.resolveAssignment`)**:
     - `CUSTOMER (700) > CUSTOMER_GROUP (600) > POS_TERMINAL (500) > STORE (400) > BRANCH (300) > SALES_CHANNEL (200) > COMPANY (100)`.
     - Tie on `(specificityRank, priority)` for different `priceListId`s returns `CONFLICT`.
   - **Version & Item Lookup**: Selects latest effective `PUBLISHED` `PriceListVersion`; looks up exact `(productId, productVariantId, unitOfMeasureId)` then falls back to `productVariantId = null` (`variantFallbackToProduct`). If unpriced and `missingPriceBehavior === 'FALLBACK_TO_DEFAULT'`, falls back to `settings.defaultPriceListId` only (does not cascade down remaining scopes).
   - **Volume Tiers**: Applies `PriceListQuantityTier` (`QuantityTierEvaluatorService.evaluateTier`).
   - **Gaps**: No UOM conversion (`UnitsService`), no currency check/FX conversion (`CurrencyService`), no tax lookup (`TaxService`), ignores `PricingSetting.customerGroupPricingEnabled`, ignores `CustomerGroup.discountPercent`, and has no Minimum Selling Price validation.

2. **Promotions (`PromotionCalculationService.calculate` in `src/modules/promotions/services/promotion-calculation.service.ts`)**:
   - Evaluates active cached promotions (`PromotionCacheService`), coupon codes (`CouponLifecycleService.validateCoupon`), `PromotionChannel` + `PromotionScope` + `PromotionSchedule` (`ConditionEvaluatorService`), `PromotionConditionGroup` trees, `RewardEvaluatorService`, `StackingEngineService`, and `DiscountAllocationService`.
   - **Verified Bug**: In `PromotionCalculationService.calculate()` (lines 190–218), channel resolution calls `salesChannelExecutionService.resolveChannelContext(...)` and tries to read `(chCtx.channel.channelType as any)?.promotionChannelMap` — but `ResolvedChannelContext` has no `.channel` property (the mapped value is `chCtx.promotionChannel`). This throws inside a `try/catch` and silently falls back to `input.channel` (`'POS'` by default). Furthermore, `couponLifecycleService.validateCoupon` is passed `input.channel` before resolution and ignores channel/scope eligibility anyway.

---

## 4. Existing Sales & POS Flow

### 4.1 Sales Order Flow (`src/modules/sales/`)
- **Creation (`SalesOrderService.createSalesOrder`)**:
  - `SalesOrderWizard.tsx` / `src/routes/sales/orders/create.tsx` resolve line prices via `resolveSalesOrderLinePriceServerFn` -> `PricingResolutionService.resolvePrice`, but **do not** expose channel selection or resolve user/role default sales channels (defaults to `channel: 'B2B_WHOLESALE'`, `salesChannelId: null`).
  - On submit, `createSalesOrder` skips `PricingResolutionService` whenever the client submits `unitPrice` (`if (l.unitPrice !== undefined && !l.resolvePriceFromCatalog)`), trusting client-supplied unit price without recording `originalUnitPrice` or validating override limits or minimum selling prices!
  - Discount approval checks only `maxLineDiscountPercent > effectivePolicy.maxUnapprovedDiscountPercent` (`SalesPolicy`), completely missing price reductions done by editing `unitPrice` directly.
- **Draft Editing (`SalesOrderService.updateDraftOrder`)**: Recomputes line totals from raw client `unitPrice` and wipes `priceListId`, `priceListVersionId`, `originalUnitPrice`, `pricingSnapshot`. Does not call `PricingResolutionService` or `promotionCalculationService`.
- **Repricing (`SalesRepricingService.repriceSalesOrder`)**: Hardcodes `unitOfMeasureId: '1'` and omits `salesChannelId`; logs to broken `PricingAuditService.logPriceAudit()`.
- **Confirmation (`SalesOrderService.confirmSalesOrder`)**: Checks `approvalStatus`, credit limit, and `SalesChannelExecutionService.assertChannelStockAvailabilityForUpdate`, reserves `stock_balances` (`AVAILABLE`) `FOR UPDATE`. Does not revalidate price lists, overrides, minimum selling prices, or channel authorization.
- **Fulfillment & Invoicing**: Staged `SalesFulfillment` (`PENDING` -> `PICKING` -> `PACKED` -> `DISPATCHED` via `SalesGoodsIssueService`) deducts stock at Goods Issue; `SalesInvoiceService.createAllocatedInvoice` + `issueInvoice` handles invoicing without deducting stock.

### 4.2 POS Flow (`src/modules/pos/`)
- **Context**: `PosTerminal` -> `PosSession` -> `PosRegisterSession` -> `PosEmployeeShift`. `PosTerminal` links to `SalesChannel` (`salesChannelId` / `salesChannel = 'POS'`) and `defaultPriceListId`.
- **Pricing**: Catalog lookup and scan call `PosPricingService` -> `PricingResolutionService`.
- **Checkout (`PosCheckoutService.checkout` -> `PosSalesService.executeCheckout`)**:
  - Verifies terminal/session/shift, RBAC (`pos.sale.create`), warehouse policy, stock-count locks, payment methods, and `SalesChannelExecutionService.validateChannelCheckoutRules` (note: passes `inventoryItemId` without `productId`/`productVariantId`, skipping published-listing checks).
  - Performs server-authoritative price comparison against `PosPricingService.resolveScannedItemPrice`. If overridden, checks `posActionApproval` (`PRICE_OVERRIDE`) or `pos.price.override`, **but**:
    1. `verifyApprovedActionIfPresent` does **not** verify that `posActionApproval` matches the specific line/product/price being overridden (reusable across items/prices within TTL!).
    2. Does **not** enforce per-user/role/channel/product override percentage limits or minimum selling price.
    3. Manual discount limits use two uncoordinated systems: `PosSetting.max_cashier_discount_percent`, `PromotionSetting.maxManualDiscountPercent`, and a hardcoded `20%` check in `PosSalesService`.
    4. Does **not** write price change audit rows (only `SecurityAuditLog` for PIN/approval events).
  - Creates posted `SalesInvoice`, posts `SALES_ISSUE` (or `StockReservation` for deferred delivery), and `PosCheckoutService` creates a linked `COMPLETED` `SalesOrder` + `SalesInvoiceAllocation`.

---

## 5. Existing RBAC, Role Matrix & RLS Map

### 5.1 Authorization & RLS Architecture
- **RBAC Core**: `modules` -> `screens` -> `permissions` (`module.resource.action`) -> `role_permissions` -> `employee_role_assignments` + `assignment_scopes` (`COMPANY` | `BRANCH` | `WAREHOUSE`) + `user_permission_overrides` (`GRANT` | `DENY`).
- **Server Guards**: `authorizeOperation()` (`src/modules/rbac/services/operation-authorizer.server.ts`), `SalesAuthService` (`src/modules/sales/services/sales-auth.service.ts`), `PosAuthorizationService` (`src/modules/pos/services/pos-authorization.service.ts`), `SalesChannelAuthService`, `authorizePromotionOperation()`.
- **RLS Helpers**: `public.current_employee_id()`, `public.current_company_id()`, `public.has_permission(key, branch_id, warehouse_id)`, `public.has_branch_scope()`, `public.has_warehouse_scope()`. Note: `super_admin` bypasses permission checks inside `has_permission()` (migration `20261117000002`).
- **Existing Registry Entries**:
  - `modules.registry.ts`: `sales` (id 6), `pos` (id 7), `customers` (id 10), `employees` (id 13), `security` (id 19), `price_lists` (id 25), `promotions` (id 26), `sales_channels` (id 27).
  - `screens.registry.ts`: `sales.settings` (id 259, routePath `/sales/settings`, requiredPermissionKey `sales.settings.view`, `isNavVisible: true`) **is already registered in DB**, but the frontend route `src/routes/sales/settings.tsx` and sidebar link in `AppSidebar.tsx` do not exist yet!
  - Existing relevant permissions in `permissions.catalog.ts`:
    - `sales.settings.view`, `sales.settings.manage`, `sales.settings.policies.manage`
    - `sales.orders.override_price`, `sales.orders.override_discount`, `sales.orders.approve`, `sales.audit.view`, `sales.audit.export`
    - `products.price_list.*`, `products.pricing.resolve`, `products.pricing.preview`, `products.pricing.settings.view`, `products.pricing.settings.manage`
    - `pos.price.override`, `pos.discount.apply`, `pos.discount.override`, `pos.approval.grant`, `pos.approval.approve`, `pos.approval.pin_override`
    - `sales_channels.*`, `promotions.*`
  - **Existing Business Roles (`default-roles.ts`)**: `super_admin`, `system_owner`, `company_admin`, `security_administrator`, `sales_manager`, `sales_supervisor`, `sales_representative`, `sales_associate`, `sales_auditor`, `pricing_manager`, `channel_manager`, `marketing_manager`, `marketing_specialist`, `promotion_approver`, `pos_manager`, `pos_supervisor`, `pos_cashier`, `senior_cashier`, `cashier`, `branch_manager`, `store_manager`, `auditor`, `compliance_auditor`.

---

## 6. Reusable Services & Components

| Capability | Existing Reusable Asset | Notes on Reuse |
|---|---|---|
| Price List & Scope Resolution | `PricingResolutionService`, `ScopeSpecificityResolver`, `PriceListAssignmentService`, `VersionSelectorService`, `ItemPriceResolverService`, `QuantityTierEvaluatorService`, `PricingSnapshotService` | Extend `PricingResolutionService` into the unified Sales + POS Pricing Engine rather than replacing it |
| Promotions & Coupons | `PromotionCalculationService`, `ConditionEvaluatorService`, `RewardEvaluatorService`, `StackingEngineService`, `DiscountAllocationService`, `CouponLifecycleService`, `PromotionApplicationService` | Fix `resolveChannelContext` bug, add `salesChannelId` scope/channel filtering, validate coupons by channel |
| Currency, Tax, UOM | `CurrencyService`, `TaxService`, `UnitsService`, `src/lib/math/decimal.ts` | Wire directly into `PricingResolutionService` |
| Sales Policies & Approvals | `SalesPolicyService`, `SalesApprovalService`, `PosApprovalService`, `ApprovalPolicy` | Extend `SalesPolicy` / `PricingSetting` and unify override/minimum-price approvals onto `SalesOrderApproval` + `PosActionApproval` |
| Channel Execution Guard | `SalesChannelExecutionService`, `SalesChannelPricingService`, `SalesChannelSettingsService` | Add user/role channel authorization & default resolution into channel context |
| Audit & Outbox | `SalesAuditService`, `SalesChannelAuditService`, `SecurityAuditLog`, `stageEventInOutbox` | Add `PriceChangeAuditLog` (or fix/create `pricing_audit_logs`) with append-only DB triggers/revokes |
| RBAC & Guards | `authorizeOperation`, `ScreenGuard`, `PermissionGate`, `STANDARD_PERMISSIONS`, `STANDARD_SCREENS` | Reuse existing permission registry & `sales.settings` screen |
| UI Components | `SalesOrderWizard.tsx`, `SalesOrderDetailView.tsx`, `CustomerDetailsView.tsx`, `ProductMasterForm.tsx`, `VariantDetailDrawer.tsx`, `ScopeChannelSelector.tsx`, `RoleDetailsTabs.tsx`, `UserAuthorizationProfilePage` | Extend existing tabs, drawers, and forms rather than building parallel UIs |

---

## 7. Missing Capabilities (Gap Summary)

1. **Feature 1 — Default Sales Channel per User/Role**:
   - No `defaultSalesChannelId`, `salesChannelPriority`, or `allowedSalesChannels` on `Role`, `Employee`, `AssignmentScope`, or `Company`/`SalesPolicy`.
   - No deterministic channel resolution service (`User Default > Role Default (by priority, conflict check) > Company Default > Manual Selection`).
   - No backend enforcement verifying the authenticated employee is permitted to transact on the submitted `salesChannelId`.
   - No Sales channel selector or auto-resolved default in `SalesOrderWizard.tsx`.
2. **Feature 2 — Price Override Limits**:
   - No configurable `PriceOverridePolicy` table supporting `Product/Variant > User > Role > Channel > Company` precedence, separate price-increase vs price-decrease rules, max %, max absolute reduction, reason requirement, and approval workflow.
   - `SalesOrderService` accepts raw client `unitPrice` without running `PricingResolutionService` or validating override limits.
   - `PosSalesService` does not enforce numeric override percentage limits per user/role/channel/product, nor bind `PosActionApproval` to a specific item/price.
3. **Feature 3 — Customer-Specific Pricing**:
   - `CustomerGroup.discountPercent` is unimplemented.
   - No lightweight direct customer-product-variant-channel-UOM negotiated pricing rule (without requiring a full manual `PriceList` + `PriceListVersion` + `PriceListAssignment` per customer), or unified customer pricing tab on `CustomerDetailsView`.
   - `PricingResolutionService` does not cascade down lower-ranked assignments when a customer/group price list exists but lacks a specific item.
4. **Feature 4 — Minimum Selling Price**:
   - No `minimum_selling_price` / `MinimumSellingPriceRule` on Company, Product, Variant, or Channel.
   - No post-discount, pre-tax net unit selling price floor check (including allocated order-level / bundle / BOGO promotions).
   - No minimum-price exception approval workflow or UI warnings in Price Lists, Product/Variant forms, Sales, or POS.
5. **Feature 5 — Price Change Audit**:
   - `PricingAuditService.logPriceAudit` points to a non-existent `pricingAuditLog` table.
   - No append-only `price_change_audit_logs` table capturing actor, role context, channel, order/POS invoice, original reference price, previous/requested/approved/final prices, discount %, minimum price, rule/promo refs, reason, approval ID, and correlation ID.
   - No Price History tab on `SalesOrderDetailView` and no dedicated Price Audit filter/export view.
6. **Feature 6 — Channel-Specific Promotions**:
   - `PromotionCalculationService` has the `chCtx.channel.channelType` bug preventing `salesChannelId` -> `PromotionChannelType` resolution.
   - `PromotionScope` lacks `sales_channel_id` for targeting specific `SalesChannel` instances (not just the 6 broad `PromotionChannelType` categories).
   - `CouponLifecycleService.validateCoupon` ignores `channel` and does not evaluate `PromotionChannel` or `PromotionScope`.
   - `SalesOrderService.updateDraftOrder` and `PosSalesService.executeCheckout` do not consistently re-evaluate channel-specific promotions when channel changes.
7. **Sales Settings UI (`/sales/settings`)**:
   - Registered in `screens.registry.ts` (`sales.settings`) with permission `sales.settings.view`, but no route or UI exists yet.

---

## 8. Required Schema Changes (Additive Only — For Phase 1 Design)

All changes will be additive, using `DECIMAL(18,4)` / `DECIMAL(7,4)` for money/percentages, FKs, comments, timestamps, and RLS:
1. **Channel Assignments & Defaults**:
   - Add `default_sales_channel_id UUID?` to `companies` (or `pricing_settings`/`sales_policies` company default) and `roles` (`default_sales_channel_id`, `channel_priority INT`), plus `employees` (`default_sales_channel_id`) and junction tables `role_sales_channels` / `employee_sales_channels` (allowed channels + default flag).
2. **Price Override Policies**:
   - New `price_override_policies` table: `company_id`, scope targets (`product_id?`, `product_variant_id?`, `category_id?`, `employee_id?`, `role_id?`, `sales_channel_id?`), `max_discount_percent DECIMAL(7,4)`, `max_absolute_reduction DECIMAL(18,4)?`, `allow_price_increase`, `allow_price_decrease`, `require_reason`, `require_approval_above_limit`, `approval_policy_id?`, `valid_from`, `valid_to?`, `is_active`.
3. **Customer-Specific Pricing Rules**:
   - New `customer_pricing_rules` table (integrated directly into `PricingResolutionService` alongside `PriceListAssignment`): `company_id`, `customer_id?`, `customer_group_id?`, `sales_channel_id?`, `price_list_id?`, `product_id`, `product_variant_id?`, `unit_of_measure_id`, `currency_id`, `pricing_method` (`FIXED_PRICE` | `PERCENT_DISCOUNT` | `FIXED_DISCOUNT`), `fixed_price?`, `discount_percent?`, `discount_amount?`, `min_quantity`, `max_quantity?`, `priority`, `valid_from`, `valid_to?`, `status`/`approval_status`, `is_active`, plus version/history tracking.
4. **Minimum Selling Price**:
   - New `minimum_selling_prices` table (covering Company policy, Product, Variant, and optional Channel overrides with `allow_variant_override`, `currency_id`, `effective_from`, `effective_to?`, `is_active`), plus `pricing_settings` extensions (`missing_min_price_behavior`, `min_price_promo_interaction`, `allow_self_approval_override`).
5. **Price Change Audit Log**:
   - New append-only `price_change_audit_logs` table (with `REVOKE UPDATE, DELETE` + immutability trigger, matching `security_audit_logs`), capturing all required event types, price snapshots, actor, role, channel, customer, product/variant, order/line/invoice, rule/promo/approval IDs, and `correlation_id` (with idempotency/dedup support).
6. **Sales Order / Approval Extensions**:
   - Add `minimum_selling_price_snapshot DECIMAL(18,4)?`, `price_override_status`, `applied_pricing_rule_id`, `pricing_calculation_version` (or structured fields inside `pricing_snapshot` + indexed columns on `sales_order_lines` / `sales_invoice_lines`), and `sales_order_line_id` + `expected_unit_price` / `approval_context_hash` on `sales_order_approvals` and `pos_action_approvals` so approvals cannot be reused across lines or altered prices.
7. **Promotion Channel Granularity**:
   - Add nullable `sales_channel_id UUID?` to `promotion_scopes` (and optional `is_excluded`) so promotions can target specific `SalesChannel` records in addition to `PromotionChannelType`.

---

## 9. Required API Changes (Extending Existing Server Functions & REST Handlers)

- **Pricing Engine (`src/modules/pricing/api/`)**:
  - Extend `resolveItemPriceServerFn` / `resolveCartBulkServerFn` / `previewPricingServerFn` to return full breakdown (reference price, customer rule, promotions, override validation, minimum price validation, tax, calculation version).
  - Add endpoints/server functions for: `PriceOverridePolicy` CRUD + effective preview, `CustomerPricingRule` CRUD + conflict check, `MinimumSellingPrice` CRUD + validation, and `PriceChangeAuditLog` query + permission-gated export.
- **Channel Resolution (`src/modules/sales-channels/` & `src/modules/rbac/`)**:
  - `resolveEffectiveSalesChannelServerFn` & `GET /api/sales-channels/effective` (for current user + optional role/branch context), user/role channel assignment mutations, and `validateChannelAccess` inside `SalesChannelExecutionService`.
- **Sales & POS (`src/modules/sales/api/` & `src/routes/api/pos/`)**:
  - Update `SalesOrderService` (`createSalesOrder`, `updateDraftOrder`, `confirmSalesOrder`, `submitForApproval`) and `SalesRepricingService` to run through the unified Pricing Engine, enforce channel authorization, validate overrides & minimum prices, and bind approvals to line snapshots.
  - Update `PosSalesService.executeCheckout` and `PosApprovalService` to invoke the same Pricing Engine validation, enforce override limits & minimum price exceptions, and verify line/price-bound approvals.
- **Promotions (`src/modules/promotions/api/` & `src/routes/api/promotions|coupons/`)**:
  - Fix `PromotionCalculationService` `salesChannelId` mapping, enforce channel eligibility in `CouponLifecycleService.validateCoupon`, and support `salesChannelId` scopes.

---

## 10. Required Frontend Changes (Extending Existing Routes & Atomic Components)

- **New Route**: `src/routes/sales/settings.tsx` (wired to existing `sales.settings` screen key + sidebar link in `AppSidebar.tsx` + `CommandSearchDialog.tsx`) implementing the 9 Sales Settings tabs (General, Sales Channels, Default Channel Assignment, Price Override Policies, Minimum Selling Price Policies, Customer Pricing, Promotion Settings, Price Audit, Approval Rules).
- **Users & Roles Management**: Extend `/settings/security/users/$userId` and `/settings/security/roles/$roleId` (and employee profile views) with Default Sales Channel, Allowed Sales Channels, Role Priority, Effective Channel Preview, and user/role Price Override limits.
- **Customer Details & Groups**: Add a **Pricing** tab to `CustomerDetailsView.tsx` and group pricing controls to `customers/groups/$groupId`.
- **Product & Variant Forms**: Add Minimum Selling Price section to `ProductMasterForm.tsx` and `VariantDetailDrawer.tsx` (with price list/promo conflict warnings).
- **Price Lists**: Extend `/products/price-lists/*` with customer-specific rules, channel restrictions, minimum price warnings, and conflict detection.
- **Sales Order Creation & Details**: Add resolved Sales Channel selector, price source badges, override limit/reason/status controls, minimum price indicator, customer-change repricing confirmation in `SalesOrderWizard.tsx`, and a **Price History** tab in `SalesOrderDetailView.tsx`.
- **POS Checkout**: Update `CartLineEditor.tsx`, `DiscountApprovalModal.tsx`, `POSCart.tsx`, and `/pos/price-override` to display reference price, price source, override limits, minimum selling price status, and authorized price audit access without blocking checkout flow.
- **Promotions**: Extend `ScopeChannelSelector.tsx` and `PromotionWizard.tsx` to support specific `SalesChannel` selection/exclusion, channel eligibility preview, and rejected/removed promotion reasons in Sales/POS.
- **Audit Log**: Extend sales/security audit views with Price Change Audit filters and permission-gated CSV/Excel export.

---

## 11. Migration & Backward Compatibility Plan

1. **Additive Migrations Only**: Zero drops or renames of existing columns (`sales_channel` string columns, `PricingSetting`, `SalesPolicy`, `PosSetting` remain intact).
2. **Feature-Flagged / Safe Defaults**:
   - Existing companies without `PriceOverridePolicy` rows fall back cleanly to `PricingSetting.allowPriceOverride` / `SalesPolicy.maxUnapprovedDiscountPercent` / `PosSetting.max_cashier_discount_percent` during transition, with clear precedence documented.
   - Products without `MinimumSellingPrice` rows follow an explicit `PricingSetting.missingMinPriceBehavior` (`ALLOW` by default on migration so existing active catalogs are not unexpectedly blocked until configured).
   - Users/Roles with no explicit channel assignments fall back to Company Default Channel or manual selection without locking existing workflows (except POS terminals, which retain `PosTerminal.salesChannelId`).
3. **Historical Immutability**: Confirmed `SalesOrder`s and posted `SalesInvoice`s retain their `pricing_snapshot`, `original_unit_price`, and `unit_price`; new rule updates never mutate historical orders.
4. **Idempotent RBAC Seeds**: Add new permissions using `ON CONFLICT (key) DO UPDATE` and `role_permissions ... ON CONFLICT DO NOTHING`, preserving customized role permissions and never granting sensitive overrides/approvals to standard sales/cashier roles.

---

## 12. Risks & Conflict Analysis

| Risk / Conflict | Severity | Mitigation Strategy |
|---|---|---|
| **Three Disconnected Discount/Override Caps** (`SalesPolicy.maxUnapprovedDiscountPercent`, `PosSetting.max_cashier_discount_percent`, `PromotionSetting.maxManualDiscountPercent`) | High | Unify evaluation inside the centralized Pricing Engine using `PriceOverridePolicy` precedence, migrating/reading legacy settings only as explicit fallback when no `PriceOverridePolicy` exists |
| **Client-Submitted `unitPrice` Bypass in `SalesOrderService`** | Critical | Make server-side `PricingResolutionService` mandatory on `createSalesOrder`, `updateDraftOrder`, and `confirmSalesOrder` — client `unitPrice` is treated strictly as a *requested manual override* subject to override limits & min price validation |
| **Approval Reuse Across Lines/Prices** (`PosActionApproval` & `SalesOrderApproval`) | High | Bind approvals to `(salesOrderId, salesOrderLineId / inventoryItemId, expectedUnitPrice, contextHash)` and mark consumed on checkout/confirmation |
| **Broken `PromotionCalculationService` Channel Mapping + Coupon Channel Bypass** | High | Fix `chCtx.promotionChannel` access, pass `salesChannelId` from both Sales and POS, and enforce `PromotionChannel` + `PromotionScope` inside `CouponLifecycleService.validateCoupon` |
| **Missing `pricing_audit_logs` Table** (`PricingAuditService.logPriceAudit` silently failing) | High | Create append-only `price_change_audit_logs` table with `REVOKE UPDATE, DELETE`, RLS, and transaction-safe writes from the Pricing Engine |
| **Dual `SalesChannel` Enum vs `SalesChannel` UUID Model** | Medium | Support both `PromotionChannelType` (category-level) and `sales_channel_id` UUID (instance-level) deterministically via `SalesChannelExecutionService.resolveChannelContext` |
| **Performance on Bulk Cart Pricing (50+ lines)** | Medium | Batch-fetch price list items, customer rules, min prices, override policies, and UOM conversions in `resolveCartBulk` instead of N+1 per-line DB queries |
