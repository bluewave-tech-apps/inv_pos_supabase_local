# Tasks: Refund Management Module

**Input**: Design documents from `/specs/017-refund-management/`  
**Prerequisites**: [plan.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/plan.md), [spec.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/spec.md), [research.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/research.md), [data-model.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/data-model.md), [contracts/](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/contracts)  
**Tests**: Explicitly required per specification and prompt Section 18 (Unit, Integration, RBAC/RLS Security, Concurrency, and E2E Scenarios A–E).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]`–`[US8]`) for story phases only
- Exact file paths included in every task

---

## Phase 1: Setup (Module Structure, Contracts & Locales)

**Purpose**: Initialize the `src/modules/refunds` module skeleton, shared types, validation schemas, and bilingual localization files.

- [X] T001 Create module directory structure (`adapters/`, `api/`, `components/`, `schemas/`, `services/`, `stores/`, `types/`) under `src/modules/refunds/`
- [X] T002 [P] Create strict TypeScript domain types and DTOs for refund requests, items, approvals, inspections, dispositions, payments, attempts, policies, and reports in `src/modules/refunds/types/refund.types.ts`
- [X] T003 [P] Create shared Zod validation schemas aligned with `specs/017-refund-management/contracts/*.ts` and DB decimal/check constraints in `src/modules/refunds/schemas/refund.schema.ts`
- [X] T004 [P] Create English localization bundle for refund workflows, statuses, reports, config, and receipts in `src/locales/en/refunds.json`
- [X] T005 [P] Create Arabic (RTL) localization bundle for refund workflows, statuses, reports, config, and receipts in `src/locales/ar/refunds.json`
- [X] T006 Register `refunds` i18n namespace in `src/lib/i18n/config.ts` and add Refunds navigation entry in `src/components/layout/AppSidebar.tsx`

---

## Phase 2: Foundational (Database Schema, Migrations, RLS, RBAC & Core Domain Services)

**Purpose**: Blocking database schema, migrations, SQL comments, RLS policies, immutability triggers, RBAC registration, and shared core services required before any user story can execute.

**⚠️ CRITICAL**: No user story implementation may begin until this phase is complete and `pnpm prisma:generate` succeeds.

- [X] T007 Add Refund enums (`RefundType`, `RefundSource`, `RefundStatus`, `RefundPaymentStatus`, `RefundInventoryStatus`, `RefundApprovalDecision`, `RefundInspectionStatus`, `RefundDispositionType`, `RefundAttachmentType`) and core models (`RefundReason`, `RefundPolicy`, `RefundPolicyRule`, `RefundRequest`, `RefundItem`, `RefundApproval`, `RefundAttachment`, `RefundStatusHistory`) plus existing model bridge relations to `prisma/schema.prisma`
- [X] T008 Add inspection, disposition, payment, and notification models (`RefundInspection`, `RefundItemDisposition`, `RefundPayment`, `RefundPaymentAttempt`, `AppNotification`) to `prisma/schema.prisma`
- [X] T009 Create SQL migration `prisma/migrations/20261115000001_refund_core_tables/migration.sql` with normalized tables, `NUMERIC(18,4)`/`NUMERIC(18,6)` columns, `CHECK` constraints, `ON DELETE RESTRICT` FKs, unique keys, and indexes per `data-model.md`
- [X] T010 Create SQL migration `prisma/migrations/20261115000002_refund_inspection_payment/migration.sql` for `refund_inspections`, `refund_item_dispositions` (with `UNIQUE` `inventory_movement_id`), `refund_payments` (with `UNIQUE` `idempotency_key`), `refund_payment_attempts`, and `app_notifications`
- [X] T011 Create SQL migration `prisma/migrations/20261115000003_refund_rls_comments_rbac/migration.sql` with `COMMENT ON TABLE` and `COMMENT ON COLUMN` on every new table/column, PostgreSQL immutability triggers blocking deletion/mutation of completed refunds/attempts/history, and Supabase RLS policies using `current_company_id()`, `has_permission()`, `has_branch_scope()`, and `has_warehouse_scope()`
- [X] T012 Run Prisma client generation and verify migration schema integrity via `pnpm prisma:generate` and `prisma/schema.prisma`
- [X] T013 [P] Register `refunds` module and screens in `src/modules/rbac/registry/modules.registry.ts` and `src/modules/rbac/registry/screens.registry.ts`
- [X] T014 [P] Register all 40+ `refunds.*` permissions in `src/modules/rbac/registry/permissions.catalog.ts` and assign role matrix grants (`cashier`, `senior_cashier`, `branch_manager`, `refund_officer`, `inventory_officer`, `warehouse_manager`, `accountant`, `super_admin`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T015 [P] Add typed `refund.*` domain event payloads (`refund.requested` through `refund.completed`) in `src/lib/events/domain-events.ts`
- [X] T016 Implement controlled 3-track state machine (`RefundStatus`, `RefundPaymentStatus`, `RefundInventoryStatus`) and immutable `refund_status_history` writer in `src/modules/refunds/services/refund-status.service.ts`
- [X] T017 Implement `RefundAuthorizationService` enforcing `refunds.*` permissions, `GRANT`/`DENY` overrides, branch/warehouse/terminal scope, monetary limits, and self-approval checks in `src/modules/refunds/services/refund-authorization.service.ts`
- [X] T018 Implement `RefundPolicyService` resolving company/branch/channel/category/type rules (return window, approval threshold, self-approval, no-receipt/no-return rules, allowed methods) in `src/modules/refunds/services/refund-policy.service.ts`
- [X] T019 Implement `RefundCalculationService` using `decimal.js`, `currency-math.ts` (`calculateHistoricalReturnLineRefund`), allocated order discounts, and `promotionReturnEvaluatorService` clawbacks in `src/modules/refunds/services/refund-calculation.service.ts`

**Checkpoint**: Database schema, RLS, RBAC catalog, state machine, authorization, policy engine, and calculation engine are ready.

---

## Phase 3: User Story 1 - Search Eligible Sales & Create Accurate Refund Requests (Priority: P1) 🎯 MVP

**Goal**: Enable authorized employees (Management & POS) to look up eligible original invoices/orders, view previously refunded and remaining refundable quantities, calculate historical snapshot refund totals (including promotion allocations), and create/update/submit/cancel refund requests with concurrency protection.

**Independent Test**: Locate a completed multi-line invoice, create and submit a partial refund request, verify historical snapshot calculation (ignoring changed catalog prices), verify cumulative refundable quantity decreases, and confirm concurrent requests for the same remaining quantity cannot over-refund.

### Tests for User Story 1

- [X] T020 [P] [US1] Write unit tests for historical price/discount/tax snapshots, pro-rata order discounts, BOGO/gift promotion clawbacks, return-period validation, and refundable quantity calculation in `src/test/refunds/refund-calculation.test.ts`
- [X] T021 [P] [US1] Write unit tests for 3-track state transitions (`RefundStatus`, `RefundPaymentStatus`, `RefundInventoryStatus`) and policy rule evaluation in `src/test/refunds/refund-policy-status.test.ts`
- [X] T022 [P] [US1] Write concurrency integration test simulating two simultaneous refund requests targeting the same remaining `SalesInvoiceLine` quantity in `src/test/refunds/refund-concurrency.test.ts`

### Implementation for User Story 1

- [X] T023 [US1] Implement `RefundService` (`getEligibleInvoice`, `createRefundRequest`, `updateDraftRefund`, `submitRefundRequest`, `cancelRefundRequest`, `listRefunds`, `getRefundById`, `getRefundHistory`) with `SELECT ... FOR UPDATE` on `sales_invoice_lines`, `returned_quantity` reservation/release, `EventOutbox` publishing, and `SecurityAuditLog` entries in `src/modules/refunds/services/refund.service.ts`
- [X] T024 [P] [US1] Create TanStack Start server functions (`listRefundsFn`, `getRefundFn`, `getEligibleInvoiceFn`, `createRefundFn`, `updateDraftRefundFn`, `submitRefundFn`, `cancelRefundFn`, `getRefundHistoryFn`) in `src/modules/refunds/api/refunds.server.ts`
- [X] T025 [P] [US1] Create REST API handlers for `GET/POST /api/refunds` and `GET /api/refunds/eligible-invoices/:invoiceId` in `src/routes/api/refunds/index.ts` and `src/routes/api/refunds/eligible-invoices.$invoiceId.ts`
- [X] T026 [P] [US1] Create REST API handlers for `GET/PATCH /api/refunds/:id`, `POST /api/refunds/:id/submit`, `POST /api/refunds/:id/cancel`, and `GET /api/refunds/:id/history` in `src/routes/api/refunds/$refundId.ts`, `src/routes/api/refunds/$refundId.submit.ts`, `src/routes/api/refunds/$refundId.cancel.ts`, and `src/routes/api/refunds/$refundId.history.ts`
- [X] T027 [P] [US1] Create TanStack Query hooks and Zustand draft store for refund creation/lookup in `src/modules/refunds/api/useRefunds.ts` and `src/modules/refunds/stores/refund-draft.store.ts`

**Checkpoint**: Core Refund Engine APIs and concurrency-safe request creation/submission/cancellation pass unit and concurrency tests independently.

---

## Phase 4: User Story 7 - RBAC Enforcement, Scope Isolation, Notifications & Auditability (Priority: P1)

**Goal**: Enforce backend authorization, branch/warehouse/terminal scope isolation, immediate `GRANT`/`DENY` overrides, immutable audit trails, and real-time operational notifications in the navbar across all refund lifecycle milestones.

**Independent Test**: Authenticate as employees across all 8 roles and different branches/warehouses; verify cross-branch access, unauthorized overrides, and `DENY`-overridden actions are blocked at API & RLS layers, while lifecycle events deliver notifications to `AppNavbar` and append immutable audit logs.

### Tests for User Story 7

- [X] T028 [P] [US7] Write RBAC & RLS security test suite covering all 8 roles (`Cashier`, `Senior Cashier`, `Branch Manager`, `Refund Officer`, `Inventory Officer`, `Warehouse Manager`, `Finance Officer`, `Super Admin`), branch/warehouse isolation, and `GRANT`/`DENY` overrides in `src/test/refunds/refund-security.test.ts`

### Implementation for User Story 7

- [X] T029 [P] [US7] Implement shared `NotificationService` writing localized `app_notifications` rows and marking read/unread state in `src/modules/notifications/services/notification.service.ts`
- [X] T030 [P] [US7] Create notification server functions and TanStack Query hooks in `src/modules/notifications/api/notifications.server.ts` and `src/modules/notifications/api/useNotifications.ts`
- [X] T031 [US7] Add shared notification bell dropdown feed (`NotificationBell`) integrated with `app_notifications` in `src/components/layout/AppNavbar.tsx`
- [X] T032 [US7] Implement `RefundOutboxWorkerService` (`FOR UPDATE SKIP LOCKED` with exponential backoff) dispatching `refund.*` domain events to `NotificationService` and `eventBus` in `src/modules/refunds/services/refund-outbox-worker.service.ts`
- [X] T033 [US7] Enforce `RefundAuthorizationService` scope filters (`branchId`, `warehouseId`, `createdBy`) across all queries/mutations in `src/modules/refunds/services/refund.service.ts` and `src/modules/refunds/api/refunds.server.ts`

**Checkpoint**: All refund operations enforce backend RBAC + RLS scoping, emit auditable history, and deliver navbar notifications.

---

## Phase 5: User Story 2 - Policy Validation, Multi-Level Approvals & Management UI (Priority: P1)

**Goal**: Implement multi-level approval workflow with strict self-approval prevention and build the Management Refund UI screens for listing, creating, inspecting details, and approving/rejecting refund requests.

**Independent Test**: Submit a refund exceeding the auto-approval threshold, verify it transitions to `PENDING_APPROVAL`, verify the creator cannot self-approve, and verify an authorized manager can approve/reject via the Management Approval screen with full approval history recorded.

### Tests for User Story 2

- [X] T034 [P] [US2] Write integration tests for policy gating, multi-level approvals, rejection handling (releasing `returned_quantity`), and self-approval prevention in `src/test/refunds/refund-approval.test.ts`

### Implementation for User Story 2

- [X] T035 [US2] Implement `RefundApprovalService` (`approveRefund`, `rejectRefund`, multi-level progression, self-approval enforcement, `refund_approvals` logging, and outbox notifications) in `src/modules/refunds/services/refund-approval.service.ts`
- [X] T036 [P] [US2] Create REST endpoints and server functions for `POST /api/refunds/:id/approve` and `POST /api/refunds/:id/reject` in `src/routes/api/refunds/$refundId.approve.ts`, `src/routes/api/refunds/$refundId.reject.ts`, and `src/modules/refunds/api/refunds.server.ts`
- [X] T037 [P] [US2] Build atomic Refund Status badges and Calculation Breakdown UI blocks in `src/modules/refunds/components/ui/RefundStatusBadges.tsx` and `src/modules/refunds/components/blocks/RefundCalculationSummary.tsx`
- [X] T038 [US2] Build Refund Requests List page using TanStack Table + shadcn/ui with permission-aware row actions and filters in `src/modules/refunds/components/pages/RefundRequestsListPage.tsx` and `src/routes/refunds/list.tsx`
- [X] T039 [US2] Build Create Refund Wizard page (invoice lookup, eligible lines, partial quantity, reason, attachments, policy preview) in `src/modules/refunds/components/pages/CreateRefundPage.tsx` and `src/routes/refunds/new.tsx`
- [X] T040 [US2] Build Refund Details page (invoice snapshot, items, 3-track statuses, approval history, audit timeline) and Approval Review page in `src/modules/refunds/components/pages/RefundDetailsPage.tsx`, `src/routes/refunds/$refundId.tsx`, `src/modules/refunds/components/pages/RefundApprovalPage.tsx`, and `src/routes/refunds/$refundId.approve.tsx`

**Checkpoint**: Authorized management staff can search invoices, create/submit refund requests, review policy evaluations, and execute multi-level approvals/rejections end-to-end.

---

## Phase 6: User Story 3 - Integrated POS Refund & Cash Register Session Workflow (Priority: P1)

**Goal**: Provide a fast, compact POS refund workflow inside POS terminals powered by the shared `RefundService`, enforcing `refunds.create_pos`, open cash register session rules, supervisor approval prompts, and localized refund receipt printing.

**Independent Test**: Open an active POS terminal and cash register session, search an invoice in POS, create and process a cash refund within cashier limits, verify `PosSessionCashMovement` records the cash outflow in session closing totals, and generate a localized thermal/A4 refund receipt.

### Tests for User Story 3

- [X] T041 [P] [US3] Write integration tests for POS refund creation, open/closed cash session enforcement, supervisor PIN override approval, and cash movement closing totals in `src/test/refunds/refund-pos-integration.test.ts`

### Implementation for User Story 3

- [X] T042 [US3] Refactor `PosReturnsService` in `src/modules/pos/services/pos-returns.service.ts` to delegate validation, calculation, creation, and approval to shared `RefundService` & `RefundApprovalService` while preserving `PosSession` / `PosRegisterSession` cash-out validation
- [X] T043 [US3] Update `/api/pos/returns` endpoints in `src/routes/api/pos/returns/index.ts` and `src/routes/api/pos/returns/$returnId.ts` to enforce `refunds.create_pos` (with `pos.return.create` compatibility alias) and return unified Refund DTOs
- [X] T044 [P] [US3] Build localized bilingual (EN/AR, RTL/LTR) Thermal/A4 Refund Receipt component in `src/modules/refunds/components/blocks/RefundReceiptTemplate.tsx`
- [X] T045 [US3] Refactor `PosReturnExchangeWorkbench` in `src/modules/pos/components/PosReturnExchangeWorkbench.tsx` into a compact shared-domain POS Refund workflow (fast invoice search, refundable qty display, policy/approval prompt, receipt print)

**Checkpoint**: POS terminals process refunds through the shared Refund Domain Service with cash session safety and localized receipts.

---

## Phase 7: User Story 4 - Physical Return Receiving, Inspection & Split Inventory Dispositions (Priority: P2)

**Goal**: Enable Inventory Officers and Warehouse Managers to receive physically returned items at flexible warehouses, inspect conditions (with serial/batch/expiry validation), and split quantities across multiple dispositions (`RESTOCK`, `QUARANTINE`, `DAMAGED`, `SCRAP`, `RETURN_TO_SUPPLIER`, `HOLD`) using the official Inventory Ledger without duplicate movements.

**Independent Test**: Receive 5 returned units at a returns warehouse, complete inspection, split into 3 `RESTOCK` + 1 `QUARANTINE` + 1 `DAMAGED`, verify 3 distinct `InventoryTransaction` records update `stock_balances` (`AVAILABLE`, `QUARANTINE`, `DAMAGED`), and verify duplicate disposition posting is blocked.

### Tests for User Story 4

- [X] T046 [P] [US4] Write integration tests for return receiving, serial/batch validation, multi-disposition splitting, `transactionPostingEngine.postSalesReturnStock` integration, `PurchaseReturn` linking, and duplicate movement prevention in `src/test/refunds/refund-inventory.test.ts`

### Implementation for User Story 4

- [X] T047 [US4] Implement `RefundInspectionService` (`receiveItems`, `inspectItems` with serial/batch/lot/expiry validation and attachment linking) in `src/modules/refunds/services/refund-inspection.service.ts`
- [X] T048 [US4] Implement `RefundInventoryService` (`recordDispositions`, atomic `WHERE inventory_movement_id IS NULL` duplicate guard, invocation of `transactionPostingEngine.postSalesReturnStock`, and `PurchaseReturn` link for `RETURN_TO_SUPPLIER`) in `src/modules/refunds/services/refund-inventory.service.ts`
- [X] T049 [P] [US4] Create REST endpoints and server functions for `POST /api/refunds/:id/receive`, `POST /api/refunds/:id/inspect`, and `POST /api/refunds/:id/dispositions` in `src/routes/api/refunds/$refundId.receive.ts`, `src/routes/api/refunds/$refundId.inspect.ts`, `src/routes/api/refunds/$refundId.dispositions.ts`, and `src/modules/refunds/api/refunds.server.ts`
- [X] T050 [US4] Build Return Receiving, Inspection & Multi-Disposition Split UI page (warehouse/location pickers, serial/batch inputs, condition selector, split quantity allocator) in `src/modules/refunds/components/pages/RefundInspectionPage.tsx` and `src/routes/refunds/$refundId.inspect.tsx`

**Checkpoint**: Physical return receiving, inspection, and split inventory dispositions update stock balances exclusively via the Inventory Ledger with zero duplicate postings.

---

## Phase 8: User Story 5 - Financial Refund Execution, Split Payments, Attempts & Retries (Priority: P2)

**Goal**: Implement payment provider adapters, non-blocking transactional outbox payment execution, immutable `refund_payment_attempts` logs, idempotent retries, POS cash-drawer / original-payment linking, `PaymentTransaction` + `RefundTransaction` posting, and payment reconciliation UI.

**Independent Test**: Start a card refund where attempt #1 fails (status `FAILED`, attempt #1 preserved), trigger an authorized retry where attempt #2 succeeds (`REFUNDED`), verify exactly one `PaymentTransaction` (`CUSTOMER_REFUND`) and `RefundTransaction` are created, and verify duplicate requests with the same `idempotencyKey` never double-pay.

### Tests for User Story 5

- [X] T051 [P] [US5] Write integration and concurrency tests for split refund payments, mocked gateway failure + retry, idempotency deduplication, cash session cash-out creation, and financial transaction creation in `src/test/refunds/refund-payment.test.ts`

### Implementation for User Story 5

- [X] T052 [P] [US5] Implement `RefundPaymentProviderAdapter` registry (Cash, Card, Mobile Wallet, Bank Transfer, Store Credit, Gift Card adapters) in `src/modules/refunds/adapters/refund-payment-provider.adapter.ts`
- [X] T053 [US5] Implement `RefundPaymentService` (`initiatePayment` committing pending + `EventOutbox` before gateway call, `executePaymentAttempt` creating `PaymentTransaction` + `RefundTransaction` + `PosSessionCashMovement`, `retryFailedPayment`, `reconcilePayment`) in `src/modules/refunds/services/refund-payment.service.ts`
- [X] T054 [US5] Extend `RefundOutboxWorkerService` in `src/modules/refunds/services/refund-outbox-worker.service.ts` to claim `refund.payment_requested` events via `FOR UPDATE SKIP LOCKED` and invoke `RefundPaymentService.executePaymentAttempt`
- [X] T055 [P] [US5] Create REST endpoints and server functions for `POST /api/refunds/:id/process-payment`, `POST /api/refunds/:id/retry-payment`, and `POST /api/refunds/:id/reconcile-payment` in `src/routes/api/refunds/$refundId.process-payment.ts`, `src/routes/api/refunds/$refundId.retry-payment.ts`, `src/routes/api/refunds/$refundId.reconcile-payment.ts`, and `src/modules/refunds/api/refunds.server.ts`
- [X] T056 [US5] Build Refund Payment & Reconciliation UI page (original payment summary, split method allocator, payment attempt history table, retry & reconcile actions) in `src/modules/refunds/components/pages/RefundPaymentPage.tsx` and `src/routes/refunds/$refundId.payment.tsx`

**Checkpoint**: Financial refund execution operates safely without holding open DB locks, preserves all failed attempts, retries idempotently, and reconciles with Transactions/Payments.

---

## Phase 9: User Story 6 - Exchanges, Order Cancellations & Authorized Exceptions (Priority: P2)

**Goal**: Support `EXCHANGE` workflows (linked to a separate replacement `SalesInvoice` via `SalesExchange`), `ORDER_CANCELLATION` financial reversals, `REFUND_WITHOUT_RETURN` (skipping inventory movements under special approval), and `isWithoutInvoice` exception workflows.

**Independent Test**: Execute an `EXCHANGE` linking a refund to a new replacement sale and settling only the net difference; execute `REFUND_WITHOUT_RETURN` requiring special approval and completing payment with zero inventory return movements; verify `isWithoutInvoice` is blocked without exception permission.

### Tests for User Story 6

- [X] T057 [P] [US6] Write integration tests for `EXCHANGE` (separate replacement invoice + net settlement), `ORDER_CANCELLATION`, `REFUND_WITHOUT_RETURN` (no inventory movement), and `isWithoutInvoice` permission/policy gating in `src/test/refunds/refund-advanced-types.test.ts`

### Implementation for User Story 6

- [X] T058 [US6] Implement `executeExchangeRefund` (creating linked `SalesExchange` + separate replacement `SalesInvoice` and computing net difference) and `executeOrderCancellationRefund` in `src/modules/refunds/services/refund.service.ts`
- [X] T059 [US6] Implement `REFUND_WITHOUT_RETURN`, `isWithoutInvoice`, and compensating `performCompletedRefundReversal` policy/approval gates in `src/modules/refunds/services/refund.service.ts` and `src/modules/refunds/services/refund-policy.service.ts`
- [X] T060 [P] [US6] Create `POST /api/refunds/:id/exchange` and `POST /api/refunds/:id/reverse` endpoints in `src/routes/api/refunds/$refundId.exchange.ts` and `src/routes/api/refunds/$refundId.reverse.ts`
- [X] T061 [US6] Update `CreateRefundPage` and `PosReturnExchangeWorkbench` to support Exchange replacement item selection, Order Cancellation mode, Refund Without Return indicator, and Without-Invoice exception flow in `src/modules/refunds/components/pages/CreateRefundPage.tsx` and `src/modules/pos/components/PosReturnExchangeWorkbench.tsx`

**Checkpoint**: All 7 refund types (`FULL_REFUND`, `PARTIAL_REFUND`, `QUANTITY_REFUND`, `EXCHANGE`, `REFUND_WITHOUT_RETURN`, `DEFECTIVE_RETURN`, `ORDER_CANCELLATION`) and no-receipt exceptions work end-to-end.

---

## Phase 10: User Story 8 - Dashboard, 15 Scoped Reports, Configuration & Bilingual Experience (Priority: P3)

**Goal**: Deliver the Refund Dashboard, all 15 scoped operational and financial reports (reconciled to settled transactions), administrative Configuration screens (reasons & policy rules), and complete bilingual EN/AR (LTR/RTL) verification.

**Independent Test**: Update refund reasons and policy thresholds in Config UI, verify subsequent refunds enforce them, verify Dashboard KPIs and all 15 reports respect branch/warehouse scope and match `PaymentTransaction`/`RefundTransaction` totals, and verify RTL Arabic rendering across all pages and receipts.

### Tests for User Story 8

- [X] T062 [P] [US8] Write integration tests for Dashboard KPIs, all 15 scoped reports (verifying branch/warehouse isolation and financial reconciliation against `PaymentTransaction`), and configuration CRUD in `src/test/refunds/refund-reporting-config.test.ts`

### Implementation for User Story 8

- [X] T063 [US8] Implement `RefundReportingService` (Dashboard KPIs + all 15 required reports scoped by authorized branches/warehouses using SQL/Prisma aggregations against `PaymentTransaction`/`RefundTransaction`) in `src/modules/refunds/services/refund-reporting.service.ts`
- [X] T064 [P] [US8] Create REST endpoints and server functions for `GET /api/refunds/reports/summary` and `GET/POST/PATCH /api/refunds/config/reasons` & `/api/refunds/config/policies` in `src/routes/api/refunds/reports.summary.ts`, `src/routes/api/refunds/config.reasons.ts`, `src/routes/api/refunds/config.policies.ts`, and `src/modules/refunds/api/refunds.server.ts`
- [X] T065 [P] [US8] Build Refund Dashboard page (KPI cards, charts, branch/reason/method breakdowns, multi-filter bar) in `src/modules/refunds/components/pages/RefundDashboardPage.tsx` and `src/routes/refunds/index.tsx`
- [X] T066 [P] [US8] Build Refund Reports & Export page covering all 15 reports with CSV/print export gated by `refunds.view_reports` / `refunds.export` in `src/modules/refunds/components/pages/RefundReportsPage.tsx` and `src/routes/refunds/reports.tsx`
- [X] T067 [P] [US8] Build Refund Configuration page (manage reasons, policies, approval limits, return windows, channel/category/method rules) in `src/modules/refunds/components/pages/RefundConfigPage.tsx` and `src/routes/refunds/config.tsx`
- [X] T068 [US8] Audit and complete all Arabic (RTL) and English (LTR) translation keys, `Intl.NumberFormat` currency formatting, and logical CSS spacing across `src/modules/refunds/components/**` and `src/locales/*/refunds.json`

**Checkpoint**: Complete Management Dashboard, 15 scoped reports, self-service policy/reason administration, and full AR/EN RTL/LTR localization operational.

---

## Phase 11: Polish, E2E Scenarios & Cross-Cutting Verification

**Purpose**: End-to-end validation of all 5 acceptance scenarios (A–E), legacy route bridging, migration/rollback documentation, and final typecheck/test gates.

- [X] T069 Bridge legacy `/returns` routes (`src/routes/returns/*.tsx`) and `src/modules/sales/services/sales-return-reconciliation.service.ts` onto the unified `RefundService` so no split-brain return paths remain
- [X] T070 [P] Write End-to-End Scenarios A–E test suite (`Scenario A: POS Cash Refund`, `Scenario B: Management Partial Refund`, `Scenario C: Failed Card Refund & Retry`, `Scenario D: Concurrent Refund Requests`, `Scenario E: Refund Without Physical Return`) in `src/test/refunds/refund-e2e-scenarios.test.ts`
- [X] T071 [P] Seed default company refund reasons (`Customer Changed Mind`, `Wrong Product`, `Damaged Product`, `Defective Product`, `Incorrect Order`, `Delivery Issue`, `Other`) and default `RefundPolicy` / `RefundPolicyRule` in `prisma/seeds/refund-management.seed.ts`
- [X] T072 [P] Document Refund Module API contracts, database migrations & rollback procedures, and operational guide in `docs/refund-management.md`
- [X] T073 Run full verification (`pnpm prisma:generate`, `pnpm typecheck`, `pnpm test`) and resolve any remaining regressions or edge cases

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 (`T002`–`T003` types/schemas inform Prisma/services) — **BLOCKS** all User Story phases (`US1`–`US8`).
- **Phase 3 (`US1`, P1 MVP)**: Depends on Phase 2.
- **Phase 4 (`US7`, P1 Security/Notifications)**: Depends on Phase 2 + `US1` service (`T023`); ensures every subsequent UI and workflow enforces full RBAC/RLS.
- **Phase 5 (`US2`, P1 Approvals & Management UI)**: Depends on `US1` + `US7`.
- **Phase 6 (`US3`, P1 POS Integration)**: Depends on `US1` + `US2` + `US7`.
- **Phase 7 (`US4`, P2 Inventory Integration)**: Depends on `US1` + `US2` + `US7` (independent of `US3` and `US5`).
- **Phase 8 (`US5`, P2 Financial Payments & Retries)**: Depends on `US1` + `US2` + `US7` (independent of `US4` so payment and inventory tracks stay decoupled).
- **Phase 9 (`US6`, P2 Exchanges/Cancellations/Exceptions)**: Depends on `US1`–`US5`.
- **Phase 10 (`US8`, P3 Dashboard/Reports/Config/i18n)**: Depends on `US1`–`US6`.
- **Phase 11 (Polish & E2E)**: Depends on all desired stories (`US1`–`US8`).

### Parallel Opportunities

- Within **Phase 1**: `T002`, `T003`, `T004`, `T005` run in parallel after `T001`.
- Within **Phase 2**: `T013`, `T014`, `T015` run in parallel with core migrations (`T009`–`T011`); `T016`–`T019` can be developed in parallel after `T012`.
- Within **Phase 3 (`US1`)**: Tests `T020`–`T022` run in parallel; `T024`, `T025`, `T026`, `T027` run in parallel once `T023` lands.
- Across **P2 Stories**: **Phase 7 (`US4` Inventory)** and **Phase 8 (`US5` Payments)** can execute in parallel by separate engineers because inventory and payment lifecycles are independent by design.
- Within **Phase 10 (`US8`)**: `T065`, `T066`, `T067` (Dashboard, Reports, Config pages) run in parallel after `T063`–`T064`.

---

## Parallel Example: User Story 1

```powershell
# Write US1 tests in parallel:
Task: "T020 [P] [US1] Unit tests in src/test/refunds/refund-calculation.test.ts"
Task: "T021 [P] [US1] Unit tests in src/test/refunds/refund-policy-status.test.ts"
Task: "T022 [P] [US1] Concurrency tests in src/test/refunds/refund-concurrency.test.ts"

# Build US1 API & client hooks in parallel after RefundService (T023):
Task: "T024 [P] [US1] Server functions in src/modules/refunds/api/refunds.server.ts"
Task: "T025 [P] [US1] REST handlers in src/routes/api/refunds/index.ts and eligible-invoices"
Task: "T026 [P] [US1] REST handlers in src/routes/api/refunds/$refundId*.ts"
Task: "T027 [P] [US1] Hooks & Zustand store in useRefunds.ts and refund-draft.store.ts"
```

---

## Implementation Strategy

### MVP First (Core Engine + Security + Approvals + POS)

1. Complete **Phase 1 (Setup)** + **Phase 2 (Foundational)** → DB, RLS, RBAC, State Machine, Policy & Calculation engines ready.
2. Complete **Phase 3 (`US1`)** + **Phase 4 (`US7`)** → Concurrency-safe, RBAC/RLS-protected Refund Core Engine (`RefundService`).
3. Complete **Phase 5 (`US2`)** + **Phase 6 (`US3`)** → Management Approval UI + Unified POS Cash Refund flow.
4. **STOP and VALIDATE**: Verify MVP end-to-end before proceeding to Inventory (`US4`), Outbox Payments (`US5`), Exchanges/Exceptions (`US6`), and Reporting/Config (`US8`).

### Incremental Delivery Order

`Phase 1–2 (Foundation)` → `Phase 3 (US1 Core)` → `Phase 4 (US7 Security/Notifications)` → `Phase 5 (US2 Approvals/UI)` → `Phase 6 (US3 POS)` → `Phase 7 (US4 Inventory)` || `Phase 8 (US5 Payments)` → `Phase 9 (US6 Exchanges/Exceptions)` → `Phase 10 (US8 Dashboard/Reports/Config/i18n)` → `Phase 11 (E2E & Docs)`.
