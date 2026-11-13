# Tasks: Price List Management Module & Centralized Pricing Engine

**Input**: Design documents from `specs/012-price-list-engine/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features 001–011 applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated tests with Vitest included for all 10 user stories, specificity resolution, tier boundaries, variant fallback, conflict detection, and POS customer-change recalculations.  
**Organization**: Tasks are strictly grouped by user story (US1 through US10) to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US10]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, domain types, and decimal calculation helpers.

- [X] T001 Initialize Pricing Engine module directory structure (`src/modules/pricing/api/`, `src/modules/pricing/components/`, `src/modules/pricing/schemas/`, `src/modules/pricing/services/`, `src/modules/pricing/stores/`, `src/modules/pricing/types/`, `src/modules/pricing/utils/`) and barrel export in `src/modules/pricing/index.ts`
- [X] T002 [P] Create comprehensive Pricing domain TypeScript interfaces, enumerations, and DTO types matching contracts in `src/modules/pricing/types/pricing.types.ts`
- [X] T003 [P] Implement numeric calculation helpers for quantity tier normalization, UOM conversion math, and profit margin/markup using `decimal.js` in `src/modules/pricing/utils/pricing-math.ts`
- [X] T004 [P] Implement pricing version history and audit logging helper service in `src/modules/pricing/services/pricing-audit.service.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, additive migrations, PostgreSQL constraints, immutability triggers, Supabase RLS policies, RBAC catalog registrations, and settings configuration that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against PostgreSQL.

- [X] T005 Define extended Prisma schema models (`PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment`, `PriceListVersionHistory`, `PricingSetting`) and snapshot extensions to `SalesOrderLine` and `SalesInvoiceLine` in `prisma/schema.prisma`
- [X] T006 Create SQL migration for price list tables, foreign keys, unique constraints, and composite indexes in `prisma/migrations/20261112000001_price_list_engine_foundation/migration.sql`
- [X] T007 Implement PostgreSQL trigger `trg_price_list_items_immutability` to strictly block `UPDATE` or `DELETE` on items of `PUBLISHED` or `RETIRED` versions in `prisma/migrations/20261112000002_price_list_immutability_trigger/migration.sql`
- [X] T008 Implement Supabase Row-Level Security (RLS) policies for multi-scope isolation on price list tables in `prisma/migrations/20261112000003_price_list_rls/migration.sql`
- [X] T009 [P] Register Module 20 (`price_lists`, name: "Price Lists & Pricing Engine", icon: "BadgePercent", routePrefix: `/products/price-lists`) in `src/modules/rbac/registry/modules.registry.ts`
- [X] T010 [P] Register Price Lists screens (Dashboard, Version Manager, Items Grid, Assignments, Preview, Settings) in `src/modules/rbac/registry/screens.registry.ts`
- [X] T011 [P] Register 31 granular `products.price_list.*` and `products.pricing.*` permissions in `src/modules/rbac/registry/permissions.catalog.ts`

**Checkpoint**: Foundation ready — database schema, constraints, immutability trigger, RLS policies, and RBAC permissions validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Price List Master Definition, Versioning & Immutable Publishing Lifecycle (Priority: P1) 🎯 MVP

**Goal**: Commercial managers create master Price Lists (Retail, Wholesale, Promotional, Channel, Branch, Store), manage draft versions, clone previous versions, and atomically publish versions with effective-from timestamps, enforcing database-level immutability post-publication.

**Independent Test**: Create a master Price List ("Wholesale 2026"), create Version 1 as a Draft, add sample items, publish it with an effective date, verify status transitions to `PUBLISHED`, clone to Version 2 Draft, and verify that attempting to update or delete items on Version 1 raises a database error while Version 2 remains editable.

### Tests for User Story 1
- [X] T012 [P] [US1] Create Vitest tests for Price List CRUD, version drafting, cloning, atomic publication, and published version immutability enforcement in `src/test/pricing/price-list-lifecycle.spec.ts`

