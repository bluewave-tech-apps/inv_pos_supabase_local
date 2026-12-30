# Architecture & Design Research: Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

**Feature**: `022-sales-pricing-channels`  
**Date**: 2026-12-01  
**Input**: [phase-0-audit.md](./phase-0-audit.md), [spec.md](./spec.md)

---

## Decision 1: Customer-Specific Pricing Model & `CustomerGroup.discountPercent`

- **Decision**: Introduce an additive `customer_pricing_rules` table resolved directly inside the existing `PricingResolutionService` alongside `PriceListAssignment`, preserving full Price List precedence. Honor `CustomerGroup.discountPercent` only as a fallback group percentage discount when `PricingSetting.customerGroupPricingEnabled = true` and no higher-specificity rule (`CustomerPricingRule` or `PriceListAssignment` at `CUSTOMER` / `CUSTOMER_GROUP` scope) matched.
- **Unified Specificity Hierarchy**:
  1. Exact Customer + Exact Variant (`CustomerPricingRule`, then `PriceListAssignment[CUSTOMER]` variant item)
  2. Exact Customer + Product (`CustomerPricingRule`, then `PriceListAssignment[CUSTOMER]` base product item)
  3. Customer Group + Exact Variant (`CustomerPricingRule`, then `PriceListAssignment[CUSTOMER_GROUP]` variant item)
  4. Customer Group + Product (`CustomerPricingRule`, then `PriceListAssignment[CUSTOMER_GROUP]` base product item)
  5. Channel / Location Price Lists — preserving existing `SPECIFICITY_RANKS`: `POS_TERMINAL (500) > STORE (400) > BRANCH (300) > SALES_CHANNEL (200)`
  6. Company Default Price List (`COMPANY (100)` / `PricingSetting.defaultPriceListId`)
  - **Tie-Breaking**: Within equal specificity, select highest explicit `priority DESC`, then most specific applicable scope (channel-scoped > global), then latest `valid_from DESC`. If two active rules still tie with different prices/lists, fail closed with `CONFLICT`.
  - **Cascading Unpriced Item Fallback**: If a higher-specificity Price List does not contain the requested product/variant, cascade down the remaining eligible scopes (instead of stopping immediately or jumping only to `defaultPriceListId`) while preserving `missingPriceBehavior`.
- **Rationale**: Allows sales teams to manage negotiated per-customer and per-group exceptions directly from Customer Details and Price Lists without creating one full `PriceList` per customer, while keeping `PricingResolutionService` as the single source of truth.
- **Alternatives Considered**:
  - *Auto-creating hidden `PriceList` rows per customer*: Rejected because it pollutes the Price Lists directory, complicates per-channel/per-date/per-UOM exceptions, and breaks clean version history UX.
  - *Separate customer pricing engine*: Explicitly prohibited by §3.2 and §6.1.

---

## Decision 2: Default Sales Channel Resolution & Role Conflict Handling

- **Decision**: Resolve the active sales channel via a centralized `SalesChannelResolutionService` shared by Sales and POS:
  1. Explicit User Default Channel (`employee_sales_channels.is_default = true` or `employees.default_sales_channel_id`) if active and permitted.
  2. Explicit Role Default Channel across all active, in-window `employee_role_assignments` ordered by `roles.channel_priority DESC` (higher priority wins).
     - If two or more active roles provide **different** active default channels with **equal** priority (or unset priority), do **not** pick an arbitrary channel; return `resolutionStatus: 'CONFLICT_REQUIRES_SELECTION'` with the list of permitted active channels so the UI requires explicit manual selection.
  3. Company Default Sales Channel (`companies.default_sales_channel_id`).
  4. `resolutionStatus: 'MANUAL_SELECTION_REQUIRED'` if no valid active default exists.
  - **POS Rule**: POS terminals remain bound to `PosTerminal.salesChannelId`; ordinary cashiers cannot switch channels unless they hold an explicit channel-switch authorization permission (`sales.channels.switch_pos` / `pos.terminal.manage`).
  - **Authorization Gate**: A default channel is never an authorization grant. Server-side mutations verify: (a) channel `status = 'ACTIVE'`, (b) user has explicit allowed-channel access (via `employee_sales_channels`, `role_sales_channels`, or `super_admin` / unrestricted company admin), (c) effective RBAC permission, and (d) branch/warehouse scope.
