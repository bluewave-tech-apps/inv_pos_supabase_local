# Tasks: Purchase Order & Purchase Receive Management Module

**Input**: Design documents from `specs/008-purchase-order-receiving/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Feature 001-007 foundation migrations applied, pnpm installed.  
**Tests**: Vitest tests included per specification acceptance criteria and TDD workflow.  
**Organization**: Tasks are grouped strictly by user story to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US10]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project structure initialization, domain types, and foundational dependencies.

- [X] T001 Initialize Purchasing module directory structure and module barrel exports in `src/modules/purchasing/index.ts`
- [X] T002 [P] Create purchasing domain TypeScript types, enums, and DTOs in `src/modules/purchasing/types/purchasing.types.ts`
- [X] T003 [P] Create purchasing configuration and default settings schema in `src/modules/purchasing/schemas/purchasing-settings.schema.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, PostgreSQL check constraints, write-once immutability triggers, and Supabase RLS policies that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against the local Supabase PostgreSQL instance.

- [X] T004 Define Prisma schema definitions for Supplier, Purchase Order, and Purchase Receipt models in `prisma/schema.prisma`
- [X] T005 Create baseline SQL migration for `suppliers`, `supplier_contacts`, and `supplier_product_pricing` in `prisma/migrations/20261109000000_suppliers_foundation/migration.sql`
- [X] T006 Create SQL migration for `purchase_orders`, `purchase_order_lines`, `purchase_order_approvals`, `purchase_order_revisions`, `purchase_receipts`, `purchase_receipt_lines`, `purchase_receipt_inspections`, `purchase_receipt_tracking_items`, `purchase_receipt_reversals`, `purchase_receipt_reversal_lines`, `purchase_price_variances`, and `purchasing_settings` with database CHECK constraints in `prisma/migrations/20261109000001_purchasing_module_foundation/migration.sql`
- [X] T007 Implement PostgreSQL triggers for posted receipt immutability and quantity reconciliation validation in `prisma/migrations/20261109000001_purchasing_module_foundation/migration.sql`
- [X] T008 Implement Row-Level Security (RLS) policies and security-definer helpers for purchasing tables in `prisma/migrations/20261109000002_purchasing_rls_and_permissions/migration.sql`
- [X] T009 [P] Register Purchasing screens and permissions in `src/modules/rbac/registry/screens.registry.ts` and `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T010 [P] Implement base Zod validation schemas for purchase order lines and header operations in `src/modules/purchasing/schemas/purchase-order.schema.ts`
- [X] T011 [P] Implement base Zod validation schemas for goods receipt lines and dock receiving in `src/modules/purchasing/schemas/purchase-receipt.schema.ts`

**Checkpoint**: Foundation ready — database schema, constraints, immutability triggers, and base schemas validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Multi-Line Purchase Order Creation & Commercial Commitment (Priority: P1) 🎯 MVP

**Goal**: Enable procurement staff to draft and submit multi-line Purchase Orders for approved suppliers strictly assigned to one branch and one warehouse, with UOM conversions, line discounts, Egyptian taxes, and financial calculations.

**Independent Test**: Can be tested by creating a draft PO for Supplier S1, Branch B1, and Warehouse W1 containing two lines (Product P1 in Carton UOM, Product P2 in Piece UOM), verifying calculation of subtotal, discounts, taxes, and grand total, and verifying that the PO remains in `DRAFT` status without affecting inventory.

### Tests for User Story 1
- [X] T012 [P] [US1] Create unit tests for PO line price calculation, discounts, Egyptian tax computation, and single-warehouse validation in `src/test/purchasing/purchase-order-creation.spec.ts`

### Implementation for User Story 1
- [X] T013 [P] [US1] Implement supplier price lookup and catalog pricing service in `src/modules/purchasing/services/supplier-pricing.service.ts`
- [X] T014 [US1] Implement Purchase Order drafting, line validation, and financial calculation service in `src/modules/purchasing/services/purchase-order.service.ts`
- [X] T015 [US1] Implement server functions for PO creation, line updates, and draft management in `src/modules/purchasing/api/purchase-orders.api.ts`
- [X] T016 [P] [US1] Implement Zustand store for multi-line Purchase Order creation wizard in `src/modules/purchasing/stores/purchase-order.store.ts`
- [X] T017 [P] [US1] Implement PurchaseOrderLineItemsTable and LineItemForm components in `src/modules/purchasing/components/orders/PurchaseOrderLineItemsTable.tsx`
- [X] T018 [P] [US1] Implement PurchaseOrderFinancialSummary component with discounts and taxes in `src/modules/purchasing/components/orders/PurchaseOrderFinancialSummary.tsx`
- [X] T019 [US1] Implement Create Purchase Order screen and route in `src/routes/purchasing/orders/create.tsx`
- [X] T020 [US1] Implement Purchase Order List view with filters and pagination in `src/routes/purchasing/orders/index.tsx`

**Checkpoint**: User Story 1 functional and independently testable. Purchase Orders can be drafted, validated, calculated, and listed.

---

## Phase 4: User Story 2 - Configurable Multi-Tier Purchase Order Approval Workflow (Priority: P1)

**Goal**: Support structured approval workflows where designated procurement approvers review, approve, reject, or return submitted POs for correction with audit comments.

**Independent Test**: Submit a PO for approval, log in as designated approver, approve the PO, verify status becomes `APPROVED`, approval audit log is created, and the PO becomes selectable for receiving.

### Tests for User Story 2
- [X] T021 [P] [US2] Create integration tests for PO submission, approval thresholds, rejection, and return for correction in `src/test/purchasing/purchase-order-approval.spec.ts`

### Implementation for User Story 2
- [X] T022 [US2] Implement PO approval state transitions, approver validation, and comments logging in `src/modules/purchasing/services/purchase-order.service.ts`
- [X] T023 [US2] Implement server functions for PO submission, approval, rejection, and return for correction in `src/modules/purchasing/api/purchase-orders.api.ts`
- [X] T024 [P] [US2] Implement POApprovalDialog and RejectionModal components in `src/modules/purchasing/components/orders/POApprovalDialog.tsx`
- [X] T025 [P] [US2] Implement POApprovalHistoryTimeline component in `src/modules/purchasing/components/orders/POApprovalHistoryTimeline.tsx`
- [X] T026 [US2] Implement Purchase Order Details & Approval screen in `src/routes/purchasing/orders/$orderId.tsx`

**Checkpoint**: User Story 2 functional. Approved POs are locked from edits and eligible for receiving; rejected/returned POs follow the state machine.

---

## Phase 5: User Story 3 - Purchase Receiving with Receiving UOM & Approved Conversion (Priority: P1)

**Goal**: Allow warehouse receivers to initiate a Goods Receipt against an approved PO, view remaining balances, and receive goods in alternate approved UOMs with exact Base UOM normalization.

**Independent Test**: Select an approved PO for 10 Cartons (1 Carton = 24 Pieces; 240 Pieces total), receive 120 Pieces, verify Received Base Quantity = 120, remaining base quantity = 120, remaining PO quantity = 5 Cartons, and draft receipt is saved.

### Tests for User Story 3
- [X] T027 [P] [US3] Create unit and integration tests for UOM conversion snapshotting, fractional check, and remaining quantity calculation in `src/test/purchasing/purchase-receiving-uom.spec.ts`

### Implementation for User Story 3
- [X] T028 [US3] Implement goods receipt creation, PO remaining quantity lookup, and UOM conversion validation in `src/modules/purchasing/services/purchase-receive.service.ts`
- [X] T029 [US3] Implement server functions for receipt draft creation and PO lines remaining balance queries in `src/modules/purchasing/api/purchase-receiving.api.ts`
- [X] T030 [P] [US3] Implement Zustand store for goods receiving session and dock scanning in `src/modules/purchasing/stores/purchase-receive.store.ts`
- [X] T031 [P] [US3] Implement GoodsReceivingLinesTable component with UOM conversion selector in `src/modules/purchasing/components/receiving/GoodsReceivingLinesTable.tsx`
- [X] T032 [US3] Implement Create Purchase Receipt view against approved PO in `src/routes/purchasing/receipts/create.tsx`
- [X] T033 [US3] Implement Purchase Receipts List view with warehouse filtering in `src/routes/purchasing/receipts/index.tsx`

**Checkpoint**: User Story 3 functional. Inbound deliveries can be recorded in any approved UOM, correctly calculating remaining PO quantities.

---

## Phase 6: User Story 4 - Quality Inspection & Granular Goods Classification (Priority: P1)

**Goal**: Perform optional or mandatory quality inspections classifying delivered goods into Accepted, Damaged Stock, Damaged Rejected, Rejected, and Quarantine buckets with strict mathematical reconciliation.

**Independent Test**: Receive 100 units of an item requiring inspection, classify 80 as Accepted, 10 as Damaged Stock, 5 as Damaged Rejected, and 5 as Quarantine; verify $80 + 10 + 5 + 5 = 100$ reconciles and uninspected goods cannot be posted.

### Tests for User Story 4
- [X] T034 [P] [US4] Create unit tests for 5-way classification reconciliation (`Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine = Received`) in `src/test/purchasing/quality-inspection.spec.ts`

### Implementation for User Story 4
- [X] T035 [P] [US4] Implement quality inspection validation schemas and reconciliation constraint validator in `src/modules/purchasing/schemas/quality-inspection.schema.ts`
- [X] T036 [US4] Implement Quality Inspection service for defect classification, reason code assignment, and QA certification in `src/modules/purchasing/services/quality-inspection.service.ts`
- [X] T037 [US4] Implement server functions for recording line inspections and retrieving inspection history in `src/modules/purchasing/api/quality-inspections.api.ts`
- [X] T038 [P] [US4] Implement QualityInspectionModal and DefectClassificationMatrix components in `src/modules/purchasing/components/inspection/QualityInspectionModal.tsx`
- [X] T039 [US4] Integrate quality inspection step into the goods receiving workflow in `src/routes/purchasing/receipts/$receiptId.tsx`

**Checkpoint**: User Story 4 functional. Defective and quarantine items are rigorously classified with 100% quantity reconciliation.

---

## Phase 7: User Story 5 - Atomic Inventory Posting & Purchase Order Fulfillment Recalculation (Priority: P1)

**Goal**: Post an inspected, approved Goods Receipt through the central `StockPostingEngine` using pessimistic row-level locking (`SELECT ... FOR UPDATE`), updating stock balances, inserting immutable ledger entries, and updating PO fulfillment status without negative stock.

**Independent Test**: Post an approved receipt of 50 units (45 Accepted, 5 Damaged Stock); verify on-hand increases by 50 (45 `AVAILABLE`, 5 `DAMAGED`), two immutable ledger entries are inserted with source `PURCHASE_RECEIPT`, PO received quantity updates by 50, and PO status becomes `PARTIALLY_RECEIVED`.

### Tests for User Story 5
- [X] T040 [P] [US5] Create concurrency and atomic posting integration tests verifying `StockPostingEngine` delegation and PO fulfillment recalculation in `src/test/purchasing/stock-posting-integration.spec.ts`

### Implementation for User Story 5
- [X] T041 [US5] Implement atomic posting workflow delegating Accepted, Damaged Stock, and Quarantine units to `StockPostingEngine` with deterministic row locking in `src/modules/purchasing/services/purchase-receive.service.ts`
- [X] T042 [US5] Implement PO fulfillment state recalculator (`PARTIALLY_RECEIVED` vs `FULLY_RECEIVED`) in `src/modules/purchasing/services/purchase-order.service.ts`
- [X] T043 [US5] Implement server function for atomic receipt posting with idempotency check in `src/modules/purchasing/api/purchase-receiving.api.ts`
- [X] T044 [P] [US5] Implement ReceiptPostingConfirmationDialog and LedgerMovementPreview components in `src/modules/purchasing/components/receiving/ReceiptPostingConfirmationDialog.tsx`
- [X] T045 [US5] Integrate receipt posting action and fulfillment progress bar in `src/routes/purchasing/receipts/$receiptId.tsx`

**Checkpoint**: Core Procurement & Receiving Loop Complete (MVP Milestone). Goods can be ordered, approved, received, inspected, and posted to inventory with full ledger and balance integrity.

---

## Phase 8: User Story 6 - Actual Supplier Price Variance Tracking & Historical Price Intelligence (Priority: P2)

**Goal**: Capture actual vendor delivery prices differing from the PO price, calculate normalized price variance, and record price history without altering baseline PO prices or inventory valuation.

**Independent Test**: Receive a PO line ordered at 50.00 EGP, enter delivery price of 52.50 EGP; verify variance of +2.50 EGP (+5%) is recorded in `purchase_price_variances`, baseline PO price remains 50.00 EGP, and inventory valuation uses 50.00 EGP.

### Tests for User Story 6
- [X] T046 [P] [US6] Create unit and integration tests for supplier price variance calculation normalized to Base UOM in `src/test/purchasing/price-variance.spec.ts`

### Implementation for User Story 6
- [X] T047 [US6] Implement price variance calculation and audit recording service in `src/modules/purchasing/services/supplier-pricing.service.ts`
- [X] T048 [US6] Implement server functions for querying price variance logs and historical pricing in `src/modules/purchasing/api/supplier-pricing.api.ts`
- [X] T049 [P] [US6] Implement PriceVarianceAlertBadge and PriceVarianceTable components in `src/modules/purchasing/components/reports/PriceVarianceTable.tsx`
- [X] T050 [US6] Implement Purchase Price Variance Report route in `src/routes/purchasing/reports/price-variance.tsx`

**Checkpoint**: User Story 6 functional. Vendor price discrepancies are transparently captured for procurement intelligence and audit.

---

## Phase 9: User Story 7 - Controlled Goods Receipt Reversal & Correction Workflow (Priority: P2)

**Goal**: Support full or partial reversals of posted receipts with mandatory reason codes, stock availability validation preventing negative inventory, and compensating ledger entries.

**Independent Test**: Post a receipt of 50 units, execute partial reversal of 10 units; verify on-hand decreases by 10, compensating ledger entry (`INVENTORY_REVERSAL`, `direction: OUT`) is created, PO remaining quantity increases by 10, and reversal is rejected if current available stock < 10.

### Tests for User Story 7
- [X] T051 [P] [US7] Create integration tests for receipt reversals, warehouse available stock pre-flight check, and negative stock prevention in `src/test/purchasing/receipt-reversal.spec.ts`

### Implementation for User Story 7
- [X] T052 [P] [US7] Implement receipt reversal Zod schemas and validation rules in `src/modules/purchasing/schemas/receipt-reversal.schema.ts`
- [X] T053 [US7] Implement Receipt Reversal service verifying current available stock and delegating compensating ledger entries to `StockPostingEngine` in `src/modules/purchasing/services/receipt-reversal.service.ts`
- [X] T054 [US7] Implement server functions for creating and posting receipt reversals in `src/modules/purchasing/api/receipt-reversals.api.ts`
- [X] T055 [P] [US7] Implement ReceiptReversalDialog component with real-time stock balance check in `src/modules/purchasing/components/reversals/ReceiptReversalDialog.tsx`
- [X] T056 [US7] Integrate reversal history and action into receipt details view in `src/routes/purchasing/receipts/$receiptId.tsx`

**Checkpoint**: User Story 7 functional. Erroneous receipts can be reversed safely without modifying immutable historical ledger entries.

---

## Phase 10: User Story 8 - Batch Tracking & Serial Number Registration during Receiving (Priority: P2)

**Goal**: Register batch numbers, manufacture dates, expiry dates, and unique serial numbers during goods receiving for tracked products, validating company-wide serial uniqueness.

**Independent Test**: Receive 5 serial-tracked units and 50 batch-tracked units; verify 5 unique serial numbers and 1 batch with valid expiry date are captured, duplicate serials are rejected, and quantities balance.

### Tests for User Story 8
- [X] T057 [P] [US8] Create unit tests for batch expiry validation and company-wide serial uniqueness during receiving in `src/test/purchasing/batch-serial-tracking.spec.ts`

### Implementation for User Story 8
- [X] T058 [US8] Implement batch and serial registration validation and creation service in `src/modules/purchasing/services/purchase-receive.service.ts`
- [X] T059 [P] [US8] Implement BatchSerialEntryModal and SerialScannerInput components in `src/modules/purchasing/components/receiving/BatchSerialEntryModal.tsx`
- [X] T060 [US8] Integrate batch/serial entry into goods receiving interface in `src/routes/purchasing/receipts/create.tsx`

**Checkpoint**: User Story 8 functional. High-value and perishable inventory tracking is established at the moment of warehouse entry.

---

## Phase 11: User Story 9 - Purchase Order Revision & Controlled Modification Post-Approval (Priority: P3)

**Goal**: Create formal revisions of approved POs when commercial terms change, preserving immutable previous versions in `purchase_order_revisions` and re-locking receiving until re-approved.

**Independent Test**: Take approved PO with 0 receipts, initiate revision changing ordered quantity from 100 to 120; verify Revision 2 is created, Revision 1 snapshot is archived, and receiving is locked until Revision 2 is approved.

### Tests for User Story 9
- [X] T061 [P] [US9] Create integration tests for PO revision snapshotting, received quantity floor validation, and re-approval workflow in `src/test/purchasing/purchase-order-revision.spec.ts`

### Implementation for User Story 9
- [X] T062 [US9] Implement PO revisioning service creating historical snapshot in `purchase_order_revisions` and re-locking receiving in `src/modules/purchasing/services/purchase-order.service.ts`
- [X] T063 [US9] Implement server function for PO revision initiation and submission in `src/modules/purchasing/api/purchase-orders.api.ts`
- [X] T064 [P] [US9] Implement PORevisionHistoryModal and RevisionDiffViewer components in `src/modules/purchasing/components/orders/PORevisionHistoryModal.tsx`
- [X] T065 [US9] Integrate revision actions into Purchase Order view in `src/routes/purchasing/orders/$orderId.tsx`

**Checkpoint**: User Story 9 functional. Commercial changes post-approval follow strict audit versioning.

---

## Phase 12: User Story 10 - Purchasing Intelligence, Variance Analytics & Operational Reporting (Priority: P3)

**Goal**: Provide executive and operational dashboards covering PO fulfillment, pending receipts, supplier on-time delivery scores, price variance analysis, and damaged goods breakdowns.

**Independent Test**: Generate Supplier Delivery Performance and Price Variance reports; verify on-time delivery rates, damage percentages, supplier rejection totals, and net price variance amounts match underlying posted records.

### Tests for User Story 10
- [X] T066 [P] [US10] Create unit and aggregation tests for dashboard KPIs, supplier delivery scores, and damaged goods analytics in `src/test/purchasing/purchasing-reports.spec.ts`

### Implementation for User Story 10
- [X] T067 [US10] Implement Purchasing Analytics & Reporting service computing KPIs, delivery rates, and vendor scorecards in `src/modules/purchasing/services/purchasing-reports.service.ts`
- [X] T068 [US10] Implement server functions for purchasing dashboard KPIs and report queries in `src/modules/purchasing/api/purchasing-reports.api.ts`
- [X] T069 [P] [US10] Implement PurchasingDashboardKPICards and DeliveryPerformanceChart components in `src/modules/purchasing/components/dashboard/PurchasingDashboardKPICards.tsx`
- [X] T070 [P] [US10] Implement SupplierPerformanceTable and DamagedGoodsReportTable components in `src/modules/purchasing/components/reports/SupplierPerformanceTable.tsx`
- [X] T071 [US10] Implement Purchasing Dashboard and Reports routes in `src/routes/purchasing/dashboard.tsx` and `src/routes/purchasing/reports/index.tsx`

**Checkpoint**: User Story 10 functional. Complete procurement visibility and supplier performance scorecarding available.

---

## Phase 13: Polish & Cross-Cutting Concerns

**Purpose**: System settings configuration, audit logging, database indexing verification, and end-to-end regression testing.

- [X] T072 [P] Implement purchasing system settings configuration UI and server functions in `src/routes/purchasing/settings.tsx`
- [X] T073 [P] Add audit logging for sensitive purchasing events (reversals, approvals, price variances) in `src/modules/purchasing/services/purchasing-audit.service.ts`
- [X] T074 Verify all PostgreSQL composite indexes and query plans for high-volume receiving in `prisma/migrations/20261109000001_purchasing_module_foundation/migration.sql`
- [X] T075 Run full test suite (`pnpm test src/test/purchasing/`) and typecheck (`pnpm typecheck`) to ensure zero errors and clean build

---

## Dependencies & Completion Order

```mermaid
flowchart TD
    Setup["Phase 1: Setup (T001-T003)"] --> Foundation["Phase 2: Foundational (T004-T011)"]
    Foundation --> US1["Phase 3: PO Creation [US1] (T012-T020)"]
    US1 --> US2["Phase 4: PO Approval [US2] (T021-T026)"]
    US2 --> US3["Phase 5: Purchase Receiving [US3] (T027-T033)"]
    US3 --> US4["Phase 6: Quality Inspection [US4] (T034-T039)"]
    US4 --> US5["Phase 7: Atomic Posting [US5] (T040-T045)"]
    
    US5 --> US6["Phase 8: Price Variance [US6] (T046-T050)"]
    US5 --> US7["Phase 9: Receipt Reversals [US7] (T051-T056)"]
    US5 --> US8["Phase 10: Batch & Serial [US8] (T057-T060)"]
    US2 --> US9["Phase 11: PO Revisions [US9] (T061-T065)"]
    
    US5 --> US10["Phase 12: Purchasing Reports [US10] (T066-T071)"]
    
    US6 --> Polish["Phase 13: Polish & Verification (T072-T075)"]
    US7 --> Polish
    US8 --> Polish
    US9 --> Polish
    US10 --> Polish