### Implementation for User Story 1
- [X] T013 [P] [US1] Implement Zod validation schemas for Price List creation, updates, and version lifecycle transitions in `src/modules/pricing/schemas/price-list.schema.ts`
- [X] T014 [US1] Implement Price List Master Service (create, update, activate, archive) in `src/modules/pricing/services/price-list.service.ts`
- [X] T015 [US1] Implement Price List Version Service (create draft, clone version with items/tiers, validate draft, publish atomic lock, retire) in `src/modules/pricing/services/price-list-version.service.ts`
- [X] T016 [US1] Implement server functions for price lists and version lifecycle in `src/modules/pricing/api/price-lists.api.ts` and `src/modules/pricing/api/price-versions.api.ts`
- [X] T017 [P] [US1] Implement Price List Dashboard component with search, type filter, status badges, and version count in `src/modules/pricing/components/PriceListDashboard.tsx`
- [X] T018 [P] [US1] Implement Version Manager Drawer component with create draft, clone, validate, and publish modal in `src/modules/pricing/components/VersionManagerDrawer.tsx`
- [X] T019 [US1] Implement Price List Dashboard and Version management routes in `src/routes/products/price-lists/index.tsx` and `src/routes/products/price-lists/$priceListId/index.tsx`

**Checkpoint**: User Story 1 functional and independently testable (MVP). Master price lists can be created, versioned, cloned, and published immutably.

---

## Phase 4: User Story 2 - Product & Variant Price Management with UOM Compatibility & Quantity Tiers (Priority: P1)

**Goal**: Define base selling prices for Products, override prices for specific Variants, validate UOM compatibility with catalog conversion rules, and configure non-overlapping quantity break tiers with exclusive upper bounds.

**Independent Test**: On a Draft version, add a Product price of $50 (UOM: Piece), add a Variant override of $60 (Size XL), add 3 volume tiers (1–9 @ $50, 10–49 @ $45, 50+ @ $40), and verify that: duplicate Product/Variant/UOM pairs are rejected, invalid UOMs are rejected, overlapping quantity tiers fail validation, and negative prices are prohibited.

### Tests for User Story 2
- [X] T020 [P] [US2] Create Vitest tests for Product/Variant price creation, UOM validation, unique constraint checks, non-overlapping quantity tiers, and negative price rejections in `src/test/pricing/price-items-tiers.spec.ts`

### Implementation for User Story 2
- [X] T021 [P] [US2] Implement Zod validation schemas for price items and quantity tier ranges in `src/modules/pricing/schemas/price-item.schema.ts`
- [X] T022 [US2] Implement Price List Item Service (add product price, add variant override, update draft item, delete draft item) with UOM validation against catalog in `src/modules/pricing/services/price-list-item.service.ts`
- [X] T023 [US2] Implement Quantity Tier Service with non-overlapping range validator and exclusive upper-bound checks in `src/modules/pricing/services/price-quantity-tier.service.ts`
- [X] T024 [US2] Implement server functions for price items and quantity tiers in `src/modules/pricing/api/price-items.api.ts`
- [X] T025 [P] [US2] Implement Price Items Table component with SKU/barcode search, variant badge, UOM selector, and inline tier preview in `src/modules/pricing/components/PriceItemsTable.tsx`
- [X] T026 [P] [US2] Implement Quantity Tiers Editor Modal with dynamic tier addition, continuous range validation, and unit price inputs in `src/modules/pricing/components/QuantityTiersModal.tsx`
- [X] T027 [US2] Implement Price Items and Tiers route tab in `src/routes/products/price-lists/$priceListId/items.tsx`

**Checkpoint**: User Story 2 functional. Draft versions support rich Product and Variant pricing, UOM checks, and volume quantity tiers.

---

## Phase 5: User Story 3 - Multi-Level Scope Assignments & Hierarchical Specificity Resolution (Priority: P1)

