# Tasks: Stock Count & Stocktaking Management Module

**Input**: Design documents from `specs/019-stock-count-management/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features 001–018 applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated tests with Vitest included for all 22 business rules, mandatory POS locking scenarios A–G, blind count security, and atomic adjustment posting.  
**Organization**: Tasks are strictly grouped by user story (US1 through US8) to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US8]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, and domain types.

- [x] T001 Initialize Stock Count module directories (`src/modules/stock-count/api/`, `src/modules/stock-count/components/`, `src/modules/stock-count/schemas/`, `src/modules/stock-count/services/`, `src/modules/stock-count/stores/`, `src/modules/stock-count/types/`) and barrel export in `src/modules/stock-count/index.ts`
- [x] T002 [P] Create comprehensive Stock Count domain TypeScript interfaces, DTOs, and enumerations matching contracts in `src/modules/stock-count/types/stock-count.types.ts`
- [x] T003 [P] Implement numeric calculation helpers for variance quantity, percentage, and costing valuations using `decimal.js` in `src/modules/stock-count/utils/count-math.ts`
- [x] T004 [P] Implement Stock Count audit log helper service recording employee, timestamp, transitions, and reasons in `src/modules/stock-count/services/count-audit.service.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, additive migrations, PostgreSQL constraints, Supabase RLS policies, RBAC catalog registrations, and screens registry that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against PostgreSQL.

- [x] T005 Define extended Prisma schema models (`InventoryCountPlan`, `InventoryCountPlanScope`, `InventoryCountSession`, `InventoryCountSessionScope`, `InventoryCountSnapshotItem`, `InventoryCountEntry`, `InventoryCountAssignment`, `InventoryCountVariance`, `InventoryCountRecount`, `InventoryCountOperationalLock`, `InventoryCountAutomationRule`, `InventoryCountAutomationLog`) and relations in `prisma/schema.prisma`
- [x] T006 Create SQL migration for stock count tables, foreign keys, unique constraints, and partial indexes in `prisma/migrations/20261117000001_stock_count_foundation/migration.sql`
- [x] T007 Implement Supabase Row-Level Security (RLS) policies and security helper functions for stock count tables in `prisma/migrations/20261117000002_stock_count_rls/migration.sql`
- [x] T008 [P] Register Stock Count screens and views in `src/modules/rbac/registry/screens.registry.ts`
- [x] T009 [P] Register granular `inventory.count.*` permission catalog entries (`inventory.count.view`, `inventory.count.create`, `inventory.count.release`, `inventory.count.execute`, `inventory.count.view_expected_quantity`, `inventory.count.approve`, `inventory.count.adjust`, `inventory.count.post`, `inventory.count.lock.manage`, `inventory.count.emergency_release`, `inventory.count.automation.manage`) in `src/modules/rbac/registry/permissions.catalog.ts`
- [x] T010 [P] Implement DocumentSequence generation support for `STOCK_COUNT_PLAN` (`CNT-PLAN-XXXX`) and `STOCK_COUNT_SESSION` (`CNT-SESS-XXXX`) in `src/modules/documents/services/document-sequence.service.ts`

**Checkpoint**: Foundation ready — database schema, constraints, RLS policies, permissions, and sequence generators validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Count Plan Definition & Controlled Session Lifecycle (Priority: P1) 🎯 MVP

**Goal**: Inventory managers configure stock count plans (Full, Partial, Cycle, Surprise) and release executable count sessions governed by strict lifecycle transitions (`DRAFT` → `SCHEDULED` → `RELEASED` → `IN_PROGRESS` → `COUNT_COMPLETED` → `UNDER_REVIEW` → `PENDING_APPROVAL` → `APPROVED` → `POSTED` → `CLOSED`), preventing overlapping conflicting sessions for the same warehouse scope.

**Independent Test**: Create a count plan for Warehouse W1, generate a count session, advance through Draft to Released and In-Progress, verify state validation, conflict rejection for duplicate sessions, and transition audit logging.

### Tests for User Story 1
- [x] T011 [P] [US1] Create Vitest tests for count plan creation, validation schemas, session lifecycle transitions, duplicate session prevention, and audit history logging in `src/test/inventory/stock-count-lifecycle.test.ts`

