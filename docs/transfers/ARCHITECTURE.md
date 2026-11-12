# Inventory Balance Transfer Module — Enterprise Architecture Guide

**Module**: `011-inventory-transfers`  
**Phase**: Phase 11  
**Precision**: `DECIMAL(18, 4)` via `decimal.js`  
**Database**: PostgreSQL 15 + Prisma 7 ORM (`@/lib/db/prisma`)  
**Design Pattern**: Clean Layered Architecture + Centralized Stock Posting Engine + Pessimistic Row-Level Locking

---

## 1. Executive Summary & Core Tenets

The **Inventory Balance Transfer Module** coordinates multi-site, multi-warehouse stock relocations across retail branches, central distribution centers (CDCs), and quarantined holdings.

### Key Architectural Tenets:
1. **Three-Step Transfer Model**:
   - `Step 1 (Request & Multi-Tier Approval)`: Pre-allocates stock at origin warehouse via atomic reservations (`StockReservationsService`).
   - `Step 2 (Picking & Outbound Dispatch)`: Relocates physical custody from origin warehouse `AVAILABLE` stock to the company-wide **Singleton Virtual Transit Warehouse** (`WH-TRANSIT-VIRTUAL`) under `IN_TRANSIT` status.
   - `Step 3 (Destination Receiving, Inspection & Intake)`: Accepts good stock into destination warehouse `AVAILABLE`, routes damaged stock to destination `QUARANTINE` with mandatory photo evidence, and logs missing units as non-silent transit shortages.
2. **Centralized Posting Delegation**:
   - Zero transfer service directly updates `stock_balances`. All balance modifications and double-entry immutable ledgers are executed through `StockPostingEngine` (`src/modules/stock-balance/services/stock-posting-engine.service.ts`).
3. **Pessimistic Row-Level Concurrency Locking**:
   - Simultaneous transfer approvals lock `stock_balances` using `SELECT ... FOR UPDATE` ordered by `(inventory_item_id, warehouse_id, location_id, batch_id)`.
   - Zero double-allocation or negative balance is mathematically possible.
4. **Separation of Duties (SoD)**:
   - Self-approval is blocked unless explicitly enabled by company approval policy.
   - Transit shortage investigators are strictly prohibited from approving their own resolution or write-off (`resolvedByEmployeeId !== assignedInvestigatorEmployeeId`).
5. **No Silent Write-Offs**:
   - Discrepancies between dispatched and received quantities leave missing inventory locked inside `WH-TRANSIT-VIRTUAL` until formal controller authorization.

---

## 2. Custody Relocation Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Requester as Warehouse Requester
    actor Approver as Inventory Approver
    actor Picker as Warehouse Picker
    actor Dispatcher as Logistics Dispatcher
    actor Receiver as Destination Receiver
    actor Controller as Inventory Controller

    participant App as Transfer Service
    participant Transit as WH-TRANSIT-VIRTUAL
    participant Engine as StockPostingEngine
    participant DB as PostgreSQL DB

    Requester->>App: createTransferRequest() (DRAFT)
    Requester->>App: submitTransferRequest() (PENDING_APPROVAL)
    Approver->>App: approveTransfer() (Pessimistic Lock)
    App->>DB: Reserve Stock (StockReservationsService)
    App-->>Approver: APPROVED + Reservation Created

    Picker->>App: scanPickingItem() & completePickingSlip()
    Dispatcher->>App: postDispatch()
    App->>Engine: TRANSFER_DISPATCH (OUT Origin AVAILABLE, IN Transit IN_TRANSIT)
    Engine->>Transit: Credit IN_TRANSIT Custody
    App-->>Dispatcher: DISPATCHED / IN_TRANSIT

    Receiver->>App: postReceipt() (Inspect Good vs. Damaged vs. Shortage)
    App->>Engine: TRANSFER_RECEIPT (OUT Transit, IN Dest Good AVAILABLE, IN Dest Damaged QUARANTINE)
    alt Transit Shortage Detected (> 0 missing)
        App->>DB: Auto-open SHORTAGE Exception
        App->>App: Set Transfer UNDER_INVESTIGATION
        Note over Transit: Missing units remain in WH-TRANSIT-VIRTUAL
        Controller->>App: resolveException() (Approve Loss / Located)
        App->>Engine: Compensating STOCK_ADJUSTMENT (OUT Transit)
    end
    App-->>Receiver: COMPLETED (All Custody Reconciled)
```

---

## 3. Database Schema Entities

| Table | Prisma Model | Purpose |
|---|---|---|
| `inventory_transfer_settings` | `InventoryTransferSetting` | Company-wide singleton transit warehouse binding and operational governance policies |
| `inventory_transfers` | `InventoryTransfer` | Primary transfer order header with priority, status, and warehouse route |
| `inventory_transfer_items` | `InventoryTransferItem` | Line items with requested, approved, picked, dispatched, received, and lost quantities |
| `inventory_transfer_pickings` | `InventoryTransferPicking` | Picking session headers assigned to warehouse pickers |
| `inventory_transfer_picking_items` | `InventoryTransferPickingItem` | Picked line items with barcode scans, batches, and serial numbers |
| `inventory_transfer_dispatches` | `InventoryTransferDispatch` | Outbound shipment manifests with carrier details, plate numbers, and waybills |
| `inventory_transfer_dispatch_items` | `InventoryTransferDispatchItem` | Dispatched line item quantities with preserved unit costs |
| `inventory_transfer_receipts` | `InventoryTransferReceipt` | Inbound intake inspections at destination warehouse |
| `inventory_transfer_receipt_items` | `InventoryTransferReceiptItem` | Received good vs. damaged quarantine line breakdown |
| `inventory_transfer_exceptions` | `InventoryTransferException` | Formal dispute, shortage, and damage investigation cases |
| `inventory_transfer_status_history` | `InventoryTransferStatusHistory` | Immutable chronological status transition audit trail |

---

## 4. Virtual Transit Warehouse Safeguards

The singleton Virtual Transit Warehouse (`WH-TRANSIT-VIRTUAL`) is shielded by runtime guards in `StockPostingEngine` and `StockReservationsService`:
- **POS / Sales Block**: `SALES_ISSUE` transactions referencing `WH-TRANSIT-VIRTUAL` throw `Error: Virtual Transit Warehouse cannot be used directly for commercial sales issues`.
- **Direct Procurement Block**: `PURCHASE_RECEIPT` directly into `WH-TRANSIT-VIRTUAL` throws `Error: Direct purchase receipts into Virtual Transit Warehouse are prohibited`.
- **Reservation Block**: Commercial sales reservations against `WH-TRANSIT-VIRTUAL` throw `Error: Stock reservations cannot be created against the Virtual Transit Warehouse`.

---

## 5. Security & ABAC Scoping

- **Granular RBAC Permissions**: 22 catalogued permissions under `transfers.*` (e.g., `transfers.requests.create`, `transfers.approvals.tier1`, `transfers.dispatches.post`, `transfers.exceptions.resolve`).
- **ABAC Warehouse Scope Guard**: Employees can only create, pick, or dispatch from origin warehouses within their operational branch/warehouse assignments.
- **Cost Masking**: Unit costs and financial valuations are redacted for actors without `transfers.cost.view`.

