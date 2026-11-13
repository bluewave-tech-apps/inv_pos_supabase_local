# Tasks: Enterprise Promotion & Coupon Management Module

**Input**: Design documents from `specs/013-promotion-coupon-engine/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features 001–012 applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated Vitest unit, integration, concurrency, RBAC/RLS negative authorization, and P95 latency benchmark tests are explicitly included across all stories.  
**Organization**: Tasks are grouped by user story (`US1`–`US9`) in priority order (`P1` $\to$ `P2` $\to$ `P3`) so each slice can be implemented and verified independently.

---

## Format: `[ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US9]`) for story phases only (omitted in Setup, Foundational, and Polish)
- Exact file paths are specified in every task.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the Promotion & Coupon module structure, TypeScript contracts/types, `decimal.js` allocation math utilities, domain events, and i18n keys.

- [X] T001 Initialize Promotions module directory structure (`src/modules/promotions/api/`, `src/modules/promotions/components/`, `src/modules/promotions/schemas/`, `src/modules/promotions/services/`, `src/modules/promotions/stores/`, `src/modules/promotions/types/`, `src/modules/promotions/utils/`) and barrel export in `src/modules/promotions/index.ts`
- [X] T002 [P] Create Promotion, Condition, Reward, Scope, Coupon, Calculation, Return, and Report TypeScript DTO interfaces and enums matching `contracts/` in `src/modules/promotions/types/promotions.types.ts`
- [X] T003 [P] Implement `decimal.js` percentage, fixed-amount, volume-tier, and largest-remainder penny-reconciled proportional line allocation helpers in `src/modules/promotions/utils/promotion-math.ts`
- [X] T004 [P] Register all 14 Promotion & Coupon outbox domain event types (`promotion.created` through `promotion.returned`) in `src/lib/events/domain-events.ts`
- [X] T005 [P] Add `promotions.*` English and Arabic translation namespaces covering all 13 screens, POS panels, and validation errors in `src/lib/i18n/locales/en.json` and `src/lib/i18n/locales/ar.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, additive migrations, PostgreSQL immutability triggers, Supabase RLS policies, RBAC registry entries, settings service, and immutable audit service.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and Prisma client is regenerated.

