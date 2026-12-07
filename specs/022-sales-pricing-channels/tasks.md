---
description: "Dependency-ordered task list for Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements"
---

# Tasks: Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

**Input**: Design documents from `/specs/022-sales-pricing-channels/`  
**Prerequisites**: `plan.md`, `spec.md`, `phase-0-audit.md`, `research.md`, `data-model.md`, `contracts/pricing-engine.contract.ts`, `contracts/sales-settings.contract.ts`, `contracts/permission-matrix.md`, `quickstart.md`

**Tests**: Explicitly required by specification (§25: unit, integration, concurrency, RBAC/RLS, Scenarios A–J, and regression suites). Every user story phase includes its automated tests.

**Organization**: Tasks are organized by setup, foundational DB/RBAC prerequisites, and then one phase per User Story (US1–US6) in priority order, followed by cross-cutting polish and regression verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps to `spec.md` User Stories (`[US1]` through `[US6]`)
- Exact repository file paths are included in every task description.

---

## Phase 1: Setup (Shared Contracts, Schemas & Test Harness)

**Purpose**: Create shared domain types, Zod validation schemas, and test helpers used across all stories.

- [X] T001 Create shared pricing engine and channel resolution TypeScript types in `src/modules/pricing/types/advanced-pricing.types.ts` (aligned with `specs/022-sales-pricing-channels/contracts/pricing-engine.contract.ts` and `sales-settings.contract.ts`)
- [X] T002 [P] Create Zod validation schemas for default channel assignments, price override policies, customer pricing rules, minimum selling prices, and price audit filters in `src/modules/pricing/schemas/advanced-pricing.schema.ts`
- [X] T003 [P] Create shared SHA-256 approval context hashing utility (`computeApprovalContextHash`) and exact decimal override/minimum-price math helpers in `src/modules/pricing/utils/pricing-governance-math.ts`
- [X] T004 [P] Create shared Vitest fixture/factory helpers for Feature 022 unit and integration tests in `src/test/sales-pricing-channels/test-helpers.ts`

---

## Phase 2: Foundational (Database Schema, RLS/Immutability & RBAC Seed — Blocking)

**Purpose**: Additive PostgreSQL schema, immutability protections, RLS policies, and idempotent RBAC permission registry/seed that ALL user stories depend on.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete.

