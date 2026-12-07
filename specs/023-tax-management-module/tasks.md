---
description: "Dependency-ordered, phase-gated task list for Centralized Tax Management Module – Inventory & POS"
---

# Tasks: Centralized Tax Management Module – Inventory & POS

**Input**: Design documents from `/specs/023-tax-management-module/`  
**Prerequisites**: `plan.md`, `spec.md`, `phase-0-audit.md`, `research.md`, `data-model.md`, `contracts/tax-engine.contract.ts`, `contracts/tax-management.contract.ts`, `contracts/permission-matrix.md`, `quickstart.md`

**Tests**: Explicitly required by specification (Section 14 & Section 16: unit, database constraints, RLS, RBAC, API, POS, invoice, refund, financial precision, performance, and regression tests). Each phase includes its automated tests and exit gate before advancing.

**Organization**: Tasks are grouped into Setup (Phase 1), Foundational DB/RLS/RBAC (Phase 2), User Stories US1–US7 in priority order (Phases 3–9), and Polish & Full Regression (Phase 10).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps to `spec.md` User Stories (`[US1]` through `[US7]`)
- Exact repository file paths are included in every task description.

---

## Phase 1: Setup (Shared Contracts, Schemas, Types & Test Harness)

**Purpose**: Create shared domain types, strict Zod schemas, Decimal.js financial utilities, typed errors, and Vitest fixtures used across all stories.

- [ ] T001 Create shared Tax Engine and Management TypeScript types in `src/modules/taxes/types/tax.types.ts` (implementing `specs/023-tax-management-module/contracts/tax-engine.contract.ts` and `tax-management.contract.ts`)
- [ ] T002 [P] Create Zod validation schemas synchronized with database constraints and strict non-executable `TaxRuleConditionsSchema` in `src/modules/taxes/schemas/tax.schema.ts`
- [ ] T003 [P] Create fixed-decimal arithmetic helpers (`decimal.js` precision 28), proportional order-level discount allocator, and SHA-256 tax override context hash utility in `src/modules/taxes/utils/tax-math.ts`
- [ ] T004 [P] Create typed domain error classes (`TaxValidationError`, `NoEffectiveTaxRateError`, `TaxRuleConflictError`, `TaxInUseError`, `CrossCompanyTaxError`, `LockedTaxSnapshotError`) in `src/modules/taxes/types/tax.errors.ts`
- [ ] T005 [P] Create shared Vitest factories, multi-company fixtures, and exact-decimal assertion helpers in `src/test/taxes/test-helpers.ts`

---

## Phase 2: Foundational (Database Schema, Migrations, Triggers, RLS & RBAC Seed — Blocking)

**Purpose**: Additive PostgreSQL schema, constraints, cross-company & immutability triggers, RLS policies, and idempotent 26-permission RBAC seed that ALL user stories depend on.

**⚠️ CRITICAL**: No user story implementation can begin until this phase passes its database/RLS/RBAC gate.

- [ ] T006 Extend `prisma/schema.prisma` with 11 new enums, `PosApprovalOperationType.TAX_OVERRIDE`, additive columns on `Tax`, `TaxRate`, `ProductVariant` (`taxAssignmentMode`), `SalesOrderLine`, `SalesInvoiceLine`, `SalesReturnLine`, `RefundItem`, and 9 new UUID-PK models (`TaxGroup`, `TaxGroupItem`, `TaxSetting`, `TaxRule`, `TaxExemption`, `ProductTax`, `VariantTax`, `TransactionLineTax`, `TaxAuditLog`)
- [ ] T007 Create additive schema, check constraints, active-filtered GiST overlap exclusion (`uq_tax_rate_period_exclude`), indexes, and legacy `products.default_tax_id`/`product_variants.tax_id` backfill migration in `prisma/migrations/20261208000001_tax_management_schema/migration.sql`
- [ ] T008 Create PostgreSQL RLS policies (`current_company_id()`, `has_permission()`), `REVOKE UPDATE, DELETE` grants, immutability triggers (`prevent_tax_audit_mutation`, `prevent_locked_tax_snapshot_mutation`), historical deletion guard (`prevent_referenced_tax_deletion`), and cross-company consistency trigger (`enforce_tax_company_consistency`) in `prisma/migrations/20261208000002_tax_management_rls_and_triggers/migration.sql`
- [ ] T009 [P] Enable navigation (`isNavVisible: true`, `routePrefix: '/taxes'`) for module `taxes` (`id: 17`) in `src/modules/rbac/registry/modules.registry.ts` and register the 9 standalone tax screens in `src/modules/rbac/registry/screens.registry.ts`
- [ ] T010 [P] Register all 26 permission keys (`taxes.view` through `tax_audit.view`) in `src/modules/rbac/registry/permissions.catalog.ts` and map conservative baseline role grants in `src/modules/rbac/registry/default-roles.ts`
- [ ] T011 Create idempotent RBAC module, screen, and 26-permission SQL seed migration (`ON CONFLICT (key) DO UPDATE` / `role_permissions ... ON CONFLICT DO NOTHING`) in `prisma/migrations/20261208000003_tax_management_rbac_seed/migration.sql`
- [ ] T012 Create idempotent TypeScript seed script for company `tax_settings` defaults and RBAC verification in `prisma/seeds/tax-management.seed.ts`
- [ ] T013 Apply migrations (`pnpm prisma:migrate`), regenerate Prisma 7 client (`pnpm prisma:generate`), and execute `prisma/seeds/tax-management.seed.ts`
- [ ] T014 [P] Implement immutable `TaxAuditService` in `src/modules/taxes/services/tax-audit.service.ts` and `TaxValidationService` in `src/modules/taxes/services/tax-validation.service.ts`
- [ ] T015 Write and pass DB constraint, overlapping rate rejection, cross-company trigger, historical deletion prevention, multi-company RLS isolation, and RBAC seed idempotency tests in `src/test/taxes/foundation-db-rls-rbac.test.ts`

