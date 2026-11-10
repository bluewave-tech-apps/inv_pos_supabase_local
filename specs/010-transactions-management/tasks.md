# Tasks: Enterprise Transactions Management System

**Input**: Design documents from `specs/010-transactions-management/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Feature 001-009 foundation & purchasing migrations applied, `pnpm` installed.  
**Tests**: Vitest tests included covering all 38 mandatory test scenarios per specification acceptance criteria and TDD workflow.  
**Organization**: Tasks are grouped strictly by user story to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US11]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, and domain types.

- [X] T001 Initialize Transactions Management module directories (`src/modules/transactions/`, `src/modules/pos/`, `src/modules/sales/`, `src/modules/returns/`, `src/modules/payments/`, `src/modules/documents/`) and barrel exports in `src/modules/transactions/index.ts`
- [X] T002 [P] Create comprehensive transactions domain TypeScript types, enums, and DTOs in `src/modules/transactions/types/transactions.types.ts`
- [X] T003 [P] Implement base transaction audit logging service in `src/modules/transactions/services/transaction-audit.service.ts`
- [X] T004 [P] Implement numeric precision helper (`decimal.js` wrappers) for zero floating-point arithmetic in `src/modules/transactions/utils/currency-math.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, migrations, PostgreSQL check constraints, Supabase RLS policies, RBAC catalog registrations, and the centralized posting engine facade that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against the local Supabase PostgreSQL instance.

- [X] T005 Define extended Prisma schema models (`TransactionType`, `DocumentSequence`, `CustomerGroup`, `Customer`, `CustomerCredit`, `PosTerminal`, `PosSession`, `PosSessionCashMovement`, `SalesOrder`, `SalesOrderLine`, `SalesInvoice`, `SalesInvoiceLine`, `SalesReturn`, `SalesReturnLine`, `SalesReturnInspection`, `SalesExchange`, `PurchaseReturn`, `PurchaseReturnLine`, `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`, `InvoiceTemplate`, `DocumentPrintLog`) and relations in `prisma/schema.prisma`
- [X] T006 Create SQL migration for enterprise transactions tables, foreign keys, and indexes in `prisma/migrations/20261109000006_enterprise_transactions_foundation/migration.sql`
- [X] T007 Implement Supabase Row-Level Security (RLS) policies and security helper functions for transaction tables in `prisma/migrations/20261109000007_enterprise_transactions_rls/migration.sql`
- [X] T008 [P] Register Transactions, POS, Sales, Returns, Payments, and Documents screens in `src/modules/rbac/registry/screens.registry.ts`
- [X] T009 [P] Register granular `transactions.*`, `pos.*`, `sales.*`, `return.*`, `payment.*`, and `document.*` permission catalog entries in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T010 [P] Implement Concurrency-Safe Sequence Service with atomic row locking in `src/modules/documents/services/document-sequence.service.ts`
- [X] T011 [P] Implement Central Transaction Posting Engine facade delegating stock movements to `StockPostingEngine` in `src/modules/transactions/services/transaction-posting-engine.service.ts`

**Checkpoint**: Foundation ready — database schema, constraints, RLS policies, sequence service, and base posting facade validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Point of Sale (POS) Checkout & Atomic Stock Deduction (Priority: P1) 🎯 MVP

**Goal**: Cashiers operate assigned retail terminals, scan products, verify live warehouse stock under database locks, accept multiple payment methods (cash, card, wallet, store credit), atomically generate sales invoices, deduct stock balances, create immutable ledger entries, and print receipts.

**Independent Test**: Open a terminal session, add 2 products to the cart, submit checkout with split payment (Cash + Card), and verify that: (1) Sales Invoice and Payment Records are created; (2) warehouse `quantity_on_hand` decreases; (3) immutable `inventory_ledger_entries` record is written; (4) thermal receipt payload is returned; and (5) duplicate network submission with the same idempotency key returns the existing transaction without double deduction.

### Tests for User Story 1
- [X] T012 [P] [US1] Create unit and integration tests for atomic POS checkout, multi-tender payment, stock deduction, row locking, and idempotency in `src/test/pos/pos-checkout.spec.ts`

