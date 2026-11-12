# Tasks: Inventory Balance Transfer Module – Enterprise ERP

**Input**: Design documents from `specs/011-inventory-transfers/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features 001–010 applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated tests with Vitest included for all 20 business scenarios, concurrency race conditions, and ABAC security checks.  
**Organization**: Tasks are strictly grouped by user story (US1 through US11) to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US11]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, and domain types.

- [X] T001 Initialize Inventory Balance Transfer module directories (`src/modules/transfers/api/`, `src/modules/transfers/components/`, `src/modules/transfers/schemas/`, `src/modules/transfers/services/`, `src/modules/transfers/stores/`, `src/modules/transfers/types/`) and barrel export in `src/modules/transfers/index.ts`
- [X] T002 [P] Create comprehensive transfers domain TypeScript interfaces and enumerations matching contracts in `src/modules/transfers/types/transfer.types.ts`
- [X] T003 [P] Implement transfer status timeline and audit logging helper service in `src/modules/transfers/services/transfer-audit.service.ts`
- [X] T004 [P] Implement numeric calculation helpers for transfer quantities, UOM conversions, and valuation using `decimal.js` in `src/modules/transfers/utils/transfer-math.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, additive migrations, PostgreSQL constraints, Supabase RLS policies, RBAC catalog registrations, and virtual transit warehouse configuration that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against PostgreSQL.

- [X] T005 Define extended Prisma schema models (`InventoryTransfer`, `InventoryTransferItem`, `InventoryTransferPicking`, `InventoryTransferPickingItem`, `InventoryTransferDispatch`, `InventoryTransferDispatchItem`, `InventoryTransferReceipt`, `InventoryTransferReceiptItem`, `InventoryTransferException`, `InventoryTransferStatusHistory`, `InventoryTransferSetting`) and relations in `prisma/schema.prisma`
- [X] T006 Create SQL migration for inventory transfer tables, foreign keys, unique constraints, and partial indexes in `prisma/migrations/20261110000008_inventory_transfers_foundation/migration.sql`
- [X] T007 Implement Supabase Row-Level Security (RLS) policies and security helper functions for transfer tables in `prisma/migrations/20261110000009_inventory_transfers_rls/migration.sql`
- [X] T008 [P] Register Inventory Transfers screens and views in `src/modules/rbac/registry/screens.registry.ts`
- [X] T009 [P] Register granular `transfers.*` permission catalog entries (`transfers.request.*`, `transfers.approval.*`, `transfers.picking.*`, `transfers.dispatch.*`, `transfers.receiving.*`, `transfers.exception.*`, `transfers.cost.*`, `transfers.settings.*`) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T010 [P] Implement Transfer Settings Service to initialize and manage the company-wide Virtual Transit Warehouse in `src/modules/transfers/services/transfer-settings.service.ts`
- [X] T011 [P] Seed the default company-wide Virtual Transit Warehouse and transfer configuration in `prisma/seeds/transfer-settings.seed.ts`

**Checkpoint**: Foundation ready — database schema, constraints, RLS policies, transit warehouse setting, and permissions validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Multi-Tier Transfer Request Creation & Approval (Priority: P1) 🎯 MVP

**Goal**: Branch inventory coordinators draft transfer requests between valid warehouses, verify real-time available stock, input requested quantities/UOM, and submit them into an approval engine enforcing separation of duties, stock availability re-validation, and multi-tier approval thresholds.

**Independent Test**: Draft a transfer request for 100 units from Central to Branch warehouse, submit for approval, have an independent approver review and approve it, and verify that: (1) status transitions `DRAFT` -> `PENDING_APPROVAL` -> `APPROVED`; (2) stock availability is validated; (3) self-approval is blocked; and (4) approval history log is created.

### Tests for User Story 1
- [X] T012 [P] [US1] Create Vitest tests for transfer request draft creation, submission validation, approval routing, separation of duties, and rejection in `src/test/transfers/transfer-requests-approval.spec.ts`