**Checkpoint**: Database schema, triggers, RLS policies, and 26-permission RBAC seed are migrated and verified.

---

## Phase 3: User Story 1 — Company Tax Configuration, Effective-Dated Rates & Tax Groups (Priority: P1) 🎯 MVP

**Goal**: Enable companies to create/edit/deactivate percentage and fixed-amount taxes (compound and non-compound, sequenced), maintain non-overlapping effective-dated rate histories, assemble reusable tax groups, and configure company-level tax defaults across dedicated management screens.

**Independent Test**: Create a company VAT (14% percentage, seq 100) and excise levy (fixed or compound, seq 200), group them in a Tax Group, configure company Tax Settings, verify overlapping effective rate dates are rejected, verify historical date lookup returns past rates, and verify deletion of a historically referenced tax is blocked.

### Tests for User Story 1 ⚠️

- [ ] T016 [P] [US1] Write API and RBAC integration tests for company-isolated Tax CRUD, deactivation, historical deletion guard, and Tax Settings in `src/test/taxes/tax-management-crud.test.ts`
- [ ] T017 [P] [US1] Write tests for effective-dated non-overlapping tax rate management, historical date rate lookup, and Tax Group CRUD in `src/test/taxes/tax-rates-and-groups.test.ts`

### Implementation for User Story 1

- [ ] T018 [US1] Implement `TaxManagementService` (Tax CRUD, Tax Rate History, Tax Groups, Company Tax Settings) with audit logging in `src/modules/taxes/services/tax-management.service.ts`
- [ ] T019 [P] [US1] Refactor `TaxService` in `src/modules/finance/services/tax.service.ts` to delegate cleanly to `TaxManagementService` while preserving backward-compatible signatures
- [ ] T020 [US1] Create TanStack Start Server Functions for Tax CRUD, Rates, Groups, and Tax Settings in `src/modules/taxes/api/tax-management.server.ts`
- [ ] T021 [P] [US1] Create REST API routes (`GET/POST /api/taxes`, `GET/PATCH /api/taxes/:taxId`, `POST /api/taxes/:taxId/deactivate`, `GET/POST/PATCH /api/taxes/:taxId/rates`, `GET/POST/PATCH /api/taxes/groups`, `GET/PUT /api/taxes/settings`) in `src/routes/api/taxes/index.ts`, `src/routes/api/taxes/$taxId.ts`, `src/routes/api/taxes/$taxId.rates.ts`, `src/routes/api/taxes/groups.ts`, and `src/routes/api/taxes/settings.ts`
- [ ] T022 [P] [US1] Create shared atomic UI components (status badges, rate display, state wrappers for loading/empty/error/unauthorized) in `src/modules/taxes/components/ui/TaxStatusBadge.tsx` and `src/modules/taxes/components/ui/TaxViewState.tsx`
- [ ] T023 [P] [US1] Create EN/AR translation resources for all Tax Management screens in `src/locales/en/taxes.json` and `src/locales/ar/taxes.json`
- [ ] T024 [US1] Implement Screen 1 (Tax List) and Screen 2 (Tax Create/Edit) components and routes in `src/modules/taxes/components/pages/TaxListPage.tsx`, `src/modules/taxes/components/pages/TaxFormPage.tsx`, `src/routes/taxes/index.tsx`, `src/routes/taxes/new.tsx`, and `src/routes/taxes/$taxId.tsx`
- [ ] T025 [P] [US1] Implement Screen 3 (Tax Rate History) in `src/modules/taxes/components/pages/TaxRateHistoryPage.tsx` and `src/routes/taxes/rates.tsx`
- [ ] T026 [P] [US1] Implement Screen 4 (Tax Groups) in `src/modules/taxes/components/pages/TaxGroupsPage.tsx` and `src/routes/taxes/groups.tsx`
- [ ] T027 [US1] Implement Screen 9 (Tax Settings) in `src/modules/taxes/components/pages/TaxSettingsPage.tsx`, `src/routes/taxes/settings.tsx`, and register Tax Management links in `src/components/layout/AppSidebar.tsx`

