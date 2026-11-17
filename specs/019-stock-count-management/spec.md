# Feature Specification: Stock Count & Stocktaking Management Module

**Feature Branch**: `019-stock-count-management`  
**Created**: 2026-11-17  
**Status**: Draft  
**Input**: User description: "Implement a production-ready Stock Count & Stocktaking Management Module that integrates with the existing Inventory Management, Products/Variants, Warehouses/Locations, Stock Balances, Inventory Ledger, Stock Adjustments, Stores/Branches, POS Sessions/Cash Drawers, Sales/Sales Orders, Purchase Receiving, Transfers, Employees/RBAC, and Notifications/Audit Logs without creating a parallel or duplicate inventory counting system."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Count Plan Definition & Controlled Session Lifecycle (Priority: P1)

As an Inventory Manager or Stock Controller, I need to configure stock count plans (defining count types: Full, Partial, Cycle, Surprise, and Spot; operational scopes: warehouses, locations, categories, products, batches; operational modes: HARD_FREEZE, SOFT_LOCK, SNAPSHOT_COUNT; blind count policies; and discrepancy thresholds) and release them as executable count sessions, so that warehouse counts follow authorized standards without duplicate or overlapping execution.

**Why this priority**: Foundational core of the module. Without formal plan definitions and strict lifecycle state machines (`DRAFT` → `SCHEDULED` → `RELEASED` → `IN_PROGRESS` → `COUNT_COMPLETED` → `UNDER_REVIEW` → `PENDING_APPROVAL` → `APPROVED` → `POSTED` → `CLOSED`), counting operations cannot be coordinated, tracked, or audited.

**Independent Test**: Can be tested by creating a count plan for Warehouse W1, generating a count session, advancing it from Draft to Released and In-Progress, and verifying that:
1. Session transitions follow the validated lifecycle transitions.
2. System prevents creating overlapping conflicting sessions for the same warehouse scope.
3. State transitions log the executing employee, timestamp, and transition reason.
4. Pausing, cancelling, or reopening a session strictly adheres to permission checks.

**Acceptance Scenarios**:

1. **Given** an authorized Inventory Manager, **When** they create a Count Plan for Warehouse W1 specifying "Cycle Count" for High-Risk Categories with "Blind Count" enabled and "SOFT_LOCK" mode, **Then** the plan is saved with valid configuration rules, validation thresholds, and scope parameters.
2. **Given** an active Count Plan, **When** the manager releases a Count Session for Warehouse W1, **Then** the session state changes to `RELEASED`, items in the specified scope are locked or flagged according to operational mode, and counting tasks become available for assignment.
3. **Given** an active Count Session in `IN_PROGRESS` state, **When** a manager attempts to release another Full Count session for the identical warehouse scope, **Then** the system rejects the operation with a clear conflict validation error (`STOCK_COUNT_LOCK_ACTIVE`).
4. **Given** a session in `RELEASED` or `IN_PROGRESS` state, **When** an authorized supervisor pauses the count due to operational interruptions, **Then** the session transitions to `PAUSED`, active lock policies adapt accordingly, and resumes only upon explicit supervisor action.
5. **Given** a cancelled session, **When** inspecting inventory balances, **Then** the system guarantees zero modification to stock balances, reservations, or ledger entries.

---

### User Story 2 - Scope-Based POS Operational Locking & Real-Time Cashier Notifications (Priority: P1)

As a Retail Store Manager, Cashier, and Inventory Controller, I need the system to enforce scope-based operational locks when a count session is released (supporting `HARD_FREEZE`, `SOFT_LOCK`, and `SNAPSHOT_COUNT`), deliver real-time notifications to all POS terminals mapped to affected warehouses, block prohibited stock-deducting operations at checkout, and keep unrelated stores, non-stock cash transactions, and drawer reconciliations fully operational.

**Why this priority**: Solves the critical business problem where inventory is sold or moved while being counted, causing phantom variances and reconciliation chaos. Guarantees business continuity for unaffected stores while protecting counted stock.