### Implementation for User Story 1
- [X] T013 [P] [US1] Implement Zod validation schemas for transfer request creation, draft updates, submission, and approval in `src/modules/transfers/schemas/transfer-request.schema.ts`
- [X] T014 [US1] Implement Transfer Request Service (create draft, update draft, submit, cancel) in `src/modules/transfers/services/transfer-request.service.ts`
- [X] T015 [US1] Implement Transfer Approval Service evaluating approval policies, separation of duties, and multi-tier thresholds in `src/modules/transfers/services/transfer-approval.service.ts`
- [X] T016 [US1] Implement server functions for transfer requests and approvals in `src/modules/transfers/api/transfer-requests.api.ts`
- [X] T017 [P] [US1] Implement Zustand store for transfer request drafting and line item management in `src/modules/transfers/stores/transfer-draft.store.ts`
- [X] T018 [P] [US1] Implement Transfer Request Creation Form component with live stock verification in `src/modules/transfers/components/TransferCreateForm.tsx`
- [X] T019 [P] [US1] Implement Transfer Approval Queue component with approve/reject/return modals in `src/modules/transfers/components/TransferApprovalQueue.tsx`
- [X] T020 [US1] Implement Transfer List, Create, and Approval routes in `src/routes/inventory/transfers/index.tsx`, `src/routes/inventory/transfers/new.tsx`, and `src/routes/inventory/transfers/approvals.tsx`

**Checkpoint**: User Story 1 functional and independently testable (MVP). Users can create transfer requests, submit them, and authorized managers can approve or reject them.

---

## Phase 4: User Story 2 - Automated Stock Reservation on Approval & Safe Cancellation (Priority: P1)

**Goal**: Automatically calculate available stock (`Available = On Hand - Reserved`) and reserve approved quantities at the source warehouse upon final approval using the enterprise reservation engine, preventing concurrent over-reservation, and safely releasing reservations if cancelled prior to dispatch.

**Independent Test**: Approve a transfer for 70 units when available stock is 100, verifying that `quantity_reserved` becomes 70 and `available` becomes 30 without changing `quantity_on_hand`; verify that two concurrent approvals for 40 units fail when available stock is 50; and verify that pre-dispatch cancellation releases the reservation.

### Tests for User Story 2
- [X] T021 [P] [US2] Create Vitest tests for automated reservation on approval, concurrent row-locking race conditions, and pre-dispatch reservation release in `src/test/transfers/transfer-reservations.spec.ts`

### Implementation for User Story 2
- [X] T022 [US2] Implement Transfer Reservation Service integrating with `StockReservationsService` in `src/modules/transfers/services/transfer-reservation.service.ts`
- [X] T023 [US2] Integrate atomic stock reservation trigger into `TransferApprovalService.approveTransfer()` with pessimistic balance row locking
- [X] T024 [US2] Implement Pre-Dispatch Cancellation Handler releasing stock reservations in `src/modules/transfers/services/transfer-cancellation.service.ts`
- [X] T025 [P] [US2] Implement Transfer Cancellation Dialog component with mandatory reason in `src/modules/transfers/components/TransferCancelDialog.tsx`
- [X] T026 [US2] Implement server functions for transfer reservation inspection and cancellation in `src/modules/transfers/api/transfer-reservations.api.ts`

**Checkpoint**: User Story 2 functional. Approved transfers guarantee stock reservation without premature balance deduction, with full concurrency race-condition protection.

---

## Phase 5: User Story 3 - Warehouse Picking with Barcode, Batch, and Serial Verification (Priority: P1)

**Goal**: Enable warehouse supervisors to create picking orders, assign pickers, view bin locations, scan product barcodes, verify batch expiration dates, and scan serial numbers, recording physical staging without premature stock balance deduction.

**Independent Test**: Open an approved transfer for 20 units of a serialized and batch-tracked item, scan barcodes, select valid batches, scan 20 unique serial numbers, complete the picking session, and verify that: (1) picked items and serials are recorded; (2) physical stock on hand is NOT deducted; (3) reservations remain active; and (4) status transitions to `PICKED`.

### Tests for User Story 3
- [X] T027 [P] [US3] Create Vitest tests for picking task creation, picker assignment, barcode validation, batch verification, and serial scanning in `src/test/transfers/transfer-picking.spec.ts`

