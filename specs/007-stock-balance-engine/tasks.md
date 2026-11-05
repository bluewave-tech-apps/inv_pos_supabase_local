# Tasks: Stock Balance & Centralized Inventory Stock Engine Module

**Input**: Design documents from `specs/007-stock-balance-engine/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Feature 001-006 foundation migrations applied, pnpm installed.  
**Tests**: Vitest tests included per specification acceptance criteria and TDD workflow.  
**Organization**: Tasks are grouped strictly by user story to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US11]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project structure initialization, domain types, and foundational dependencies.

- [X] T001 Initialize Stock Balance Engine directory structure and module barrel exports in `src/modules/inventory/index.ts`
- [X] T002 [P] Install and configure numeric decimal precision dependencies (`decimal.js`) in `package.json`
- [X] T003 [P] Create domain TypeScript interfaces and DTOs in `src/modules/inventory/types/stock-balance.types.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, PostgreSQL check constraints, write-once immutability triggers, and Supabase RLS policies that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against the local Supabase PostgreSQL instance.

- [X] T004 Setup stock balance engine Prisma schema definitions for enums and foundational models in `prisma/schema.prisma`
- [X] T005 Create baseline SQL migration for core tables, check constraints (`quantity_on_hand >= 0`, `quantity_reserved >= 0`), and composite unique indexes in `prisma/migrations/20261106000000_stock_balance_engine_foundation/migration.sql`
- [X] T006 Implement native PostgreSQL write-once immutability trigger and function on `inventory_ledger_entries` in `prisma/migrations/20261106000000_stock_balance_engine_foundation/migration.sql`
- [X] T007 Implement Row-Level Security (RLS) policies and security-definer helpers for stock balances and transactions in `prisma/migrations/20261106000001_stock_balance_engine_rls/migration.sql`
- [X] T008 [P] Implement base Zod validation schemas for posting, status, and transaction lines in `src/modules/inventory/schemas/stock-posting.schema.ts`
- [X] T009 [P] Implement base Zod validation schemas for balance queries, filtering, and pagination in `src/modules/inventory/schemas/stock-balance.schema.ts`

**Checkpoint**: Foundation ready — database schema, constraints, immutability triggers, and base schemas validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Opening Stock Balance Initialization & Master Balance Onboarding (Priority: P1) 🎯 MVP

**Goal**: Record opening stock quantities for tracked inventory items across physical warehouses and specific bin locations with designated stock statuses without direct manipulation of balance tables.

**Independent Test**: Can be tested by taking an active inventory item assigned to Warehouse W1, posting an Opening Balance transaction with 100 units in `AVAILABLE` status at Location L1, verifying that `quantity_on_hand` becomes 100, `quantity_reserved` becomes 0, `quantity_available` resolves to 100, exactly one immutable ledger record is created with `quantity_before = 0` and `quantity_after = 100`, and confirming that unposted draft balances produce zero physical stock.

### Tests for User Story 1

- [X] T010 [P] [US1] Create unit and integration test for opening stock balance onboarding in `src/test/inventory/stock-balance-engine.spec.ts`

### Implementation for User Story 1

- [X] T011 [P] [US1] Implement opening balance transaction validation rules in `src/modules/inventory/schemas/stock-posting.schema.ts`
- [X] T012 [US1] Implement Opening Balance posting workflow and balance record onboarding in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T013 [US1] Implement server function RPC endpoint for opening stock submissions in `src/modules/inventory/api/stock-transactions.server.ts`
- [X] T014 [P] [US1] Implement OpeningStockModal interactive wizard with multi-line items in `src/modules/inventory/components/stock-transactions/OpeningStockModal.tsx`
- [X] T015 [US1] Integrate opening stock wizard into inventory transactions view in `src/routes/inventory/stock/transactions.tsx`

**Checkpoint**: User Story 1 functional and independently testable. Opening balances can be posted, creating on-hand stock and ledger records.

---

## Phase 4: User Story 2 - Real-Time Multi-Warehouse Stock Balance & Store Availability Aggregation (Priority: P1)

**Goal**: View real-time available stock aggregated dynamically across all authorized warehouses assigned to a specific retail store (`store_warehouses`) without maintaining artificial store balance tables.

**Independent Test**: Assign Warehouse A (100 avail) and Warehouse B (50 avail) to Store 1, verify Store 1 shows 150; assign Warehouse B to Store 2, verify Store 2 shows 50; deactivate Warehouse A assignment, verify Store 1 shows 50 immediately without data corruption.