**Independent Test**: Can be tested by releasing a `HARD_FREEZE` count session on Warehouse W1 (assigned to Store S1):
1. Terminal T1 in Store S1 receives an immediate operational restriction notification.
2. Cashier in T1 can continue non-stock operations (shift handover, cash drops, drawer reconciliation).
3. Attempting to complete checkout for an item stocked in Warehouse W1 is blocked with error `STOCK_COUNT_LOCK_ACTIVE`.
4. Terminal T2 in Store S2 (assigned to unaffected Warehouse W2) operates normally without restrictions.
5. Completing or releasing the count lock immediately restores normal selling operations on T1.

**Acceptance Scenarios**:

1. **Given** Store S1 mapped to Warehouse W1 and an active POS Session on Terminal T1, **When** a Full Count Session with `HARD_FREEZE` is released for Warehouse W1, **Then** Terminal T1 displays a persistent, non-intrusive banner indicating active inventory counting, warehouse scope, and restricted operations.
2. **Given** an active count lock on Warehouse W1, **When** a cashier attempts to checkout a cart containing products fulfilled from Warehouse W1, **Then** the system blocks the transaction at the backend validation layer, preserves the cart items intact, and provides an explanatory message.
3. **Given** an active count lock with `SOFT_LOCK` mode, **When** an item from the locked warehouse is added to a POS cart, **Then** the UI displays an explicit warning; if checkout is attempted, an authorized supervisor override is required before proceeding.
4. **Given** an active count session on Warehouse W1, **When** a cashier performs cash drawer balancing, cash pay-in/pay-out, or shift closing, **Then** the system permits these non-stock operations without obstruction.
5. **Given** an active count lock on Warehouse W1, **When** Store S2 operates using Warehouse W2, **Then** cashiers at Store S2 can sell, return, and checkout without any restriction or degradation.
6. **Given** an already committed sale or payment prior to lock activation, **When** lock activation occurs, **Then** the existing committed order remains valid and is not retroactively invalidated.
7. **Given** a count session completed, cancelled, or granted emergency release, **When** the lock is released, **Then** the system logs the release actor, timestamp, and audit reason, and notifies all connected POS terminals that normal operations have resumed.

---

### User Story 3 - Blind & Non-Blind Mobile/Barcode Count Execution (Priority: P1)

As a Warehouse Counter or Store Associate, I need an execution interface optimized for mobile scanners and desktop workstations to scan location barcodes, product barcodes/SKUs, select batches, enter serial numbers, and record physical counted quantities—with strict server-level suppression of expected stock quantities during Blind Counts.

**Why this priority**: Core operational activity where data is collected. Guarantees data accuracy and integrity by preventing counters from biasing physical numbers to match expected system stock.

**Independent Test**: Can be tested by assigning a Blind Count session to a warehouse employee:
1. Verify the employee's API payload and UI contain zero expected quantity or variance data.
2. Counter scans a location barcode, scans product barcodes, enters counted quantities, and submits entries.
3. System records entries immutably with employee ID, timestamp, device metadata, and serial/batch details.
4. Attempting to fetch expected quantities without elevated permissions results in an authorization denial.

**Acceptance Scenarios**:

1. **Given** a count session configured with "Blind Count", **When** a counting employee views assigned counting tasks, **Then** the backend API and frontend view strictly omit expected system quantities, variance fields, and stock balances.
2. **Given** a counting employee in the warehouse, **When** they scan a shelf/bin location barcode followed by a product barcode, **Then** the system resolves the inventory item, validates location scoping, and prompts for physical quantity entry.
3. **Given** a batch-tracked product, **When** recording count data, **Then** the system requires selecting or scanning the specific batch number and validates batch association.
4. **Given** a serial-tracked product, **When** recording count data, **Then** the counter must scan individual serial numbers; the system verifies each serial's uniqueness and checks whether it exists in warehouse stock.
5. **Given** a submitted count entry, **When** the counter attempts to silently modify or overwrite it, **Then** the system rejects direct mutation, requiring a formal recount or audited correction workflow.