**Checkpoint**: User Story 1 is independently functional and passes all configuration, rate overlap, and RBAC tests.

---

## Phase 4: User Story 2 — Product Tax Assignment & Explicit Variant Tax Override (Priority: P1)

**Goal**: Support assigning multiple taxes and/or tax groups at the Product level (with priority and active status) and explicit `INHERIT` vs `OVERRIDE` mode on Product Variants (including explicit zero-tax empty override), displaying inherited, override, and effective taxes with active rates and effective dates.

**Independent Test**: Assign two taxes to a Product; verify Variant A (`INHERIT`) resolves both product taxes, Variant B (`OVERRIDE` with one tax) resolves only that tax, Variant C (`OVERRIDE` with zero taxes) resolves 0 taxes, and cross-company or inactive tax assignments are rejected.

### Tests for User Story 2 ⚠️

- [ ] T028 [P] [US2] Write unit/integration tests for product multi-tax/group assignments, variant `INHERIT` vs `OVERRIDE` vs empty zero-tax override, and `TaxStorageService` backward compatibility in `src/test/taxes/product-variant-tax-resolution.test.ts`
- [ ] T029 [P] [US2] Write API and RBAC integration tests (`tax_assignments.view`, `tax_assignments.manage`, cross-company rejection) in `src/test/taxes/product-variant-assignments-api.test.ts`

### Implementation for User Story 2

- [ ] T030 [US2] Implement `TaxResolutionService` (variant `INHERIT`/`OVERRIDE` resolution, tax group expansion, transaction-date rate lookup, company ownership checks) in `src/modules/taxes/services/tax-resolution.service.ts`
- [ ] T031 [US2] Refactor `TaxStorageService.resolveEffectiveTax` in `src/modules/products/services/tax-storage.service.ts` to delegate to `TaxResolutionService` for backward compatibility
- [ ] T032 [US2] Add product & variant tax assignment endpoints (`getProductTaxes`, `saveProductTaxes`, `getVariantTaxes`, `saveVariantTaxes`) in `src/modules/taxes/api/tax-assignments.server.ts`, `src/routes/api/taxes/products.$productId.ts`, and `src/routes/api/taxes/variants.$variantId.ts`
- [ ] T033 [US2] Update product & variant services to persist/validate `taxAssignmentMode`, `product_taxes`, and `variant_taxes` (with audit logging) in `src/modules/products/services/product.service.ts`
- [ ] T034 [P] [US2] Implement Screen 7 (Product Tax Assignment panel showing multi-tax/group priority, active flags, effective rates & dates) in `src/modules/taxes/components/blocks/ProductTaxAssignmentPanel.tsx`
- [ ] T035 [P] [US2] Implement Screen 8 (Variant Tax Override panel showing Inherited Taxes, Override mode toggle, empty zero-tax override support, and Effective Taxes) in `src/modules/taxes/components/blocks/VariantTaxOverridePanel.tsx`
- [ ] T036 [US2] Embed Product & Variant tax assignment panels into existing Product and Variant forms in `src/modules/products/components/ProductMasterForm.tsx` and `src/modules/products/components/VariantDetailDrawer.tsx`

**Checkpoint**: User Story 2 is independently functional; Product & Variant tax inheritance and zero-tax overrides pass all tests.

---

## Phase 5: User Story 3 — Centralized Authoritative Tax Calculation Engine (Priority: P1)