### Implementation for User Story 3
- [X] T028 [P] [US3] Implement Zod validation schemas for picking tasks, barcode scans, and serial assignments in `src/modules/transfers/schemas/transfer-picking.schema.ts`
- [X] T029 [US3] Implement Transfer Picking Service in `src/modules/transfers/services/transfer-picking.service.ts`
- [X] T030 [US3] Implement server functions for picking operations and item scanning in `src/modules/transfers/api/transfer-pickings.api.ts`
- [X] T031 [P] [US3] Implement Zustand store for warehouse picker scanning sessions in `src/modules/transfers/stores/transfer-picking.store.ts`
- [X] T032 [P] [US3] Implement Picking Workspace component with barcode scanner, bin recommendations, and batch/serial pickers in `src/modules/transfers/components/TransferPickingWorkspace.tsx`
- [X] T033 [US3] Implement Picking Tasks route in `src/routes/inventory/transfers/picking/$transferId.tsx`

**Checkpoint**: User Story 3 functional. Pickers can physically stage stock with barcode and batch/serial verification without corrupting stock balances.

---

## Phase 6: User Story 4 - Dispatch Posting & Atomic Stock Relocation to Virtual Transit Warehouse (Priority: P1)

**Goal**: Dispatch officers confirm picked quantities, record carrier, driver, and vehicle manifest details, and post dispatch, atomically deducting source warehouse physical stock, releasing reservations, and increasing Virtual Transit Warehouse stock with full inventory ledger entries and preserved unit cost.

**Independent Test**: Post dispatch for 50 units (unit cost $20) from Source Warehouse W1 to Transit Warehouse TW, and verify that: (1) W1 `quantity_on_hand` decreases by 50; (2) W1 `quantity_reserved` decreases by 50; (3) TW `quantity_on_hand` increases by 50; (4) immutable ledger entries are posted; (5) unit cost ($20) is preserved; (6) duplicate network retry with same idempotency key is safely deduplicated; and (7) POS sales against TW are blocked.

### Tests for User Story 4
- [X] T034 [P] [US4] Create Vitest tests for atomic dispatch posting, stock relocation to virtual transit, reservation release, ledger entries, idempotency, and valuation preservation in `src/test/transfers/transfer-dispatch.spec.ts`

### Implementation for User Story 4
- [X] T035 [P] [US4] Implement Zod validation schemas for dispatch posting, carrier metadata, and manifest numbers in `src/modules/transfers/schemas/transfer-dispatch.schema.ts`
- [X] T036 [US4] Implement Transfer Dispatch Service coordinating atomic movement via `StockPostingEngine` in `src/modules/transfers/services/transfer-dispatch.service.ts`
- [X] T037 [US4] Implement server functions for dispatch posting and manifest generation in `src/modules/transfers/api/transfer-dispatches.api.ts`
- [X] T038 [P] [US4] Implement Dispatch Workspace component capturing carrier, driver, vehicle plate, tracking number, and dispatch lines in `src/modules/transfers/components/TransferDispatchWorkspace.tsx`
- [X] T039 [P] [US4] Implement Printable Shipping Manifest and Dispatch Note document layout in `src/modules/transfers/components/TransferDispatchDocument.tsx`
- [X] T040 [US4] Implement Dispatch route in `src/routes/inventory/transfers/dispatch/$transferId.tsx`

**Checkpoint**: User Story 4 functional. Stock atomically relocates from source warehouse to the company-wide Virtual Transit Warehouse upon dispatch posting.

---

## Phase 7: User Story 5 - Destination Receiving, Inspection & Stock Intake (Priority: P1)

**Goal**: Receiving officers at the destination warehouse inspect arriving deliveries, verify scanned barcodes and batch/serial numbers against the dispatch note, record good vs. damaged quantities, attach proof of receipt, and post receipt, moving verified goods into destination sellable stock and relieving Virtual Transit inventory.

**Independent Test**: Receive 50 units at Destination Warehouse W2, confirming 48 good units and 2 damaged units; post receipt and verify: (1) Transit Warehouse decreases by 50; (2) W2 sellable stock increases by 48; (3) W2 damaged/quarantine stock increases by 2; (4) ledger entries document the movements; and (5) over-receipt exceeding transit quantity is rejected.

### Tests for User Story 5
- [X] T041 [P] [US5] Create Vitest tests for goods receipt posting, good vs damaged stock segregation, transit inventory relief, and over-receipt validation in `src/test/transfers/transfer-receiving.spec.ts`