### Implementation for User Story 1
- [x] T012 [P] [US1] Implement Zod validation schemas for count plans, session creation, and lifecycle state transitions in `src/modules/stock-count/schemas/count-plan.schema.ts` and `src/modules/stock-count/schemas/count-session.schema.ts`
- [x] T013 [US1] Implement Count Plan Service (`createPlan`, `updatePlan`, `getPlanById`, `listPlans`) in `src/modules/stock-count/services/count-plan.service.ts`
- [x] T014 [US1] Implement Count Session Service (`createSession`, `transitionStatus`, `getSessionById`, `listSessions`) enforcing state machine transitions in `src/modules/stock-count/services/count-session.service.ts`
- [x] T015 [US1] Implement server functions for count plans and sessions in `src/modules/stock-count/api/count-plans.server.ts` and `src/modules/stock-count/api/count-sessions.server.ts`
- [x] T016 [P] [US1] Implement Count Plan Form component with warehouse/location/category scope selection in `src/modules/stock-count/components/plans/CountPlanForm.tsx`
- [x] T017 [P] [US1] Implement Count Session List and Lifecycle Status Action Bar components in `src/modules/stock-count/components/sessions/CountSessionTable.tsx` and `src/modules/stock-count/components/sessions/CountSessionActionBar.tsx`
- [x] T018 [US1] Implement Count Plans, Sessions, and Session Detail route views in `src/routes/inventory/count/plans.tsx`, `src/routes/inventory/count/sessions.tsx`, and `src/routes/inventory/count/$sessionId.tsx`

**Checkpoint**: User Story 1 functional (MVP). Users can create plans, release sessions, advance statuses, and inspect audit histories.

---

## Phase 4: User Story 2 - Scope-Based POS Operational Locking & Real-Time Cashier Notifications (Priority: P1)

**Goal**: Automatically activate scope-based operational locks (`HARD_FREEZE`, `SOFT_LOCK`, `SNAPSHOT_COUNT`) when a session is released, broadcast real-time notifications to active POS terminals mapped to affected warehouses, block stock-deducting checkout operations at the backend, and keep unrelated stores, non-stock cash transactions, and drawer reconciliations fully operational.

**Independent Test**: Run mandatory POS scenarios A–G: Release `HARD_FREEZE` on Warehouse W1; verify POS Terminal T1 (Store S1) receives notification banner; verify cashier checkout from W1 is blocked with `STOCK_COUNT_LOCK_ACTIVE`; verify cash drawer pay-in/pay-out and shift close remain active; verify Store S2 (Warehouse W2) sells normally; verify lock release restores normal operations.

### Tests for User Story 2
- [x] T019 [P] [US2] Create Vitest tests for Scope-Based POS Operational Locking (Scenarios A through G) covering warehouse isolation, checkout blocking, cash operations bypass, and emergency release in `src/test/pos/pos-stock-count-locking.test.ts`

### Implementation for User Story 2
- [x] T020 [P] [US2] Implement Zod schemas and DTOs for lock evaluation and emergency release in `src/modules/stock-count/schemas/count-lock.schema.ts`
- [x] T021 [US2] Implement Stock Count Operational Lock Service (`activateLock`, `evaluateLock`, `releaseLock`, `emergencyRelease`, `getActiveLocksForWarehouse`) in `src/modules/stock-count/services/count-lock.service.ts`
- [x] T022 [US2] Integrate lock activation and release triggers into `CountSessionService.transitionStatus()` on `RELEASED`, `COMPLETED`, `CANCELLED`, and `POSTED` events
- [x] T023 [US2] Dispatch real-time operational notifications to active POS terminals via `NotificationService.createNotification()` on lock state changes in `src/modules/stock-count/services/count-lock.service.ts`
- [x] T024 [US2] Integrate `countLockService.evaluateLock()` into `posSalesService.executeCheckout()` inside the ACID checkout transaction in `src/modules/pos/services/pos-sales.service.ts`
- [x] T025 [US2] Integrate `countLockService.evaluateLock()` into Commercial Sales Goods Issue (`sales-goods-issue.service.ts`) and Transfer Dispatch (`transfer-posting.service.ts`)
- [x] T026 [US2] Implement server functions for operational locks in `src/modules/stock-count/api/count-locks.server.ts`
- [x] T027 [P] [US2] Implement real-time POS Cashier Notification Banner component with warehouse scope indicator in `src/modules/pos/components/layout/PosStockCountBanner.tsx`
- [x] T028 [P] [US2] Implement Emergency Lock Release Modal component with mandatory justification dialog in `src/modules/stock-count/components/locks/EmergencyReleaseModal.tsx`