**Goal**: Allow commercial operators to assign Price Lists to any of the 7 supported scopes (`CUSTOMER`, `CUSTOMER_GROUP`, `POS_TERMINAL`, `STORE`, `BRANCH`, `SALES_CHANNEL`, `COMPANY`) with integer priorities and validity dates, enforcing specificity hierarchy and deterministic conflict detection on ties.

**Independent Test**: Configure assignments for Company (100), Branch (300), Customer Group (600), and Customer (700); verify that resolution prioritizes Customer over Group, Group over Branch, and Branch over Company; configure two Customer Groups with equal priority and verify resolution aborts with structured `CONFLICT` status.

### Tests for User Story 3
- [X] T028 [P] [US3] Create Vitest tests for scope assignment validation, specificity rank calculation, validity date filtering, priority sorting, and tied conflict detection in `src/test/pricing/assignments-specificity.spec.ts`

### Implementation for User Story 3
- [X] T029 [P] [US3] Implement Zod validation schemas for scope assignments, target entity validation, and conflict checking in `src/modules/pricing/schemas/assignment.schema.ts`
- [X] T030 [US3] Implement Scope Assignment Service (create assignment, update priority/dates, deactivate, validate foreign target entities) in `src/modules/pricing/services/price-list-assignment.service.ts`
- [X] T031 [US3] Implement Scope Specificity Resolver applying ranks (`CUSTOMER` 700 $\to$ `COMPANY` 100), priority tie-breaker, and `CONFLICT` interception in `src/modules/pricing/services/scope-specificity-resolver.service.ts`
- [X] T032 [US3] Implement server functions for assignments and pre-activation conflict checks in `src/modules/pricing/api/assignments.api.ts`
- [X] T033 [P] [US3] Implement Assignments Manager component displaying active assignments grouped by scope with specificity badges and priority spinners in `src/modules/pricing/components/AssignmentsManager.tsx`
- [X] T034 [P] [US3] Implement Assignment Conflict Warning Dialog component in `src/modules/pricing/components/AssignmentConflictDialog.tsx`
- [X] T035 [US3] Implement Scope Assignments route in `src/routes/products/price-lists/assignments.tsx`

**Checkpoint**: User Story 3 functional. Multi-level assignments correctly map to commercial scopes with transparent hierarchy and conflict prevention.

---

## Phase 6: User Story 4 - Centralized Real-Time Pricing Engine with Deterministic Fallbacks & Snapshot Generation (Priority: P1)

**Goal**: Implement the centralized backend service (`PricingResolutionService`) that resolves single-line and bulk sales prices, selects the effective published version, resolves exact variant prices or base product fallbacks, normalizes quantity to pricing UOM, and returns immutable pricing snapshots.

**Independent Test**: Request pricing for Variant V1 (Qty: 24, Store: S1, Customer: C1); verify it selects Customer C1's list if assigned; verify exact variant price is applied; verify that when variant price is missing and `variant_fallback_to_product = TRUE`, the base product price is resolved with `priceSource: PRODUCT_FALLBACK`; verify that normalized volume tiers evaluate correctly; and verify snapshot payload is returned.

### Tests for User Story 4
- [X] T036 [P] [US4] Create Vitest tests for single-line resolution, effective version selection, variant fallback logic, quantity tier evaluation with UOM normalization, missing price policies (`BLOCK_SALE`, `FALLBACK_TO_DEFAULT`), and snapshot structure in `src/test/pricing/pricing-resolution-engine.spec.ts`
- [X] T037 [P] [US4] Create Vitest benchmark test verifying single-line resolution completes in $< 50\text{ms}$ and 50-line cart resolution completes in $< 200\text{ms}$ in `src/test/pricing/pricing-engine-benchmark.spec.ts`