### Implementation for User Story 1
- [X] T013 [P] [US1] Implement Customer master service and group lookups in `src/modules/sales/services/customer.service.ts`
- [X] T014 [P] [US1] Implement POS terminal management service in `src/modules/pos/services/pos-terminal.service.ts`
- [X] T015 [US1] Implement POS Sales Checkout Service with atomic row locking and idempotency in `src/modules/pos/services/pos-sales.service.ts`
- [X] T016 [US1] Implement server functions for POS checkout, product lookup, and pricing in `src/modules/pos/api/pos-checkout.api.ts`
- [X] T017 [P] [US1] Implement Zustand store for POS active cart and discount overrides in `src/modules/pos/stores/pos-cart.store.ts`
- [X] T018 [P] [US1] Implement POS Product Grid and Item Search components in `src/modules/pos/components/POSProductGrid.tsx`
- [X] T019 [P] [US1] Implement POS Cart, Price Recalculation Dialog, and Split Tender Payment Modal in `src/modules/pos/components/POSCart.tsx` and `src/modules/pos/components/POSPaymentModal.tsx`
- [X] T020 [US1] Implement POS Terminal Cashier route in `src/routes/pos/index.tsx`

**Checkpoint**: User Story 1 functional and independently testable. POS cashiers can execute full sales checkout with atomic stock deduction and multi-payment settlement.

---

## Phase 4: User Story 2 - Internal Sales Orders, Split Warehouse Fulfillment & Invoicing (Priority: P1)

**Goal**: Support commercial B2B sales quotations, orders, inventory reservations, split warehouse fulfillment (dispatching lines/quantities from different branch or central warehouses), and generation of Sales Invoices matching fulfilled quantities.

**Independent Test**: Create a Sales Order for 50 units of Item X, allocating 30 units to Warehouse W1 and 20 units to Central Warehouse CW; confirm order to create reservations; dispatch the 30 units from W1 to generate an invoice and ledger deduction; verify CW's 20 units remain reserved until fulfilled.

### Tests for User Story 2
- [X] T021 [P] [US2] Create Vitest tests for sales order creation, stock reservation, split warehouse fulfillment, and invoice generation in `src/test/sales/sales-orders-fulfillment.spec.ts`

### Implementation for User Story 2
- [X] T022 [P] [US2] Implement Sales Order Service with reservation integration in `src/modules/sales/services/sales-order.service.ts`
- [X] T023 [US2] Implement Split Warehouse Fulfillment Service in `src/modules/sales/services/sales-fulfillment.service.ts`
- [X] T024 [US2] Implement Sales Invoicing Service for internal sales in `src/modules/sales/services/sales-invoice.service.ts`
- [X] T025 [US2] Implement server functions for sales orders, split fulfillment, and invoicing in `src/modules/sales/api/sales-orders.api.ts`
- [X] T026 [P] [US2] Implement Sales Order Wizard with multi-warehouse line allocation in `src/modules/sales/components/SalesOrderWizard.tsx`
- [X] T027 [P] [US2] Implement Sales Order List & Detail screens in `src/routes/sales/orders/index.tsx` and `src/routes/sales/orders/$orderId.tsx`
- [X] T028 [US2] Implement Sales Invoices List & Detail screens in `src/routes/sales/invoices/index.tsx` and `src/routes/sales/invoices/$invoiceId.tsx`

**Checkpoint**: User Story 2 functional. Internal sales orders support soft reservations, partial dispatches, split warehouse fulfillment, and automated invoice creation.

---

## Phase 5: User Story 3 - POS Cash Drawer Sessions & Daily Reconciliation (Priority: P1)

**Goal**: Manage cashier drawer sessions with opening float, track all cash movements (sales, cash in, cash out, refunds), submit actual counted cash, compute cash variances (overage/shortage), and submit for manager sign-off.

**Independent Test**: Open a session with $100 float, execute a $50 cash sale and a $20 cash out (paid-out expense), close the session with $125 counted cash, and verify that the system calculates a -$5 cash shortage, logs the variance, and requires Store Manager sign-off before closing.

### Tests for User Story 3
- [X] T029 [P] [US3] Create Vitest tests for opening float, cash movements, closing denomination counts, and variance reconciliation in `src/test/pos/pos-sessions.spec.ts`