**Goal**: Deliver the centralized backend Tax Calculation Engine (`TaxRoundingService`, `TaxRuleEvaluationService`, `TaxCalculationService`, `TaxSnapshotService`) supporting inclusive/exclusive pricing, compound & non-compound stacking, percentage & fixed taxes, line & proportional order discounts, configurable rounding, and deterministic Decimal.js breakdowns.

**Independent Test**: Submit identical calculation requests across inclusive, exclusive, multiple, compound, fixed, line-discount, and order-discount scenarios; verify exact Decimal.js parity to 4 decimal places, verify rounding residual reconciliation, and verify tampered client tax inputs are ignored.

### Tests for User Story 3 ⚠️

- [ ] T037 [P] [US3] Write exhaustive Decimal.js financial unit tests (exclusive, inclusive, multi-tax, compound, fixed, line/order proportional discounts, rounding methods `HALF_UP`/`HALF_EVEN`/`UP`/`DOWN`, `LINE` vs `DOCUMENT_TAX_SUMMARY`, zero-value fixed tax policy, missing-rate fail-closed) in `src/test/taxes/tax-calculation-engine.test.ts`
- [ ] T038 [P] [US3] Write API contract tests for `POST /api/taxes/resolve` and `POST /api/taxes/calculate` (`taxes.calculate` RBAC, deterministic versioned output) in `src/test/taxes/tax-calculation-api.test.ts`

### Implementation for User Story 3

- [ ] T039 [P] [US3] Implement `TaxRoundingService` (configurable method, precision `0..4`, `LINE` vs `DOCUMENT_TAX_SUMMARY` residual reconciliation) in `src/modules/taxes/services/tax-rounding.service.ts`
- [ ] T040 [P] [US3] Implement `TaxRuleEvaluationService` (evaluating approved effective-dated rules by priority & conflict policy against strict non-executable conditions) in `src/modules/taxes/services/tax-rule-evaluation.service.ts`
- [ ] T041 [US3] Implement `TaxCalculationService` (order discount allocation, inclusive/exclusive decomposition, compound & fixed sequence, exemption integration, deterministic breakdown) in `src/modules/taxes/services/tax-calculation.service.ts`
- [ ] T042 [US3] Implement `TaxSnapshotService` (persist, lock, query, and snapshot-based refund reversal calculations on `transaction_line_taxes`) in `src/modules/taxes/services/tax-snapshot.service.ts`
- [ ] T043 [P] [US3] Create engine server functions and REST routes (`resolveTaxes`, `calculateTaxes`) in `src/modules/taxes/api/tax-engine.server.ts`, `src/routes/api/taxes/resolve.ts`, and `src/routes/api/taxes/calculate.ts`
- [ ] T044 [US3] Wire centralized tax calculation preview into `PricingResolutionService` in `src/modules/pricing/services/pricing-resolution.service.ts`

**Checkpoint**: Centralized Tax Calculation Engine is complete and passes all financial precision and contract tests.

---

## Phase 6: User Story 4 — POS Live Tax Recalculation & Immutable Checkout Snapshots (Priority: P1)

**Goal**: Integrate the centralized Tax Engine into POS cart preview and checkout finalization so every cart change recalculates live breakdowns, checkout ignores client tax values, revalidates pricing/assignments/exemptions, enforces idempotency, locks `transaction_line_taxes`, and preserves shifts, cash drawers, payments, inventory deduction, and ZATCA TLV QR.

**Independent Test**: Exercise POS cart changes (add item, change variant, quantity, customer, branch, channel, price list, discount, resume suspended order) and finalize checkout; verify live & posted totals reconcile, tampered client tax values are ignored, duplicate idempotency replay is safe, and subsequent rate updates do not mutate posted receipts.

### Tests for User Story 4 ⚠️

- [ ] T045 [P] [US4] Write POS checkout integration tests (server-authoritative override of client tax values, inclusive & exclusive checkout, idempotent replay guard, locked `transaction_line_taxes`, post-rate-change receipt immutability, shift/payment/stock deduction compatibility) in `src/test/taxes/pos-tax-checkout.test.ts`
- [ ] T046 [P] [US4] Write POS live cart recalculation tests (item add, variant switch, qty, customer, channel, branch, price list, discount, suspended cart resume) in `src/test/taxes/pos-tax-recalculation.test.ts`

### Implementation for User Story 4