### Implementation for User Story 4
- [X] T038 [P] [US4] Implement Zod schemas for single-line resolution, bulk resolution, and structured pricing snapshot responses in `src/modules/pricing/schemas/pricing-engine.schema.ts`
- [X] T039 [US4] Implement Version Selector finding the latest published version where `effective_from <= transactionTimestamp` in `src/modules/pricing/services/version-selector.service.ts`
- [X] T040 [US4] Implement Item Price Resolver evaluating exact Variant matches, base Product fallbacks, and missing price policies in `src/modules/pricing/services/item-price-resolver.service.ts`
- [X] T041 [US4] Implement Quantity Tier Evaluator normalizing quantities via `unit-conversions.service.ts` and matching tier ranges in `src/modules/pricing/services/quantity-tier-evaluator.service.ts`
- [X] T042 [US4] Implement Centralized Pricing Resolution Service (`PricingResolutionService`) orchestrating scope selection, version lookup, item pricing, tier checks, and snapshot generation in `src/modules/pricing/services/pricing-resolution.service.ts`
- [X] T043 [US4] Implement Pricing Snapshot Service formatting and validating immutable snapshot records in `src/modules/pricing/services/pricing-snapshot.service.ts`
- [X] T044 [US4] Implement server functions for real-time pricing resolution (`resolveItemPriceServerFn`, `resolveCartBulkServerFn`) in `src/modules/pricing/api/pricing-resolution.api.ts`

**Checkpoint**: User Story 4 functional. Centralized engine resolves authoritative prices and generates snapshots across all commercial channels.

---

## Phase 7: User Story 5 - POS Integration with Customer-Change Price Recalculation & Cashier Confirmation (Priority: P1)

**Goal**: Integrate the Pricing Engine into POS scanning and checkout; dynamically re-evaluate unit prices when quantities cross volume tiers; and intercept customer changes with an itemized price comparison dialog requiring cashier confirmation.

**Independent Test**: In POS cart, scan Item A (Retail: $100); switch to VIP Customer C1 (VIP Price: $85); verify a confirmation modal displays old price $100 vs new price $85 and -$15 variance; click "Confirm" and verify cart lines and snapshots update; test "Cancel" and verify old prices remain; proceed to checkout and verify sales invoice lines persist the exact pricing snapshots.

### Tests for User Story 5
- [X] T045 [P] [US5] Create Vitest tests for POS cart price resolution on item scan, quantity tier updates, customer-change diff generation, cashier confirmation/reversion, and checkout snapshot persistence in `src/test/pricing/pos-pricing-integration.spec.ts`

### Implementation for User Story 5
- [X] T046 [P] [US5] Implement POS Pricing Service generating cart recalculation diffs and variance summaries in `src/modules/pos/services/pos-pricing.service.ts`
- [X] T047 [US5] Implement server function `recalculatePosCartServerFn` in `src/modules/pos/api/pos-checkout.api.ts`
- [X] T048 [US5] Enhance `src/modules/pos/stores/pos-cart.store.ts` to delegate line pricing to `PricingResolutionService`, maintain pricing snapshot attributes, and handle customer-change comparison state
- [X] T049 [P] [US5] Implement Customer Change Confirmation Modal component displaying itemized line variances, old vs new totals, and confirm/cancel actions in `src/modules/pos/components/CustomerChangeConfirmationModal.tsx`
- [X] T050 [P] [US5] Enhance `POSCart.tsx` with volume tier badge indicator, applied price source tooltip, and manual override trigger in `src/modules/pos/components/POSCart.tsx`
- [X] T051 [P] [US5] Implement Cashier Manual Price Override Dialog component with mandatory reason and supervisor authorization pin in `src/modules/pos/components/PosPriceOverrideDialog.tsx`
- [X] T052 [US5] Enhance `pos-sales.service.ts` checkout workflow to validate server-side pricing snapshots, verify no client tampering, and persist snapshot columns on `sales_invoice_lines` in `src/modules/pos/services/pos-sales.service.ts`
- [X] T053 [P] [US5] Implement Offline POS Pricing Sync Service caching active published snapshots in browser IndexedDB/LocalStorage with TTL check in `src/modules/pos/services/pos-offline-pricing.service.ts`
- [X] T054 [US5] Verify end-to-end POS workflow in `src/routes/pos/index.tsx`