### Tests for User Story 2

- [X] T016 [P] [US2] Create integration test for dynamic store availability aggregation and assignment toggles in `src/test/inventory/store-availability.spec.ts`

### Implementation for User Story 2

- [X] T017 [P] [US2] Implement dynamic store availability aggregation and priority routing logic in `src/modules/inventory/services/store-availability.service.ts`
- [X] T018 [US2] Implement server function RPC endpoint for store sellable stock queries in `src/modules/inventory/api/store-availability.server.ts`
- [X] T019 [P] [US2] Implement StoreAvailabilityMatrix UI component with warehouse breakdown in `src/modules/inventory/components/store-availability/StoreAvailabilityMatrix.tsx`
- [X] T020 [P] [US2] Implement WarehouseRoutingBreakdown drawer component in `src/modules/inventory/components/store-availability/WarehouseRoutingBreakdown.tsx`
- [X] T021 [US2] Implement retail store dynamic availability route in `src/routes/inventory/stock/store-availability.tsx`

**Checkpoint**: User Story 2 functional. Retail stores dynamically compute sellable inventory from warehouse balances without storing artificial store balances.

---

## Phase 5: User Story 3 - Atomic Stock Posting Engine & Concurrency-Safe Outbound Execution (Priority: P1)

**Goal**: Route every inventory-affecting business event through centralized Stock Posting Service with row-level locking (`SELECT ... FOR UPDATE`), deterministic lock sorting, and ACID guarantees to prevent overselling and race conditions.

**Independent Test**: Concurrently issue 8 units from 10 available units across two parallel transactions; verify exactly one succeeds, second fails with insufficient stock, on-hand remains >= 0, and duplicate idempotency key replays original result.

### Tests for User Story 3

- [X] T022 [P] [US3] Create concurrency, pessimistic locking, and race-condition tests in `src/test/inventory/stock-posting-engine.spec.ts`

### Implementation for User Story 3

- [X] T023 [US3] Implement deterministic lock ordering and `SELECT ... FOR UPDATE` row-locking in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T024 [US3] Implement idempotency key deduplication and replay caching in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T025 [US3] Implement outbound sales issue and negative stock rejection logic in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T026 [US3] Implement server function RPC endpoint for atomic stock transactions in `src/modules/inventory/api/stock-transactions.server.ts`
- [X] T027 [P] [US3] Implement StockAdjustmentModal for manual variance adjustments in `src/modules/inventory/components/stock-transactions/StockAdjustmentModal.tsx`

**Checkpoint**: User Story 3 functional. High-concurrency operations execute safely without race conditions or overselling.

---

## Phase 6: User Story 4 - Granular Stock Reservation Lifecycle Management (Priority: P1)

**Goal**: Allocate inventory to orders via time-bounded stock reservations supporting partial reservation, partial fulfillment, release, and automated 60-second expiration without prematurely deducting on-hand stock.

**Independent Test**: Reserve 30 of 100 on hand (100 on hand, 30 reserved, 70 avail); fulfill 10 (90 on hand, 20 reserved, 70 avail); release 10 (90 on hand, 10 reserved, 80 avail); expire remaining 10 (90 on hand, 0 reserved, 90 avail).

### Tests for User Story 4

- [X] T028 [P] [US4] Create unit and lifecycle tests for stock reservations and expiration in `src/test/inventory/stock-reservations.spec.ts`

### Implementation for User Story 4

- [X] T029 [P] [US4] Implement Zod validation schemas for reservation creation, fulfillment, and release in `src/modules/inventory/schemas/stock-reservation.schema.ts`
- [X] T030 [US4] Implement reservation lifecycle service (create, partial/full fulfill, release, auto-expire) in `src/modules/inventory/services/stock-reservations.service.ts`
- [X] T031 [US4] Implement server function RPC endpoints for reservation operations in `src/modules/inventory/api/stock-reservations.server.ts`
- [X] T032 [P] [US4] Implement StockReservationTable with status badges and filters in `src/modules/inventory/components/stock-reservations/StockReservationTable.tsx`
- [X] T033 [P] [US4] Implement CreateReservationModal dialog in `src/modules/inventory/components/stock-reservations/CreateReservationModal.tsx`
- [X] T034 [P] [US4] Implement FulfillReservationModal dispatch dialog in `src/modules/inventory/components/stock-reservations/FulfillReservationModal.tsx`
- [X] T035 [US4] Implement reservations management page route in `src/routes/inventory/stock/reservations.tsx`