**Checkpoint**: User Story 2 functional. POS terminals receive real-time alerts, prohibited stock transactions are blocked at the database level, and unaffected stores continue selling without disruption.

---

## Phase 5: User Story 3 - Blind & Non-Blind Mobile/Barcode Count Execution (Priority: P1)

**Goal**: Warehouse counters and store associates use a responsive scanner UI on mobile devices or desktop workstations to scan locations, product barcodes, select batches, enter serial numbers, and submit physical quantities—with strict server-level suppression of expected system stock for Blind Counts.

**Independent Test**: Assign a Blind Count task to Counter A; verify the API response contains zero expected quantities or stock balances; counter scans location barcode and product barcode, enters physical count, and submits; verify immutable count entry record is created.

### Tests for User Story 3
- [x] T029 [P] [US3] Create Vitest tests for barcode resolution, batch/serial scanning, decimal quantity validation, and backend blind count projection security in `src/test/inventory/stock-count-blind-security.test.ts`

### Implementation for User Story 3
- [x] T030 [P] [US3] Implement Zod schemas for single and bulk count entries with unit-of-measure decimal precision validation in `src/modules/stock-count/schemas/count-entry.schema.ts`
- [x] T031 [US3] Implement Count Task Assignment Service (`assignTask`, `reassignTask`, `getAssignedTasksForEmployee`) in `src/modules/stock-count/services/count-assignment.service.ts`
- [x] T032 [US3] Implement Count Execution Service (`submitEntry`, `bulkSubmitEntries`, `resolveBarcodeTarget`) enforcing backend Blind Count data projection in `src/modules/stock-count/services/count-execution.service.ts`
- [x] T033 [US3] Implement server functions for count execution and barcode lookups in `src/modules/stock-count/api/count-execution.server.ts`
- [x] T034 [P] [US3] Implement Zustand stores for mobile barcode scanning and offline indexed entry synchronization in `src/modules/stock-count/stores/stock-count-scanner.store.ts` and `src/modules/stock-count/stores/stock-count-offline.store.ts`
- [x] T035 [P] [US3] Implement Mobile Barcode Scanner & Quantity Entry Pad component using `@zxing/browser` in `src/modules/stock-count/components/execution/MobileCountScanner.tsx`
- [x] T036 [P] [US3] Implement Physical Count Entry Table component for desktop workstation users in `src/modules/stock-count/components/execution/CountEntryTable.tsx`
- [x] T037 [US3] Implement Count Execution route view in `src/routes/inventory/count/execute.$sessionId.tsx`

**Checkpoint**: User Story 3 functional. Mobile and desktop users can scan barcodes, enter quantities, and blind counters cannot inspect expected quantities.

---

## Phase 6: User Story 4 - Cutoff-Aware Snapshot & Expected Quantity Reconciliation Engine (Priority: P1)

**Goal**: Capture an immutable on-hand balance snapshot when a session is released, and dynamically calculate expected quantities at physical counting cutoff by accounting for all posted ledger movements occurring between the snapshot and the counting cutoff: `Expected = Snapshot + Net Posted Movements`.

**Independent Test**: Capture snapshot of 100 units; post a purchase receipt (+20) and sales issue (-10) to the ledger after snapshot; counter enters physical count of 108; verify variance engine computes expected quantity = 110, variance = -2 (shortage), and variance value using valuation cost.

### Tests for User Story 4
- [x] T038 [P] [US4] Create Vitest tests for baseline snapshot capture, cutoff movement ledger replay, variance calculation, and valuation costing in `src/test/inventory/stock-count-variance-engine.test.ts`

