# Technical Research & Architecture Decisions: Stock Count & Stocktaking Management Module

**Feature Branch**: `019-stock-count-management`  
**Date**: 2026-11-17  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Research Overview & Executive Architecture Decisions

The Stock Count & Stocktaking Management Module extends the existing Enterprise Inventory and POS platform to provide complete, auditable physical stocktaking. In strict compliance with architectural constraints:
- **Zero Parallel Systems**: It directly interfaces with the existing `StockPostingEngine`, `InventoryLedgerEntry`, and `StockBalance` models.
- **Single-Company Multi-Warehouse**: Strictly uses `company_id`, rejecting multi-tenant additions.
- **Mathematical Exactness**: All quantities, percentages, and costs use `DECIMAL(18, 4)` and `decimal.js`.
- **Concurrency & Deadlock Prevention**: Employs deterministic key sorting and PostgreSQL row-level locks (`SELECT ... FOR UPDATE`).

---

## 2. Research Area 1: Scope-Based POS Operational Locking Architecture

### Context & Problem
When an inventory count is released for Warehouse A, POS counters and sales dispatchers must not alter the physical stock being counted under `HARD_FREEZE` or `SOFT_LOCK` modes. However, closing global POS operations or disconnecting cash registers would shut down business for unaffected stores and prevent cashiers from balancing their cash drawers.

### Evaluated Alternatives
1. *Application Memory / Redis Lock Flag*: Fragile, not ACID-compliant with PostgreSQL transactions, fails during server restarts, and misses direct database operations.
2. *Directly setting `is_frozen` on `stock_balances`*: Modifies live balance rows, increases write contention, and lacks historical auditing of who locked what, why, and when.
3. *Dedicated Relational Entity `inventory_count_operational_locks` with Active Indexing & Transactional Query Helper*: (Chosen) A dedicated table recording count session ID, company ID, warehouse ID, optional location ID, optional item ID, lock mode (`HARD_FREEZE`, `SOFT_LOCK`), status (`ACTIVE`, `RELEASED`), activation timestamps, and audit metadata.

### Architectural Decision
- Implement `inventory_count_operational_locks` with composite index `[company_id, warehouse_id, lock_status]`.
- Provide `StockCountLockService.evaluateLock(scope, tx)`:
  - Input: `{ companyId, warehouseId, locationId?, inventoryItemId? }`.
  - Evaluates active locks in descending order of specificity: Item-level lock -> Location-level lock -> Warehouse-level lock.
  - If `HARD_FREEZE` is active, throws `StockCountLockActiveError` (`STOCK_COUNT_LOCK_ACTIVE`).
  - If `SOFT_LOCK` is active, checks for explicit supervisor override token; if absent, raises warning / blocks checkout.
- **Integration Points**:
  - `pos-sales.service.ts` (`executeCheckout`): Evaluates lock for each cart line fulfillment warehouse inside the ACID transaction before calling `transactionPostingEngine.postSalesIssue()`.
  - `sales-goods-issue.service.ts`: Evaluates lock before posting dispatch.
  - `transfer-posting.service.ts`: Evaluates lock on source and destination warehouses before creating dispatch/receipt.
  - `pos-session.service.ts`: Cash management (open/close shift, pay-in/pay-out, cash drops) explicitly BYPASSES stock locking, allowing 100% normal cash operations.

---

## 3. Research Area 2: Cutoff-Aware Snapshot & Movement Reconciliation Engine

### Context & Problem
In `SNAPSHOT_COUNT` mode, counting takes time while normal warehouse operations continue. If a snapshot is taken at 09:00 (100 units on hand), 20 units are sold at 10:00 (posted to ledger), and the counter counts 80 units at 11:00, comparing 80 directly to 100 produces an erroneous -20 variance (false shrinkage).

### Architectural Decision
Expected Quantity at Counting Cutoff must be mathematically derived from the authoritative `inventory_ledger_entries`:

$$\text{Expected Quantity} = \text{Snapshot Quantity} + \sum (\text{QuantityIn}) - \sum (\text{QuantityOut})$$

Where movements meet the following criteria:
1. `company_id = session.companyId`
2. `warehouse_id = session.warehouseId`
3. `inventory_item_id = item.inventoryItemId`
4. `location_id IS NOT DISTINCT FROM item.locationId`
5. `batch_id IS NOT DISTINCT FROM item.batchId`
6. `transaction_date >= session.snapshotCreatedAt`
7. `transaction_date <= countEntry.createdAt` (or session cutoff timestamp)
8. Exclude unposted / draft transactions.

This calculation is encapsulated in `StockCountVarianceEngine.calculateExpectedQuantity()`. It guarantees zero phantom discrepancies and correctly attributes valid sales and receipts.

---

## 4. Research Area 3: Blind Count Backend & Data Layer Security

### Context & Problem
If counters can see expected quantities or current stock balances, they often skip physical counting or adjust their entries to match system expectations, defeating the purpose of physical stocktaking. Merely hiding columns in the UI is insufficient because network inspection (F12) reveals raw API responses.

### Architectural Decision
- Enforce Blind Counting strictly at the **API and Service Layer (Backend Projections)**.
- Define two distinct DTO models:
  1. `BlindCountTaskItemDTO`: Contains `id`, `sessionId`, `locationCode`, `productName`, `sku`, `barcode`, `unitOfMeasure`, `batchNumber`, `requiresSerial`. **Strictly excludes** `expectedQuantity`, `systemQuantityOnHand`, `quantityReserved`, `varianceQuantity`, and `varianceValue`.
  2. `SupervisorCountItemDTO`: Extends task item with expected quantities, snapshot details, variance numbers, and financial valuation.