**Checkpoint**: User Story 4 functional. Reservations reserve available inventory, transition through fulfillment/release, and expire cleanly without orphaned allocations.

---

## Phase 7: User Story 5 - Immutable Inventory Ledger & Chronological Movement History (Priority: P1)

**Goal**: Record an immutable sequential ledger entry for every posted line capturing timestamp, document ref, in/out, balance before/after; enforce write-once trigger; support point-in-time balance reconstruction.

**Independent Test**: Execute sequence (Opening +100, Sale -20, Adjustment +5); verify each ledger row satisfies `before + net = after`; verify SQL UPDATE/DELETE on ledger entries is rejected by trigger; reconstruct balance at cutoff timestamp matching exact historical state.

### Tests for User Story 5

- [X] T036 [P] [US5] Create unit tests for ledger immutability trigger and balance reconstruction equation in `src/test/inventory/inventory-ledger-immutability.spec.ts`

### Implementation for User Story 5

- [X] T037 [US5] Implement ledger entry persistence and point-in-time balance reconstruction service in `src/modules/inventory/services/inventory-ledger.service.ts`
- [X] T038 [US5] Implement keyset-paginated server function RPC endpoint for ledger queries in `src/modules/inventory/api/inventory-ledger.server.ts`
- [X] T039 [P] [US5] Implement Zustand client store for ledger filtering and drawer state in `src/modules/inventory/stores/stock-ledger-store.ts`
- [X] T040 [P] [US5] Implement InventoryLedgerTable with keyset scrolling and delta indicators in `src/modules/inventory/components/inventory-ledger/InventoryLedgerTable.tsx`
- [X] T041 [P] [US5] Implement HistoricalReconstructionDialog for point-in-time audits in `src/modules/inventory/components/inventory-ledger/HistoricalReconstructionDialog.tsx`
- [X] T042 [US5] Implement perpetual inventory ledger audit page route in `src/routes/inventory/stock/ledger.tsx`

**Checkpoint**: User Story 5 functional. Complete perpetual audit trail with mathematical certainty and zero-tamper database enforcement.

---

## Phase 8: User Story 6 - Inter-Warehouse Transfers with Virtual In-Transit Control (Priority: P2)

**Goal**: Execute two-step inter-warehouse stock transfers (Dispatch -> In Transit -> Receipt) with tracking of transfer shortages and damages without losing stock accountability.

**Independent Test**: Transfer 30 units W_A to W_B; verify Dispatch leaves W_A on-hand = 70, Transit = 30, W_B on-hand = 20; verify Receipt of 28 intact and 2 damaged leaves W_B on-hand = 48, Transit = 0, and 2 units in damage adjustment.

### Tests for User Story 6

- [X] T043 [P] [US6] Create unit and integration tests for two-step transfer dispatch, receipt, and damage handling in `src/test/inventory/stock-transfers.spec.ts`

### Implementation for User Story 6

- [X] T044 [US6] Implement transfer dispatch and transfer receipt posting workflows with in-transit status management in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T045 [P] [US6] Implement TransferDispatchModal wizard with destination warehouse selection in `src/modules/inventory/components/stock-transactions/TransferDispatchModal.tsx`
- [X] T046 [P] [US6] Implement TransferReceiptModal with discrepancy and damage itemization in `src/modules/inventory/components/stock-transactions/TransferReceiptModal.tsx`
- [X] T047 [US6] Integrate transfer dispatch and receipt actions into transactions route in `src/routes/inventory/stock/transactions.tsx`

**Checkpoint**: User Story 6 functional. Inter-warehouse movements operate with full transit visibility and auditable damage/shortage write-offs.

---

## Phase 9: User Story 7 - Cryptographic & Idempotent Inventory Reversals (Priority: P2)

**Goal**: Reverse mistakenly posted inventory transactions through dedicated reversal documents generating inverse ledger movements without updating or deleting original posted records; prohibit duplicate reversals.

**Independent Test**: Post purchase receipt of 50 units (100 -> 150); execute authorized reversal; verify stock returns to 100, original status becomes `REVERSED`, reversal document TX-1002 is created with inverse ledger line, and duplicate reversal is blocked.

### Tests for User Story 7