### Implementation for User Story 4
- [x] T039 [US4] Implement Count Snapshot Service (`captureBaselineSnapshot`, `getSnapshotItems`) capturing on-hand balances with unit costs in `src/modules/stock-count/services/count-snapshot.service.ts`
- [x] T040 [US4] Implement Stock Count Variance Engine Service (`calculateExpectedQuantity`, `evaluateVariancesForSession`, `computeVarianceValuation`) querying `inventory_ledger_entries` in `src/modules/stock-count/services/count-variance-engine.service.ts`
- [x] T041 [US4] Implement server functions for snapshot items and session variance calculation in `src/modules/stock-count/api/count-variances.server.ts`
- [x] T042 [P] [US4] Implement Variance Summary KPI Card and Variance Line Table components with valuation metrics in `src/modules/stock-count/components/variances/VarianceSummaryCards.tsx` and `src/modules/stock-count/components/variances/VarianceDataTable.tsx`
- [x] T043 [US4] Implement Variance Review route view in `src/routes/inventory/count/variances.$sessionId.tsx`

**Checkpoint**: User Story 4 functional. Expected quantities dynamically factor in valid post-snapshot ledger movements, preventing false discrepancies.

---

## Phase 7: User Story 5 - Discrepancy Investigation, Recounts & Multi-Round Comparisons (Priority: P1)

**Goal**: Flag items with variances exceeding configurable thresholds for mandatory recount, assign independent counters for Round 2 without overwriting Round 1 entries, enable side-by-side round comparisons, and record root cause investigation findings.

**Independent Test**: Flag an item with -30 variance for recount; assign Counter B for Round 2; verify Round 1 entry remains immutable; Counter B records 98 units; supervisor reviews Round 1 and Round 2 side-by-side and logs investigation notes.

### Tests for User Story 5
- [x] T044 [P] [US5] Create Vitest tests for recount triggering, multi-round entry immutability, independent assignment, and investigation logging in `src/test/inventory/stock-count-recounts.test.ts`

### Implementation for User Story 5
- [x] T045 [P] [US5] Implement Zod schemas for recount requests and variance investigation logging in `src/modules/stock-count/schemas/count-recount.schema.ts`
- [x] T046 [US5] Implement Count Recount Service (`requestRecount`, `resolveRecount`, `getMultiRoundComparison`) in `src/modules/stock-count/services/count-recount.service.ts`
- [x] T047 [US5] Implement server functions for recount management and investigation in `src/modules/stock-count/api/count-recounts.server.ts`
- [x] T048 [P] [US5] Implement Multi-Round Recount Comparison Table component with side-by-side round history in `src/modules/stock-count/components/recounts/RecountComparisonTable.tsx`
- [x] T049 [P] [US5] Implement Variance Investigation Modal component with root cause categorization in `src/modules/stock-count/components/variances/VarianceInvestigationModal.tsx`
- [x] T050 [US5] Implement Recounts Management route view in `src/routes/inventory/count/recounts.$sessionId.tsx`

**Checkpoint**: User Story 5 functional. Discrepancies are investigated, recounts append new rounds without mutating historical entries, and supervisors have complete side-by-side visibility.

---

## Phase 8: User Story 6 - Segregated Multi-Tier Approval & Atomic Stock Adjustment Posting (Priority: P1)

**Goal**: Apply multi-tier approval based on financial impact thresholds, enforce segregation of duties (counter cannot approve own count), and atomically post approved variances into the existing central `StockPostingEngine` to update `stock_balances` and write immutable `inventory_ledger_entries` with zero duplicate adjustments.

**Independent Test**: Take an approved session with +5 surplus and -2 shortage; verify counter cannot approve own count; authorized manager approves; posting is executed with idempotency key; verify `inventory_transactions` record of type `STOCK_ADJUSTMENT` is created; verify `stock_balances` update atomically; verify duplicate request returns idempotent success; verify operational lock is released.

### Tests for User Story 6
- [x] T051 [P] [US6] Create Vitest tests for segregation of duties enforcement, multi-tier approval limits, atomic adjustment posting into `StockPostingEngine`, and idempotency replays in `src/test/inventory/stock-count-approval-posting.test.ts`

### Implementation for User Story 6
- [x] T052 [P] [US6] Implement Zod schemas for approval, rejection, and adjustment posting in `src/modules/stock-count/schemas/count-approval.schema.ts`
- [x] T053 [US6] Implement Count Approval & Posting Service (`approveSession`, `rejectSession`, `postAdjustmentToPostingEngine`) in `src/modules/stock-count/services/count-approval.service.ts`
- [x] T054 [US6] Implement server functions for session approvals and adjustment posting in `src/modules/stock-count/api/count-approvals.server.ts`
- [x] T055 [P] [US6] Implement Count Approval Queue & Adjustment Preview component in `src/modules/stock-count/components/approvals/CountApprovalQueue.tsx`
- [x] T056 [P] [US6] Implement Approval Confirmation Dialog with threshold escalation warnings in `src/modules/stock-count/components/approvals/ApprovalConfirmDialog.tsx`
- [x] T057 [US6] Implement Approvals Center route view in `src/routes/inventory/count/approvals.tsx`