### Implementation for User Story 3
- [X] T030 [P] [US3] Implement POS Session Service tracking drawer cash movements in `src/modules/pos/services/pos-session.service.ts`
- [X] T031 [US3] Implement server functions for drawer session opening, closing, cash movements, and manager sign-off in `src/modules/pos/api/pos-sessions.api.ts`
- [X] T032 [P] [US3] Implement Open/Close Session modals and Cash Movement dialog in `src/modules/pos/components/OpenSessionDialog.tsx`, `src/modules/pos/components/CloseSessionDialog.tsx`, and `src/modules/pos/components/CashMovementDialog.tsx`
- [X] T033 [US3] Implement POS Sessions and Shift Reconciliation route in `src/routes/pos/sessions.tsx`

**Checkpoint**: User Story 3 functional. Drawer sessions track live expected cash and enforce closing reconciliation and manager approval on cash variances.

---

## Phase 6: User Story 4 - Sales Returns, Multi-Condition Inspection & Restocking Control (Priority: P1)

**Goal**: Look up original sales invoices, verify returnable quantities, inspect returned merchandise, categorize condition (`GOOD`, `DAMAGED`, `DEFECTIVE`, `QUARANTINE`, `EXPIRED`), route to appropriate warehouse disposition, compute refund value using historical prices/discounts/taxes, and generate credit notes.

**Independent Test**: Look up Invoice INV-001 containing 5 units at $20 (with 10% discount and 8% tax), return 2 units with condition `DAMAGED` and disposition `RESTOCK_DAMAGED`, confirming that: (1) returnable qty on INV-001 decreases to 3; (2) returned value is computed from historical net unit price; (3) 2 units are added to `DAMAGED` stock balance; (4) zero units enter `AVAILABLE` sellable stock; and (5) a Credit Note is generated.

### Tests for User Story 4
- [X] T034 [P] [US4] Create Vitest tests for returnable quantity verification, condition routing (sellable vs damaged), historical price snapshotting, and credit note issuance in `src/test/returns/sales-returns.spec.ts`

### Implementation for User Story 4
- [X] T035 [P] [US4] Implement Sales Return Service with cumulative return limit checks in `src/modules/returns/services/sales-return.service.ts`
- [X] T036 [US4] Implement Product Return Inspection & Multi-Disposition Service in `src/modules/returns/services/return-inspection.service.ts`
- [X] T037 [US4] Implement server functions for returns, inspections, and credit note generation in `src/modules/returns/api/sales-returns.api.ts`
- [X] T038 [P] [US4] Implement Invoice Search, Condition Selector, and Return Item Wizard in `src/modules/returns/components/ReturnItemWizard.tsx`
- [X] T039 [US4] Implement Sales Returns List and Create routes in `src/routes/returns/index.tsx` and `src/routes/returns/new.tsx`

**Checkpoint**: User Story 4 functional. Sales returns validate against original sold quantities, enforce condition-based quarantine/damaged stock separation, and preserve historical prices.

---

## Phase 7: User Story 5 - Product Exchanges with Differential Payment or Refund (Priority: P1)

**Goal**: Process customer product exchanges as a linked pair of operations (Sales Return + Replacement Sales Invoice), calculate net difference, collect additional payment or issue a customer refund, and update inventory movements atomically.

**Independent Test**: Initiate an exchange for a returned $100 item against a replacement $140 item, collect the $40 difference via card, and verify that the return and new invoice are permanently cross-referenced with both inventory balances updated accurately.

### Tests for User Story 5
- [X] T040 [P] [US5] Create Vitest tests for product exchanges, net difference calculation, surplus collection, and customer refund in `src/test/returns/product-exchanges.spec.ts`

### Implementation for User Story 5
- [X] T041 [US5] Implement Product Exchange Service linking return and replacement documents in `src/modules/returns/services/product-exchange.service.ts`
- [X] T042 [US5] Implement server functions for product exchanges in `src/modules/returns/api/product-exchanges.api.ts`
- [X] T043 [P] [US5] Implement Product Exchange Dialog and Settlement Modal in `src/modules/returns/components/ProductExchangeModal.tsx`
- [X] T044 [US5] Implement Product Exchanges view and route in `src/routes/returns/exchanges.tsx`

**Checkpoint**: User Story 5 functional. Customer trade-ins and exchanges post return and replacement documents atomically with differential payment settlement.