**Checkpoint**: User Story 5 functional. POS cart features real-time authoritative pricing, customer-switch confirmation dialogs, and immutable checkout snapshots.

---

## Phase 8: User Story 6 - Sales Orders, Invoicing & Historical Return Valuation Protection (Priority: P2)

**Goal**: Capture and lock pricing snapshots on commercial Sales Orders and Invoices, ensure invoices inherit order pricing by default, and enforce that Sales Returns calculate customer credits and inventory restock valuation strictly using original transaction price snapshots.

**Independent Test**: Create Sales Order SO-1 on Price List Version 1 ($100); publish Version 2 ($130); generate Sales Invoice from SO-1 and verify billing remains $100; process a sales return for the invoice and verify the refund credit is calculated at $100, preventing use of current retail prices.

### Tests for User Story 6
- [X] T055 [P] [US6] Create Vitest tests for Sales Order snapshot capture, invoice price inheritance, and return refund valuation locked to original transaction snapshots in `src/test/pricing/sales-orders-returns-pricing.spec.ts`

### Implementation for User Story 6
- [X] T056 [US6] Enhance `sales-order.service.ts` to resolve line prices via `PricingResolutionService` and persist snapshot columns and JSONB payloads in `src/modules/sales/services/sales-order.service.ts`
- [X] T057 [US6] Enhance `sales-invoice.service.ts` to inherit confirmed sales order line pricing snapshots without unprompted repricing in `src/modules/sales/services/sales-invoice.service.ts`
- [X] T058 [US6] Implement explicit authorized order/invoice repricing action with mandatory change reason and audit log in `src/modules/sales/services/sales-repricing.service.ts`
- [X] T059 [US6] Enhance `sales-return.service.ts` to validate returned quantities against remaining invoice quantities and enforce refund credit calculation via original line unit price snapshots in `src/modules/returns/services/sales-return.service.ts`
- [X] T060 [P] [US6] Update Sales Order creation wizard to display applied Price List, version, and tier badge in `src/modules/sales/components/SalesOrderWizard.tsx`
- [X] T061 [P] [US6] Update Sales Return inspection screen to display original purchase unit price vs current list price in `src/modules/returns/components/SalesReturnInspectionDrawer.tsx`
- [X] T062 [US6] Verify sales orders, invoices, and returns routes in `src/routes/sales/orders/index.tsx`, `src/routes/sales/invoices/index.tsx`, and `src/routes/returns/index.tsx`

**Checkpoint**: User Story 6 functional. Sales orders and invoices freeze pricing snapshots, and returns calculate refunds strictly from historical sales prices.

---

## Phase 9: User Story 7 - Pricing Simulation, Diagnostics & What-If Preview Tool (Priority: P2)

**Goal**: Provide an interactive "What-If" pricing simulation workspace where pricing analysts test any combination of Product, Variant, Quantity, UOM, Customer, Branch, Store, Channel, Terminal, and Date/Time, viewing full diagnostic selection traces.

**Independent Test**: Navigate to Pricing Preview screen; enter test parameters; verify the screen displays the selected Price List, specificity rank (e.g., 600), priority, effective version, tier breakdown, tax rate, and diagnostic logs; simulate a tied assignment context and verify the screen displays a Conflict Warning.

### Tests for User Story 7
- [X] T063 [P] [US7] Create Vitest tests for the pricing preview simulator endpoint and diagnostic explanation generator in `src/test/pricing/pricing-preview-simulator.spec.ts`