### Implementation for User Story 5
- [X] T042 [P] [US5] Implement Zod validation schemas for goods receipt, condition splitting, proof uploads, and bin assignment in `src/modules/transfers/schemas/transfer-receiving.schema.ts`
- [X] T043 [US5] Implement Transfer Receiving Service delegating stock intake to `StockPostingEngine` in `src/modules/transfers/services/transfer-receiving.service.ts`
- [X] T044 [US5] Implement server functions for goods receipt posting and document attachments in `src/modules/transfers/api/transfer-receipts.api.ts`
- [X] T045 [P] [US5] Implement Zustand store for receiving dock inspection in `src/modules/transfers/stores/transfer-receiving.store.ts`
- [X] T046 [P] [US5] Implement Receiving Workspace component with good/damaged quantity split, destination bin selector, and photo attachment uploader in `src/modules/transfers/components/TransferReceivingWorkspace.tsx`
- [X] T047 [US5] Implement Receiving route in `src/routes/inventory/transfers/receive/$transferId.tsx`

**Checkpoint**: User Story 5 functional. Destination warehouses can inspect, intake good units into sellable stock, quarantine damaged units, and relieve transit balances.

---

## Phase 8: User Story 6 - Partial Dispatches & Cumulative Fulfillment Tracking (Priority: P2)

**Goal**: Allow large transfers to be fulfilled across multiple dispatches, maintaining proportional stock reservations at the source warehouse for unfulfilled quantities, and supporting formal cancellation of unfulfilled lines.

**Independent Test**: Approve a 200-unit transfer, dispatch 80 units on Truck 1, dispatch 70 units on Truck 2, and verify that: (1) 150 units are in transit across two distinct dispatch documents; (2) 50 units remain reserved at the source warehouse; (3) transfer status displays `PARTIALLY_DISPATCHED`; and (4) closing the remaining 50 units releases the reservation and allows the transfer to progress towards completion.

### Tests for User Story 6
- [X] T048 [P] [US6] Create Vitest tests for partial dispatch calculations, cumulative line dispatch tracking, and closing unfulfilled line balances in `src/test/transfers/transfer-partial-dispatches.spec.ts`

### Implementation for User Story 6
- [X] T049 [US6] Implement Partial Dispatch and Multi-Shipment fulfillment tracking in `src/modules/transfers/services/transfer-dispatch.service.ts`
- [X] T050 [US6] Implement `CloseRemainingTransferBalance` service to release unfulfilled line reservations in `src/modules/transfers/services/transfer-request.service.ts`
- [X] T051 [P] [US6] Implement Multi-Dispatch History Tab in `src/modules/transfers/components/TransferDispatchHistory.tsx`
- [X] T052 [US6] Integrate partial dispatch indicators and close-balance action in `src/routes/inventory/transfers/$transferId.tsx`

**Checkpoint**: User Story 6 functional. Multi-vehicle dispatches execute seamlessly while preserving reservations for remaining unfulfilled quantities.

---

## Phase 9: User Story 7 - Partial Receipts & Multi-Shipment Staggered In-Transit Tracking (Priority: P2)

**Goal**: Enable destination warehouses to receive deliveries arriving in split truckloads, recording incremental receipts against specific dispatch documents while keeping unreceived stock tracked in Virtual Transit until fully accounted for.

**Independent Test**: Dispatch 100 units in a single shipment, receive 60 units on Day 1, receive 40 units on Day 2, and verify that after Day 1: transit stock is 40, destination stock is 60; after Day 2: transit stock is 0, destination stock is 100, and transfer completes.

### Tests for User Story 7
- [X] T053 [P] [US7] Create Vitest tests for partial receipt tracking, outstanding in-transit calculations, and multi-receipt completion in `src/test/transfers/transfer-partial-receipts.spec.ts`

### Implementation for User Story 7
- [X] T054 [US7] Implement Staggered Multi-Receipt processing against dispatches in `src/modules/transfers/services/transfer-receiving.service.ts`
- [X] T055 [P] [US7] Implement Outstanding In-Transit Summary card in `src/modules/transfers/components/TransferOutstandingTransitCard.tsx`
- [X] T056 [US7] Integrate multi-receipt intake history and remaining transit indicators in `src/modules/transfers/components/TransferDetailView.tsx`

**Checkpoint**: User Story 7 functional. Staggered deliveries accurately debit transit inventory incrementally until all dispatched goods are accounted for.

---

## Phase 10: User Story 8 - Damaged Goods Segregation & Quarantine Routing (Priority: P2)

**Goal**: When goods arrive damaged, record damaged quantities separately from good stock, capture photographic evidence, route damaged units to quarantine bin locations with non-sellable stock status, and open a formal damage exception case.