- **Rationale**: Deterministic, auditable, multi-role safe, and prevents silent misrouting of B2B/POS/Online orders.
- **Alternatives Considered**:
  - *Falling back to Company Default on role conflict*: Rejected because it silently hides misconfigured role priorities and contradicts §4.3.

---

## Decision 3: Price Override Policies & Unifying Legacy Discount Caps

- **Decision**: Introduce `price_override_policies` supporting scopes `PRODUCT_VARIANT > PRODUCT > PRODUCT_CATEGORY > USER > ROLE > SALES_CHANNEL > COMPANY`.
  - **Security Monotonicity Rule**: Evaluate all matching active policies for the context. A more specific policy (e.g., Role or User) determines the operational limit, **except** if a stricter hard restriction is flagged (`is_hard_cap = true` on Company, Channel, or Product/Variant), the effective `maxDiscountPercent` / `maxAbsoluteReduction` is `min(scopedPolicy, hardCap)` and `allowPriceDecrease = false` / `allowPriceIncrease = false` cannot be silently widened.
  - **Calculation Basis**: Reference price is always generated by `PricingResolutionService` (never client-submitted).
    - Price Decrease (`requested < reference`): `discountPercent = ((reference - requested) / reference) * 100`.
    - Price Increase (`requested > reference`): `increasePercent = ((requested - reference) / reference) * 100`, `discountPercent = 0` (checked against `allowPriceIncrease`, never treated as a discount).
  - **Backward Compatibility**: When a company has zero `price_override_policies` rows, fall back transparently to `SalesPolicy.maxUnapprovedDiscountPercent` (Sales) or `PosSetting.max_cashier_discount_percent` (POS) and `PricingSetting.allowPriceOverride` / `requirePriceOverrideReason`.
- **Rationale**: Eliminates the 3-way split between `SalesPolicy`, `PosSetting`, and `PromotionSetting` while keeping zero breaking changes for existing companies.
- **Alternatives Considered**:
  - *Keeping separate limits in `SalesPolicy` and `PosSetting`*: Rejected because it causes Sales and POS to disagree on override authorization for the same user and product.

---

## Decision 4: Minimum Selling Price, Promotion Interaction & Self-Approval Policy

- **Decision**:
  - Introduce `minimum_selling_prices` supporting `PRODUCT_VARIANT` (only when parent product `allow_variant_override = true` or variant rule is explicit), `PRODUCT`, and optional `SALES_CHANNEL` scope, plus company-level defaults in `pricing_settings`:
    - `missing_min_price_behavior`: `'ALLOW' | 'WARN' | 'BLOCK'` (default `'ALLOW'` for backward compatibility on existing catalogs).
    - `min_price_promo_interaction`: `'CAP_AT_MINIMUM' | 'BLOCK_REQUIRE_APPROVAL' | 'EXCLUDE_PROMO'` (default `'BLOCK_REQUIRE_APPROVAL'` when manual override is present, configurable in Sales Settings Tab 5 & Tab 7).
    - `allow_self_approval_override`: `Boolean` (default `false`; strictly enforces dual-control unless company explicitly enables it AND the user holds the approver permission + `ApprovalPolicy.allowSelfApproval = true`).
  - **Validation Basis**: Net unit selling price = `(lineGross - lineDiscount - allocatedOrderDiscount - allocatedPromotionDiscount) / quantity`, pre-tax, converted into the minimum price's currency via `CurrencyService.getEffectiveRate` and unit via `UnitsService` / `ProductUnitConversion`.
  - **Bundle/BOGO/Free-Item Allocation**: Use `DiscountAllocationService` proportional allocation across paid + discounted units to compute effective net unit price; if a free-gift line has zero revenue and cannot be allocated onto qualifying paid units, apply the explicit configured `free_item_min_price_policy` (`EXEMPT_APPROVED_PROMO` | `BLOCK_REQUIRE_APPROVAL`) instead of silently skipping validation.