### Implementation for User Story 7
- [X] T064 [P] [US7] Implement Pricing Preview Service returning detailed evaluation traces (candidate assignments evaluated, rejected candidates, tier breakdown) in `src/modules/pricing/services/pricing-preview.service.ts`
- [X] T065 [US7] Implement server function `previewPricingServerFn` in `src/modules/pricing/api/pricing-resolution.api.ts`
- [X] T066 [P] [US7] Implement Pricing Simulator Form component with context selectors (product, variant, customer, branch, store, channel, date/time) in `src/modules/pricing/components/PricingSimulatorForm.tsx`
- [X] T067 [P] [US7] Implement Pricing Diagnostic Result Card component showing specificity path, source badge, tier calculations, and tie conflict warnings in `src/modules/pricing/components/PricingDiagnosticCard.tsx`
- [X] T068 [P] [US7] Implement Side-by-Side Version Diff Card comparing prices between two versions in `src/modules/pricing/components/PriceVersionDiffCard.tsx`
- [X] T069 [US7] Implement Pricing Preview Simulator route in `src/routes/products/price-lists/preview.tsx`

**Checkpoint**: User Story 7 functional. Pricing analysts can simulate and diagnose pricing resolution across any historical or future scenario.

---

## Phase 10: User Story 8 - Controlled Bulk Import, Validation & Export for Price Lists (Priority: P2)

**Goal**: Export Price List items to standardized CSV/XLSX spreadsheets and import bulk updates into Draft versions with 100% pre-flight dry-run validation, row-level error reporting, and atomic rollback on failure.

**Independent Test**: Export a Draft version to CSV; modify prices; introduce an invalid SKU and a negative price; run dry-run import; verify error report flags the 2 invalid rows; verify database is unchanged; fix errors and re-import; verify 100% of rows commit atomically.

### Tests for User Story 8
- [X] T070 [P] [US8] Create Vitest tests for CSV/XLSX price export, dry-run validation with row-level error reporting, atomic commit on valid files, and blocking imports into published versions in `src/test/pricing/price-import-export.spec.ts`

### Implementation for User Story 8
- [X] T071 [P] [US8] Implement Bulk Import/Export Service parsing CSV/XLSX, validating catalog SKUs/UOMs, and executing atomic batch updates in `src/modules/pricing/services/price-import-export.service.ts`
- [X] T072 [US8] Implement server functions `exportPriceListServerFn` and `importPriceListDryRunServerFn` in `src/modules/pricing/api/price-items.api.ts`
- [X] T073 [P] [US8] Implement Bulk Import Wizard Modal with file dropzone, dry-run validation summary, row error table, and commit button in `src/modules/pricing/components/BulkImportDialog.tsx`
- [X] T074 [P] [US8] Implement Export Template Generator with pre-populated active catalog items in `src/modules/pricing/utils/price-export-generator.ts`
- [X] T075 [US8] Connect bulk import and export actions to `PriceItemsTable.tsx`
- [X] T076 [US8] Verify import/export workflows in `src/routes/products/price-lists/$priceListId/items.tsx`

**Checkpoint**: User Story 8 functional. Pricing specialists can safely export and bulk-import thousands of prices into draft versions with guaranteed atomicity.

---

## Phase 11: User Story 9 - Separation of Duties, Price Change Approvals & Multi-Level Override Governance (Priority: P3)

**Goal**: Enforce separation of duties between draft price creators, draft approvers, and version publishers; configure optional price change approval thresholds; and govern manual cashier overrides with audit logging.

**Independent Test**: Have User A draft prices and submit for approval; verify User A cannot self-approve; have User B (Approver) review price diffs and approve; have User C (Publisher) publish; attempt an unauthorized cashier price override > 10% and verify supervisor PIN is required and logged.

### Tests for User Story 9
- [X] T077 [P] [US9] Create Vitest tests for separation of duties, self-approval blocking, approval workflow state machine (`PENDING_APPROVAL` -> `APPROVED`/`REJECTED`), and override audit logging in `src/test/pricing/price-approvals-overrides.spec.ts`