**Independent Test**: Receive 30 units where 5 units are damaged, post receipt, and verify that: (1) 25 units appear in sellable stock balances; (2) 5 units appear under `DAMAGED` stock status in quarantine bin; (3) zero damaged units are available for POS checkout; and (4) a damage exception case is opened with attached damage photos.

### Tests for User Story 8
- [X] T057 [P] [US8] Create Vitest tests for damaged stock quarantine routing, non-sellable balance enforcement, and automated damage exception creation in `src/test/transfers/transfer-damaged-goods.spec.ts`

### Implementation for User Story 8
- [X] T058 [US8] Implement Damaged Stock Quarantine Intake handler in `src/modules/transfers/services/transfer-receiving.service.ts`
- [X] T059 [P] [US8] Implement Photo Upload and Damage Reason modal in `src/modules/transfers/components/TransferDamageModal.tsx`
- [X] T060 [US8] Implement automated damage exception case generator in `src/modules/transfers/services/transfer-exception.service.ts`

**Checkpoint**: User Story 8 functional. Damaged goods are isolated in quarantine inventory without contaminating sellable stock.

---

## Phase 11: User Story 9 - Transit Shortage Investigation & Discrepancy Resolution Workflow (Priority: P2)

**Goal**: Prevent silent stock adjustments by automatically opening an Investigation Case for transit shortages, keeping missing goods recorded in Virtual Transit under investigation, assigning an investigator, recording findings, and requiring authorized Inventory Controller sign-off before executing a compensatory adjustment.

**Independent Test**: Dispatch 100 units, receive 90 units, verify that an investigation case is opened for 10 missing units, document carrier loss, and have the Inventory Controller approve a write-off adjustment, verifying that: (1) the 10 units are written off from Transit Warehouse via authorized ledger adjustment; (2) transfer completes; and (3) no stock was silently deleted.

### Tests for User Story 9
- [X] T061 [P] [US9] Create Vitest tests for automated shortage exception opening, investigation note recording, resolution proposal, controller approval, and compensating write-off adjustment in `src/test/transfers/transfer-investigations.spec.ts`

### Implementation for User Story 9
- [X] T062 [P] [US9] Implement Zod validation schemas for exception assignment, investigation notes, resolution proposals, and approval in `src/modules/transfers/schemas/transfer-exception.schema.ts`
- [X] T063 [US9] Implement Transfer Exception & Investigation Service in `src/modules/transfers/services/transfer-exception.service.ts`
- [X] T064 [US9] Implement Transfer Reconciliation Service executing authorized compensatory adjustments via `StockPostingEngine` in `src/modules/transfers/services/transfer-reconciliation.service.ts`
- [X] T065 [US9] Implement server functions for exception investigations and resolution approvals in `src/modules/transfers/api/transfer-exceptions.api.ts`
- [X] T066 [P] [US9] Implement Investigation Workspace component with evidence uploader, resolution proposal selector, and controller approval sign-off in `src/modules/transfers/components/TransferInvestigationWorkspace.tsx`
- [X] T067 [US9] Implement Exceptions and Investigation Case routes in `src/routes/inventory/transfers/exceptions/index.tsx` and `src/routes/inventory/transfers/exceptions/$exceptionId.tsx`

**Checkpoint**: User Story 9 functional. Shortages and discrepancies undergo formal, documented investigations and authorized compensatory adjustments before transfer closure.

---

## Phase 12: User Story 10 - Comprehensive Movement Auditing, In-Transit Aging & Reporting (Priority: P3)

**Goal**: Provide real-time dashboards and detailed reports tracking all transfer activity, in-transit aging (highlighting shipments exceeding 48-hour SLA thresholds), warehouse-to-warehouse movements, exception rates, and complete document audit timelines with immutable ledger cross-references.

**Independent Test**: Filter transfers by date range, warehouse pair, and aging criteria; generate an In-Transit Aging report showing shipments exceeding 48 hours; verify that every listed transfer links directly to immutable ledger entries and user audit logs.

### Tests for User Story 10
- [X] T068 [P] [US10] Create Vitest tests for in-transit aging calculations, overdue SLA alerts, movement reporting filters, and audit timeline queries in `src/test/transfers/transfer-reports.spec.ts`