- **Rationale**: Guarantees promotions and manual discounts can never silently breach minimum selling prices while giving administrators transparent control in Sales Settings.

---

## Decision 5: Approval Context Binding & Concurrency Safety

- **Decision**: Extend `sales_order_approvals` and `pos_action_approvals` with:
  - `sales_order_line_id` (nullable `BigInt` FK on `sales_order_approvals`), `inventory_item_id`, `expected_unit_price DECIMAL(18,4)`, `minimum_selling_price DECIMAL(18,4)`, `approval_context_hash VARCHAR(64)` (SHA-256 of canonical pricing context), `expires_at`, and `consumed_at`.
  - Use optimistic/row-level locking (`SELECT ... FOR UPDATE` or conditional `UPDATE ... WHERE status = 'PENDING'`) in `decideApproval` so concurrent approvers cannot both transition the same request (Scenario I).
  - Any change to product, variant, quantity, UOM, customer, channel, or requested price recomputes `approval_context_hash` and invalidates mismatched approvals (`EXPIRED` / `STALE`).
- **Rationale**: Closes the approval-reuse vulnerability identified in Phase 0 and guarantees atomic single-winner approval transitions.

---

## Decision 6: Channel-Specific Promotions & Coupon Validation Fixes

- **Decision**:
  - Fix `PromotionCalculationService.calculate()` to read `chCtx.promotionChannel` and `chCtx.code` directly from `ResolvedChannelContext` (removing the broken `chCtx.channel.channelType` access).
  - Add nullable `sales_channel_id UUID?` to `promotion_scopes` (`PromotionScopeType` extended with `SALES_CHANNEL`) so promotions can target/exclude specific `SalesChannel` UUIDs in addition to `PromotionChannelType` categories.
  - Pass resolved `effectiveChannel` and `salesChannelId` into `CouponLifecycleService.validateCoupon()` and validate the parent promotion's `PromotionChannel` and `PromotionScope` rules before marking a coupon valid.
  - Pass `salesChannelId` from both `PosSalesService.executeCheckout` and `SalesOrderService` into `PromotionCalculationService.calculate()`.
- **Rationale**: Reuses the existing Promotions & Coupons Engine cleanly with minimal additive schema change and eliminates POS/Direct/Online promotion leakage.

---

## Decision 7: Immutable Price Change Audit Storage

- **Decision**: Create append-only `price_change_audit_logs` table (resolving the missing `prisma.pricingAuditLog` reference in `PricingAuditService`) with:
  - PostgreSQL `REVOKE UPDATE, DELETE ON public.price_change_audit_logs FROM PUBLIC, authenticated;` + `BEFORE UPDATE OR DELETE` trigger raising an exception (matching `security_audit_logs`).
  - Unique/indexed `correlation_id` + `event_type` + `sales_order_line_id` / `sales_invoice_line_id` deduplication guard for retried requests.
  - RLS `SELECT` policy gated by `sales.pricing.audit.view` (or `sales.audit.view`) and `company_id = public.current_company_id()`, with `INSERT` restricted to trusted server/service role.
- **Rationale**: Guarantees tamper-evident audit integrity that survives order cancellations and corrections.

---

## Decision 8: RBAC Permission Seeding & Role Matrix Alignment

- **Decision**: Extend [permissions.catalog.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/registry/permissions.catalog.ts), [screens.registry.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/registry/screens.registry.ts), and [default-roles.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/registry/default-roles.ts) plus an idempotent SQL migration (`ON CONFLICT (key) DO UPDATE` / `role_permissions ... ON CONFLICT DO NOTHING`).
  - Reuse existing keys where identical (`sales.settings.view`, `sales.orders.override_price`, `sales.audit.view`, `sales.audit.export`) and add the missing granular keys (`sales.pricing.*`, `sales.settings.*.manage`, `sales.channels.assign_*`, `sales.promotions.channels.*`, `users.sales_channel.manage`, `roles.sales_channel.manage`, `users.pricing_policy.manage`, `roles.pricing_policy.manage`).
  - Never overwrite existing customized `role_permissions` and never grant approval/minimum-price-override/audit-export permissions to `sales_representative`, `sales_associate`, `cashier`, or `pos_cashier`.
