# Technical Research & Architectural Decisions
## Inventory Balance Transfer Module – Enterprise ERP (Phase 11)

**Branch**: `011-inventory-transfers`  
**Date**: 2026-11-10  
**Feature Spec**: [`specs/011-inventory-transfers/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Architectural Decisions & Rationale

### Decision 1: Virtual Transit Warehouse Architecture & POS Isolation
- **Selected**: **Single Company-Wide Virtual Transit Warehouse Entity with Guarded Operational Scopes**
- **Rationale**:
  - In a multi-facility enterprise ERP, goods leaving a source warehouse cannot be instantaneously received at a destination warehouse. During transport, inventory legally belongs to the company, has monetary asset value, and must be accounted for in the general inventory balance.
  - Creating a designated virtual warehouse record in `warehouses` (e.g., `code = 'WH-TRANSIT-VIRTUAL'`, `is_central = false`, with type `TRANSIT`) allows re-using the existing `stock_balances` and `inventory_ledger_entries` schema without creating a separate, redundant ledger table.
  - To prevent accidental stock contamination, POS terminals, B2B sales orders, purchase receipts, and regular customer reservations are programmatically and structurally barred from querying or allocating stock against this warehouse. The transit warehouse is accessible exclusively through transfer dispatch, receiving, and reconciliation services.
  - A singleton configuration record in `inventory_transfer_settings` stores `transit_warehouse_id` for the company, ensuring exactly one virtual transit warehouse is used consistently across all branches.
- **Alternatives Considered**:
  - *Alternative A (Direct Source-to-Destination Movement upon Dispatch)*: Rejected because destination warehouses would show physical stock on hand before the shipment actually arrives, allowing retail stores to sell goods that are still on a truck.
  - *Alternative B (Separate Transit Ledger Table)*: Rejected because duplicating ledger tables violates Core ERP Rule #3 ("Never duplicate the inventory ledger") and creates reporting divergence between physical and transit stock.
  - *Alternative C (Per-Branch Transit Warehouses)*: Rejected because maintaining dozens of virtual transit warehouses introduces administrative sprawl without operational benefit; a single company-wide transit warehouse tagged with source/destination warehouse IDs in transfer transactions provides complete traceability with minimal complexity.

---

### Decision 2: Three-Step Transfer Workflow & Reservation Timing
- **Selected**: **Three-Step Workflow (Request/Approval -> Picking/Dispatch -> Receiving/Reconciliation) with Reservation Upon Approval**
- **Rationale**:
  - Transfer requests represent planned needs that may be rejected, modified, or delayed by management. Reserving stock at the moment of request creation risks locking valuable inventory prematurely, causing false stock-outs for retail POS or sales channels.
  - Stock reservation must occur **immediately upon final approval**. At that moment, the demand is authorized and committed; the system calculates `Available = On Hand - Reserved` and calls `StockReservationsService.createReservation()` with pessimistic locking to prevent race conditions.
  - Physical stock (`quantity_on_hand`) remains unchanged during approval and picking. Physical stock deduction occurs exclusively at **Dispatch Posting**, which atomically decrements source `quantity_on_hand`, decrements source `quantity_reserved`, and increments transit `quantity_on_hand`.
- **Alternatives Considered**:
  - *Alternative A (Reserve on Request Submission)*: Rejected because unapproved drafts or pending requests could paralyze stock availability across the company.
  - *Alternative B (Deduct Stock on Picking)*: Rejected because picking is a physical warehouse staging activity; if a vehicle breaks down or dispatch is cancelled, stock has not left the warehouse premises. Deducting stock prior to dispatch creates accounting ledger discrepancies.
  - *Alternative C (Two-Step Direct Transfer without Staging)*: Rejected because modern warehouse operations require separation of picking duties (pickers) from logistics manifests and driver handoff (dispatch officers).

---

### Decision 3: Partial Dispatches, Multi-Shipments & Reservation Maintenance
- **Selected**: **Proportional Reservation Relieving with Staggered Dispatch Documents**
- **Rationale**:
  - High-volume transfers often exceed single-vehicle payload limits or depend on supplier delivery batches. For example, an approved transfer of 100 units may dispatch 60 units on Truck A and 40 units on Truck B.
  - When Dispatch Note 1 is posted for 60 units:
    1. 60 units of the active reservation are fulfilled/released via `StockReservationsService`.
    2. 60 units of physical stock move from Source to Transit.
    3. The remaining 40 units remain actively reserved at the source warehouse under the original transfer line.
    4. The transfer transitions to `PARTIALLY_DISPATCHED`.
  - If the source warehouse subsequently determines that the remaining 40 units cannot be fulfilled, authorized users can execute `Close Remaining Line`, which releases the 40-unit reservation without invalidating the already dispatched 60 units.
- **Alternatives Considered**:
  - *Alternative A (All-or-Nothing Full Dispatch)*: Rejected as inflexible and incompatible with enterprise freight operations.
  - *Alternative B (Auto-Cancel Remaining Balance on First Dispatch)*: Rejected because multi-vehicle dispatches are normal operational procedures, not exceptions.

---

### Decision 4: Receiving Inspection, Damaged Goods & Quarantine Segregation
- **Selected**: **Explicit Dual-Quantity Receiving (Good vs. Damaged) with Direct Quarantine Status Routing**
- **Rationale**:
  - Goods arriving at a destination warehouse may suffer damage during transit (water, crushing, temperature excursions). Merely recording gross received quantities risks mixing broken goods into sellable retail inventory.
  - The Goods Receipt Note captures:
    - `quantity_received_good`: Relieves Transit Warehouse OUT; Adds to Destination Warehouse IN under `AVAILABLE` stock status in prime bin locations.
    - `quantity_received_damaged`: Relieves Transit Warehouse OUT; Adds to Destination Warehouse IN under `DAMAGED` / `QUARANTINE` stock status in designated quarantine bin locations.
  - Recording damaged items automatically triggers an `inventory_transfer_exceptions` record with category `DAMAGED_GOODS`, prompting evidence upload (photos, carrier inspection slips) and formal salvage/claim resolution.
- **Alternatives Considered**:
  - *Alternative A (Reject Entire Delivery if Any Damaged)*: Rejected because turning away a 500-unit shipment due to 5 damaged items paralyzes branch retail replenishment.
  - *Alternative B (Receive All as Good and Adjust Later)*: Rejected because damaged stock would temporarily appear sellable on POS terminals, risking customer dissatisfaction and defective product checkout.

---

### Decision 5: Transit Shortage Investigation & Discrepancy Reconciliation
- **Selected**: **Non-Silent Exception Case with Transit Holding & Authorized Compensating Adjustment**
- **Rationale**:
  - If 100 units are dispatched but only 90 units arrive, 10 units are physically missing. Automatically reducing transit inventory to 0 with a silent adjustment hides potential theft, loss, or vendor miscounts from management.
  - The system records receipt of 90 units into destination stock and reduces transit stock by 90.
  - The 10 missing units **remain recorded in the Virtual Transit Warehouse** under an active `SHORTAGE` exception case with status `UNDER_INVESTIGATION`.
  - The transfer cannot be marked `COMPLETED` while open exceptions exist.
  - An assigned Investigation Officer conducts root-cause analysis (carrier liability, driver log, source packing error).
  - Once a resolution is proposed (e.g., `CONFIRMED_CARRIER_LOSS`), an authorized Inventory Controller must sign off. Upon approval, the system executes an authorized compensatory `STOCK_ADJUSTMENT` through `StockPostingEngine` to write off the 10 units from the Virtual Transit Warehouse with complete ledger linkage.
- **Alternatives Considered**:
  - *Alternative A (Automatic Write-Off upon Receipt)*: Rejected because silent adjustments obscure operational loss, encourage employee theft, and defeat internal audit compliance.
  - *Alternative B (Leave Discrepancy Unresolved Forever)*: Rejected because open transit quantities distort inventory valuation balance sheets.

---

### Decision 6: Integration with Existing Stock Posting Engine & Ledgers
- **Selected**: **Delegation to `StockPostingEngine` for All Balance & Ledger Alterations**
- **Rationale**:
  - `src/modules/stock-balance/services/stock-posting-engine.service.ts` is the foundational single source of truth for stock balance modifications. It already enforces pessimistic row locking (`SELECT ... FOR UPDATE`), idempotency key checks, non-negative stock verification, deterministic line sorting, and immutable `inventory_ledger_entries` generation.
  - Transfer services (`TransferDispatchService`, `TransferReceivingService`, `TransferReconciliationService`) do NOT write directly to `stock_balances`. Instead, they construct typed `PostInventoryTransactionRequest` payloads and delegate to `StockPostingEngine.postTransaction()` within an overarching database transaction.
  - For dispatch: `transactionType: 'TRANSFER_DISPATCH'`, Source Warehouse `direction: 'OUT'`, Transit Warehouse `direction: 'IN'`.
  - For receipt: `transactionType: 'TRANSFER_RECEIPT'`, Transit Warehouse `direction: 'OUT'`, Destination Warehouse `direction: 'IN'`.
- **Alternatives Considered**:
  - *Direct SQL updates to stock_balances*: Strictly prohibited by ERP Rule #3 and Rule #6.

---

### Decision 7: Granular RBAC, Separation of Duties & ABAC Warehouse Scoping
- **Selected**: **Three-Tier Authorization Model (RBAC Permissions + Separation-of-Duties + Warehouse Scope ABAC)**
- **Rationale**:
  - **RBAC**: Uses `Permission` keys following `transfers.<resource>.<action>` (e.g., `transfers.request.create`, `transfers.approval.approve`, `transfers.dispatch.post`, `transfers.receiving.post`, `transfers.cost.view`).
  - **Separation of Duties (SoD)**: The requester is strictly barred from approving their own transfer request when an independent approval policy is active. Pickers cannot dispatch unless granted distinct logistics roles. Receiving officers cannot approve discrepancy write-offs.
  - **ABAC Data Scoping**: Checks the employee's `assignment_scopes` and `user_permission_overrides`. Source warehouse staff can only pick and dispatch transfers originating from their assigned warehouse; destination warehouse staff can only receive transfers destined for their assigned warehouse.
  - All rules are enforced both at the server function service layer and through PostgreSQL Row-Level Security (RLS) policies.
- **Alternatives Considered**:
  - *Single "Warehouse Staff" Role*: Rejected because lack of granular separation between dispatch, receiving, and approval creates severe fraud and inventory loss vulnerability.

---

## 2. Best Practices & Design Patterns

1. **Transactional Outbox Pattern**: State mutations (dispatch, receipt, exception opened) write an outbox event record within the same database transaction. The background worker publishes to Redis/event streams only after the database transaction successfully commits.
2. **Idempotency Enforcement**: Every sensitive mutation (`submit`, `approve`, `dispatch`, `receive`, `resolve`) requires a unique client-generated UUID `idempotency_key`. Re-submitting an identical key returns the prior result without double-posting ledger movements.
3. **Preserved Inventory Valuation**: Unit acquisition cost is read from the source warehouse inventory balance at dispatch time and carried through the transit debit, transit credit, and destination debit, preventing arbitrary cost revaluations.
4. **Deterministic Deadlock Prevention**: All multi-item operations sort item keys (`warehouseId_inventoryItemId_locationId_batchId`) prior to acquiring pessimistic row locks.