- [X] T006 Add Promotion, Condition, Reward, Scope, Channel, Stacking, Schedule, Coupon, Application, Return Adjustment, Settings, Audit, and Calculation Log models plus `SalesOrder`, `SalesOrderLine`, `SalesInvoice`, `SalesInvoiceLine`, `SalesReturn`, and `SalesReturnLine` extensions in `prisma/schema.prisma`
- [X] T007 Create SQL migration for the 19 promotion/coupon tables, 6 transaction table extensions, foreign keys, `CHECK` constraints, unique constraints, and composite performance indexes in `prisma/migrations/20261113000001_promotions_coupons_foundation/migration.sql`
- [X] T008 Create PostgreSQL triggers enforcing locked published promotion version immutability and revoking `UPDATE`/`DELETE` on `promotion_audit_logs`, `promotion_applications`, `promotion_application_lines`, and `coupon_redemptions` in `prisma/migrations/20261113000002_promotions_immutability_and_constraints/migration.sql`
- [X] T009 Create Supabase RLS policies (company isolation, branch-scoped visibility, private coupon protection, service_role bypass) and SQL seeds for module, 13 screens, `module.action` permissions, and 11 role mappings in `prisma/migrations/20261113000003_promotions_rls_and_rbac_seed/migration.sql`
- [X] T010 [P] Register `promotions` module in `src/modules/rbac/registry/modules.registry.ts` and all 13 promotion screens in `src/modules/rbac/registry/screens.registry.ts`
- [X] T011 [P] Register full Promotion, Condition, Reward, Coupon, Campaign, POS, Reports, Settings, and Audit permission catalog (`module.action`) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T012 [P] Map all 11 business roles (`system_owner`, `marketing_manager`, `marketing_specialist`, `promotion_approver`, `sales_manager`, `branch_manager`, `pos_cashier`, `pos_supervisor`, `inventory_manager`, `accountant`, `auditor`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T013 Implement append-only promotion audit logging helper and calculation observability logger in `src/modules/promotions/services/promotion-audit.service.ts`
- [X] T014 Implement company Promotion Settings service (read, validate, update, reset defaults, audit diff) in `src/modules/promotions/services/promotion-settings.service.ts`
- [X] T015 Implement shared RBAC + branch-scope authorization helper wrapping `authorizeOperation()` for all promotion/coupon operations in `src/modules/promotions/services/promotion-auth.service.ts`

**Checkpoint**: Database schema, triggers, RLS, RBAC, settings, and audit foundation ready.

---

## Phase 3: User Story 1 - Promotion Lifecycle, Approval Governance & Immutable Versioning (Priority: P1) 🎯 MVP

**Goal**: Create draft promotions, submit for approval, approve/reject with separation of duties, publish/schedule/pause/resume/expire/archive through valid state transitions, and clone published versions into new drafts without altering locked history.

**Independent Test**: Create a promotion in `DRAFT`, submit to `PENDING_APPROVAL`, verify creator cannot self-approve, approve with a separate approver, publish to `ACTIVE` (or `SCHEDULED`), pause/resume, verify invalid transitions fail, create Version 2 draft, and verify Version 1 remains locked at DB and service levels.

### Tests for User Story 1
- [X] T016 [P] [US1] Create Vitest tests for promotion CRUD, 9-status lifecycle transitions, self-approval prevention, version cloning, and DB immutability triggers in `src/test/promotions/promotion-lifecycle.spec.ts`

### Implementation for User Story 1
- [X] T017 [P] [US1] Implement Zod schemas for promotion creation, draft updates, and lifecycle actions in `src/modules/promotions/schemas/promotion.schema.ts`
- [X] T018 [US1] Implement `PromotionManagementService` (create, list with pagination/filters, get by ID, update draft, duplicate) in `src/modules/promotions/services/promotion-management.service.ts`
- [X] T019 [US1] Implement `PromotionVersioningService` (create draft revision from published, lock on publish, resolve effective version) in `src/modules/promotions/services/promotion-versioning.service.ts`
- [X] T020 [US1] Implement `PromotionApprovalService` (state machine validator, submit, approve/reject with `ApprovalPolicy` & SoD check, publish, pause, resume, expire, archive, outbox events) in `src/modules/promotions/services/promotion-approval.service.ts`
- [X] T021 [US1] Implement `createServerFn` APIs and TanStack REST routes for `/api/promotions` and `/api/promotions/:id/{submit,approve,reject,publish,pause,resume,archive,duplicate}` in `src/modules/promotions/api/promotions.api.ts` and `src/routes/api/promotions/index.ts`
- [X] T022 [P] [US1] Implement REST lifecycle route handlers (`submit`, `approve`, `reject`, `publish`, `pause`, `resume`, `archive`, `duplicate`) in `src/routes/api/promotions/$promotionId.ts` and sibling action route files under `src/routes/api/promotions/`
- [X] T023 [P] [US1] Implement `PromotionsListTable`, `PromotionDetailsTabs` (Overview, Versions, Approval History tabs), and `PromotionApprovalsQueue` UI components in `src/modules/promotions/components/PromotionsListTable.tsx`, `src/modules/promotions/components/PromotionDetailsTabs.tsx`, and `src/modules/promotions/components/PromotionApprovalsQueue.tsx`
- [X] T024 [US1] Implement Promotions List, Promotion Details, and Promotion Approvals routes in `src/routes/promotions/index.tsx`, `src/routes/promotions/$promotionId.tsx`, and `src/routes/promotions/approvals.tsx`

**Checkpoint**: User Story 1 functional and independently testable (MVP lifecycle & immutable versioning).

---

## Phase 4: User Story 2 - Multi-Strategy Promotion Types, Dynamic Conditions & Scope Targeting (Priority: P1)

**Goal**: Configure all core promotion types (Percentage, Fixed Amount, Fixed Promotional Price via Price Lists, Buy X Get Y, Quantity/Volume Tiers, Spend X Get Y, Bundle/Combo) plus extensible reward definitions, nested `ALL`/`ANY`/`NONE` condition trees, and relational `ALL`/`INCLUDE`/`EXCLUDE` scope & channel rules.

**Independent Test**: Build promotions across all core types with nested condition groups and branch/channel exclusions; verify invalid percentages (>100%), overlapping quantity tiers, unsupported condition operators, and out-of-scope transactions are rejected cleanly with clear diagnostic messages.

### Tests for User Story 2
- [X] T025 [P] [US2] Create Vitest tests for condition AST validation, nested `ALL`/`ANY`/`NONE` evaluators, scope/channel matching, overlapping tier rejection, and reward schema validation in `src/test/promotions/conditions-rewards-scope.spec.ts`

### Implementation for User Story 2
- [X] T026 [P] [US2] Implement Zod schemas for recursive condition groups, typed condition field/operator matrix, rewards, scopes, channels, exclusions, and schedules in `src/modules/promotions/schemas/condition.schema.ts` and `src/modules/promotions/schemas/reward.schema.ts`
- [X] T027 [US2] Implement `ConditionEvaluatorService` (pure typed evaluators for Product, Quantity, Cart, Customer, Channel, Organization, DateTime/HappyHour, Payment, Delivery, Coupon with explicit rejection reasons) in `src/modules/promotions/services/condition-evaluator.service.ts`
- [X] T028 [US2] Implement `RewardEvaluatorService` (Percentage, Fixed Amount, Fixed Promotional Price PriceList lookup, Buy X Get Y cheapest/highest selection, Volume Tiers, Spend X Get Y, Bundle/Combo, extensible shipping/payment/cashback/loyalty handlers) in `src/modules/promotions/services/reward-evaluator.service.ts`
- [X] T029 [P] [US2] Implement Zustand wizard state store in `src/modules/promotions/stores/promotion-wizard.store.ts`
- [X] T030 [US2] Implement 7-step `PromotionWizard` and sub-builders (`ConditionBuilder`, `RewardBuilder`, `ScopeChannelSelector`, `StackingConfigForm`) in `src/modules/promotions/components/PromotionWizard.tsx`, `src/modules/promotions/components/ConditionBuilder.tsx`, `src/modules/promotions/components/RewardBuilder.tsx`, `src/modules/promotions/components/ScopeChannelSelector.tsx`, and `src/modules/promotions/components/StackingConfigForm.tsx`
- [X] T031 [US2] Implement Create / Edit Promotion Wizard route in `src/routes/promotions/create.tsx` and wire Conditions/Rewards/Scope/Channels tabs into `src/modules/promotions/components/PromotionDetailsTabs.tsx`

**Checkpoint**: User Story 2 complete — full authoring & validation of all promotion types, nested conditions, and relational scopes.

---

## Phase 5: User Story 3 - Coupon Campaigns, Code Generation, Atomic Reservation & Redemption (Priority: P1)

**Goal**: Create coupon campaigns across all 10 coupon types, generate/import unique codes in bulk, assign/reassign customer codes, and enforce concurrency-safe atomic `VALIDATE`, `RESERVE`, `REDEEM`, `RELEASE`, and `EXPIRE` operations with brute-force rate limiting.

**Independent Test**: Bulk-generate 100 unique single-use codes, validate without consuming usage, run 10 concurrent reservation/redemption attempts against 1 single-use coupon (verifying 1 succeeds and 9 fail), release a cancelled reservation, expire an abandoned reservation, and verify rate limiting after repeated invalid guesses.

### Tests for User Story 3
- [X] T032 [P] [US3] Create Vitest unit, concurrency stress, reservation expiry, release, and brute-force rate-limit tests in `src/test/promotions/coupon-concurrency.spec.ts`

### Implementation for User Story 3
- [X] T033 [P] [US3] Implement Zod validation schemas for coupon campaigns, code generation, assignments, validate, reserve, redeem, and release in `src/modules/promotions/schemas/coupon.schema.ts`
- [X] T034 [US3] Implement `CouponCampaignService` (campaign CRUD, manual/auto/bulk unique code generation, pause/resume/archive, CSV export) in `src/modules/promotions/services/coupon-campaign.service.ts`
- [X] T035 [US3] Implement `CouponLifecycleService` (`validate` with rate limiting, atomic `reserve` with `SELECT ... FOR UPDATE`, atomic `redeem` with `idempotencyKey`, `release`, `expireExpiredReservations`, `assign`, `disable`, outbox events) in `src/modules/promotions/services/coupon-lifecycle.service.ts`
- [X] T036 [US3] Implement coupon `createServerFn` APIs and REST endpoints (`/api/coupon-campaigns/*`, `/api/coupons/*`) in `src/modules/promotions/api/coupons.api.ts`, `src/routes/api/coupon-campaigns/index.ts`, `src/routes/api/coupon-campaigns/$campaignId.generate.ts`, `src/routes/api/coupons/index.ts`, `src/routes/api/coupons/validate.ts`, `src/routes/api/coupons/reserve.ts`, `src/routes/api/coupons/redeem.ts`, `src/routes/api/coupons/release.ts`, and `src/routes/api/coupons/$couponId.ts`
- [X] T037 [P] [US3] Implement UI components `CouponCampaignsTable`, `CouponCampaignWizard`, `CouponCodesTable`, and `CouponDetailsTabs` in `src/modules/promotions/components/CouponCampaignsTable.tsx`, `src/modules/promotions/components/CouponCampaignWizard.tsx`, `src/modules/promotions/components/CouponCodesTable.tsx`, and `src/modules/promotions/components/CouponDetailsTabs.tsx`
- [X] T038 [US3] Implement Coupon Campaigns, Create Coupon Campaign, Coupon Codes, and Coupon Details routes in `src/routes/promotions/coupon-campaigns/index.tsx`, `src/routes/promotions/coupon-campaigns/create.tsx`, `src/routes/promotions/coupons/index.tsx`, and `src/routes/promotions/coupons/$couponId.tsx`

**Checkpoint**: User Story 3 complete — atomic coupon engine and all 4 coupon management screens live.

---

## Phase 6: User Story 4 - Centralized Multi-Channel Calculation, Stacking & Discount Allocation (Priority: P1)

**Goal**: Deliver one shared backend calculation engine that ignores client-supplied prices/discounts, loads authoritative prices via `PricingResolutionService`, evaluates scoped promotions, resolves stacking/priority deterministically, computes free gifts, allocates order/coupon discounts proportionally with exact penny reconciliation, and returns full diagnostic breakdowns.

**Independent Test**: Invoke `PromotionCalculationService` across `POS`, `ONLINE`, `MOBILE_APP`, `B2B`, and `INTERNAL_SALES` contexts; verify identical totals, verify order discount of 100 across 600 & 400 allocates 60.00 & 40.00 (and odd-cent totals reconcile exactly), verify stacking exclusivity (`EXCLUSIVE`, `SAME_GROUP_EXCLUSIVE`), and verify rejected promotions return explicit reasons.

### Tests for User Story 4
- [X] T039 [P] [US4] Create Vitest tests for stacking policies, tie-breakers, proportional decimal allocation & penny reconciliation, multi-channel scope enforcement, and rejection diagnostics in `src/test/promotions/calculation-stacking-allocation.spec.ts`

### Implementation for User Story 4
- [X] T040 [P] [US4] Implement Zod calculation request schema and active promotion metadata cache helper (`PromotionCacheService`, non-authoritative with event invalidation) in `src/modules/promotions/schemas/calculation.schema.ts` and `src/modules/promotions/services/promotion-cache.service.ts`
- [X] T041 [US4] Implement `StackingEngineService` (deterministic 7-stage pipeline, `EXCLUSIVE`/`STACKABLE`/`SAME_GROUP_EXCLUSIVE`/`PRODUCT_LEVEL`/`ORDER_LEVEL`/`SHIPPING_LEVEL`, max-per-order/line, tie-breakers, no double-discounting of gifts or same qty) in `src/modules/promotions/services/stacking-engine.service.ts`
- [X] T042 [US4] Implement `DiscountAllocationService` (proportional `Decimal` allocation across lines with deterministic largest-remainder cent adjustment) in `src/modules/promotions/services/discount-allocation.service.ts`
- [X] T043 [US4] Implement `PromotionCalculationService` orchestrating `PricingResolutionService`, scope/channel filtering, `ConditionEvaluatorService`, `RewardEvaluatorService`, `StackingEngineService`, `DiscountAllocationService`, gift stock check, and tax calculation in `src/modules/promotions/services/promotion-calculation.service.ts`
- [X] T044 [US4] Implement calculation `createServerFn` APIs and REST endpoints `POST /api/promotions/calculate` and `POST /api/promotions/simulate` in `src/modules/promotions/api/calculation.api.ts`, `src/routes/api/promotions/calculate.ts`, and `src/routes/api/promotions/simulate.ts`

**Checkpoint**: User Story 4 complete — single authoritative multi-channel calculation engine operational.

---

## Phase 7: User Story 5 - POS Checkout Promotion, Coupon & Manual Discount Integration (Priority: P1)

**Goal**: Integrate the centralized promotion engine into POS checkout with automatic offer detection, coupon entry/validation/apply/remove, breakdown & gift display, automatic cart/customer/channel/branch/payment recalculation, atomic checkout revalidation, separate supervisor-approved manual discounts, and safe service-unavailable fallback.

**Independent Test**: On POS checkout, add items triggering an auto-promo, apply and remove a coupon, switch customer (confirm recalculation), attempt unauthorized manual discount (blocked), approve supervisor manual discount, simulate engine unavailability fallback (allows base-price sale with cashier alert), and complete checkout.

### Tests for User Story 5
- [X] T045 [P] [US5] Create Vitest integration tests for POS promotion preview, customer-change recalculation, coupon apply/remove, manual discount threshold approval, atomic checkout snapshot persistence, and fallback mode in `src/test/promotions/pos-integration.spec.ts`

### Implementation for User Story 5
- [X] T046 [US5] Implement `PosPromotionService` (cart preview, coupon apply/remove, manual discount authorization & `ApprovalPolicy` threshold check, fallback flag handling) in `src/modules/pos/services/pos-promotion.service.ts`
- [X] T047 [US5] Implement `PromotionApplicationService` (persisting `promotion_applications`, `promotion_application_lines`, `promotion_usage` with `FOR UPDATE` locking, and `promotion.applied` outbox event inside checkout transactions) in `src/modules/promotions/services/promotion-application.service.ts`
- [X] T048 [US5] Update `PosSalesService.executeCheckout`, `SalesOrderService`, and `SalesInvoiceService` to run authoritative `PromotionCalculationService`, redeem coupons atomically, persist application snapshots, and handle idempotent replays in `src/modules/pos/services/pos-sales.service.ts`, `src/modules/sales/services/sales-order.service.ts`, and `src/modules/sales/services/sales-invoice.service.ts`
- [X] T049 [P] [US5] Update POS cart Zustand store and checkout APIs to carry `appliedPromotions`, `appliedCoupons`, `giftLines`, `rejectedPromotions`, and `promotionFallbackUsed` in `src/modules/pos/stores/pos-cart.store.ts` and `src/modules/pos/api/pos-checkout.api.ts`
- [X] T050 [US5] Implement `PosPromotionPanel`, `PosCouponInput`, `PosManualDiscountDialog`, and `DiscountBreakdownCard` and integrate them into `POSCart` in `src/modules/pos/components/PosPromotionPanel.tsx`, `src/modules/pos/components/PosCouponInput.tsx`, `src/modules/pos/components/PosManualDiscountDialog.tsx`, `src/modules/promotions/components/DiscountBreakdownCard.tsx`, and `src/modules/pos/components/POSCart.tsx`

**Checkpoint**: User Story 5 complete — live POS checkout and multi-channel sales orders/invoices powered by the centralized engine.

---

## Phase 8: User Story 6 - Free Gift Inventory Verification, Fulfillment & Stock Protection (Priority: P2)

**Goal**: Treat free gifts from Buy X Get Y / Spend X Get Y as real inventory lines: verify stock during calculation without mutating balances, add real gift lines (`isGiftLine = true`, 100% reward discount) on confirmed sale, deduct inventory via `TransactionPostingEngine`, and block negative inventory.

**Independent Test**: Preview a Buy 1 Get 1 Free cart (zero ledger/balance change), complete checkout when gift stock >= 1 (creates gift `SalesInvoiceLine` + outbound `InventoryLedgerEntry`), and test checkout when gift stock = 0 (blocks negative inventory and applies Gift Policy).

### Tests for User Story 6
- [X] T051 [P] [US6] Create Vitest integration tests for gift stock availability checking, zero-mutation preview/simulation, real gift line creation, outbound inventory deduction, and negative-stock prevention in `src/test/promotions/gift-inventory.spec.ts`

### Implementation for User Story 6
- [X] T052 [US6] Extend `RewardEvaluatorService` and `PromotionCalculationService` to query `StockBalance` for gift `InventoryItem` availability in the fulfilling warehouse and enforce `requireGiftStock` / `allowGiftSubstitution` policies in `src/modules/promotions/services/reward-evaluator.service.ts` and `src/modules/promotions/services/promotion-calculation.service.ts`
- [X] T053 [US6] Extend `PosSalesService.executeCheckout` and `SalesOrderService` to materialize gift lines on `SalesInvoiceLine` / `SalesOrderLine` (`isGiftLine = true`, `sourcePromotionId`, `sourcePromotionVersionId`) and post outbound stock deductions via `TransactionPostingEngine` in `src/modules/pos/services/pos-sales.service.ts` and `src/modules/sales/services/sales-order.service.ts`

**Checkpoint**: User Story 6 complete — gift promotions fully reconciled with warehouse inventory.

---

## Phase 9: User Story 7 - Returns, Refunds & Historical Promotion Snapshot Preservation (Priority: P2)

**Goal**: Evaluate sales returns strictly against the original `promotion_applications` and `promotion_application_lines` snapshots, enforce `RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, and `DEDUCT_GIFT_VALUE` return policies, handle gift restock movements, and prevent duplicate or over-paid refunds.

**Independent Test**: Complete a sale with Spend 1,000 Get 100 or Buy 2 Get 1 Free, expire/modify the promotion, process partial returns under each of the 4 return policies, and verify exact refund calculation, gift return/deduction handling, `promotion_return_adjustments` audit records, `promotion.returned` outbox event, and rejection of over-refunds.

### Tests for User Story 7
- [X] T054 [P] [US7] Create Vitest integration tests covering `RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`, expired-promotion historical snapshot protection, gift restock, and over-refund blocking in `src/test/promotions/returns-refunds.spec.ts`

### Implementation for User Story 7
- [X] T055 [US7] Implement `PromotionReturnEvaluatorService` (load original `promotion_applications`, compute remaining qualifying quantities, evaluate all 4 return policies, calculate gift deductions, guard against over-refunds) in `src/modules/promotions/services/promotion-return-evaluator.service.ts`
- [X] T056 [US7] Integrate `PromotionReturnEvaluatorService`, `promotion_return_adjustments` persistence, gift return restocking, and `promotion.returned` outbox event into `SalesReturnService` and `ReturnItemWizard` in `src/modules/returns/services/sales-return.service.ts` and `src/modules/returns/components/ReturnItemWizard.tsx`

**Checkpoint**: User Story 7 complete — historical return valuation and gift return governance operational.

---

## Phase 10: User Story 8 - Promotion Simulator, Analytics Dashboard, Reporting & Audit Trails (Priority: P2)

**Goal**: Deliver the zero-side-effect Promotion Simulator, Promotion Analytics Dashboard, all 10 transaction-backed reports with CSV/Excel/print export, and the immutable Promotion Audit Logs explorer.

**Independent Test**: Run multi-item/coupon simulations on `/promotions/simulator` (verifying zero coupon consumption and zero stock mutation), inspect dashboard KPIs on `/promotions/dashboard`, filter & export each of the 10 reports on `/promotions/reports`, and inspect before/after diffs on `/promotions/audit-logs`.

### Tests for User Story 8
- [X] T057 [P] [US8] Create Vitest tests for Simulator dry-run isolation, Dashboard KPI aggregation, all 10 Promotion Reports queries, and Audit Log immutability in `src/test/promotions/reports-simulator-audit.spec.ts`

### Implementation for User Story 8
- [X] T058 [US8] Implement `PromotionReportsService` (Dashboard KPIs + 10 report queries: Promotion Performance, Discount by Branch, Discount by Channel, Coupon Redemption, Product Promotion Performance, Gift Movement, Employee Discount, Promotion ROI, Expiring Promotions, Unused Coupons + CSV export) in `src/modules/promotions/services/promotion-reports.service.ts`
- [X] T059 [US8] Implement report, dashboard, and audit log `createServerFn` APIs and REST endpoints (`/api/promotion-reports/*`, `/api/promotions/:id/performance`) in `src/modules/promotions/api/reports.api.ts` and `src/routes/api/promotion-reports/`
- [X] T060 [P] [US8] Implement UI views `PromotionDashboardView`, `PromotionSimulatorView`, `PromotionReportsView`, and `PromotionAuditLogsTable` in `src/modules/promotions/components/PromotionDashboardView.tsx`, `src/modules/promotions/components/PromotionSimulatorView.tsx`, `src/modules/promotions/components/PromotionReportsView.tsx`, and `src/modules/promotions/components/PromotionAuditLogsTable.tsx`
- [X] T061 [US8] Implement Dashboard, Simulator, Reports, and Audit Logs routes in `src/routes/promotions/dashboard.tsx`, `src/routes/promotions/simulator.tsx`, `src/routes/promotions/reports.tsx`, and `src/routes/promotions/audit-logs.tsx`

**Checkpoint**: User Story 8 complete — simulator, live analytics, 10 reports, and immutable audit trail operational.

---

## Phase 11: User Story 9 - Role-Based Access Control, Scoped Data Isolation & Settings Governance (Priority: P3)

**Goal**: Deliver the Promotion Settings governance screen, wire `PermissionGate` / `RBACRouteGuard` across all 13 screens and POS actions, and prove end-to-end negative authorization & Supabase RLS enforcement across all 11 business roles.

**Independent Test**: Execute negative authorization & RLS tests across Cashiers, Marketing Specialists, Marketing Managers, Approvers, Branch Managers, Inventory Managers, Accountants, Auditors, and System Owners verifying every denied action and cross-branch isolation boundary.

### Tests for User Story 9
- [X] T062 [P] [US9] Create comprehensive RBAC & Supabase RLS negative authorization test suite across all 11 business roles and branch boundaries in `src/test/promotions/rbac-rls-security.spec.ts`

### Implementation for User Story 9
- [X] T063 [US9] Implement Settings `createServerFn` APIs and `PromotionSettingsForm` component (General, Discount Policies, Approval Policies, Coupon Policies, Gift Policies, Return Policies, Reset to Defaults, Change History) in `src/modules/promotions/api/settings.api.ts` and `src/modules/promotions/components/PromotionSettingsForm.tsx`
- [X] T064 [US9] Implement `/promotions/settings` route in `src/routes/promotions/settings.tsx` and wrap all 13 routes and action buttons with `RBACRouteGuard` and `PermissionGate`

**Checkpoint**: User Story 9 complete — full RBAC, approval governance, and RLS isolation verified.

---

## Phase 12: Polish & Cross-Cutting Concerns

**Purpose**: Navigation wiring, SEO metadata, P95 performance benchmarking, type checking, full regression verification, and final documentation validation.

- [X] T065 [P] Add Promotions & Coupons navigation group (Dashboard, Promotions, Approvals, Simulator, Coupon Campaigns, Coupon Codes, Reports, Audit Logs, Settings) gated by RBAC permissions in `src/components/layout/AppSidebar.tsx`
- [X] T066 [P] Add SEO metadata (`src/lib/seo/meta.ts`) and route error boundaries across all `src/routes/promotions/*` routes
- [X] T067 Create Vitest performance benchmark test suite verifying Calculation P95 $\le 200\text{ms}$, Coupon Validation P95 $\le 100\text{ms}$, Coupon Redemption P95 $\le 250\text{ms}$, and Promotion List P95 $\le 300\text{ms}$ in `src/test/promotions/performance-benchmark.spec.ts`
- [X] T068 Run `pnpm typecheck`, `pnpm test src/test/promotions`, and full `pnpm test` regression suite, fixing any issues and verifying zero errors against `specs/013-promotion-coupon-engine/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies
1. **Phase 1 (Setup)** $\to$ no dependencies, can begin immediately.
2. **Phase 2 (Foundational)** $\to$ depends on Phase 1; **BLOCKS** all user story phases (`US1`–`US9`).
3. **Phase 3 (`US1`)** $\to$ depends on Phase 2; delivers MVP promotion master, lifecycle, approvals, and immutable versioning.
4. **Phase 4 (`US2`)** $\to$ depends on Phase 2 & `US1` promotion versions; delivers conditions, rewards, scopes, and 7-step wizard.
5. **Phase 5 (`US3`)** $\to$ depends on Phase 2 & `US1` promotion master; can run in parallel with `US2`.
6. **Phase 6 (`US4`)** $\to$ depends on `US2` (Condition & Reward evaluators) and `US3` (Coupon validation); delivers centralized calculation & stacking engine.
7. **Phase 7 (`US5`)** $\to$ depends on `US3` & `US4`; wires POS checkout & multi-channel order/invoice posting.
8. **Phase 8 (`US6`)** $\to$ depends on `US4` & `US5`; activates gift inventory reservation & outbound stock deduction.
9. **Phase 9 (`US7`)** $\to$ depends on `US5` & `US6`; wires historical snapshot return evaluation & gift returns.
10. **Phase 10 (`US8`)** $\to$ depends on `US4` (Simulator) and `US5` (real transaction data for Dashboard & 10 Reports).
11. **Phase 11 (`US9`)** $\to$ depends on Phase 2 & `US1`–`US8` screens/APIs; completes Settings UI and cross-role negative security verification.
12. **Phase 12 (Polish)** $\to$ depends on all desired user stories.

### Parallel Opportunities
- In **Phase 1**: `T002`, `T003`, `T004`, `T005` can execute in parallel after `T001`.
- In **Phase 2**: `T010`, `T011`, `T012` (RBAC registries) can run in parallel with `T007`–`T009` (SQL migrations).
- **After Phase 3 (`US1`)**: `US2` (Conditions/Rewards/Wizard) and `US3` (Coupon Campaigns & Atomic Lifecycle) can be developed in parallel by separate engineers.
- **After Phase 7 (`US5`)**: `US6` (Gift Inventory), `US7` (Returns), and `US8` (Simulator/Dashboard/Reports) can proceed in parallel.

---

## Implementation Strategy

### MVP First (Recommended Incremental Path)
1. Complete **Phase 1 + Phase 2** (Schema, Triggers, RLS, RBAC, Settings, Audit).
2. Complete **Phase 3 (`US1`)** + **Phase 4 (`US2`)** + **Phase 5 (`US3`)** + **Phase 6 (`US4`)** + **Phase 7 (`US5`)** to deliver the full P1 core: governed promotions, all core types, atomic coupons, centralized calculation engine, and live POS checkout integration.
3. Incrementally add **P2** (**`US6` Gift Inventory**, **`US7` Returns**, **`US8` Simulator/Dashboard/Reports**) and **P3** (**`US9` Settings & Full Security Audit**), then run **Phase 12** benchmarks & full regression verification.