**Checkpoint**: User Story 6 functional. Approved count adjustments post atomically into the existing `StockPostingEngine`, maintaining strict balance-ledger consistency and releasing operational locks.

---

## Phase 9: User Story 7 - Automated Event-Driven & Scheduled Cycle Count Rules Engine (Priority: P2)

**Goal**: Define recurring cycle count schedules (ABC classification) and event-driven automation rules (repeat manual adjustments, high-value shrinkage) so that counting sessions are generated automatically without human omission.

**Independent Test**: Configure ABC rule (Class A items counted weekly); execute automated cycle count worker; verify session is generated with correct scope; verify duplicate execution on the same date is skipped safely via idempotency check.

### Tests for User Story 7
- [x] T058 [P] [US7] Create Vitest tests for ABC cycle count scheduling, event triggers, rule condition evaluation, and duplicate session prevention in `src/test/inventory/stock-count-automation.test.ts`

### Implementation for User Story 7
- [x] T059 [P] [US7] Implement Zod schemas for automation rules and condition builders in `src/modules/stock-count/schemas/count-automation.schema.ts`
- [x] T060 [US7] Implement Count Automation Engine Service (`evaluateRules`, `generateScheduledSessions`, `evaluateEventTrigger`) in `src/modules/stock-count/services/count-automation.service.ts`
- [x] T061 [US7] Implement server functions for automation rules and manual trigger evaluations in `src/modules/stock-count/api/count-automation.server.ts`
- [x] T062 [P] [US7] Implement Automation Rules Table & Rule Builder Form component in `src/modules/stock-count/components/automation/AutomationRulesTable.tsx` and `src/modules/stock-count/components/automation/RuleBuilderForm.tsx`
- [x] T063 [US7] Implement Automation Management route view in `src/routes/inventory/count/automation.tsx`

**Checkpoint**: User Story 7 functional. Automated cycle counting rules and event triggers generate scheduled sessions safely.

---

## Phase 10: User Story 8 - Comprehensive Stock Accuracy, Shrinkage & Operational Lock Reporting (Priority: P2)

**Goal**: Deliver operational and financial reports covering inventory accuracy rate (IRA), shrinkage and variance values, employee counting performance, cycle count compliance, and POS lock duration impacts, with export capabilities to PDF, Excel, and CSV.

**Independent Test**: Generate Inventory Accuracy Report for completed sessions; verify accuracy percentage formula `(Matching / Total) * 100%`; export report to CSV and Excel; verify POS Lock Impact Report lists duration and blocked attempts accurately.

### Tests for User Story 8
- [x] T064 [P] [US8] Create Vitest tests for accuracy rate math, shrinkage rankings, employee KPIs, and CSV/Excel data generation in `src/test/inventory/stock-count-reports.test.ts`

### Implementation for User Story 8
- [x] T065 [P] [US8] Implement Zod schemas for report filtering and export options in `src/modules/stock-count/schemas/count-reports.schema.ts`
- [x] T066 [US8] Implement Count Reporting Service (`generateAccuracyReport`, `generateShrinkageReport`, `generateEmployeePerformanceReport`, `generatePosLockImpactReport`) in `src/modules/stock-count/services/count-reports.service.ts`
- [x] T067 [US8] Implement server functions for reports and exports in `src/modules/stock-count/api/count-reports.server.ts`
- [x] T068 [P] [US8] Implement Accuracy & Shrinkage Report Dashboard component with interactive charts in `src/modules/stock-count/components/reports/AccuracyReportDashboard.tsx`
- [x] T069 [P] [US8] Implement POS Lock Impact & Employee Performance Report Table components in `src/modules/stock-count/components/reports/PosLockImpactTable.tsx` and `src/modules/stock-count/components/reports/EmployeePerformanceTable.tsx`
- [x] T070 [US8] Implement Reports & Analytics route view in `src/routes/inventory/count/reports.tsx`