---

## Phase 8: User Story 6 - Purchase Receipts & Purchase Returns with Variance Tracking (Priority: P1)

**Goal**: Connect the purchasing receiving module to the centralized Transaction Engine, record price variances, and execute purchase returns back to suppliers using historical purchase costs with linked supplier credit notes.

**Independent Test**: Receive a PO of 100 units where 90 are accepted and 10 are rejected as damaged, post the receipt to update inventory, create a Purchase Return for the 10 damaged units back to the supplier, and verify that a Supplier Credit Note is recorded with matching stock deductions.

### Tests for User Story 6
- [X] T045 [P] [US6] Create Vitest tests for purchase returns against receipts, historical purchase costs, and supplier credit notes in `src/test/purchasing/purchase-returns.spec.ts`

### Implementation for User Story 6
- [X] T046 [US6] Implement Purchase Return Service with receipt line linking in `src/modules/purchasing/services/purchase-return.service.ts`
- [X] T047 [US6] Implement server functions for purchase returns in `src/modules/purchasing/api/purchase-returns.api.ts`
- [X] T048 [P] [US6] Implement Purchase Return Dialog component in `src/modules/purchasing/components/returns/PurchaseReturnDialog.tsx`
- [X] T049 [US6] Implement Purchase Returns route in `src/routes/purchasing/returns.tsx`

**Checkpoint**: User Story 6 functional. Purchase returns accurately reference goods receipts, decrement warehouse inventory, and create supplier credit note records.

---

## Phase 9: User Story 7 - Multi-Stage Stock Transfers with In-Transit Accountability (Priority: P1)

**Goal**: Execute stock transfers between warehouses using a three-stage workflow (Request/Approval → Dispatch → Receipt), placing dispatched stock into company-owned `IN_TRANSIT` status, and logging shortage or damage investigation records upon destination receipt.

**Independent Test**: Dispatch 100 units from Warehouse A, verifying that Warehouse A On Hand decreases by 100 while company In-Transit increases by 100, receive 95 units at Warehouse B, and verify that Warehouse B receives 95, In-Transit decreases to 0, and a 5-unit shortage investigation record is generated.

### Tests for User Story 7
- [X] T050 [P] [US7] Create Vitest tests for 3-stage stock transfer, in-transit company stock balance, and shortage logging in `src/test/inventory/stock-transfers-intransit.spec.ts`

### Implementation for User Story 7
- [X] T051 [US7] Implement Transfer Posting Service connecting to `StockPostingEngine` in `src/modules/transactions/services/transfer-posting.service.ts`
- [X] T052 [US7] Implement Transit Shortage Investigation Service in `src/modules/transactions/services/transfer-shortage.service.ts`
- [X] T053 [US7] Implement server functions for transfer dispatch/receipt in `src/modules/transactions/api/transfer-posting.api.ts`
- [X] T054 [P] [US7] Implement In-Transit Tracking and Shortage Resolution Dialog in `src/modules/stock-balance/components/stock-transactions/TransferShortageDialog.tsx`

**Checkpoint**: User Story 7 functional. Stock transfers maintain strict in-transit ownership and provide automated shortage investigation tracking.

---

## Phase 10: User Story 8 - Centralized Payment Processing & Balance Reconciliation (Priority: P1)

**Goal**: Record customer and supplier payments, allocate payments across single or multiple invoices, manage advance customer deposits, process refunds against verified credit notes, and maintain reliable real-time customer and supplier balances.

**Independent Test**: Record a $500 customer payment, allocate $300 to Invoice A and $200 to Invoice B, verify both invoices update to `PAID`, customer outstanding balance decrements by $500, and all allocations are recorded in immutable payment tables.

### Tests for User Story 8
- [X] T055 [P] [US8] Create Vitest tests for customer/supplier payments, multi-invoice allocations, customer credits, and aging balances in `src/test/payments/payments-balances.spec.ts`