---

### User Story 4 - Cutoff-Aware Snapshot & Expected Quantity Reconciliation Engine (Priority: P1)

As an Inventory Controller and Cost Accountant, I need the system to take an immutable inventory snapshot upon count initiation and calculate expected quantities at physical cutoff by accounting for all posted ledger movements occurring between the snapshot and the counting cutoff, so that normal warehouse operations during `SNAPSHOT_COUNT` do not produce false variances.

**Why this priority**: Vital mathematical integrity. In modern operations, business cannot always stop completely. A robust cutoff reconciliation engine prevents double-counting movements or miscalculating shrinkage.

**Independent Test**: Can be tested by initiating a Snapshot Count with initial snapshot quantity of 100 units:
1. Record snapshot of 100 units.
2. Post an approved purchase receipt of 20 units and a sales dispatch of 10 units before counting cutoff.
3. Counter records physical count of 108 units.
4. Reconciliation engine calculates expected quantity = 100 + 20 - 10 = 110 units.
5. Variance is calculated as 108 - 110 = -2 units (shortage of 2).
6. Verify no movement is counted twice and unposted transactions are excluded.

**Acceptance Scenarios**:

1. **Given** a Count Session initiated with snapshot generation, **When** the snapshot is captured, **Then** the system records snapshot timestamp, item ID, warehouse ID, location, batch, and exact on-hand quantity.
2. **Given** valid posted inventory transactions (sales issue, purchase receipt, transfer) occurring between snapshot time and physical counting timestamp, **When** variances are calculated, **Then** the system computes: `Expected Quantity = Snapshot Quantity + Net Posted Movements (Inflow - Outflow)`.
3. **Given** an unposted draft transaction or a transaction belonging to another warehouse, **When** calculating expected quantity, **Then** the engine strictly ignores unposted or out-of-scope movements.
4. **Given** a calculated variance, **When** calculating variance monetary value, **Then** the system applies the current inventory valuation unit cost (FIFO/moving average) from the inventory item master, never using selling price.
5. **Given** zero expected quantity and a positive physical count, **When** computing variance percentage, **Then** the system safely calculates 100% surplus without division-by-zero errors.

---

### User Story 5 - Discrepancy Investigation, Recounts & Multi-Round Comparisons (Priority: P1)

As a Count Supervisor and Internal Auditor, I need to review detected discrepancies, flag high-variance items exceeding configurable value or percentage thresholds, assign recounts to independent employees without overwriting round-1 counts, and compare multi-round entries side-by-side to determine root causes.

**Why this priority**: Operational control and fraud prevention. Prevents single-person counting errors and ensures material inventory discrepancies are independently verified before any financial adjustment is posted.

**Independent Test**: Can be tested by creating a session with a high-variance item:
1. Counter A records 50 units against 100 expected units (variance: -50 units).
2. Supervisor flags line for recount with reason "High variance exceeding 20%".
3. System assigns Round 2 to Counter B while preserving Counter A's round-1 entry intact.
4. Counter B records 98 units.
5. Supervisor reviews Round 1 (50) and Round 2 (98) side-by-side, investigates, and selects Round 2 as authoritative with audit justification.

**Acceptance Scenarios**:

1. **Given** a count item where variance exceeds defined thresholds (e.g., > 5% or > $500 value), **When** count entries are submitted, **Then** the system automatically flags the item as `RECOUNT_REQUIRED` and alerts the supervisor.
2. **Given** an item flagged for recount, **When** the supervisor triggers a recount, **Then** the system creates a new counting round (Round 2), allows assignment to a different employee, and preserves Round 1 records as immutable history.
3. **Given** an active recount, **When** the new employee counts, **Then** they cannot see the previous round's results if blind count remains active for recounts.
4. **Given** multiple counting rounds completed, **When** the supervisor reviews the variance screen, **Then** all rounds are displayed with counter names, timestamps, physical quantities, and variance progression.
5. **Given** unresolved discrepancies, **When** an auditor conducts an investigation, **Then** they can log investigation findings, attach supporting evidence/notes, and recommend final resolution quantities.