### Implementation for User Story 9
- [X] T078 [US9] Implement Price Approval Workflow Service evaluating approval policies and blocking self-approval in `src/modules/pricing/services/price-approval.service.ts`
- [X] T079 [US9] Implement Supervisor Price Override Authorizer checking discount thresholds and validating supervisor credentials in `src/modules/pricing/services/price-override-authorizer.service.ts`
- [X] T080 [US9] Implement server functions for approval submissions, approvals, rejections, and override authorizations in `src/modules/pricing/api/price-versions.api.ts`
- [X] T081 [P] [US9] Implement Version Approval Review Drawer showing percentage variance diffs, item count, and approve/reject actions in `src/modules/pricing/components/VersionApprovalReviewDrawer.tsx`
- [X] T082 [P] [US9] Implement Pricing Audit Log Table component displaying historical changes, actors, and reasons in `src/modules/pricing/components/PricingAuditLogTable.tsx`
- [X] T083 [US9] Integrate audit history tab in `src/routes/products/price-lists/$priceListId/index.tsx`

**Checkpoint**: User Story 9 functional. Separation of duties, approval queues, and supervisor override governance are fully operational.

---

## Phase 12: User Story 10 - Purchasing & Stock Transfer Boundary Isolation with Cost-Based Selling Price Recommendations (Priority: P3)

**Goal**: Enforce strict isolation between selling prices, supplier purchase costs, and stock transfer valuations, providing an isolated advisory tool that calculates suggested selling prices based on purchase costs and target margins into Draft versions only.

**Independent Test**: Verify Purchase Orders continue using purchase costing without reading selling price lists; verify Stock Transfers use inventory valuation costs without applying selling prices; run the Cost-Based Price Advisor on a $50 purchase cost product with a 30% margin; verify it computes $71.43 into an editable Draft version without altering published prices.

### Tests for User Story 10
- [X] T084 [P] [US10] Create Vitest tests verifying purchasing workflows ignore selling price lists, stock transfers preserve inventory cost valuation, and cost-based price advisor writes strictly to Draft versions in `src/test/pricing/purchasing-transfers-boundaries.spec.ts`

### Implementation for User Story 10
- [X] T085 [US10] Implement Cost-Based Price Advisor Service calculating suggested selling prices from latest purchase cost or WAC with margin/markup formulas in `src/modules/pricing/services/cost-price-advisor.service.ts`
- [X] T086 [US10] Implement server function `generateCostBasedPriceSuggestionsServerFn` in `src/modules/pricing/api/price-items.api.ts`
- [X] T087 [P] [US10] Implement Cost-Based Price Suggestion Modal component with margin vs markup toggle, target percentage input, and draft version selector in `src/modules/pricing/components/CostPriceAdvisorModal.tsx`
- [X] T088 [US10] Verify Purchasing module (`src/modules/purchasing/`) remains completely decoupled from selling price resolution
- [X] T089 [US10] Verify Transfers module (`src/modules/transfers/`) dispatches and receipts use inventory unit costs, labeling any retail figure as an informational estimate only
- [X] T090 [US10] Connect Cost-Based Price Suggestion action to `PriceItemsTable.tsx`

**Checkpoint**: User Story 10 functional. Purchasing and transfer boundaries remain strictly isolated, with advisory margin recommendations generating draft prices only.

---

## Phase 13: Polish & Cross-Cutting Concerns

**Purpose**: System-wide pricing settings UI, seed data, performance optimization, and end-to-end regression validation.

- [X] T091 [P] Implement Pricing Settings Service and API in `src/modules/pricing/services/pricing-settings.service.ts` and `src/modules/pricing/api/pricing-settings.api.ts`
- [X] T092 [P] Implement Pricing Settings Screen component (fallback toggles, missing price policy, override rules, zero-price allowance) in `src/routes/products/price-lists/settings.tsx`
- [X] T093 Create seed script populating default Retail Price List, Wholesale Price List, sample assignments, and default pricing settings in `prisma/seeds/seed-pricing.ts`
- [X] T094 [P] Implement composite index tuning and query optimization for `PricingResolutionService` in `src/modules/pricing/services/pricing-resolution.service.ts`
- [X] T095 Run full Vitest test suite across all pricing tests and verify 100% pass rate: `pnpm vitest run src/test/pricing/`
- [X] T096 Run TypeScript compiler check across the entire project: `pnpm tsc --noEmit`
- [X] T097 Verify full regression of POS checkout, Sales Orders, Invoices, and Returns in browser

