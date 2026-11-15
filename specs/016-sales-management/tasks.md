# Tasks: Sales Management Module

**Input**: Design documents from `specs/016-sales-management/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features `001`–`015` applied, `pnpm` installed, local Supabase PostgreSQL 15+ (`btree_gist`) running, Vitest 3 ready.  
**Tests**: Automated Vitest unit, integration, RLS security, concurrency (zero negative stock & race conditions), and performance benchmarks are explicitly required by `spec.md` (`SC-001`–`SC-007`) and included in every user story phase. Write story tests alongside or before implementation so test failures prove requirement coverage before passing.  
**Organization**: Tasks are grouped by user story (`US1`–`US8`) in priority order (`P1` $\to$ `P2` $\to$ `P3`) so each increment is independently implementable and testable.

## Format: `[ID] [P?] [Story?] Description with file path`

- **[P]**: Can execute in parallel (distinct files, no dependency on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US8]`) included on user story phase tasks only (omitted in Setup, Foundational, and Polish phases)
- Every task specifies exact target file path(s).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the `sales` module directories, TypeScript domain types/DTOs, modular Zod validation schemas synchronized with database constraints, exact `Decimal.js` financial math utilities, domain event definitions, and bilingual (`en`/`ar`) localization bundles.

- [X] T001 Initialize `sales` module directories (`src/modules/sales/{api,schemas,services,stores,components,types,utils}`) and barrel export in `src/modules/sales/index.ts`
- [X] T002 [P] Create TypeScript domain types, enums, and DTO interfaces matching `specs/016-sales-management/contracts/*.contract.ts` in `src/modules/sales/types/sales.types.ts`
- [X] T003 [P] Create modular Zod validation schemas synchronized with `contracts/` in `src/modules/sales/schemas/sales.schema.ts`
- [X] T004 [P] Implement `Decimal.js` fixed-point arithmetic utility functions (`roundDecimal4`, `calculateLineTotal`, `calculateDocumentTotals`, `preventNegative`) in `src/modules/sales/utils/sales-math.ts`
- [X] T005 [P] Register `sales.*` domain event payload types (`sales.order.created`, `sales.order.confirmed`, `sales.order.cancelled`, `sales.fulfillment.dispatched`, `sales.invoice.issued`, `sales.payment.allocated`, `sales.credit.limit_exceeded`) in `src/lib/events/domain-events.ts`
- [X] T006 [P] Add bilingual `sales.*` localization strings (order statuses, fulfillment stages, policy labels, error messages, and UI action labels) in `src/locales/en/sales.json`, `src/locales/ar/sales.json`, and register namespace merging in `src/lib/i18n/index.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema extensions (`7` new models, extensions to `sales_orders`), SQL migrations, constraints, PostgreSQL immutability triggers, over-invoicing validation triggers, Supabase RLS policies, RBAC permission catalog registration, fail-closed authorization evaluator, dual-control approval engine, and immutable audit logging service.

**⚠️ CRITICAL**: No user story work can begin until this phase completes and Prisma Client types are regenerated.

- [X] T007 Update `prisma/schema.prisma` with 7 new models (`SalesType`, `SalesPolicy`, `CustomerCreditProfile`, `CustomerCreditHold`, `SalesOrderApproval`, `SalesFulfillment`, `SalesFulfillmentLine`, `SalesFulfillmentSerial`, `SalesFulfillmentBatch`, `SalesInvoiceAllocation`, `SalesAuditLog`) and extend `SalesOrder` with `salesTypeId`, `isCreditHold`, `approvalStatus`, `paymentStatus`, `fulfillmentStatus`
- [X] T008 Create SQL migration for `sales_types` (seeded with `CASH`, `CREDIT_30`, `WHOLESALE`, `COD`, `B2B_CONTRACT`), `sales_policies` (channel/type resolution, invoice policies, reservation policies, check constraints), `customer_credit_profiles`, and `customer_credit_holds` in `prisma/migrations/20261114000001_sales_management_core/migration.sql`
- [X] T009 Create SQL migration for `sales_fulfillments` (multi-warehouse fulfillment header), `sales_fulfillment_lines` (physical invariant `Dispatched <= Packed <= Picked <= Requested`), `sales_fulfillment_serials`, `sales_fulfillment_batches`, `sales_invoice_allocations`, and `sales_order_approvals` (dual-control `chk_no_self_approval` check constraint) in `prisma/migrations/20261114000002_sales_fulfillments_and_approvals/migration.sql`
- [X] T010 Create SQL migration for PostgreSQL triggers: `trg_prevent_posted_invoice_mutation` (blocking UPDATE/DELETE on posted invoices) and `trg_validate_order_line_invoiced_quantity` (blocking over-invoicing across allocations) in `prisma/migrations/20261114000003_sales_immutability_triggers/migration.sql`
- [X] T011 Create SQL migration for complete `COMMENT ON TABLE` / `COMMENT ON COLUMN` documentation and Supabase RLS policies enforcing `has_permission`, `has_branch_scope`, and `has_warehouse_scope` in `prisma/migrations/20261114000004_sales_rls_and_comments/migration.sql`
- [X] T012 Apply migrations and regenerate Prisma Client TypeScript definitions (`pnpm prisma migrate dev --name sales_management_core` and `pnpm prisma generate`)
- [X] T013 [P] Register 34 canonical `sales.*` permissions (`sales.orders.*`, `sales.fulfillment.*`, `sales.invoices.*`, `sales.credit.*`, `sales.reports.*`, `sales.settings.*`, `sales.audit.*`) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T014 [P] Register 8 Sales Management UI screens and permission guards in `src/modules/rbac/registry/screens.registry.ts`
- [X] T015 [P] Map `sales.*` permissions across the 10 business roles (`sales_representative`, `cashier`, `sales_supervisor`, `sales_manager`, `warehouse_picker`, `warehouse_supervisor`, `dispatch_officer`, `accountant`, `sales_auditor`, `super_admin`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T016 Implement `SalesAuthService` enforcing active employee status, branch/warehouse organizational scope, and RBAC Grant/Deny override precedence in `src/modules/sales/services/sales-auth.service.ts`
- [X] T017 [P] Implement `SalesApprovalService` managing the stateful approval queue for sensitive commercial exceptions (`sales_order_approvals`) with dual-control enforcement in `src/modules/sales/services/sales-approval.service.ts`
- [X] T018 [P] Implement `SalesAuditService` writing immutable compliance records to `sales_audit_logs` and staging domain events in `event_outbox` in `src/modules/sales/services/sales-audit.service.ts`
- [X] T019 Create seed script `prisma/seeds/sales-management.seed.ts` populating default sales types, policies, sample credit profiles, and RBAC permissions

**Checkpoint**: Foundation ready - all models, SQL migrations, triggers, RLS policies, RBAC catalog, and core infrastructure operational.

---

## Phase 3: User Story 1 - Standard Commercial Sales Order Lifecycle (Priority: P1) 🎯 MVP

**Goal**: Complete commercial sales order drafting, line calculation, price list resolution, promotion/discount application, customer eligibility checks, server-side totals calculation, supervisor discount approval gating, and atomic order confirmation with stock reservation.

**Independent Test**: Draft a multi-item sales order for an active customer, verify server recalculates exact tiered prices and taxes without trusting client values, submit order with discount exceeding threshold verifying `PENDING_APPROVAL`, approve exception, confirm order, and verify `stock_reservations` records are created and order status transitions to `CONFIRMED`.

### Tests for User Story 1
- [X] T020 [P] [US1] Create Vitest tests for order drafting, line price resolution, promotion application, server total calculation, discount approval gating, and stock reservation placement in `src/test/sales/sales-orders.test.ts`

### Implementation for User Story 1
- [X] T021 [US1] Implement `SalesPolicyService` resolving effective operational policies (`Channel > Sales Type > Company`) in `src/modules/sales/services/sales-policy.service.ts`
- [X] T022 [US1] Implement `SalesOrderService.createSalesOrder` (drafting, price list resolution, promotion application, line tax/discount calculation, and snapshotting) in `src/modules/sales/services/sales-order.service.ts`
- [X] T023 [US1] Implement `SalesOrderService.confirmSalesOrder` (stock availability check, atomic row locking `SELECT FOR UPDATE` on `stock_balances`, and reservation placement in `stock_reservations`) in `src/modules/sales/services/sales-order.service.ts`
- [X] T024 [US1] Implement TanStack `createServerFn` and REST API endpoints (`POST /api/v1/sales/orders`, `GET /api/v1/sales/orders`, `GET /api/v1/sales/orders/:id`, `PATCH /api/v1/sales/orders/:id`, `POST /api/v1/sales/orders/:id/confirm`) in `src/modules/sales/api/sales-orders.api.ts`
- [X] T025 [P] [US1] Create Zustand UI store for sales order filters, active draft, and wizard steps in `src/modules/sales/stores/sales-orders.store.ts`
- [X] T026 [P] [US1] Build React UI components (`SalesOrdersTable`, `SalesOrderWizard`, `SalesOrderDetailView`, `OrderTimeline`) in `src/modules/sales/components/orders/`
- [X] T027 [US1] Implement route pages for Orders List (`/sales/orders`), Create Order (`/sales/orders/create`), and Order Detail (`/sales/orders/$orderId`) in `src/routes/sales/orders/index.tsx`, `src/routes/sales/orders/create.tsx`, and `src/routes/sales/orders/$orderId.tsx`

**Checkpoint**: User Story 1 (Commercial Sales Order Lifecycle MVP) functional and independently verified.

---

## Phase 4: User Story 2 - Point of Sale (POS) Seamless Operational Checkout (Priority: P1)

**Goal**: Immediate in-store counter checkout coordinating POS transaction context, cashier session validation, immediate Goods Issue stock deduction, receipt/invoice generation, and session payment registration in under 2 seconds.

**Independent Test**: Execute a multi-item counter checkout on an active POS register session, verify that an atomic transaction generates a linked `SalesOrder` (`status: COMPLETED`), `InventoryTransaction` (`type: GOODS_ISSUE`), `SalesInvoice` (`status: POSTED`, `paymentStatus: PAID`), and `PaymentTransaction`, updating cashier session cash totals without duplicate calculations.

### Tests for User Story 2
- [X] T028 [P] [US2] Create Vitest tests for POS checkout atomic coordination, cash/card split payments, stock deduction from assigned POS warehouse, and receipt payload generation in `src/test/sales/pos-checkout.test.ts`

### Implementation for User Story 2
- [X] T029 [US2] Implement `PosCheckoutService.checkout` executing atomic multi-document creation (`SalesOrder`, `InventoryTransaction`, `SalesInvoice`, `PaymentTransaction`, `PaymentAllocation`) in `src/modules/pos/services/pos-checkout.service.ts`
- [X] T030 [US2] Implement REST API endpoint `POST /api/v1/pos/checkout` with idempotency validation in `src/modules/pos/api/pos-checkout.api.ts`
- [X] T031 [P] [US2] Build POS checkout confirmation modal and receipt print template in `src/modules/pos/components/checkout/PosCheckoutModal.tsx` and `src/modules/pos/components/checkout/PosReceiptTemplate.tsx`
- [X] T032 [US2] Wire `PosCheckoutService` into the POS Terminal checkout screen route in `src/routes/pos/terminal/$terminalId/index.tsx`

**Checkpoint**: User Story 2 (Seamless POS Checkout Integration) complete and independently verified.

---

## Phase 5: User Story 3 - Multi-Warehouse Split Fulfillment & Backorders (Priority: P2)

**Goal**: Support split warehouse fulfillment tasks, staged picking lists, packing verification, batch/lot/serial tracking, and atomic Inventory Goods Issue dispatch posting.

**Independent Test**: Take a confirmed sales order for 50 units, create Fulfillment #1 for 30 units from Warehouse A and Fulfillment #2 for 20 units from Warehouse B, execute picking, packing verification, and dispatch on each independently, verifying `InventoryTransaction` (`type: GOODS_ISSUE`) is posted and `stock_balances` are decremented.

### Tests for User Story 3
- [X] T033 [P] [US3] Create Vitest tests for split fulfillment creation, picking quantity updates, packing validation, batch/serial tracking, and Goods Issue dispatch posting in `src/test/sales/sales-fulfillment.test.ts`

### Implementation for User Story 3
- [X] T034 [US3] Implement `SalesFulfillmentService.createFulfillment` (allocating line items per warehouse, enforcing requested quantity $\le$ unfulfilled order quantity) in `src/modules/sales/services/sales-fulfillment.service.ts`
- [X] T035 [US3] Implement `SalesFulfillmentService.updatePicking` and `SalesFulfillmentService.verifyPacking` with serial/batch assignment in `src/modules/sales/services/sales-fulfillment.service.ts`
- [X] T036 [US3] Implement `SalesGoodsIssueService.dispatchFulfillment` executing atomic Goods Issue posting: creates `InventoryTransaction` (`type: GOODS_ISSUE`), writes `InventoryLedgerEntry`, consumes reservations, decrements stock in `src/modules/sales/services/sales-goods-issue.service.ts`
- [X] T037 [US3] Implement REST endpoints (`POST /api/v1/sales/orders/:id/fulfillments`, `GET /api/v1/sales/fulfillments`, `POST /api/v1/sales/fulfillments/:id/pick`, `POST /api/v1/sales/fulfillments/:id/pack`, `POST /api/v1/sales/fulfillments/:id/dispatch`) in `src/modules/sales/api/sales-fulfillment.api.ts`
- [X] T038 [P] [US3] Build React UI components (`FulfillmentDashboard`, `PickingPackingView`, `DispatchVerificationModal`) in `src/modules/sales/components/fulfillment/`
- [X] T039 [US3] Implement route pages for Fulfillment Dashboard (`/sales/fulfillment`) and Fulfillment Detail (`/sales/fulfillment/$fulfillmentId`) in `src/routes/sales/fulfillment/index.tsx` and `src/routes/sales/fulfillment/$fulfillmentId.tsx`

**Checkpoint**: User Story 3 (Multi-Warehouse Fulfillment & Goods Issue) complete and independently verified.

---

## Phase 6: User Story 4 - Flexible & Controlled Invoicing Governance (Priority: P2)

**Goal**: Generate, issue, and manage commercial sales invoices linked to orders and fulfillments, supporting partial invoicing while strictly enforcing the over-invoicing database trigger and immutability rules.

**Independent Test**: Issue Invoice #1 for 40 units of a 100-unit order, issue Invoice #2 for 60 units, attempt to invoice any additional quantity verifying rejection by database trigger `trg_validate_order_line_invoiced_quantity`, and verify issued invoices cannot be directly updated or deleted.

### Tests for User Story 4
- [X] T040 [P] [US4] Create Vitest tests for invoice creation from order/fulfillment, partial invoice allocation, over-invoicing rejection, trigger-enforced invoice immutability, and void/credit note workflow in `src/test/sales/sales-invoices.test.ts`

### Implementation for User Story 4
- [X] T041 [US4] Implement `SalesInvoiceService.createInvoice` (creating draft invoice with line allocations in `sales_invoice_allocations` and frozen pricing/tax snapshots) in `src/modules/sales/services/sales-invoice.service.ts`
- [X] T042 [US4] Implement `SalesInvoiceService.issueInvoice` (validating idempotency, locking invoice, transitioning to `POSTED`, and emitting `sales.invoice.issued`) in `src/modules/sales/services/sales-invoice.service.ts`
- [X] T043 [US4] Implement `SalesInvoiceService.voidInvoice` (creating approved Credit Note / reversal document without modifying original invoice) in `src/modules/sales/services/sales-invoice.service.ts`
- [X] T044 [US4] Implement REST endpoints (`POST /api/v1/sales/orders/:id/invoices`, `GET /api/v1/sales/invoices`, `GET /api/v1/sales/invoices/:id`, `POST /api/v1/sales/invoices/:id/issue`, `POST /api/v1/sales/invoices/:id/void`) in `src/modules/sales/api/sales-invoices.api.ts`
- [X] T045 [P] [US4] Build React UI components (`InvoicesListView`, `InvoiceDetailView`, `InvoiceCreateModal`, `InvoicePrintView`) in `src/modules/sales/components/invoices/`
- [X] T046 [US4] Implement route pages for Invoices List (`/sales/invoices`) and Invoice Detail (`/sales/invoices/$invoiceId`) in `src/routes/sales/invoices/index.tsx` and `src/routes/sales/invoices/$invoiceId.tsx`

**Checkpoint**: User Story 4 (Controlled Invoicing & Immutability) complete and independently verified.

---

## Phase 7: User Story 5 - Customer Credit Limit & Exposure Management (Priority: P2)

**Goal**: Maintain B2B customer credit profiles, calculate real-time credit exposure (`Outstanding Invoices + Committed Orders`), prevent double-counting, enforce credit holds on limit breaches, and provide authorized override workflows.

**Independent Test**: Configure a customer with a 50,000 credit limit, accumulate 48,000 in open invoices and committed orders, attempt to confirm an additional 5,000 order verifying order is blocked on `CREDIT_HOLD`, submit manager override, and verify order confirmation proceeds.

### Tests for User Story 5
- [X] T047 [P] [US5] Create Vitest tests for credit profile CRUD, exposure calculation formula (proving zero double-counting), credit hold triggers, and authorized override approval flow in `src/test/sales/sales-credit.test.ts`

### Implementation for User Story 5
- [X] T048 [US5] Implement `SalesCreditService.calculateCreditExposure` (`SUM(open_invoices) + SUM(committed_uninvoiced_orders)`) with row locking on `customer_credit_profiles` in `src/modules/sales/services/sales-credit.service.ts`
- [X] T049 [US5] Implement `SalesCreditService.validateOrderCredit` and `SalesCreditService.placeHold`/`releaseHold` in `src/modules/sales/services/sales-credit.service.ts`
- [X] T050 [US5] Wire credit exposure validation into `SalesOrderService.confirmSalesOrder` gating confirmation when exposure exceeds limit in `src/modules/sales/services/sales-order.service.ts`
- [X] T051 [US5] Implement REST endpoints (`GET /api/v1/sales/customers/:id/credit-status`, `POST /api/v1/sales/customers/:id/credit-profile`, `POST /api/v1/sales/orders/:id/credit-override`) in `src/modules/sales/api/sales-credit.api.ts`
- [X] T052 [P] [US5] Build React UI components (`CustomerCreditProfileCard`, `CreditExposureBadge`, `CreditHoldBanner`, `CreditOverrideModal`) in `src/modules/sales/components/credit/`
- [X] T053 [US5] Implement route page for Credit Management (`/sales/credit`) in `src/routes/sales/credit/index.tsx`

**Checkpoint**: User Story 5 (Customer Credit Governance & Overrides) complete and independently verified.

---

## Phase 8: User Story 6 - Partial Payments & Multi-Invoice Allocation (Priority: P3)

**Goal**: Record customer payments via Payments module, allocate payment amounts across open sales invoices, update invoice balances, and reconcile payment statuses.

**Independent Test**: Issue an invoice for 10,000, apply a payment of 4,000 verifying status `PARTIALLY_PAID` with balance 6,000, apply a second payment of 6,000 verifying status `PAID` with balance 0.

### Tests for User Story 6
- [X] T054 [P] [US6] Create Vitest tests for payment recording, allocation across single and multiple invoices, balance decrements, and payment status transitions in `src/test/sales/sales-payments.test.ts`

### Implementation for User Story 6
- [X] T055 [US6] Implement `SalesPaymentAllocationService.allocatePayment` (validating allocated sum $\le$ payment amount, creating `payment_allocations`, updating invoice `paidAmount` and `balanceAmount`) in `src/modules/sales/services/sales-payment-allocation.service.ts`
- [X] T056 [US6] Implement REST endpoints (`GET /api/v1/sales/orders/:id/payment-summary`, `POST /api/v1/sales/invoices/:id/payment-allocations`) in `src/modules/sales/api/sales-payments.api.ts`
- [X] T057 [P] [US6] Build React UI components (`PaymentAllocationModal`, `InvoicePaymentHistoryTable`) in `src/modules/sales/components/payments/`

**Checkpoint**: User Story 6 (Partial Payments & Allocation) complete and independently verified.

---

## Phase 9: User Story 7 - Order Cancellation & Inventory De-Allocation (Priority: P3)

**Goal**: Cancel draft, confirmed, or partially fulfilled sales orders, releasing remaining active reservations while permanently preserving already dispatched goods and issued invoices.

**Independent Test**: Confirm an order reserving 50 units, cancel the order, verify that stock reservations are completely released, unfulfilled lines are marked cancelled, and audit records capture the cancellation reason.

### Tests for User Story 7
- [X] T058 [P] [US7] Create Vitest tests for order cancellation across statuses, release of active reservations, preservation of dispatched fulfillment lines, and supervisor approval gating in `src/test/sales/sales-cancellation.test.ts`

### Implementation for User Story 7
- [X] T059 [US7] Implement `SalesCancellationService.cancelSalesOrder` (releasing reservations in `stock_reservations` and `stock_balances`, updating order status to `CANCELLED`, requiring supervisor approval if fulfillment has begun) in `src/modules/sales/services/sales-cancellation.service.ts`
- [X] T060 [US7] Implement REST endpoint `POST /api/v1/sales/orders/:id/cancel` in `src/modules/sales/api/sales-orders.api.ts`
- [X] T061 [P] [US7] Build React UI component `OrderCancelModal` with mandatory reason capture in `src/modules/sales/components/orders/OrderCancelModal.tsx`

**Checkpoint**: User Story 7 (Order Cancellation & De-Allocation) complete and independently verified.

---

## Phase 10: User Story 8 - Commercial Sales Returns & Restocking Reconciliation (Priority: P3)

**Goal**: Manage customer returns against sales orders or invoices, verifying returned quantities do not exceed invoiced quantities, coordinating with Returns and Inventory modules so only inspected sellable stock is restocked.

**Independent Test**: Initiate a return for 5 units of a 20-unit invoice, complete inspection restocking 3 sellable units and quarantining 2 damaged units, verify invoice `returned_quantity` is updated to 5 without double restocking.

### Tests for User Story 8
- [X] T062 [P] [US8] Create Vitest tests for return authorization validation, returned quantity rollups on invoices, inspection restock routing, and refund synchronization in `src/test/sales/sales-returns-reconciliation.test.ts`

### Implementation for User Story 8
- [X] T063 [US8] Implement `SalesReturnReconciliationService.reconcileReturn` (updating `sales_invoice_lines.returned_quantity`, validating against invoiced quantities, and updating customer credit or refund records) in `src/modules/sales/services/sales-return-reconciliation.service.ts`
- [X] T064 [US8] Implement REST endpoint `POST /api/v1/sales/invoices/:id/returns` in `src/modules/sales/api/sales-returns.api.ts`
- [X] T065 [P] [US8] Build React UI component `SalesReturnReconciliationCard` in `src/modules/sales/components/returns/SalesReturnReconciliationCard.tsx`

**Checkpoint**: User Story 8 (Sales Returns & Restocking Reconciliation) complete and independently verified.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: High-volume concurrency stress tests, RLS security boundary tests, Transactional Outbox worker, Sales Analytics KPI Dashboard, and end-to-end production readiness verification.

- [X] T066 [P] Create Vitest concurrency stress test verifying zero negative inventory and zero deadlocks under 50 simultaneous order reservations and checkouts in `src/test/sales/sales-concurrency.test.ts`
- [X] T067 [P] Create Vitest RLS security tests verifying cross-branch and cross-warehouse unauthorized access rejection in `src/test/sales/sales-rls.test.ts`
- [X] T068 [P] Create Vitest query performance benchmark verifying standard 50-line order pricing/tax calculations execute under 500ms in `src/test/sales/sales-performance.test.ts`
- [X] T069 Implement Transactional Outbox worker polling `sales_outbox_events` and publishing events with exponential backoff and idempotency in `src/modules/sales/services/sales-outbox-worker.service.ts`
- [X] T070 [P] Build Sales Analytics & Executive KPI Dashboard (revenue, orders count, outstanding receivables, channel breakdown, and fulfillment cycle time) in `src/modules/sales/components/dashboard/SalesDashboard.tsx`
- [X] T071 Implement root Sales Dashboard route in `src/routes/sales/index.tsx`
- [X] T072 Validate all 12 critical business scenarios end-to-end, update documentation, and certify production readiness in `specs/016-sales-management/checklists/requirements.md`

---

## Dependencies & Execution Order

```mermaid
flowchart TD
    Setup[Phase 1: Setup] --> Foundation[Phase 2: Foundational Schema & RBAC]
    Foundation --> US1[Phase 3: US1 - Commercial Sales Orders MVP]
    US1 --> US2[Phase 4: US2 - Seamless POS Checkout]
    US1 --> US3[Phase 5: US3 - Multi-Warehouse Split Fulfillment]
    US1 --> US4[Phase 6: US4 - Invoicing Governance]
    US1 --> US5[Phase 7: US5 - Customer Credit Governance]
    US4 --> US6[Phase 8: US6 - Partial Payments & Allocation]
    US1 & US3 --> US7[Phase 9: US7 - Order Cancellation]
    US3 & US4 --> US8[Phase 10: US8 - Returns Reconciliation]
    US2 & US6 & US7 & US8 --> Polish[Phase 11: Concurrency, RLS & Analytics Polish]
```

---

## Parallel Execution Opportunities

- **Phase 1 (Setup)**: Tasks T002, T003, T004, T005, T006 can execute in parallel once T001 creates folder directories.
- **Phase 2 (Foundational)**: Tasks T013, T014, T015, T017, T018 can execute in parallel once migrations T007–T012 apply.
- **Phase 3 (US1 Orders)**: T020 (test), T025 (Zustand store), and T026 (UI components) can execute in parallel with backend services T021–T023.
- **Phase 5 & Phase 6**: Once US1 completes, Phase 5 (Split Fulfillment) and Phase 6 (Invoicing Governance) can execute in parallel by different engineers.
- **Phase 11 (Polish)**: Concurrency stress tests (T066), RLS security tests (T067), performance benchmarks (T068), and dashboard components (T070) can all execute in parallel.