- Enforce permission checks: Only callers with `inventory.count.view_expected_quantity` (Supervisors, Auditors, Managers) receive `SupervisorCountItemDTO`. Standard counters with `inventory.count.execute` strictly receive `BlindCountTaskItemDTO`.

---

## 5. Research Area 4: Multi-Round Recounts & Immutable Historical Tracking

### Context & Problem
When discrepancies occur, supervisors mandate recounts. If the system overwrites the original count entry, the audit trail is destroyed, making it impossible to detect fraud, identify counting errors, or evaluate counter accuracy.

### Architectural Decision
- Implement `inventory_count_entries` as an append-only, immutable record:
  - Columns: `id`, `count_session_id`, `count_item_id`, `round_number` (1, 2, 3), `counter_employee_id`, `scanned_barcode`, `physical_quantity`, `device_info`, `created_at`.
  - Database constraint: Unique index on `[count_session_id, count_item_id, round_number, counter_employee_id]` preventing accidental duplicate submissions for the same round.
- Implement `inventory_count_recounts`:
  - Tracks round escalation (`round_number`), previous round reference, assigned recount employee, recount reason, and resolution selection.
- In the Variance Review UI, supervisors inspect all counting rounds side-by-side with timestamps, employee names, and variance progression.

---

## 6. Research Area 5: Integration with Existing StockPostingEngine

### Context & Problem
Count reconciliation results in inventory surpluses (positive adjustments) or shortages (negative adjustments/shrinkage). The system must never write directly to `stock_balances` or bypass the inventory ledger.

### Architectural Decision
- Directly reuse `StockPostingEngine.postTransaction()` ([stock-posting-engine.service.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/stock-balance/services/stock-posting-engine.service.ts)):
  - Transaction Type: `STOCK_ADJUSTMENT`.
  - Reference Type: `STOCK_COUNT_SESSION`.
  - Reference ID: `countSession.sessionNumber`.
  - Idempotency Key: `CNT-POST-${countSession.id}-${countSession.version}`.
  - Positive Variance ($\text{Physical} > \text{Expected}$): Line with direction `IN`, quantity `variance_quantity`, stock status `AVAILABLE`.
  - Negative Variance ($\text{Physical} < \text{Expected}$): Line with direction `OUT`, quantity `|variance_quantity|`, stock status `AVAILABLE`.
  - Damaged Findings: Routed to direction `IN`, stock status `QUARANTINED` or `EXPIRED`.
- Guarantees:
  - Atomic execution inside PostgreSQL transaction.
  - Deterministic line sorting to prevent deadlocks under concurrent operations.
  - Immutable entries written to `inventory_ledger_entries`.
  - `stock_balances.quantity_reserved` remains strictly untouched.
  - Duplicate requests with identical idempotency key return cached success without duplicate posting.

---

## 7. Research Area 6: Real-Time POS Cashier Notifications & Terminal Awareness

### Context & Problem
Cashiers must immediately know if the warehouse fulfilling their counter is undergoing a stock count, what mode is active, and which items are restricted.

### Architectural Decision
- Extend `AppNotification` via `NotificationService.createNotification()`:
  - When a count session is `RELEASED`, dispatch event `STOCK_COUNT_RELEASED` with `entityType: 'INVENTORY_COUNT_SESSION'`, `warehouseId`, and `operationalMode`.
  - Active POS terminals listen for notifications and check active locks via TanStack Query polling / realtime subscription.
- Add `<PosStockCountBanner />` in `src/modules/pos/components/layout/`:
  - Visually alerts cashier: *"Inventory Stock Count in progress for Warehouse A (HARD_FREEZE). Stock-affecting sales are restricted."*
  - Shows count session number, warehouse name, count type, and operational mode.
  - Does NOT lock cash operations (shifts, cash drops, payments for committed orders).

---

## 8. Research Area 7: Automation & Rules Engine

### Context & Problem
Cycle counting requires scheduling rules (e.g., ABC classification: A items weekly, B items monthly, C items quarterly) or event-driven triggers (repeated adjustments or high-value shrinkage).

### Architectural Decision
- Implement `inventory_count_automation_rules` and `StockCountAutomationWorker`:
  - Rule Types: `SCHEDULED_CYCLE_COUNT`, `EVENT_TRIGGER_ADJUSTMENT`, `EVENT_TRIGGER_SHRINKAGE`, `RISK_THRESHOLD`.
  - Safe Expression Evaluator: JSON-structured rule conditions (e.g. `{ "field": "abc_classification", "operator": "EQUALS", "value": "A" }`), strictly avoiding arbitrary JavaScript `eval()` or unsanitized SQL.
  - Outbox / Worker execution: Reuses PostgreSQL `FOR UPDATE SKIP LOCKED` pattern from `SalesOutboxWorkerService` to prevent duplicate concurrent session generation.

---

## 9. Conclusion & Research Sign-Off

All technical unknowns, lock coordination mechanisms, reconciliation formulas, and posting integrations have been resolved. The design is fully validated against project constraints and the Constitution. Ready for Phase 1 design artifacts (`data-model.md`, `contracts/`, `quickstart.md`, `plan.md`).