---

### User Story 6 - Segregated Multi-Tier Approval & Atomic Stock Adjustment Posting (Priority: P1)

As an Inventory Manager and Chief Accountant, I need to review finalized count sessions, verify discrepancy explanations, apply multi-tier approval based on financial impact thresholds, and atomically post approved variances into the existing central inventory posting engine (`StockPostingEngine`) to update `stock_balances` and write immutable `inventory_ledger_entries` without double-posting.

**Why this priority**: Financial governance and database consistency. Guarantees segregation of duties (counter cannot approve own count) and ensures stock balances are updated ONLY through the existing, battle-tested inventory ledger engine.

**Independent Test**: Can be tested by taking an approved count session with a surplus of 5 units and shortage of 2 units:
1. Verify counter cannot approve their own count when segregation of duties is enabled.
2. Authorized manager approves the session.
3. Adjustment posting is triggered with an idempotency key.
4. Verify `inventory_transactions` record of type `STOCK_ADJUSTMENT` is created with lines for +5 and -2.
5. Verify `stock_balances` are updated atomically and `inventory_ledger_entries` are written.
6. Verify stock reservations remain unchanged.
7. Submitting duplicate posting request returns the idempotent success result without creating duplicate ledger records.

**Acceptance Scenarios**:

1. **Given** an enterprise policy requiring segregation of duties, **When** an employee who recorded count entries attempts to approve the count session, **Then** the system blocks the approval action with `SEGREGATION_OF_DUTIES_VIOLATION`.
2. **Given** a count session with total variance value exceeding a manager's approval limit, **When** the manager approves, **Then** the session transitions to `PENDING_EXECUTIVE_APPROVAL` rather than immediately posting.
3. **Given** a fully approved count session, **When** the posting operation is executed, **Then** the system builds an atomic `PostInventoryTransactionRequest` of type `STOCK_ADJUSTMENT`, generates a unique idempotency key, and executes via `StockPostingEngine`.
4. **Given** a successful adjustment posting, **When** inspecting database records, **Then** the source count session records the resulting `inventory_transaction_id`, updates status to `POSTED`, and releases all active operational locks.
5. **Given** active stock reservations on the counted inventory items, **When** adjustment is posted, **Then** `quantity_reserved` on `stock_balances` remains strictly unchanged.
6. **Given** an already posted count session, **When** any user attempts to edit, recalculate, or re-post, **Then** the system strictly rejects modifications to posted sessions.

---

### User Story 7 - Automated Event-Driven & Scheduled Cycle Count Rules Engine (Priority: P2)

As an Inventory Controller, I need to define recurring cycle count schedules and event-driven automation rules (e.g., daily/weekly Category A items, monthly Category B items, trigger spot counts after repeat manual adjustments, or initiate counts when stock drops below safety thresholds) so that counting sessions are generated automatically without human omission.

**Why this priority**: Transforms inventory management from reactive, disruptive annual counts to proactive, continuous auditing with higher inventory accuracy and zero business downtime.

**Independent Test**: Can be tested by configuring an ABC cycle count schedule:
1. Configure Category A items for weekly cycle counting.
2. Scheduled automation worker evaluates rules and generates a draft count session for scheduled items.
3. Verify idempotency: running the scheduler multiple times on the same date does not create duplicate sessions.
4. Configure event trigger: 3 consecutive manual adjustments on SKU-X triggers an automated spot count session.

**Acceptance Scenarios**:

1. **Given** an ABC classification rule (Class A: weekly, Class B: monthly, Class C: quarterly), **When** the scheduled automation job executes, **Then** it selects items due for counting and creates a scheduled count session.
2. **Given** a configured event rule ("Trigger spot count if inventory adjustment exceeds $1,000"), **When** such an adjustment is posted, **Then** the automation engine creates an unannounced spot count session for the affected item and warehouse.
3. **Given** an automated rule execution, **When** the session is generated, **Then** an automation log is written recording rule ID, triggered conditions, affected items, and generated session ID.
4. **Given** a duplicate schedule execution attempt on the same day, **When** evaluated, **Then** the rule's idempotency check prevents duplicate session creation.

---

### User Story 8 - Comprehensive Stock Accuracy, Shrinkage & Operational Lock Reporting (Priority: P2)

As an Executive, Auditor, and Operations Director, I need comprehensive reports covering stock count summary, inventory accuracy rates (IRA), shrinkage and variance values, employee counting performance, cycle count compliance, and POS lock duration impacts, with export capabilities to PDF, Excel, and CSV.

**Why this priority**: Executive visibility, compliance reporting, and operational optimization. Enables management to identify loss patterns, evaluate warehouse performance, and ensure audit compliance.

**Independent Test**: Can be tested by generating reports for a completed counting period:
1. Verify Inventory Accuracy Report calculates correct formula: `(Counted Items Matching System / Total Counted Items) * 100%`.
2. Verify Shrinkage Report lists total shortage quantity and cost valuation.
3. Verify POS Impact Report shows exact start, end, and duration of warehouse operational locks and affected stores.
4. Export reports to CSV and Excel and verify data alignment.

**Acceptance Scenarios**:

1. **Given** historical completed count sessions, **When** generating the Inventory Accuracy Report filtered by warehouse and date range, **Then** the report displays overall accuracy percentage, absolute variance value, and net variance value.
2. **Given** completed sessions with shortages, **When** viewing the Shrinkage Report, **Then** items are ranked by total financial loss based on master valuation unit costs.
3. **Given** an Employee Counting Performance Report, **When** generated, **Then** it shows items counted per hour, discrepancy rates, and recount frequency per employee.
4. **Given** any generated report, **When** the user clicks "Export to Excel" or "Export to PDF", **Then** the system outputs a formatted document respecting active filters and RBAC data scope.

---

### Edge Cases