- [X] T048 [P] [US7] Create unit and integration tests for transaction reversals and duplicate reversal prevention in `src/test/inventory/stock-reversals.spec.ts`

### Implementation for User Story 7

- [X] T049 [US7] Implement reversal generation, inverse direction calculation, and status transition in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T050 [P] [US7] Implement TransactionReversalDialog with mandatory business justification reason in `src/modules/inventory/components/stock-transactions/TransactionReversalDialog.tsx`
- [X] T051 [US7] Integrate reversal dialog and audit trail display into transactions route in `src/routes/inventory/stock/transactions.tsx`

**Checkpoint**: User Story 7 functional. Erroneous postings can be reversed via transparent, inverse compensatory documents without modifying immutable historical lines.

---

## Phase 10: User Story 8 - Automated Stock Reconciliation & Discrepancy Auditing (Priority: P2)

**Goal**: Automated reconciliation service comparing cached `stock_balances` against mathematical sum of all posted `inventory_ledger_entries`, flagging discrepancies, and facilitating authorized adjustment workflows without silent patching.

**Independent Test**: Run reconciliation across Warehouse W1; verify balanced items report `BALANCED`; inject discrepancy in test harness, verify reconciliation flags delta with `DISCREPANCY_DETECTED`, and balance is not altered until formal reconciliation adjustment document is posted.

### Tests for User Story 8

- [X] T052 [P] [US8] Create unit and performance sweep tests for balance-to-ledger reconciliation in `src/test/inventory/stock-reconciliation.spec.ts`

### Implementation for User Story 8

- [X] T053 [P] [US8] Implement Zod schemas for cycle count initiation and discrepancy resolution in `src/modules/inventory/schemas/stock-reconciliation.schema.ts`
- [X] T054 [US8] Implement stock reconciliation service with non-locking bulk aggregation queries in `src/modules/inventory/services/stock-reconciliations.service.ts`
- [X] T055 [US8] Implement server function RPC endpoints for reconciliation runs and adjustment approvals in `src/modules/inventory/api/stock-reconciliations.server.ts`
- [X] T056 [P] [US8] Implement StockReconciliationTable with discrepancy highlights and status badges in `src/modules/inventory/components/stock-reconciliation/StockReconciliationTable.tsx`
- [X] T057 [P] [US8] Implement StartReconciliationModal cycle count initiator dialog in `src/modules/inventory/components/stock-reconciliation/StartReconciliationModal.tsx`
- [X] T058 [P] [US8] Implement DiscrepancyResolutionModal adjustment approval dialog in `src/modules/inventory/components/stock-reconciliation/DiscrepancyResolutionModal.tsx`
- [X] T059 [US8] Implement stock reconciliation and cycle count management route in `src/routes/inventory/stock/reconciliation.tsx`

**Checkpoint**: User Story 8 functional. Automated non-locking audits detect variance across 10,000+ items and channel fixes into authorized adjustment documents.

---

## Phase 11: User Story 9 - Multi-Dimensional Physical Tracking Integration (Priority: P2)

**Goal**: Track stock balances and ledger movements down to specific physical coordinates (Location/Bin/Shelf), Batch/Lot, Expiry Date, Serial Numbers, and Stock Status (`AVAILABLE`, `QUARANTINED`, `DAMAGED`, `EXPIRED`, `BLOCKED`).

**Independent Test**: Receive Batch B1 at Bin-01 and Batch B2 at Bin-02 for same item; verify two distinct stock balance rows exist; move stock from Bin-01 to Bin-02, verifying bin balances update while warehouse total remains unchanged; verify quarantined stock is excluded from sellable availability.

### Tests for User Story 9

- [X] T060 [P] [US9] Create unit tests for multi-dimensional balances (location, batch, serial, status) in `src/test/inventory/stock-balances-dimensions.spec.ts`

### Implementation for User Story 9

- [X] T061 [US9] Implement internal bin-to-bin relocation posting and multi-dimensional balance resolution in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T062 [US9] Implement serial number state tracking (`IN_STOCK`, `RESERVED`, `ISSUED`) within posting engine in `src/modules/inventory/services/stock-posting-engine.service.ts`
- [X] T063 [P] [US9] Implement StockDetailModal displaying location breakdown, batch lots, and serial lists in `src/modules/inventory/components/stock-balances/StockDetailModal.tsx`
- [X] T064 [US9] Integrate granular dimension detail modal into stock balances directory view in `src/routes/inventory/stock/index.tsx`