### Implementation for User Story 8
- [X] T056 [P] [US8] Implement Payment Transaction Service in `src/modules/payments/services/payment.service.ts`
- [X] T057 [US8] Implement Multi-Document Payment Allocation Service in `src/modules/payments/services/payment-allocation.service.ts`
- [X] T058 [US8] Implement Customer and Supplier Balance Ledger Service in `src/modules/payments/services/balance-ledger.service.ts`
- [X] T059 [US8] Implement server functions for payments, allocations, customer credits, and refunds in `src/modules/payments/api/payments.api.ts`
- [X] T060 [P] [US8] Implement Payment Allocation Modal and Customer Aging Balance Table in `src/modules/payments/components/PaymentAllocationModal.tsx` and `src/modules/payments/components/CustomerBalanceTable.tsx`
- [X] T061 [US8] Implement Payments Dashboard and Balances routes in `src/routes/payments/index.tsx` and `src/routes/payments/balances.tsx`

**Checkpoint**: User Story 8 functional. Customer and supplier payments support lump-sum multi-invoice allocations, advances, and dynamic ledger-derived balances.

---

## Phase 11: User Story 9 - Concurrency-Safe Document Numbering & Multi-Format Invoice Printing (Priority: P2)

**Goal**: Provide concurrency-safe sequential document numbering and a versatile document generation and printing subsystem supporting A4 invoices, A5 delivery notes, and 80mm/58mm thermal receipts with complete print logs and reprint copy watermarks.

**Independent Test**: Generate two simultaneous invoices at Branch B1 and confirm they receive consecutive sequence numbers; print the first receipt, reprint it, and confirm the reprint displays a "COPY / REPRINT" watermark while logging the reprint event.

### Tests for User Story 9
- [X] T062 [P] [US9] Create Vitest tests for atomic sequence increments, thermal 80mm/58mm and A4 layouts, and reprint watermarking in `src/test/documents/printing-sequences.spec.ts`

### Implementation for User Story 9
- [X] T063 [P] [US9] Implement Document Rendering Service (Thermal 80mm/58mm & A4/A5) in `src/modules/documents/services/document-rendering.service.ts`
- [X] T064 [US9] Implement Document Print Logging Service in `src/modules/documents/services/document-print-log.service.ts`
- [X] T065 [US9] Implement server functions for templates, rendering, and print logging in `src/modules/documents/api/documents.api.ts`
- [X] T066 [P] [US9] Implement Print Preview Dialog (with Watermark indicator) and Template Editor in `src/modules/documents/components/PrintPreviewDialog.tsx` and `src/modules/documents/components/TemplateEditorModal.tsx`
- [X] T067 [US9] Implement Document Templates and Sequences routes in `src/routes/documents/templates.tsx` and `src/routes/documents/sequences.tsx`

**Checkpoint**: User Story 9 functional. Concurrency-safe document sequences and print rendering support thermal and standard paper sizes with full reprint audit logs.

---

## Phase 12: User Story 10 - Enterprise Transactions Dashboard, Audit Trails & Reversals (Priority: P2)

**Goal**: Provide a unified Transactions Dashboard to search, filter, and inspect all enterprise transactions across all modules, trace the full chronological lifecycle of any document (Order → Invoice → Payment → Return → Refund), and execute authorized reversals.

**Independent Test**: Query dashboard with multi-criteria filters, select a transaction to view its visual lineage tree, and execute an authorized reversal that produces equal and opposite ledger counter-entries.

### Tests for User Story 10
- [X] T068 [P] [US10] Create Vitest tests for unified transaction querying, visual document lineage tree, and reversal posting in `src/test/transactions/transactions-audit.spec.ts`

### Implementation for User Story 10
- [X] T069 [P] [US10] Implement Unified Transactions Query Service in `src/modules/transactions/services/transactions-query.service.ts`
- [X] T070 [US10] Implement Transaction Reversal Service in `src/modules/transactions/services/transaction-reversal.service.ts`
- [X] T071 [US10] Implement server functions for transactions dashboard and reversals in `src/modules/transactions/api/transactions.api.ts`
- [X] T072 [P] [US10] Implement Transaction Table, Filter Toolbar, and Document Lineage Tree components in `src/modules/transactions/components/TransactionTable.tsx`, `src/modules/transactions/components/TransactionFilters.tsx`, and `src/modules/transactions/components/DocumentLineageTree.tsx`
- [X] T073 [US10] Implement Unified Transactions Dashboard and Transaction Detail routes in `src/routes/transactions/index.tsx` and `src/routes/transactions/$transactionId.tsx`