- [ ] T047 [US4] Integrate `TaxCalculationService` into `PosPricingService` and suspended-cart resume calculation in `src/modules/pos/services/pos-pricing.service.ts`
- [ ] T048 [US4] Replace client-submitted `taxRatePercent`/`taxAmount` trust in `PosSalesService.executeCheckout` (`src/modules/pos/services/pos-sales.service.ts`) with authoritative `TaxCalculationService.calculateDocument` + `TaxSnapshotService.persistSnapshots` (`lockSnapshots: true`) + `EventOutbox` breakdown payload while preserving session, shift, payment, stock deduction, and `encodeZatcaTlvBase64`
- [ ] T049 [P] [US4] Expose live authoritative cart tax preview endpoint for POS terminal events in `src/routes/api/pos/calculate-taxes.ts`
- [ ] T050 [US4] Update POS cart state & recalculation triggers (product add, variant, qty, customer, channel, branch, price list, discount, resume) in `src/modules/pos/components/POSCart.tsx`
- [ ] T051 [P] [US4] Display Subtotal, Discount, Taxable Amount, Individual Tax Breakdown, Total Tax, and Grand Total in POS checkout summary in `src/modules/pos/components/checkout/CheckoutSummary.tsx`
- [ ] T052 [P] [US4] Render per-tax breakdown from locked transaction snapshots on POS receipts in `src/modules/pos/components/receipt/ReceiptView.tsx`

**Checkpoint**: User Story 4 is complete; POS recalculation, checkout snapshots, and existing POS workflows pass all integration and regression tests.

---

## Phase 7: User Story 5 — Sales Orders, Invoices & Snapshot-Based Refund Tax Reversals (Priority: P2)

**Goal**: Store complete immutable tax snapshots on Sales Order Lines and Sales Invoice Lines, lock completed snapshots, reverse taxes on full/partial Refunds strictly from original invoice snapshots (fixing inclusive refund double-counting), and publish tax breakdowns through existing `EventOutbox`.

**Independent Test**: Confirm a Sales Order & issue an Invoice containing both inclusive/exclusive or multi-tax/fixed lines; update tax rates; process a partial 50% return and a remaining 50% return; verify historical invoice remains unchanged, cumulative reversed tax equals 100% of original collected tax without double-counting inclusive lines, and outbox events include tax breakdowns.

### Tests for User Story 5 ⚠️

- [ ] T053 [P] [US5] Write integration tests for Sales Order & Sales Invoice snapshot persistence, locked snapshot immutability, and post-rate-change invariance in `src/test/taxes/sales-order-invoice-tax.test.ts`
- [ ] T054 [P] [US5] Write integration tests for full, partial, and multi-step Refund tax reversals (both Exclusive and Inclusive original invoices, compound/fixed taxes, zero over-refunding) in `src/test/taxes/refund-tax-reversal.test.ts`

### Implementation for User Story 5

- [ ] T055 [US5] Integrate `TaxCalculationService` and `TaxSnapshotService` into `SalesOrderService` (`createSalesOrder`, `updateDraftOrder`, `confirmSalesOrder`) in `src/modules/sales/services/sales-order.service.ts`
- [ ] T056 [P] [US5] Integrate centralized tax re-evaluation into `SalesRepricingService` in `src/modules/sales/services/sales-repricing.service.ts`
- [ ] T057 [US5] Integrate immutable `transaction_line_taxes` snapshot creation, locking on `POSTED`/`ISSUED`, and `EventOutbox` tax payload enrichment into `SalesInvoiceService` in `src/modules/sales/services/sales-invoice.service.ts`
- [ ] T058 [US5] Update `calculateHistoricalReturnLineRefund` in `src/modules/transactions/utils/currency-math.ts` and `RefundCalculationService` in `src/modules/refunds/services/refund-calculation.service.ts` to reverse taxes via `TaxSnapshotService.calculateRefundTaxReversal` (supporting inclusive & exclusive without double-counting)
- [ ] T059 [US5] Persist negative reversal `transaction_line_taxes` rows and emit tax reversal outbox payloads in `src/modules/refunds/services/refund-execution.service.ts` and `src/modules/sales/services/sales-return.service.ts`
- [ ] T060 [P] [US5] Display line & document tax breakdowns and pricing mode badges in Sales Order & Invoice views in `src/modules/sales/components/orders/SalesOrderWizard.tsx` and `src/modules/sales/components/orders/SalesOrderDetailView.tsx`
- [ ] T061 [P] [US5] Display original snapshot tax reversal breakdowns in Refund creation & detail views in `src/modules/refunds/components/RefundDetailView.tsx`