**Checkpoint**: User Story 8 functional. Executives, auditors, and managers have complete operational and financial visibility.

---

## Phase 11: Polish & Cross-Cutting Integration

**Purpose**: Sidebar navigation registration under the Inventory module, main Dashboard KPI overview, global error boundaries, and end-to-end regression validation.

- [x] T071 Implement Stock Count Main Dashboard route view with active sessions, scheduled counts, accuracy rate, and active lock alerts in `src/routes/inventory/count/index.tsx`
- [x] T072 Register Stock Count sub-navigation hierarchy under the existing `nav.sectionInventory` section with RBAC permission guards in `src/components/layout/AppSidebar.tsx`
- [x] T073 [P] Add internationalization translation strings for Stock Count in English and Arabic in `src/lib/i18n/locales/en/translation.json` and `src/lib/i18n/locales/ar/translation.json`
- [x] T074 Execute end-to-end regression test suite verifying zero regressions across POS checkout, Sales Order fulfillment, Inventory Transfers, and Purchasing Receiving in `src/test/inventory/stock-count-e2e-regression.test.ts`

---

## Dependencies & Story Completion Order

```mermaid
flowchart TD
    Setup[Phase 1: Setup] --> Foundation[Phase 2: Foundational Schema & RBAC]
    Foundation --> US1[Phase 3: US1 - Plans & Sessions MVP]
    US1 --> US2[Phase 4: US2 - POS Scope Locking & Alerts]
    US1 --> US3[Phase 5: US3 - Mobile/Barcode Execution & Blind Count]
    US1 --> US4[Phase 6: US4 - Cutoff Snapshot & Variance Engine]
    US3 & US4 --> US5[Phase 7: US5 - Discrepancy Investigation & Recounts]
    US4 & US5 --> US6[Phase 8: US6 - Approval & Atomic Posting into StockPostingEngine]
    US1 --> US7[Phase 9: US7 - Automated Cycle Count Rules Engine]
    US4 & US6 --> US8[Phase 10: US8 - Reports & Analytics]
    US2 & US6 & US8 --> Polish[Phase 11: Polish & Navigation Registration]
```

---

## Parallel Execution Opportunities

- **Phase 1 (Setup)**: T002, T003, T004 can be executed in parallel.
- **Phase 2 (Foundational)**: T008, T009, T010 can be executed in parallel once T005, T006, T007 complete.
- **User Story 1**: T011 (test), T012 (schemas), T016 (UI Form), T017 (UI Table) can run in parallel.
- **User Story 2**: T019 (test), T020 (schemas), T027 (POS Banner UI), T028 (Release Modal UI) can run in parallel.
- **User Story 3**: T029 (test), T030 (schemas), T034 (Zustand stores), T035 (Scanner UI), T036 (Table UI) can run in parallel.
- **User Story 4**: T038 (test), T042 (UI Cards & Table) can run in parallel with service development.
- **User Story 5**: T044 (test), T045 (schemas), T048 (Comparison UI), T049 (Investigation UI) can run in parallel.
- **User Story 6**: T051 (test), T052 (schemas), T055 (Approval Queue UI), T056 (Dialog UI) can run in parallel.
- **User Story 7**: T058 (test), T059 (schemas), T062 (Automation UI) can run in parallel.
- **User Story 8**: T064 (test), T065 (schemas), T068 (Dashboard UI), T069 (Report Tables UI) can run in parallel.

---

## Implementation Strategy & MVP Recommendation

1. **Phase 1 + Phase 2 + Phase 3 (MVP)**: Delivers a functional core where managers can define plans, create full or partial count sessions, and advance their lifecycle.
2. **Phase 4 (POS Locking)**: Critical priority; establishes operational lock coordination with active POS registers and prevents phantom sales during counting.
3. **Phase 5 + Phase 6 (Execution & Variance)**: Delivers mobile barcode scanning with server-level blind count protection and cutoff-aware snapshot reconciliation.
4. **Phase 7 + Phase 8 (Recounts & Posting)**: Enables forensic discrepancy investigations, immutable recounts, and atomic variance posting directly into `StockPostingEngine`.
5. **Phase 9 + Phase 10 + Phase 11 (Automation, Reports & Polish)**: Completes automated ABC cycle counting, executive reports, and AppSidebar integration.