### Implementation for User Story 10
- [X] T069 [US10] Implement Transfer Reporting Service in `src/modules/transfers/services/transfer-reporting.service.ts`
- [X] T070 [US10] Implement server functions for in-transit aging, warehouse throughput, and audit timelines in `src/modules/transfers/api/transfer-reports.api.ts`
- [X] T071 [P] [US10] Implement Transfer Dashboard component with KPI metric cards (Pending Approval, Ready to Dispatch, In Transit, Open Investigations) in `src/modules/transfers/components/TransferDashboard.tsx`
- [X] T072 [P] [US10] Implement Interactive Transfer Timeline component displaying chronological audit history in `src/modules/transfers/components/TransferTimeline.tsx`
- [X] T073 [P] [US10] Implement In-Transit Aging and Movement Reports view in `src/modules/transfers/components/TransferReportsView.tsx`
- [X] T074 [US10] Implement Transfer Reports route in `src/routes/inventory/transfers/reports/index.tsx`

**Checkpoint**: User Story 10 functional. Management has full visibility into in-transit aging, overdue SLA shipments, operational metrics, and complete audit histories.

---

## Phase 13: User Story 11 - Company-Wide Transit Warehouse & Transfer Policy Administration (Priority: P3)

**Goal**: Configure the designated company-wide Virtual Transit Warehouse, configure operational tolerances (partial dispatches, over-receipt policies), establish approval policies, and manage warehouse operational scopes for employee roles.

**Independent Test**: Configure the designated Virtual Transit Warehouse, toggle multi-tier approval thresholds, verify that only the designated transit warehouse is used for transfers, and verify that employees cannot access warehouses outside their assigned scope.

### Tests for User Story 11
- [X] T075 [P] [US11] Create Vitest tests for transit warehouse singleton configuration, policy toggles, and ABAC warehouse scoping enforcement in `src/test/transfers/transfer-settings-abac.spec.ts`

### Implementation for User Story 11
- [X] T076 [US11] Implement server functions for transfer settings and policy management in `src/modules/transfers/api/transfer-settings.api.ts`
- [X] T077 [P] [US11] Implement ABAC Warehouse Scope Guard verifying employee warehouse assignments in `src/modules/transfers/guards/transfer-scope.guard.ts`
- [X] T078 [P] [US11] Implement Transfer Settings View component in `src/modules/transfers/components/TransferSettingsView.tsx`
- [X] T079 [US11] Implement Transfer Settings route in `src/routes/inventory/transfers/settings.tsx`

**Checkpoint**: User Story 11 functional. Corporate transfer rules, transit warehouse bindings, and warehouse data access scopes are strictly administered.

---

## Phase 14: Polish & Cross-Cutting Concerns

**Purpose**: Transactional Outbox event publishing, notification dispatches, security hardening, end-to-end integration tests, and documentation updates.

- [X] T080 [P] Implement Transactional Outbox Event Publisher for transfer domain events (`created`, `approved`, `dispatched`, `received`, `shortage_reported`, `completed`, `cancelled`) in `src/modules/transfers/events/transfer-events.publisher.ts`
- [X] T081 [P] Implement Transfer Notification Service delivering in-app alerts and notifications to requesters, approvers, and warehouse staff in `src/modules/transfers/services/transfer-notification.service.ts`
- [X] T082 Implement comprehensive end-to-end integration test covering the entire lifecycle (Draft -> Submit -> Approve -> Reserve -> Pick -> Dispatch -> Transit -> Receive -> Exception -> Resolve -> Complete) in `src/test/transfers/transfer-lifecycle-e2e.spec.ts`
- [X] T083 Implement high-concurrency race condition tests (50 concurrent approvals against limited stock) in `src/test/transfers/transfer-concurrency.spec.ts`
- [X] T084 [P] Update transfer module API documentation and system architecture guides in `docs/transfers/ARCHITECTURE.md` and `docs/transfers/API.md`
- [X] T085 Run full test suite validation (`pnpm test src/test/transfers`) and verify 100% pass rate with zero ledger inconsistencies

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    Setup["Phase 1: Setup"] --> Found["Phase 2: Foundational (BLOCKING)"]
    Found --> US1["Phase 3: US1 - Request & Approval (MVP)"]
    US1 --> US2["Phase 4: US2 - Stock Reservation"]
    US2 --> US3["Phase 5: US3 - Warehouse Picking"]
    US3 --> US4["Phase 6: US4 - Dispatch & Transit Move"]
    US4 --> US5["Phase 7: US5 - Receiving & Intake"]
    
    US4 --> US6["Phase 8: US6 - Partial Dispatches"]
    US5 --> US7["Phase 9: US7 - Partial Receipts"]
    US5 --> US8["Phase 10: US8 - Damaged Goods Quarantine"]
    US5 --> US9["Phase 11: US9 - Shortage Investigations"]
    
    Found --> US10["Phase 12: US10 - Auditing & Reports"]
    Found --> US11["Phase 13: US11 - Settings & ABAC"]
    
    US6 --> Polish["Phase 14: Polish & Outbox Events"]
    US7 --> Polish
    US8 --> Polish
    US9 --> Polish
    US10 --> Polish
    US11 --> Polish