**Checkpoint**: User Story 5 is complete; Sales Orders, Invoices, and Snapshot-Based Refunds pass all immutability and reversal tests.

---

## Phase 8: User Story 6 — Conditional Tax Rules, Customer Exemptions & Authorized Overrides (Priority: P2)

**Goal**: Provide full management, strict validation, and approval workflows for conditional Tax Rules, date-bounded Customer Tax Exemptions, and authorized Manual Tax Overrides (`TAX_OVERRIDE` on `SalesOrderApproval` and `PosActionApproval` with dual-control separation of duties and audit logging).

**Independent Test**: Create a channel/branch/category Tax Rule and a Customer Tax Exemption requiring approval; verify unapproved/expired exemptions do not apply, approved exemptions zero out covered taxes, conflicting equal-priority rules obey `ruleConflictPolicy`, arbitrary script payloads in rules fail validation, and `TAX_OVERRIDE` blocks self-approval.

### Tests for User Story 6 ⚠️

- [ ] T062 [P] [US6] Write unit/integration tests for Tax Rules (all 10 condition dimensions, strict schema rejecting unknown/script keys, priority & conflict policies, `tax_rules.approve` dual control) and Customer Exemptions (validity window, `ALL_TAXES`/`SPECIFIC_TAX`/`TAX_CATEGORY`, approval/revocation) in `src/test/taxes/tax-rules-and-exemptions.test.ts`
- [ ] T063 [P] [US6] Write integration tests for `tax_override.request` / `tax_override.approve` context-hash binding and dual-control enforcement across POS & Sales Orders in `src/test/taxes/tax-override-approvals.test.ts`

### Implementation for User Story 6

- [ ] T064 [US6] Extend `TaxManagementService` with Tax Rule CRUD & approval (`tax_rules.approve`) and Customer Tax Exemption CRUD, approval & revocation (`tax_exemptions.approve`) in `src/modules/taxes/services/tax-management.service.ts`
- [ ] T065 [P] [US6] Implement `TaxOverrideService` (reusing `SalesOrderApproval` and `PosActionApproval` with `TAX_OVERRIDE` and SHA-256 `approvalContextHash`) in `src/modules/taxes/services/tax-override.service.ts`
- [ ] T066 [P] [US6] Create server functions & REST routes for Tax Rules (`/api/taxes/rules`, `/api/taxes/rules/:ruleId/decide`) in `src/modules/taxes/api/tax-rules.server.ts` and `src/routes/api/taxes/rules.ts`
- [ ] T067 [P] [US6] Create server functions & REST routes for Tax Exemptions (`/api/taxes/exemptions`, `/api/taxes/exemptions/:exemptionId/decide`) in `src/modules/taxes/api/tax-exemptions.server.ts` and `src/routes/api/taxes/exemptions.ts`
- [ ] T068 [P] [US6] Create server functions & REST routes for Tax Overrides (`/api/taxes/overrides/request`, `/api/taxes/overrides/:approvalId/decide`) in `src/modules/taxes/api/tax-overrides.server.ts` and `src/routes/api/taxes/overrides.ts`
- [ ] T069 [US6] Implement Screen 5 (Tax Rules builder & approval queue) in `src/modules/taxes/components/pages/TaxRulesPage.tsx` and `src/routes/taxes/rules.tsx`
- [ ] T070 [US6] Implement Screen 6 (Tax Exemptions management & approval queue) in `src/modules/taxes/components/pages/TaxExemptionsPage.tsx` and `src/routes/taxes/exemptions.tsx`
- [ ] T071 [P] [US6] Embed Customer Tax Exemptions tab into Customer detail view in `src/modules/customers/components/CustomerDetailsView.tsx`
- [ ] T072 [P] [US6] Add Tax Override Request & Approval dialog to POS and Sales Order lines in `src/modules/taxes/components/blocks/TaxOverrideModal.tsx`

**Checkpoint**: User Story 6 is complete; conditional rules, customer exemptions, and dual-control tax overrides pass all security and functional tests.

---

## Phase 9: User Story 7 — Tax Reports, Reconciliation & Immutable Audit History (Priority: P3)

**Goal**: Implement all 10 company- and permission-scoped Tax Reports with `exceljs` export (`tax_reports.export`) and the immutable Tax Audit History screen (`tax_audit.view`).