---

## Dependencies & Completion Order

```mermaid
graph TD
    Phase1[Phase 1: Setup] --> Phase2[Phase 2: Foundational Schema & RBAC]
    Phase2 --> US1[Phase 3: US1 - Master Lists & Versions (MVP)]
    US1 --> US2[Phase 4: US2 - Price Items & Quantity Tiers]
    US2 --> US3[Phase 5: US3 - Scope Assignments & Specificity]
    US3 --> US4[Phase 6: US4 - Centralized Pricing Engine]
    US4 --> US5[Phase 7: US5 - POS Integration & Customer Diff]
    US4 --> US6[Phase 8: US6 - Sales Orders, Invoicing & Returns]
    US4 --> US7[Phase 9: US7 - Pricing Simulator & Preview]
    US2 --> US8[Phase 10: US8 - Bulk Import & Export]
    US1 --> US9[Phase 11: US9 - Separation of Duties & Approvals]
    US2 --> US10[Phase 12: US10 - Purchasing/Transfer Isolation & Margin Advisor]
    US5 & US6 & US7 & US8 & US9 & US10 --> Polish[Phase 13: Polish, Settings UI & Full Suite]
```

---

## Parallel Execution Opportunities

- **Phase 1 (Setup)**: T002 (Types), T003 (Math helpers), and T004 (Audit service) can be executed in parallel.
- **Phase 2 (Foundational)**: T009 (Modules registry), T010 (Screens registry), and T011 (Permissions catalog) can run in parallel while T005–T008 (Database migrations) are prepared.
- **Phase 3 (US1)**: T012 (Tests), T013 (Schemas), T017 (Dashboard UI), and T018 (Version Drawer UI) can proceed in parallel.
- **Phase 4 (US2)**: T020 (Tests), T021 (Schemas), T025 (Items table UI), and T026 (Tiers modal UI) can proceed in parallel.
- **Phase 5 (US3)**: T028 (Tests), T029 (Schemas), T033 (Assignments UI), and T034 (Conflict Dialog) can proceed in parallel.
- **Phase 6 (US4)**: T036 (Unit tests), T037 (Benchmark test), and T038 (Schemas) can be authored in parallel.
- **Phases 7, 8, 9, 10**: Once US4 (Centralized Engine) is completed, User Story 5 (POS), User Story 6 (Sales), User Story 7 (Simulator), and User Story 8 (Import/Export) can be implemented in parallel across different feature slices.

---

## Implementation Strategy & Incremental Delivery

1. **Sprint 1 (MVP)**: Phase 1 (Setup) + Phase 2 (Foundational DB & RBAC) + Phase 3 (US1 Master Lists & Versions). Delivers master price lists, cloning, and immutable version publishing.
2. **Sprint 2 (Pricing Core)**: Phase 4 (US2 Items & Tiers) + Phase 5 (US3 Assignments & Specificity) + Phase 6 (US4 Centralized Engine). Delivers full hierarchical pricing resolution, variant fallback, and quantity tiers.
3. **Sprint 3 (Channel Integration)**: Phase 7 (US5 POS Integration & Customer Diff) + Phase 8 (US6 Sales Orders & Returns). Connects POS checkout and sales orders to the centralized engine with customer-change protection.
4. **Sprint 4 (Tools & Governance)**: Phase 9 (US7 Simulator) + Phase 10 (US8 Bulk Import/Export) + Phase 11 (US9 Separation of Duties) + Phase 12 (US10 Cost-Based Recommendations) + Phase 13 (Polish). Delivers preview simulation, spreadsheets import/export, approval governance, settings UI, and performance validation.