```

- **Setup (Phase 1)**: Can start immediately.
- **Foundational (Phase 2)**: Depends on Setup completion. **BLOCKS all user stories.**
- **User Story 1 (Phase 3 - MVP)**: Can start after Foundational completion.
- **User Story 2 (Phase 4)**: Depends on US1 (approvals trigger reservations).
- **User Story 3 (Phase 5)**: Depends on US2 (approved transfers with reservations are picked).
- **User Story 4 (Phase 6)**: Depends on US3 (picked items are dispatched).
- **User Story 5 (Phase 7)**: Depends on US4 (dispatched shipments are received).
- **User Stories 6–9 (Phases 8–11)**: Extend dispatches and receipts (can proceed once US4/US5 core is in place).
- **User Stories 10–11 (Phases 12–13)**: Can proceed in parallel once foundational entities exist.
- **Polish (Phase 14)**: Executes after core user stories are verified.

---

## Parallel Execution Examples

### Parallel Group 1: Setup & Foundational Registries
```bash
# Can run concurrently:
Task T002: "Create domain TypeScript interfaces in src/modules/transfers/types/transfer.types.ts"
Task T003: "Implement transfer audit logging helper in src/modules/transfers/services/transfer-audit.service.ts"
Task T004: "Implement numeric calculation helpers in src/modules/transfers/utils/transfer-math.ts"
Task T008: "Register screens in src/modules/rbac/registry/screens.registry.ts"
Task T009: "Register permission catalog in src/modules/rbac/registry/permissions.catalog.ts"
```

### Parallel Group 2: User Story 1 (Request & Approval) UI & Tests
```bash
# Can run concurrently after services are defined:
Task T012: "Create Vitest tests in src/test/transfers/transfer-requests-approval.spec.ts"
Task T017: "Implement Zustand draft store in src/modules/transfers/stores/transfer-draft.store.ts"
Task T018: "Implement TransferCreateForm component in src/modules/transfers/components/TransferCreateForm.tsx"
Task T019: "Implement TransferApprovalQueue component in src/modules/transfers/components/TransferApprovalQueue.tsx"
```

### Parallel Group 3: User Stories 6, 8, 9, 10
```bash
# Once US4 and US5 core dispatches/receipts exist:
Developer A: Phase 8 (US6 - Partial Dispatches)
Developer B: Phase 10 (US8 - Damaged Goods Quarantine)
Developer C: Phase 11 (US9 - Shortage Investigations)
Developer D: Phase 12 (US10 - Auditing & Reports)
```

---

## Implementation Strategy & MVP Scope

1. **MVP Scope (Phases 1, 2, and 3)**:
   - Complete Setup + Foundational migrations + User Story 1.
   - Delivers functional Transfer Request creation, available stock validation, and multi-tier approval workflows.
2. **Core Operational Staging (Phases 4, 5, 6, and 7)**:
   - Automated stock reservations on approval.
   - Warehouse picking with barcode/batch verification.
   - Outbound dispatch relocating stock to the company-wide Virtual Transit Warehouse.
   - Destination dock receiving with good vs. damaged segregation.
3. **Enterprise Exception Handling & Logistics (Phases 8, 9, 10, 11, and 12)**:
   - Partial dispatches and staggered partial receipts.
   - Quarantine routing for damaged goods.
   - Shortage investigations preventing silent inventory write-offs.
   - In-transit aging SLA tracking and movement analytics.
4. **Hardening & Events (Phases 13 and 14)**:
   - Corporate settings & ABAC scope guards.
   - Transactional outbox event publishing and in-app alerts.
   - High-concurrency race condition testing.