**Independent Test**: Post a mix of inclusive, exclusive, exempted, adjusted, and refunded transactions across 2 branches and 2 sales channels; verify all 10 Tax Reports match exact ledger sums, export succeeds only with `tax_reports.export`, and `tax_audit_logs` records all configuration/exemption/override events immutably.

### Tests for User Story 7 ⚠️

- [ ] T073 [P] [US7] Write reconciliation and permission-filtering tests for all 10 Tax Reports (`summary`, `by_rate`, `by_product`, `by_category`, `by_branch`, `by_sales_channel`, `exemptions`, `adjustments`, `reconciliation`, `audit_history`) and `tax_reports.export` gating in `src/test/taxes/tax-reports-reconciliation.test.ts`
- [ ] T074 [P] [US7] Write tests for immutable Tax Audit History queries, filtering, and rejection of update/delete mutations in `src/test/taxes/tax-audit-history.test.ts`

### Implementation for User Story 7

- [ ] T075 [US7] Implement `TaxReportService` (all 10 report queries aggregating `transaction_line_taxes`, `sales_invoices`, `refund_requests`, `tax_exemptions`, `tax_audit_logs` + CSV/XLSX export via `exceljs`) in `src/modules/taxes/services/tax-report.service.ts`
- [ ] T076 [P] [US7] Create server functions & REST routes for Reports & Audit History (`GET /api/taxes/reports/:reportType`, `POST /api/taxes/reports/:reportType/export`, `GET /api/taxes/audit`) in `src/modules/taxes/api/tax-reports.server.ts`, `src/routes/api/taxes/reports.$reportType.ts`, `src/routes/api/taxes/reports.$reportType.export.ts`, and `src/routes/api/taxes/audit.ts`
- [ ] T077 [P] [US7] Register Tax Reports & Audit History tabs and permission-gated export button components in `src/modules/taxes/components/blocks/TaxReportFilters.tsx`
- [ ] T078 [US7] Implement Screen 10 (Tax Reports covering all 10 report views with filters, TanStack Table, and gated export) in `src/modules/taxes/components/pages/TaxReportsPage.tsx` and `src/routes/taxes/reports.tsx`
- [ ] T079 [US7] Implement Screen 11 (Tax Audit History with actor/entity/action/date filters and diff viewer) in `src/modules/taxes/components/pages/TaxAuditHistoryPage.tsx` and `src/routes/taxes/audit.tsx`
- [ ] T080 [US7] Verify ScreenGuard, PermissionGate, loading, empty, error, validation, and unauthorized states across all 11 UI screens in `src/modules/taxes/components/`

**Checkpoint**: User Story 7 is complete; all 10 reports, gated exports, and immutable audit history pass verification.

---

## Phase 10: Polish, Performance, Security Hardening & Full Regression Verification

**Purpose**: Cross-cutting performance benchmarking, multi-company security verification, backward-compatibility checks, documentation alignment, and full regression testing.

- [ ] T081 [P] Write 50-line POS/Sales bulk cart tax calculation performance benchmark (`< 500 ms`, batched DB queries, zero N+1) in `src/test/taxes/performance-benchmark.test.ts`
- [ ] T082 [P] Write exhaustive 26-permission RBAC & multi-company RLS penetration test suite across all 11 tax tables in `src/test/taxes/security-multi-tenant.test.ts`
- [ ] T083 Run full TypeScript check (`pnpm typecheck`) and complete regression Vitest suite (`pnpm vitest run src/test/taxes src/test/pricing src/test/promotions src/test/pos src/test/sales src/test/refunds src/test/products src/test/auth-rbac`)
- [ ] T084 [P] Verify backward compatibility of legacy `/lookups/financial/*` routes and `src/modules/finance/api/tax.server.ts` consumers
- [ ] T085 [P] Update deployment, rollback, and developer README runbook in `specs/023-tax-management-module/quickstart.md`
- [ ] T086 Validate all 12 Final Acceptance Criteria from `specs/023-tax-management-module/spec.md` and record final verification results

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — can start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 (`T001`–`T005`) — **BLOCKS all user stories (`US1`–`US7`)**.
- **Phase 3 (US1 — Tax Master, Rates, Groups & Settings)**: Depends on Phase 2 — delivers standalone MVP tax configuration.
- **Phase 4 (US2 — Product & Variant Tax Assignments)**: Depends on Phase 2 and US1 tax master/groups (`T018`).
- **Phase 5 (US3 — Centralized Tax Calculation Engine)**: Depends on Phase 2 and `TaxResolutionService` (`T030`).
- **Phase 6 (US4 — POS Live Recalculation & Checkout Snapshots)**: Depends on Phase 5 (`T041`, `T042`).
- **Phase 7 (US5 — Sales Orders, Invoices & Snapshot Refunds)**: Depends on Phase 5 (`T041`, `T042`). Can execute in parallel with Phase 6 if staffed.
- **Phase 8 (US6 — Conditional Tax Rules, Exemptions & Overrides)**: Depends on Phase 5 (`T040`, `T041`); integrates cleanly into Phase 6 & Phase 7 workflows.
- **Phase 9 (US7 — Tax Reports & Immutable Audit History)**: Depends on Phases 6, 7, and 8 snapshot/exemption/audit data.
- **Phase 10 (Polish & Regression)**: Depends on all desired user stories being complete.