**Checkpoint**: User Story 9 functional. Granular traceability by bin location, batch number, expiry date, serial number, and status is fully operational.

---

## Phase 12: User Story 10 - Role-Based Access Control, Facility Scoping & Zero-Trust RLS (Priority: P3)

**Goal**: Enforce dynamic RBAC permissions, branch/warehouse scoping boundaries, and Supabase RLS so that users cannot view or manipulate inventory belonging to other branches or unauthorized warehouses.

**Independent Test**: Authenticate as Warehouse Operator scoped to W1; verify API queries for W2 return 0 rows; attempt to post adjustment for W2, verifying 403 Forbidden; attempt direct Supabase client write to `stock_balances`, verifying RLS denial.

### Tests for User Story 10

- [X] T065 [P] [US10] Create security and RLS isolation tests for cross-facility access boundaries in `src/test/inventory/stock-security-rls.spec.ts`

### Implementation for User Story 10

- [X] T066 [US10] Implement employee facility scope resolver and RBAC permission checks in `src/modules/inventory/services/stock-balances.service.ts`
- [X] T067 [US10] Implement scope filtering and cost-field redaction in server function RPC endpoints in `src/modules/inventory/api/stock-balances.server.ts`
- [X] T068 [US10] Implement security audit logging for sensitive adjustments, overrides, and reconciliations in `src/modules/inventory/services/stock-posting-engine.service.ts`

**Checkpoint**: User Story 10 functional. Zero-trust facility scoping and Supabase RLS secure multi-branch boundaries and confidential valuation data.

---

## Phase 13: User Story 11 - Stock Balance Dashboards, Operational Analytics & Multi-Format Reports (Priority: P3)

**Goal**: Provide real-time stock dashboards and exportable reports (Stock Balance by Warehouse/Branch, Low Stock Alerts, Out-of-Stock, In-Transit, Stock Aging, CSV stream) for data-driven decisions.

**Independent Test**: Load Stock Dashboard with branch filter; verify KPI cards aggregate on-hand, reserved, available, low-stock count in < 1 second; stream CSV export matching on-screen filtered results; verify user lacking export permission is denied.

### Tests for User Story 11

- [X] T069 [P] [US11] Create unit tests for dashboard KPI aggregation and CSV streaming in `src/test/inventory/stock-dashboard-reports.spec.ts`

### Implementation for User Story 11

- [X] T070 [US11] Implement KPI aggregation service and CSV export streamer in `src/modules/inventory/services/stock-balances.service.ts`
- [X] T071 [US11] Implement server function RPC endpoint for dashboard KPIs and report streaming in `src/modules/inventory/api/stock-balances.server.ts`
- [X] T072 [P] [US11] Implement Zustand client store for stock balance filters, pagination, and view modes in `src/modules/inventory/stores/stock-balances-store.ts`
- [X] T073 [P] [US11] Implement StockKPICards component with real-time counters and status badges in `src/modules/inventory/components/stock-balances/StockKPICards.tsx`
- [X] T074 [P] [US11] Implement StockBalanceFilterDrawer with multi-facility, category, and status filters in `src/modules/inventory/components/stock-balances/StockBalanceFilterDrawer.tsx`
- [X] T075 [P] [US11] Implement StockBalanceTable with TanStack Table v8, virtualized sorting, and CSV export action in `src/modules/inventory/components/stock-balances/StockBalanceTable.tsx`
- [X] T076 [US11] Implement main stock balances dashboard route combining KPI cards, filter drawer, and data table in `src/routes/inventory/stock/index.tsx`

**Checkpoint**: All user stories complete. Stock management suite delivers sub-second dashboard analytics, interactive directory, and auditable data exports.

---

## Phase 14: Polish & Cross-Cutting Concerns

**Purpose**: Documentation integrity, end-to-end integration walkthroughs, and quality gate sign-off.

- [X] T077 [P] Update inventory module documentation and API reference in `docs/inventory/stock-balance-engine.md`
- [X] T078 Run end-to-end operational quickstart validation walkthroughs per `specs/007-stock-balance-engine/quickstart.md`
- [X] T079 [P] Execute Vitest test suite regression across all inventory test files in `src/test/inventory/stock-balance-engine.spec.ts`
- [X] T080 Code quality cleanup, dead code elimination, and strict TypeScript verification in `src/modules/inventory/index.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

```
┌───────────────────────────────────────┐
│ Phase 1: Setup (T001 - T003)          │
└──────────────────┬────────────────────┘
                   │
                   ▼