- **Concurrent POS Checkout during Lock Transition**: If a POS checkout starts milliseconds before a `HARD_FREEZE` lock is activated, the backend transaction acquiring the row-level lock determines outcome: if payment was finalized and ledger entry committed before lock activation, the sale is honored; if checkout attempts to acquire lock after lock timestamp, it is cleanly rejected with `STOCK_COUNT_LOCK_ACTIVE`.
- **Negative Stock & Overrides**: If a counted item has negative on-hand balance in system (due to prior negative overrides) and physical count is positive or zero, variance calculation correctly handles the math: `Variance = Physical - (-Negative) = Physical + Negative`.
- **Damaged or Expired Goods Found During Count**: When counters discover damaged or expired units during physical counting, the system allows recording separate condition sub-quantities (Good vs Damaged/Expired); upon adjustment posting, damaged units are routed to `QUARANTINED` or `EXPIRED` stock status rather than `AVAILABLE`.
- **Zero Physical Quantity on Active Stock**: When an item has 50 units on hand in system but physical count is 0, the system requires confirmation notes to avoid accidental omission, and records a variance of -50 units.
- **Uncounted Items in Scope**: For a Full Count, items existing in warehouse stock balances that were not scanned or counted are flagged as "Uncounted"; the system prompts the manager to either mark them as Zero Stock (creating shortages) or exclude them before final approval.
- **Network Disconnection During Barcode Scanning**: Counter's mobile client stores scanned entries locally in an indexed offline queue; upon reconnection, entries sync with idempotency keys to prevent duplicate count rows.
- **Warehouse Location Renamed or Deactivated Mid-Count**: System validates location status at session release; if a location is modified during counting, session retains snapshot references and logs an audit warning.
- **Emergency Lock Release**: In critical emergencies (e.g. urgent hospital supply or customer crisis), an authorized manager can perform an emergency release with a mandatory written justification; this immediately unblocks POS operations while leaving the count session in `UNDER_REVIEW` or `PAUSED`.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow authorized users to create, update, schedule, release, pause, cancel, and close stock count sessions.
- **FR-002**: System MUST allow authorized users to define reusable count plans with configurable count types, scopes, operational modes, and schedules.
- **FR-003**: System MUST support Full Physical Counts, Partial Counts, Cycle Counts, Surprise Counts, Location Counts, Batch Counts, and Serial Number Counts.
- **FR-004**: System MUST support warehouse and location multi-selection and hierarchical scoping (Company → Branch → Warehouse → Zone → Location).
- **FR-005**: System MUST support product, variant, category, batch, and serial number filtering within count scopes.
- **FR-006**: System MUST generate an immutable stock snapshot upon count session activation, recording on-hand balance, item, warehouse, location, and batch.
- **FR-007**: System MUST enforce Blind Counting by stripping expected system quantities, stock balances, and variance data from backend APIs and database access layers for counting employees.
- **FR-008**: System MUST support barcode scanning for warehouse locations, product SKUs, GTIN barcodes, batch numbers, and individual serial numbers.
- **FR-009**: System MUST support manual quantity entry with unit-of-measure decimal precision validation.
- **FR-010**: System MUST allow assigning count tasks to specific warehouse employees, counting teams, and supervisors.
- **FR-011**: System MUST support multiple counting rounds (Round 1, Round 2, Round 3) while preserving all previous count entries immutably.
- **FR-012**: System MUST automatically calculate variance quantity (`Physical - Expected`), variance percentage, and variance monetary value using master inventory valuation unit costs.
- **FR-013**: System MUST provide a structured recount workflow allowing supervisors to trigger recounts, assign them to distinct employees, and record recount reasons.
- **FR-014**: System MUST provide variance investigation tools to log root causes, attach documentation, and record discrepancy findings.
- **FR-015**: System MUST enforce multi-tier approval workflows based on configurable financial thresholds and segregation of duties (counter cannot approve own count).
- **FR-016**: System MUST generate formal Stock Adjustment requests directly linked to approved count sessions.
- **FR-017**: System MUST post approved adjustments into the existing `StockPostingEngine` to atomically update `stock_balances` and write immutable `inventory_ledger_entries`.
- **FR-018**: System MUST enforce Scope-Based POS Operational Locking supporting `HARD_FREEZE`, `SOFT_LOCK`, and `SNAPSHOT_COUNT` modes.
- **FR-019**: System MUST deliver real-time operational notifications and banners to active POS sessions when an associated warehouse count is released, paused, or completed.
- **FR-020**: System MUST strictly isolate locks to the affected store/warehouse scope, keeping unrelated stores, non-stock cash transactions, and drawer reconciliations fully operational.
- **FR-021**: System MUST support automated cycle count session generation based on recurring cron/calendar schedules.
- **FR-022**: System MUST support event-driven count generation triggered by business events (repeated manual adjustments, high shrinkage, suspicious transfers).
- **FR-023**: System MUST support configurable ABC inventory classification based on sales value, movement frequency, and inventory risk.
- **FR-024**: System MUST support risk-based count prioritization targeting high-value, high-theft, or expiring items.
- **FR-025**: System MUST support automated task assignment balancing counting workloads among available warehouse employees.
- **FR-026**: System MUST generate operational and financial reports (Accuracy, Shrinkage, Variance, Employee Performance, POS Lock Impact) with PDF, Excel, and CSV export.
- **FR-027**: System MUST record immutable audit log entries for all state transitions, count submissions, overrides, approvals, and emergency releases.
- **FR-028**: System MUST support offline barcode counting with client-side caching and idempotent synchronization upon network reconnection.
- **FR-029**: System MUST support scheduled distribution of count accuracy and variance reports to designated managers via the existing notification system.