### Within Each User Story

1. Write story tests first and verify they fail before implementation.
2. Implement backend domain services before server functions and REST routes.
3. Implement backend APIs before UI screens/panels.
4. Pass the story's checkpoint tests before advancing to the next phase.

### Parallel Opportunities

- **Phase 1**: `T002`, `T003`, `T004`, `T005` run in parallel after `T001`.
- **Phase 2**: `T009` and `T010` run in parallel alongside SQL migrations; `T014` runs after `T013`.
- **Phase 3 (US1)**: `T016`/`T017` (tests), `T019`/`T021`, and `T022`/`T023`/`T025`/`T026` (UI pages) run in parallel.
- **Phase 4 (US2)**: `T028`/`T029` (tests) and `T034`/`T035` (Product & Variant panels) run in parallel.
- **Phase 5 (US3)**: `T037`/`T038` (tests) and `T039`/`T040` (`TaxRoundingService` + `TaxRuleEvaluationService`) run in parallel.
- **Phase 6 (US4)** & **Phase 7 (US5)**: Can run in parallel once Phase 5 (`TaxCalculationService` + `TaxSnapshotService`) passes its gate.
- **Phase 8 (US6)**: Rule, Exemption, and Override API routes (`T066`, `T067`, `T068`) and UI panels (`T071`, `T072`) run in parallel.
- **Phase 9 (US7)**: Report/Audit API routes (`T076`) and UI filter components (`T077`) run in parallel.

---

## Parallel Example: User Story 1

```powershell
# Launch US1 test suites together before implementation:
# T016: src/test/taxes/tax-management-crud.test.ts
# T017: src/test/taxes/tax-rates-and-groups.test.ts

# Launch US1 independent UI screens together once server functions (T020) exist:
# T022: src/modules/taxes/components/ui/TaxStatusBadge.tsx & TaxViewState.tsx
# T023: src/locales/en/taxes.json & src/locales/ar/taxes.json
# T025: src/routes/taxes/rates.tsx
# T026: src/routes/taxes/groups.tsx
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Story 1)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational schema, triggers, RLS, 26-permission RBAC seed).
2. Complete Phase 3 (US1: Tax Master, Rates, Groups, Company Settings & UI).
3. **STOP and VALIDATE**: Confirm DB constraints, RLS isolation, RBAC permissions, and Tax CRUD/Rates/Groups work end-to-end.

### Incremental Phase-Gated Delivery

1. **Setup + Foundation** (`T001`–`T015`) → Gate: DB constraints, RLS & RBAC tests pass.
2. **US1 Tax Configuration & UI** (`T016`–`T027`) → Gate: CRUD, rate overlap & RBAC tests pass.
3. **US2 Product & Variant Assignments** (`T028`–`T036`) → Gate: Inheritance & zero-tax override tests pass.
4. **US3 Centralized Tax Engine** (`T037`–`T044`) → Gate: Financial precision & rounding unit tests pass.
5. **US4 POS Integration** (`T045`–`T052`) → Gate: POS checkout, snapshot & regression tests pass.
6. **US5 Sales, Invoices & Refunds** (`T053`–`T061`) → Gate: Snapshot immutability & inclusive/exclusive refund reversal tests pass.
7. **US6 Rules, Exemptions & Overrides** (`T062`–`T072`) → Gate: Rule schema, conflict policy & dual-control approval tests pass.
8. **US7 Reports & Audit History** (`T073`–`T080`) → Gate: All 10 report reconciliation & audit immutability tests pass.
9. **Polish & Full Regression** (`T081`–`T086`) → Gate: Performance `< 500 ms`, multi-tenant security & full `vitest` + `typecheck` pass.