**Checkpoint**: User Story 10 functional. All enterprise transactions are searchable and visually traceable across their full document lifecycles with counter-reversal support.

---

## Phase 13: User Story 11 - Transaction Financial & Inventory Reconciliation Reporting (Priority: P3)

**Goal**: Provide automated reconciliation tools that verify mathematical consistency between `inventory_ledger_entries` and live `stock_balances` to detect drift, and cross-reference payment receipts with invoice settlements.

**Independent Test**: Run Inventory Ledger Reconciliation for Warehouse W1, verify that sum of all ledger movements matches current `quantity_on_hand` for all items, and generate a discrepancy report if any manual data corruption is simulated.

### Tests for User Story 11
- [X] T074 [P] [US11] Create Vitest tests for stock balance vs ledger discrepancy detection, payment reconciliation, and variance reporting in `src/test/transactions/reconciliation.spec.ts`

### Implementation for User Story 11
- [X] T075 [US11] Implement Reconciliation Service in `src/modules/transactions/services/reconciliation.service.ts`
- [X] T076 [US11] Implement server functions for inventory and financial reconciliation in `src/modules/transactions/api/reconciliation.api.ts`
- [X] T077 [P] [US11] Implement Reconciliation Discrepancy Dashboard in `src/modules/transactions/components/ReconciliationDashboard.tsx`
- [X] T078 [US11] Implement Reconciliation route in `src/routes/transactions/reconciliation.tsx`

**Checkpoint**: User Story 11 functional. Automated reconciliation detects any mathematical drift between physical stock balances, ledgers, and financial payment records.

---

## Phase 14: Polish & Cross-Cutting Concerns

**Purpose**: System-wide hardening, event outbox verification, performance optimization, and end-to-end integration validation.

- [X] T079 [P] Verify Outbox event publishing for `sales.invoice.posted`, `payment.completed`, `sales.return.posted` in `src/modules/transactions/services/transaction-events.service.ts`
- [X] T080 [P] Run and verify complete 38 mandatory test scenarios via Vitest
- [X] T081 [P] Ensure zero floating-point arithmetic across all financial calculations using `decimal.js`
- [X] T082 Run quickstart validation and verify end-to-end POS checkout, return, exchange, and transfer flows in development runtime

---

## Dependencies & Execution Sequence

```mermaid
flowchart TD
    Setup["Phase 1: Setup (T001-T004)"] --> Foundation["Phase 2: Foundation (T005-T011)"]
    Foundation --> US1["US1: POS Checkout 🎯 MVP (T012-T020)"]
    Foundation --> US9["US9: Sequences & Printing (T062-T067)"]
    US1 --> US3["US3: POS Sessions (T029-T033)"]
    US1 --> US4["US4: Sales Returns (T034-T039)"]
    US4 --> US5["US5: Product Exchanges (T040-T044)"]
    Foundation --> US2["US2: Sales Orders & Split Fulfillment (T021-T028)"]
    Foundation --> US6["US6: Purchase Returns (T045-T049)"]
    Foundation --> US7["US7: Stock Transfers In-Transit (T050-T054)"]
    US1 & US2 --> US8["US8: Payments & Allocations (T055-T061)"]
    US1 & US2 & US4 & US6 & US7 --> US10["US10: Unified Audit Dashboard (T068-T073)"]
    US8 & US10 --> US11["US11: Reconciliation (T074-T078)"]
    US11 --> Polish["Phase 14: Polish & E2E Validation (T079-T082)"]
```

---

## Parallel Execution Opportunities

- **Phase 1 (Setup)**: T002, T003, T004 can run in parallel.
- **Phase 2 (Foundation)**: T008, T009, T010, T011 can run in parallel after T005-T007 migrations are applied.
- **Across Stories (after Phase 2)**:
  - **POS Team**: User Story 1 (POS Checkout) & User Story 3 (Drawer Sessions).
  - **B2B Sales Team**: User Story 2 (Sales Orders & Split Fulfillment).
  - **Returns & Exchanges Team**: User Story 4 (Returns) & User Story 5 (Exchanges).
  - **Purchasing & Logistics Team**: User Story 6 (Purchase Returns) & User Story 7 (Stock Transfers).
  - **Printing & Sequences Team**: User Story 9 (Document Numbering & Layouts).