---

### Key Entities *(include if feature involves data)*

- **CountPlan (`inventory_count_plans`)**: Master configuration entity defining reusable count rules, count type, default operational mode, blind count policy, recount thresholds, and recurrence schedules.
- **CountPlanScope (`inventory_count_plan_scopes`)**: Scope definitions linked to a plan (warehouses, zones, locations, categories, products).
- **CountSession (`inventory_count_sessions`)**: Primary execution entity tracking an active or historical count instance, warehouse, count type, operational mode, lifecycle status, start/end timestamps, snapshot references, and approval metadata.
- **CountSessionScope (`inventory_count_session_scopes`)**: Explicit operational boundaries for a session (warehouse, locations, product variants, batches).
- **CountSnapshotItem (`inventory_count_snapshot_items`)**: Immutable snapshot record captured at session activation storing baseline on-hand balance, location, batch, and unit cost.
- **CountEntry (`inventory_count_entries`)**: Individual physical count entry recorded by an employee, capturing round number, scanned identifiers, physical quantity, device metadata, and timestamp.
- **CountAssignment (`inventory_count_assignments`)**: Task allocation linking an employee or counting team to specific locations, zones, or items within a session.
- **CountVariance (`inventory_count_variances`)**: Reconciled discrepancy record comparing physical count against cutoff-adjusted expected stock, calculating variance quantity, percentage, valuation, investigation notes, and resolution status.
- **CountRecount (`inventory_count_recounts`)**: Recount iteration record linking previous rounds, recount reason, assigned employee, and resolution outcome.
- **CountOperationalLock (`inventory_count_operational_locks`)**: Active lock record tracking locked warehouse/location/item scope, lock mode (`HARD_FREEZE`, `SOFT_LOCK`), activated timestamp, released timestamp, release reason, and authorized actor.
- **CountAutomationRule (`inventory_count_automation_rules`)**: Configurable trigger rule defining schedule, event condition, ABC criteria, and target plan for automated session creation.
- **CountAutomationLog (`inventory_count_automation_logs`)**: Execution history of automated rules recording trigger time, status, matched conditions, and generated session ID.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Warehouse counters can complete physical barcode scanning and entry submission in under 3 seconds per item.
- **SC-002**: Active POS terminals receive operational lock notifications within 2 seconds of a count session being released.
- **SC-003**: 100% of sales transactions attempting to issue stock from a `HARD_FREEZE` locked warehouse are blocked before inventory commitment.
- **SC-004**: Zero disruption to sales, checkout, cash drawer reconciliation, or returns in stores operating from warehouses not involved in the count.
- **SC-005**: 100% of blind count API responses and queries omit expected quantities and stock balance numbers for non-supervisory employees.
- **SC-006**: Reconciliation calculation accurately accounts for 100% of posted inventory movements occurring between snapshot capture and physical counting cutoff.
- **SC-007**: All approved count discrepancies post atomically into the existing `StockPostingEngine`, maintaining exact mathematical alignment between `stock_balances` and `inventory_ledger_entries`.
- **SC-008**: Recounts and adjustments achieve 100% audit traceability with zero overwriting of historical count entries.

---

## Assumptions

- Single-company multi-branch/multi-warehouse architecture: Company ID is inherited from the existing organization model; multi-tenancy is explicitly not introduced.
- Existing `StockPostingEngine` is the sole authoritative mechanism for altering physical stock balances and creating `inventory_ledger_entries`.
- Existing `PosSession` and `PosTerminal` models provide the source of truth for POS store-to-warehouse mapping.
- Master product valuation cost (from `inventory_items` / `products`) is used for calculating variance financial values rather than retail selling prices.
- Existing `AppNotification` table and notification service provide the foundation for dispatching operational count alerts to store managers and cashiers.
- Standard PostgreSQL transaction isolation and row-level pessimistic locking (`FOR UPDATE`) are utilized to prevent race conditions during lock evaluation and adjustment posting.