```

### Critical Path:
`Setup` → `Foundational` → `US1 (PO Creation)` → `US2 (PO Approval)` → `US3 (Receiving)` → `US4 (Inspection)` → `US5 (Stock Posting Engine) [MVP Delivery]` → `US6/US7/US8/US9/US10` → `Polish`.

---

## Parallel Execution Examples

- **Foundational Phase**:
  - `T009` (RBAC registration), `T010` (PO schemas), and `T011` (Receipt schemas) can execute in parallel once `T006` migration is drafted.
- **User Story 1**:
  - `T012` (Unit tests), `T013` (Supplier pricing), `T016` (Zustand store), `T017` (Line items table), and `T018` (Financial summary) can develop in parallel.
- **User Story 2**:
  - `T021` (Approval tests), `T024` (Approval dialog), and `T025` (Approval timeline) can develop in parallel.
- **Post-MVP Tracks**:
  - Once User Story 5 (MVP) is deployed, Track A (`US6: Price Variance`), Track B (`US7: Reversals`), Track C (`US8: Batch/Serial`), Track D (`US9: Revisions`), and Track E (`US10: Reports`) can be developed simultaneously across separate feature branches or developers without merge conflicts.

---

## Implementation Strategy

1. **Phase 1 & 2: Structural Integrity First**: Ensure database tables, constraints (`received = accepted + damaged + rejected + quarantine`), triggers, and RLS policies are active and tested on the database engine.
2. **Phase 3-7: MVP Core Loop**: Focus on getting an order drafted, approved, received at dock, inspected, and posted to inventory with immutable ledger entries. This establishes immediate business value.
3. **Phase 8-10: Accounting & Traceability Hardening**: Layer on supplier price variance tracking, controlled reversals with available stock pre-flight checks, and batch/serial registration.
4. **Phase 11-13: Revisions & Analytics**: Enable formal revisioning post-approval, executive KPI dashboards, delivery performance reports, and system configuration.