┌───────────────────────────────────────┐
│ Phase 2: Foundational (T004 - T009)   │  ◄── Blocks ALL User Stories
└──────────────────┬────────────────────┘
                   │
         ┌─────────┴───────────────────────┬────────────────────────┐
         ▼                                 ▼                        ▼
┌─────────────────────────┐     ┌────────────────────────┐     ┌────────────────────────┐
│ Phase 3: US1 - Opening  │     │ Phase 4: US2 - Store   │     │ Phase 5: US3 - Posting │
│ Balances (T010 - T015)  │     │ Avail (T016 - T021)    │     │ Engine (T022 - T027)   │
└────────────┬────────────┘     └───────────┬────────────┘     └───────────┬────────────┘
             │                              │                              │
             └───────────────────────┬──────┴──────────────────────────────┘
                                     │
         ┌───────────────────────────┼────────────────────────────┐
         ▼                           ▼                            ▼
┌─────────────────────────┐ ┌────────────────────────┐ ┌────────────────────────┐
│ Phase 6: US4 - Stock    │ │ Phase 7: US5 - Ledger  │ │ Phase 8: US6 - In-     │
│ Reserv. (T028 - T035)   │ │ Immut. (T036 - T042)   │ │ Transit (T043 - T047)  │
└────────────┬────────────┘ └───────────┬────────────┘ └───────────┬────────────┘
             │                          │                          │
             └───────────────────┬──────┴──────────────────────────┘
                                 │
         ┌───────────────────────┴────────────────────────┐
         ▼                                                ▼
┌─────────────────────────┐                      ┌────────────────────────┐
│ Phase 9: US7 - Reversals│                      │ Phase 10: US8 - Reconc.│
│ (T048 - T051)           │                      │ Audits (T052 - T059)   │
└────────────┬────────────┘                      └───────────┬────────────┘
             │                                               │
             └───────────────────┬───────────────────────────┘
                                 │
         ┌───────────────────────┴────────────────────────┐
         ▼                                                ▼
┌─────────────────────────┐                      ┌────────────────────────┐
│ Phase 11: US9 - Multi-  │                      │ Phase 12: US10 - RBAC  │
│ Dimen. (T060 - T064)    │                      │ & RLS (T065 - T068)    │
└────────────┬────────────┘                      └───────────┬────────────┘
             │                                               │
             └───────────────────┬───────────────────────────┘
                                 │
                                 ▼
┌────────────────────────────────────────────────────────┐
│ Phase 13: US11 - Dashboards & Analytics (T069 - T076)  │
└────────────────────────────────┬───────────────────────┘
                                 │
                                 ▼
┌────────────────────────────────────────────────────────┐
│ Phase 14: Polish & Cross-Cutting (T077 - T080)         │
└────────────────────────────────────────────────────────┘
```

### User Story Dependencies

- **User Story 1 (P1 - Opening Balances)**: Depends on Phase 2 (Foundational). Can proceed immediately. **Primary MVP candidate**.
- **User Story 2 (P1 - Store Availability)**: Depends on Phase 2. Operates independently on `store_warehouses` mapping and balance aggregation.
- **User Story 3 (P1 - Atomic Posting Engine)**: Depends on Phase 2. Core engine utilized by US1, US6, US7, US8, and US9.
- **User Story 4 (P1 - Stock Reservations)**: Depends on Phase 2 and US3 posting concepts. Manages `stock_reservations` and `quantity_reserved`.
- **User Story 5 (P1 - Immutable Ledger)**: Depends on Phase 2 and US3. Audits all posted transactions and verifies mathematical equation.
- **User Story 6 (P2 - In-Transit Transfers)**: Depends on US3 posting engine. Introduces `TRANSFER_DISPATCH` and `TRANSFER_RECEIPT`.
- **User Story 7 (P2 - Cryptographic Reversals)**: Depends on US3 posting engine and US5 ledger entries.
- **User Story 8 (P2 - Automated Reconciliation)**: Depends on US3 posting engine and US5 ledger sums.
- **User Story 9 (P2 - Multi-Dimensional Tracking)**: Depends on US1, US3, and existing batch/serial tables.
- **User Story 10 (P3 - RBAC & RLS)**: Depends on existing auth/rbac foundation and stock balance schema.
- **User Story 11 (P3 - Dashboards & Analytics)**: Depends on US1, US2, and US3 for populated operational balances.

### Parallel Opportunities

- **Phase 1 (Setup)**: T002 and T003 can execute in parallel.
- **Phase 2 (Foundational)**: T008 and T009 (Zod schemas) can execute in parallel once T004-T007 migrations are structured.
- **Cross-Story Execution**: Once Phase 2 completes, US1 (T010-T015), US2 (T016-T021), and US3 (T022-T027) can proceed concurrently across independent files.
- **UI & Service Parallelism**: Within each story, test tasks marked `[P]` and component tasks marked `[P]` can be developed in parallel with backend services.

---

## Parallel Execution Examples

### Parallel Example: User Story 1 (Opening Balance)
```bash
# Developer A (Tests & Schemas):
T010: "Create unit and integration test for opening stock balance onboarding in src/test/inventory/stock-balance-engine.spec.ts"
T011: "Implement opening balance transaction validation rules in src/modules/inventory/schemas/stock-posting.schema.ts"