- [X] T005 Add additive columns (`companies.default_sales_channel_id`, `roles.default_sales_channel_id`, `roles.channel_priority`, `employees.default_sales_channel_id`, `pricing_settings.*`, `sales_order_lines.*`, `sales_invoice_lines.*`, `sales_order_approvals.*`, `pos_action_approvals.*`, `promotion_scopes.sales_channel_id`) and 6 new models (`RoleSalesChannel`, `EmployeeSalesChannel`, `PriceOverridePolicy`, `CustomerPricingRule`, `CustomerPricingRuleVersion`, `MinimumSellingPrice`, `PriceChangeAuditLog`) plus enum extensions (`PosApprovalOperationType.MINIMUM_PRICE_EXCEPTION`, `PromotionScopeType.SALES_CHANNEL`) to `prisma/schema.prisma`
- [X] T006 Create additive schema migration with table/column `COMMENT ON` documentation, check constraints, foreign keys, and lookup/audit indexes in `prisma/migrations/20261202000001_sales_pricing_channels_schema/migration.sql`
- [X] T007 Create RLS policies (`current_company_id()`, `has_permission()`), `REVOKE UPDATE, DELETE` grants, and `BEFORE UPDATE OR DELETE` immutability triggers for `price_change_audit_logs` and `customer_pricing_rule_versions` in `prisma/migrations/20261202000002_sales_pricing_channels_rls_and_immutability/migration.sql`
- [X] T008 [P] Add all new Feature 022 permission keys (reusing existing keys without duplicates) in `src/modules/rbac/registry/permissions.catalog.ts` per `specs/022-sales-pricing-channels/contracts/permission-matrix.md`
- [X] T009 [P] Map baseline non-destructive role-permission grants onto existing business roles (`sales_manager`, `sales_supervisor`, `pricing_manager`, `marketing_manager`, `channel_manager`, `sales_auditor`, `super_admin`, `company_admin`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T010 Create idempotent RBAC permission & baseline role-permission SQL migration (`ON CONFLICT (key) DO UPDATE` / `ON CONFLICT DO NOTHING`) in `prisma/migrations/20261202000003_sales_pricing_channels_rbac_seed/migration.sql`
- [X] T011 Create idempotent TypeScript seed script for permissions, baseline policies, and safe re-run verification in `prisma/seeds/sales-pricing-channels.seed.ts`
- [X] T012 Run `pnpm prisma:migrate` and `pnpm prisma:generate` and verify RBAC seed idempotency & RLS protections in `src/test/sales-pricing-channels/foundation-rbac-rls.test.ts`

**Checkpoint**: Database schema, immutability triggers, RLS policies, and RBAC catalog are migrated, generated, and verified.

---

## Phase 3: User Story 1 — Default Sales Channel Resolution & Access Enforcement (Priority: P1) 🎯 MVP

**Goal**: Deterministically resolve an employee's default sales channel (`User Default > Role Default by Priority > Company Default > Manual Selection`), detect unresolved multi-role conflicts without arbitrary selection, enforce backend channel authorization across Sales & POS, and expose channel configuration in Users, Roles, and Sales Order Creation.

**Independent Test**: Assign distinct default channels to a user, two roles with priorities, and company; verify Sales Order auto-selection, multi-role conflict prompt (Scenario H), POS terminal channel lock (Scenario A), and backend rejection of unauthorized channel IDs.

### Tests for User Story 1 ⚠️

- [X] T013 [P] [US1] Write unit tests for User > Role Priority > Company resolution, equal-priority role conflict detection (Scenario H), inactive channel fallback, and channel access validation in `src/test/sales-pricing-channels/default-channel-resolution.test.ts`
- [X] T014 [P] [US1] Write integration tests verifying POS cashier channel enforcement & rejection of unauthorized channel switches (Scenario A) and Sales Order backend channel authorization in `src/test/sales-pricing-channels/channel-authorization.test.ts`

### Implementation for User Story 1

- [X] T015 [US1] Implement `SalesChannelResolutionService` (`resolveEffectiveChannel`, `assertUserChannelAccess`, `setCompanyDefaultChannel`, `assignRoleChannels`, `assignEmployeeChannels`, `getUserEffectiveChannelPreview`) in `src/modules/sales-channels/services/sales-channel-resolution.service.ts`
- [X] T016 [US1] Integrate `SalesChannelResolutionService.assertUserChannelAccess` into `SalesChannelExecutionService.validateChannelCheckoutRules` in `src/modules/sales-channels/services/sales-channel-execution.service.ts`
- [X] T017 [P] [US1] Add server functions (`resolveEffectiveSalesChannelServerFn`, `updateRoleSalesChannelsServerFn`, `updateEmployeeSalesChannelsServerFn`, `updateCompanyDefaultChannelServerFn`) in `src/modules/sales-channels/api/sales-channel-assignments.api.ts`
- [X] T018 [P] [US1] Add REST endpoint `GET /api/sales-channels/effective` and assignment handlers in `src/routes/api/sales-channels/effective.ts`
- [X] T019 [US1] Enforce server-side default channel resolution and user channel authorization in `SalesOrderService.createSalesOrder`, `updateDraftOrder`, and `confirmSalesOrder` in `src/modules/sales/services/sales-order.service.ts`
- [X] T020 [US1] Enforce POS terminal channel lock (blocking unauthorized cashier channel overrides) in `PosSalesService.executeCheckout` in `src/modules/pos/services/pos-sales.service.ts`
- [X] T021 [P] [US1] Add Sales Configuration section (Default Sales Channel, Allowed Channels, Inherited Role Defaults, Effective Channel Preview) to `src/routes/settings/security/users/$userId.tsx`
- [X] T022 [P] [US1] Add Default Sales Channel, Role Channel Priority, and Allowed Sales Channels tab/panel to `src/modules/rbac/components/RoleDetailsTabs.tsx`
- [X] T023 [US1] Integrate resolved default sales channel selector, role-conflict manual selection prompt, and channel-filtered warehouses/price lists into `src/modules/sales/components/SalesOrderWizard.tsx` and `src/routes/sales/orders/create.tsx`

**Checkpoint**: User Story 1 is independently functional and passes Scenarios A & H.

---

## Phase 4: User Story 2 — Centralized Pricing Engine & Customer-Specific Pricing (Priority: P1)

**Goal**: Unify Sales and POS onto a single centralized Pricing Engine (`PricingResolutionService`) with UOM/Currency/Tax integration, cascading scope fallback, `CustomerPricingRule` management with immutable version history, and historical snapshot stability on confirmed orders.

**Independent Test**: Configure regular price 1,000 EGP and Customer X rule 850 EGP; verify identical pricing in Sales and POS (Scenarios B & J), conflict detection on tied rules, customer-change confirmation preserving manual overrides, and unchanged confirmed orders after price list updates (Scenario G).

### Tests for User Story 2 ⚠️

- [X] T024 [P] [US2] Write unit tests for unified specificity hierarchy (Customer+Variant > Customer+Product > Group+Variant > Group+Product > Channel/Location Price Lists > Company Default), `CustomerGroup.discountPercent` fallback, UOM/FX conversion, and tie conflict detection in `src/test/sales-pricing-channels/customer-pricing-resolution.test.ts`
- [X] T025 [P] [US2] Write integration tests for Scenario B (Customer X 850 EGP vs 1,000 EGP), Scenario G (historical confirmed order stability after Price List update), and Scenario J (Sales vs POS pricing parity) in `src/test/sales-pricing-channels/pricing-parity-and-history.test.ts`

### Implementation for User Story 2

- [X] T026 [US2] Implement `CustomerPricingRuleService` (CRUD, overlap/conflict detection, approval status, immutable `customer_pricing_rule_versions` snapshots, and batch lookup for carts) in `src/modules/pricing/services/customer-pricing-rule.service.ts`
- [X] T027 [US2] Extend `PricingResolutionService` (`resolveUnifiedCartPricing`, batched lookup avoiding N+1, `CustomerPricingRule` integration, `CustomerGroup.discountPercent` fallback, `UnitsService` UOM conversion, `CurrencyService` FX conversion, `TaxService` rate resolution, and cascading unpriced-item fallback) in `src/modules/pricing/services/pricing-resolution.service.ts`
- [X] T028 [US2] Update `PosPricingService` to delegate cart/scan/customer-change pricing to `PricingResolutionService.resolveUnifiedCartPricing` in `src/modules/pos/services/pos-pricing.service.ts`
- [X] T029 [US2] Update `SalesRepricingService` to pass `salesChannelId`, actual `unitOfMeasureId`, and preserve manual overrides unless confirmed in `src/modules/sales/services/sales-repricing.service.ts`
- [X] T030 [P] [US2] Add server functions for customer-specific pricing rules (`listCustomerPricingRulesServerFn`, `createCustomerPricingRuleServerFn`, `updateCustomerPricingRuleServerFn`, `deactivateCustomerPricingRuleServerFn`, `getCustomerPricingHistoryServerFn`) in `src/modules/pricing/api/customer-pricing.api.ts`
- [X] T031 [P] [US2] Add **Pricing** tab (`CustomerPricingTab.tsx`: Customer Price Rules, Assigned Price Lists, Group Pricing, Effective Dates, Allowed Channels, Price History) and wire into `src/modules/customers/components/CustomerDetailsView.tsx`
- [X] T032 [P] [US2] Extend Price Lists & Customer Group UI with customer/group rule management, channel restrictions, validity dates, priority, and conflict warnings in `src/modules/pricing/components/AssignmentsManager.tsx` and `src/routes/customers/groups/$groupId.tsx`
- [X] T033 [US2] Add customer-change repricing warning & manual-override preservation confirmation dialog to `src/modules/sales/components/SalesOrderWizard.tsx`

**Checkpoint**: User Story 2 is independently functional and passes Scenarios B, G, and J.

---

## Phase 5: User Story 3 — Price Override Limits & Line-Bound Approval Workflow (Priority: P1)

**Goal**: Enforce multi-scope `PriceOverridePolicy` (`Product/Variant > User > Role > Channel > Company` with hard-cap monotonicity), eliminate the client `unitPrice` bypass in Sales, separate price increases from price decreases, and bind approvals to exact line/price context hashes with concurrency-safe transitions.

**Independent Test**: Configure 5% limit for a sales employee; verify 4% decrease succeeds with reason, 10% decrease creates a line-bound approval blocking finalization (Scenario C), editing price/qty invalidates the approval, and concurrent approver decisions allow only one valid transition (Scenario I).

### Tests for User Story 3 ⚠️

- [X] T034 [P] [US3] Write unit tests for `PriceOverridePolicyService` precedence, hard-cap security monotonicity, separate increase vs decrease calculation against reference price, and legacy fallback in `src/test/sales-pricing-channels/price-override-policy.test.ts`
- [X] T035 [P] [US3] Write integration & concurrency tests for Scenario C (5% limit vs 10% request blocking finalization), approval context-hash invalidation on edit, dual-control self-approval block, and Scenario I (concurrent approver race condition) in `src/test/sales-pricing-channels/price-override-approval.test.ts`

### Implementation for User Story 3

- [X] T036 [US3] Implement `PriceOverridePolicyService` (CRUD, deterministic effective policy resolution with hard-cap monotonicity, `validateLineOverride` against engine reference price, and effective policy preview) in `src/modules/pricing/services/price-override-policy.service.ts`
- [X] T037 [US3] Refactor `PriceOverrideAuthorizerService` to delegate to `PriceOverridePolicyService`, verify supervisor PINs against `EmployeePosCredential` via `PosPinService`, and remove hardcoded 10% thresholds in `src/modules/pricing/services/price-override-authorizer.service.ts`
- [X] T038 [US3] Wire mandatory server-side reference price resolution & `PriceOverridePolicyService.validateLineOverride` into `SalesOrderService` (`createSalesOrder`, `updateDraftOrder`, `confirmSalesOrder` — removing raw client `unitPrice` bypass) in `src/modules/sales/services/sales-order.service.ts`
- [X] T039 [US3] Extend `SalesApprovalService` with `salesOrderLineId`, `expectedUnitPrice`, `approvalContextHash`, `FOR UPDATE` row locking in `decideApproval`, and configurable `allowSelfApproval` policy check in `src/modules/sales/services/sales-approval.service.ts`
- [X] T040 [US3] Extend `PosApprovalService` and `PosSalesService.executeCheckout` to validate overrides via `PriceOverridePolicyService`, bind `PosActionApproval` to `inventoryItemId`/`expectedUnitPrice`/`approvalContextHash`, mark approvals `consumedAt`, and lock `decideApproval` with `FOR UPDATE` in `src/modules/pos/services/pos-approval.service.ts` and `src/modules/pos/services/pos-sales.service.ts`
- [X] T041 [P] [US3] Add server functions for `PriceOverridePolicy` CRUD and effective override limit preview in `src/modules/pricing/api/price-override-policy.api.ts`
- [X] T042 [P] [US3] Update Sales Order line editor in `src/modules/sales/components/SalesOrderWizard.tsx` to display Reference Price, Requested Price, Discount %, Price Difference, Override Reason, and status badges (`Within Allowed Limit`, `Approval Required`, `Pending Approval`, `Approved`, `Rejected`, `Expired`)
- [X] T043 [P] [US3] Update POS item editor and override modal (`src/modules/pos/components/CartLineEditor.tsx`, `src/modules/pos/components/DiscountApprovalModal.tsx`, `src/routes/pos/price-override.tsx`) to display engine reference price, effective user override limit, and live approval status

**Checkpoint**: User Story 3 is independently functional and passes Scenarios C & I.

---

## Phase 6: User Story 4 — Minimum Selling Price Protection & Promotion Floor (Priority: P2)

**Goal**: Enforce Product, Variant, and Channel Minimum Selling Prices on the post-discount, pre-tax net unit selling price (including allocated order-level/bundle/BOGO promotions), blocking finalization until an authorized line-bound Minimum Price Exception approval is granted.

**Independent Test**: Set 900 EGP minimum price on Product A; verify an employee with 20% discount limit requesting 850 EGP is blocked and routed for `MINIMUM_PRICE_EXCEPTION` approval (Scenario D), promotions breaching 900 EGP obey company `min_price_promo_interaction` policy, and Price Lists warn when configured prices fall below minimum.

### Tests for User Story 4 ⚠️

- [X] T044 [P] [US4] Write unit tests for `MinimumSellingPriceService` precedence (Variant > Product, Channel override, `allowVariantOverride` gate), currency/UOM conversion, bundle/BOGO net unit allocation, and `missing_min_price_behavior` / `min_price_promo_interaction` policies in `src/test/sales-pricing-channels/minimum-selling-price.test.ts`
- [X] T045 [P] [US4] Write integration tests for Scenario D (900 EGP minimum vs 850 EGP request in both Sales and POS) and promotion floor enforcement in `src/test/sales-pricing-channels/minimum-price-workflow.test.ts`

### Implementation for User Story 4

- [X] T046 [US4] Implement `MinimumSellingPriceService` (CRUD, effective minimum resolver with `CurrencyService` & `UnitsService` conversion, post-discount pre-tax net unit validator including bundle/BOGO allocation, and Price List below-minimum conflict scanner) in `src/modules/pricing/services/minimum-selling-price.service.ts`
- [X] T047 [US4] Integrate `MinimumSellingPriceService` validation and `MINIMUM_PRICE_EXCEPTION` approval gating into `PricingResolutionService`, `SalesOrderService.confirmSalesOrder`, and `PosSalesService.executeCheckout` in `src/modules/pricing/services/pricing-resolution.service.ts`, `src/modules/sales/services/sales-order.service.ts`, and `src/modules/pos/services/pos-sales.service.ts`
- [X] T048 [P] [US4] Add server functions for Minimum Selling Price CRUD and Price List conflict checks in `src/modules/pricing/api/minimum-price.api.ts`
- [X] T049 [P] [US4] Add Minimum Selling Price section (price, currency, effective dates, `allowVariantOverride`, approval policy, existing price list warnings) to `src/modules/products/components/ProductMasterForm.tsx` and variant-level override inputs to `src/modules/products/components/VariantDetailDrawer.tsx`
- [X] T050 [P] [US4] Add below-minimum selling price warnings to Price List items table (`src/modules/pricing/components/PriceItemsTable.tsx`) and live Minimum Selling Price + Shortfall indicators to `src/modules/sales/components/SalesOrderWizard.tsx` and `src/modules/pos/components/CartLineEditor.tsx`

**Checkpoint**: User Story 4 is independently functional and passes Scenario D.

---

## Phase 7: User Story 5 — Channel-Specific Promotions & Coupon Validation (Priority: P2)

**Goal**: Fix `PromotionCalculationService` channel mapping, add instance-level `SALES_CHANNEL` UUID targeting/exclusion to `PromotionScope`, enforce channel eligibility on coupon validation/redemption, and trigger promotion re-evaluation on channel switch in Sales and POS.

**Independent Test**: Enable a promotion for POS only and a coupon for Online only; verify POS applies the POS promotion, Direct Sales excludes it (Scenario E), Online coupon is rejected on POS/Direct Sales, and changing channel on a draft Sales Order removes ineligible promotions with clear reasons.

### Tests for User Story 5 ⚠️

- [X] T051 [P] [US5] Write unit & integration tests for Scenario E (POS-only promotion excluded from Direct Sales & Online), `SALES_CHANNEL` UUID inclusion/exclusion, Online-only coupon rejection on POS/Direct Sales, and channel-switch re-evaluation in `src/test/sales-pricing-channels/channel-promotions.test.ts`

### Implementation for User Story 5

- [X] T052 [US5] Fix `chCtx.promotionChannel` / `chCtx.code` resolution bug and pass `effectiveChannel` + `effectiveSalesChannelId` into `couponLifecycleService.validateCoupon` in `src/modules/promotions/services/promotion-calculation.service.ts`
- [X] T053 [US5] Extend `ConditionEvaluatorService.evaluateScopesAndChannels` to evaluate `PromotionScope` rows with `scopeType = 'SALES_CHANNEL'` (including `isExcluded`) alongside `PromotionChannelType` in `src/modules/promotions/services/condition-evaluator.service.ts`
- [X] T054 [US5] Extend `CouponLifecycleService.validateCoupon` and `redeemCoupon` to enforce parent promotion `PromotionChannel` and `PromotionScope` channel eligibility server-side in `src/modules/promotions/services/coupon-lifecycle.service.ts`
- [X] T055 [US5] Ensure `PosSalesService.executeCheckout` and `SalesOrderService` (`createSalesOrder`, `updateDraftOrder`) always pass `salesChannelId` to `promotionCalculationService.calculate` and re-evaluate promotions when sales channel changes in `src/modules/pos/services/pos-sales.service.ts` and `src/modules/sales/services/sales-order.service.ts`
- [X] T056 [P] [US5] Extend `src/modules/promotions/components/ScopeChannelSelector.tsx` and `src/modules/promotions/components/PromotionWizard.tsx` with specific Sales Channels allow/exclude multi-select and Channel Eligibility Preview
- [X] T057 [P] [US5] Display eligible/applied promotions, discount amounts, and removed/rejected promotion reasons in `src/modules/sales/components/SalesOrderWizard.tsx` and `src/modules/pos/components/POSCart.tsx`

**Checkpoint**: User Story 5 is independently functional and passes Scenario E.

---

## Phase 8: User Story 6 — Immutable Price Change Audit & Unified Sales Settings Hub (Priority: P3)

**Goal**: Persist immutable server-side `price_change_audit_logs` across all pricing events, add Order Price History and permission-gated Audit Log filtering/export, and deliver the 9-tab `/sales/settings` hub with effective policy previews.

**Independent Test**: Perform manual price changes and approvals; verify immutable audit entries (cannot be updated/deleted) appear on Sales Order Price History and global Audit Log with filters/export (Scenario F), and verify all 9 tabs of `/sales/settings` save settings and enforce RBAC permissions.

### Tests for User Story 6 ⚠️

- [X] T058 [P] [US6] Write unit & integration tests for Scenario F (price change audit capture), DB immutability (`UPDATE`/`DELETE` rejected), deduplication on retried `correlation_id`, RLS isolation, and export permission enforcement in `src/test/sales-pricing-channels/price-change-audit.test.ts`
- [X] T059 [P] [US6] Write integration tests for `SalesSettingsService` aggregation, policy previews, and RBAC guards across all 9 settings sections in `src/test/sales-pricing-channels/sales-settings.test.ts`

### Implementation for User Story 6

- [X] T060 [US6] Implement `PriceChangeAuditService` (`recordEventInTx`, `recordEvent`, `listAuditLogs` with all filters, `listOrderPriceHistory`, and `exportAuditLogsCsv` gated by `sales.pricing.audit.export`) and wire `PricingAuditService.logPriceAudit` to it in `src/modules/pricing/services/price-change-audit.service.ts` and `src/modules/pricing/services/pricing-audit.service.ts`
- [X] T061 [US6] Wire transactional `PriceChangeAuditService.recordEventInTx` calls into `SalesOrderService`, `SalesApprovalService`, `SalesRepricingService`, `PosSalesService`, `PosApprovalService`, `CustomerPricingRuleService`, `PriceOverridePolicyService`, and `MinimumSellingPriceService`
- [X] T062 [P] [US6] Add **Price History** tab (`OrderPriceHistoryTab.tsx`) to `src/modules/sales/components/orders/SalesOrderDetailView.tsx` and authorized price history drawer trigger in POS (`src/routes/pos/history.tsx`)
- [X] T063 [US6] Implement `SalesSettingsService` and server functions (`src/modules/sales/services/sales-settings.service.ts`, `src/modules/sales/api/sales-settings.api.ts`) aggregating General, Sales Channels, Default Channel Assignment, Price Override Policies, Minimum Selling Price Policies, Customer Pricing, Promotion Settings, Price Audit, and Approval Rules
- [X] T064 [US6] Create the 9-tab Sales Settings UI components in `src/modules/sales/components/settings/` (`GeneralSettingsTab.tsx`, `SalesChannelsTab.tsx`, `DefaultChannelAssignmentTab.tsx`, `PriceOverridePoliciesTab.tsx`, `MinimumPricePoliciesTab.tsx`, `CustomerPricingSettingsTab.tsx`, `PromotionSettingsTab.tsx`, `PriceAuditTab.tsx`, `ApprovalRulesTab.tsx`) with live Effective Policy Preview cards and `PermissionGate` wrappers
- [X] T065 [US6] Create `/sales/settings` route (`ScreenGuard screenKey="sales.settings"`) in `src/routes/sales/settings.tsx` and register sidebar & command-search entries in `src/components/layout/AppSidebar.tsx` and `src/components/layout/CommandSearchDialog.tsx`

**Checkpoint**: User Story 6 is independently functional and passes Scenario F.

---

## Phase 9: Polish, Regressions, Performance & Documentation

**Purpose**: End-to-end verification of Scenarios A–J, regression protection across all existing modules, performance verification, and documentation updates (§27).

- [X] T066 [P] Write end-to-end critical scenario verification suite covering all 10 scenarios (A–J) in `src/test/sales-pricing-channels/critical-scenarios-e2e.test.ts`
- [X] T067 [P] Verify bulk cart pricing performance (50 lines < 500 ms, zero N+1 queries) in `src/test/sales-pricing-channels/pricing-performance.test.ts`
- [X] T068 Run full TypeScript check (`pnpm typecheck`), Feature 022 tests (`pnpm vitest run src/test/sales-pricing-channels`), and existing module regression suites (`src/test/pricing`, `src/test/promotions`, `src/test/sales`, `src/test/pos`, `src/test/sales-channels`, `src/test/customers`, `src/test/auth-rbac`)
- [X] T069 [P] Update EN and AR localization keys for Sales Settings, Override Limits, Customer Pricing, Minimum Selling Price, and Price Audit in `src/locales/en/` and `src/locales/ar/`
- [X] T070 [P] Document business rules, pricing engine architecture, precedence, RBAC permission catalog, RLS policies, migration/rollback steps, and Sales/POS integration guide in `docs/sales-pricing-channels-guide.md`
- [X] T071 Run production-like migration & idempotent seed verification and `pnpm build` per `specs/022-sales-pricing-channels/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies
- **Phase 1 (Setup)** → **Phase 2 (Foundational DB/RLS/RBAC)** — BLOCKS all user stories.
- **Phase 3 (US1: Default Channels)**, **Phase 4 (US2: Customer Pricing & Unified Engine)**, and **Phase 8 Audit core (`T060`)** can start immediately after Phase 2.
- **Phase 5 (US3: Price Override Limits)** depends on Phase 3 (channel context) and Phase 4 (centralized engine reference price).
- **Phase 6 (US4: Minimum Selling Price)** depends on Phase 5 (unified override + approval pipeline).
- **Phase 7 (US5: Channel-Specific Promotions)** depends on Phase 3 (channel resolution) and integrates with Phase 6 (promotion floor).
- **Phase 8 (US6: Audit UI & `/sales/settings`)** aggregates all policies from Phases 3–7.
- **Phase 9 (Polish & Regressions)** runs after all stories pass their checkpoints.

### Parallel Execution Examples

```text
# Within Phase 1 (Setup):
T002 (Zod schemas) || T003 (Governance math & context hash) || T004 (Test helpers)

# Within Phase 2 (Foundational):
T008 (permissions.catalog.ts) || T009 (default-roles.ts)

# Within Phase 3 (US1):
T013 (Unit tests) || T014 (Integration tests)
T017 (Server functions) || T018 (REST route) || T021 (User UI) || T022 (Role UI)

# Within Phase 4 (US2):
T024 (Unit tests) || T025 (Parity/History tests)
T030 (API) || T031 (Customer Pricing tab) || T032 (Price Lists/Group UI)
```

### Implementation Strategy
- **MVP First**: Complete Phases 1–3 (Foundational + US1 Default Channels) → validate Scenarios A & H.
- **Core Commercial Engine**: Complete Phases 4–5 (US2 Centralized & Customer Pricing + US3 Price Override Limits) → validate Scenarios B, C, G, I, J.
- **Margin & Campaign Governance**: Complete Phases 6–7 (US4 Minimum Selling Price + US5 Channel Promotions) → validate Scenarios D & E.
- **Auditability & Administration**: Complete Phases 8–9 (US6 Immutable Audit + 9-tab `/sales/settings` + Full Regression & Docs) → validate Scenario F and all regressions.