# Developer B (UI Components):
T014: "Implement OpeningStockModal interactive wizard with multi-line items in src/modules/inventory/components/stock-transactions/OpeningStockModal.tsx"
```

### Parallel Example: User Story 2 (Store Availability)
```bash
# Developer A (Tests & Core Service):
T016: "Create integration test for dynamic store availability aggregation and assignment toggles in src/test/inventory/store-availability.spec.ts"
T017: "Implement dynamic store availability aggregation and priority routing logic in src/modules/inventory/services/store-availability.service.ts"

# Developer B (Matrix & Breakdown UI):
T019: "Implement StoreAvailabilityMatrix UI component with warehouse breakdown in src/modules/inventory/components/store-availability/StoreAvailabilityMatrix.tsx"
T020: "Implement WarehouseRoutingBreakdown drawer component in src/modules/inventory/components/store-availability/WarehouseRoutingBreakdown.tsx"
```

### Parallel Example: User Story 4 (Stock Reservations)
```bash
# Developer A (Backend Lifecycle & Tests):
T028: "Create unit and lifecycle tests for stock reservations and expiration in src/test/inventory/stock-reservations.spec.ts"
T029: "Implement Zod validation schemas for reservation creation, fulfillment, and release in src/modules/inventory/schemas/stock-reservation.schema.ts"

# Developer B (Frontend Table & Modals):
T032: "Implement StockReservationTable with status badges and filters in src/modules/inventory/components/stock-reservations/StockReservationTable.tsx"
T033: "Implement CreateReservationModal dialog in src/modules/inventory/components/stock-reservations/CreateReservationModal.tsx"
T034: "Implement FulfillReservationModal dispatch dialog in src/modules/inventory/components/stock-reservations/FulfillReservationModal.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)
1. Complete **Phase 1: Setup** (T001 - T003).
2. Complete **Phase 2: Foundational** (T004 - T009) — critical schema, check constraints, and immutability triggers.
3. Complete **Phase 3: User Story 1** (T010 - T015) — Opening Stock Onboarding.
4. **STOP and VALIDATE**: Verify opening balance postings update `stock_balances` and create immutable `inventory_ledger_entries` using `src/test/inventory/stock-balance-engine.spec.ts`.
5. Deploy/demo the foundational inventory baseline capability.

### Incremental Delivery Schedule
1. **Milestone 1 (MVP)**: Setup + Foundational + User Story 1 (Opening Balances). Baseline stock is operational.
2. **Milestone 2 (Store Front & Posting)**: User Story 2 (Store Availability) + User Story 3 (Atomic Posting Engine). POS and store sales are concurrency-safe.
3. **Milestone 3 (Order Fulfillment & Audit Trail)**: User Story 4 (Reservations) + User Story 5 (Immutable Ledger). Order allocations and accounting certainty unlocked.
4. **Milestone 4 (Supply Chain & Trust)**: User Story 6 (In-Transit Transfers) + User Story 7 (Reversals) + User Story 8 (Reconciliation). Inter-warehouse transfers and automated audits live.
5. **Milestone 5 (Enterprise Governance)**: User Story 9 (Multi-Dimensional Tracking) + User Story 10 (RBAC & RLS) + User Story 11 (Dashboards & Reports). Complete enterprise rollout.
6. **Milestone 6 (Hardening)**: Phase 14 Polish, complete regression suite, DX documentation.
