# Data Model & Relational Architecture: Stock Balance & Centralized Inventory Stock Engine

**Feature**: Stock Balance & Centralized Inventory Stock Engine Module  
**Branch**: `007-stock-balance-engine`  
**Date**: 2026-11-05  
**Domain Expert**: `@backend-specialist` (Systems Architect & Database Specialist)  
**Status**: Ready for Implementation  

---

## 1. Architectural Principles & Relational ERD

### Core Relational Architecture

The Stock Balance Management data model implements the enterprise decoupling mandate:
1. **Decoupled Master Data**: `inventory_items` and `products` define *what* can be stored; `stock_balances` and `inventory_ledger_entries` define *where, how much, and what state* physical goods exist.
2. **Decoupled Store Availability**: `stores` never hold stock balance rows; store sellable availability is dynamically computed from `store_warehouses` $\times$ `stock_balances`.
3. **Dual-Layer Inventory Accounting**:
   - `stock_balances`: High-performance operational state (On Hand, Reserved, Available) with row-level locking.
   - `inventory_ledger_entries`: Append-only, immutable book of record with database-enforced write-once triggers.
4. **Document-Driven Posting**: All changes originate from formal `inventory_transactions` documents with distinct transaction lines and idempotency guarantees.

```mermaid
erDiagram
    COMPANY ||--o{ STOCK_BALANCE : owns
    INVENTORY_ITEM ||--o{ STOCK_BALANCE : tracks
    WAREHOUSE ||--o{ STOCK_BALANCE : locates
    WAREHOUSE_LOCATION |o--o{ STOCK_BALANCE : "specific bin"
    INVENTORY_BATCH |o--o{ STOCK_BALANCE : "specific batch"
    
    COMPANY ||--o{ INVENTORY_TRANSACTION : originates
    WAREHOUSE ||--o{ INVENTORY_TRANSACTION : source
    WAREHOUSE |o--o{ INVENTORY_TRANSACTION : destination
    INVENTORY_TRANSACTION ||--|{ INVENTORY_TRANSACTION_LINE : contains
    INVENTORY_ITEM ||--o{ INVENTORY_TRANSACTION_LINE : item
    
    INVENTORY_TRANSACTION_LINE ||--|| INVENTORY_LEDGER_ENTRY : "immutable record"
    STOCK_BALANCE ||..o{ INVENTORY_LEDGER_ENTRY : "updates balance"

    COMPANY ||--o{ STOCK_RESERVATION : holds
    STOCK_RESERVATION ||--|{ STOCK_RESERVATION_LINE : allocates
    INVENTORY_ITEM ||--o{ STOCK_RESERVATION_LINE : reserves
    WAREHOUSE ||--o{ STOCK_RESERVATION_LINE : reserves_at

    COMPANY ||--o{ STOCK_RECONCILIATION : conducts
    WAREHOUSE ||--o{ STOCK_RECONCILIATION : audits
    STOCK_RECONCILIATION ||--|{ STOCK_RECONCILIATION_LINE : verifies
    INVENTORY_TRANSACTION |o--o| STOCK_RECONCILIATION : "adjusts via"
```

---

## 2. Enums & Domain Types

### `StockStatus`
Governs the operational availability and quality state of inventory quantities.
```prisma
enum StockStatus {
  AVAILABLE      // Eligible for sale, fulfillment, and transfer
  QUARANTINED    // Held for quality inspection; physical count only, non-sellable
  DAMAGED        // Broken/damaged goods; non-sellable, awaiting write-off or return
  EXPIRED        // Past expiration date; strictly blocked from sale and dispatch
  BLOCKED        // Administratively frozen (e.g. pending recall or legal hold)
  IN_TRANSIT     // Physically en route between warehouses during transfer
}
```

### `InventoryTransactionType`
Classifies the business origin and accounting intent of stock documents.
```prisma
enum InventoryTransactionType {
  OPENING_BALANCE       // Initial warehouse setup baseline count
  PURCHASE_RECEIPT      // Inbound receipt from vendor purchase order
  SALES_ISSUE           // Outbound dispatch for customer/POS sale
  SALES_RETURN          // Inbound return from customer
  PURCHASE_RETURN       // Outbound return to vendor
  STOCK_ADJUSTMENT      // Cycle count or manual discrepancy correction
  TRANSFER_DISPATCH     // Outbound leg of inter-warehouse stock transfer
  TRANSFER_RECEIPT      // Inbound leg of inter-warehouse stock transfer
  INVENTORY_REVERSAL    // Compensatory mirror reversal of a posted document
  STOCK_RECONCILIATION  // System-audited discrepancy alignment transaction
}
```

### `InventoryTransactionStatus`
Document lifecycle states strictly managed by the posting engine.
```prisma
enum InventoryTransactionStatus {
  DRAFT       // Open document under edit; zero effect on inventory balances
  SUBMITTED   // Submitted for approval or execution; pending post
  APPROVED    // Formally approved by supervisor; ready for execution
  POSTED      // Committed to ledger and balances; strictly immutable
  REVERSED    // A posted document that has been fully compensated by a reversal document
  CANCELLED   // Discarded before posting; zero ledger impact
}
```

### `TransactionDirection`
Defines physical and accounting movement vector for transaction and ledger lines.
```prisma
enum TransactionDirection {
  IN   // Stock increment (+ delta)
  OUT  // Stock decrement (- delta)
}
```

### `ReservationStatus`
Lifecycle states for time-bounded order inventory allocations.
```prisma
enum ReservationStatus {
  DRAFT                 // Unallocated reservation document
  ACTIVE                // Reserved stock held in warehouse; reduces Available
  PARTIALLY_FULFILLED   // Portion dispatched; remaining portion still held
  FULFILLED             // 100% of reserved quantity dispatched and completed
  PARTIALLY_RELEASED    // Portion cancelled/released; remaining still held
  RELEASED              // 100% of unfulfilled reserved quantity returned to Available
  EXPIRED               // Automatically expired due to elapsed time; reserved released
  CANCELLED             // Cancelled prior to allocation or fulfillment
}
```

### `ReservationReferenceType`
Business documents originating a stock reservation.
```prisma
enum ReservationReferenceType {
  SALES_ORDER     // E-Commerce or B2B sales order
  POS_ORDER       // In-store POS pending order or layaway
  TRANSFER_ORDER  // Inter-warehouse transfer staging reservation
  MANUAL          // Administrative hold
}
```

### `ReconciliationStatus`
Status of automated or physical reconciliation audits.
```prisma
enum ReconciliationStatus {
  IN_PROGRESS           // Audit run initiated and counting/verifying
  BALANCED              // Verified zero discrepancy across all items checked
  DISCREPANCY_DETECTED  // Variance detected; requires manager review and adjustment
  RESOLVED              // Discrepancy resolved via approved adjustment transaction
  CANCELLED             // Cancelled or superseded audit run
}
```

---

## 3. Relational Schema Definitions

### 1. `StockBalance` (`stock_balances`)
The authoritative operational real-time quantity record. Zero floating-point arithmetic (`DECIMAL(18, 4)`).

```prisma
model StockBalance {
  id                 BigInt      @id @default(autoincrement())
  companyId          BigInt      @map("company_id")
  inventoryItemId    BigInt      @map("inventory_item_id")
  warehouseId        BigInt      @map("warehouse_id")
  locationId         BigInt?     @map("location_id")
  batchId            BigInt?     @map("batch_id")
  stockStatus        StockStatus @default(AVAILABLE) @map("stock_status")
  quantityOnHand     Decimal     @default(0.0000) @map("quantity_on_hand") @db.Decimal(18, 4)
  quantityReserved   Decimal     @default(0.0000) @map("quantity_reserved") @db.Decimal(18, 4)
  isNegativeOverride Boolean     @default(false) @map("is_negative_override")
  version            Int         @default(1)
  createdAt          DateTime    @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime    @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company       Company            @relation(fields: [companyId], references: [id], onDelete: Restrict)
  inventoryItem InventoryItem      @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  warehouse     Warehouse          @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location      WarehouseLocation? @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch         InventoryBatch?    @relation(fields: [batchId], references: [id], onDelete: Restrict)

  @@unique([companyId, inventoryItemId, warehouseId, locationId, batchId, stockStatus], map: "uq_stock_balances_dimensions")
  @@index([companyId, inventoryItemId, warehouseId, stockStatus], map: "idx_stock_balances_lookup")
  @@index([warehouseId, locationId], map: "idx_stock_balances_location")
  @@index([inventoryItemId, batchId], map: "idx_stock_balances_batch")
  @@map("stock_balances")
}
```

#### Database Constraints on `stock_balances`:
```sql
ALTER TABLE stock_balances ADD CONSTRAINT chk_stock_balances_on_hand_non_negative
  CHECK (quantity_on_hand >= 0 OR is_negative_override = TRUE);

ALTER TABLE stock_balances ADD CONSTRAINT chk_stock_balances_reserved_non_negative
  CHECK (quantity_reserved >= 0);

ALTER TABLE stock_balances ADD CONSTRAINT uq_stock_balances_nulls_not_distinct
  UNIQUE NULLS NOT DISTINCT (company_id, inventory_item_id, warehouse_id, location_id, batch_id, stock_status);
```

---

### 2. `InventoryTransaction` (`inventory_transactions`)
Header document for all inventory-altering operations.

```prisma
model InventoryTransaction {
  id                     BigInt                    @id @default(autoincrement())
  companyId              BigInt                    @map("company_id")
  transactionNumber      String                    @map("transaction_number") @db.VarChar(50)
  transactionType        InventoryTransactionType  @map("transaction_type")
  status                 InventoryTransactionStatus @default(DRAFT)
  transactionDate        DateTime                  @default(now()) @map("transaction_date") @db.Timestamptz(6)
  warehouseId            BigInt                    @map("warehouse_id")
  destinationWarehouseId BigInt?                   @map("destination_warehouse_id")
  referenceType          String?                   @map("reference_type") @db.VarChar(50)
  referenceId            String?                   @map("reference_id") @db.VarChar(100)
  notes                  String?                   @db.Text
  idempotencyKey         String?                   @unique @map("idempotency_key") @db.VarChar(128)
  reversedTransactionId  BigInt?                   @unique @map("reversed_transaction_id")
  createdByEmployeeId    BigInt?                   @map("created_by_employee_id")
  submittedByEmployeeId  BigInt?                   @map("submitted_by_employee_id")
  approvedByEmployeeId   BigInt?                   @map("approved_by_employee_id")
  postedByEmployeeId     BigInt?                   @map("posted_by_employee_id")
  postedAt               DateTime?                 @map("posted_at") @db.Timestamptz(6)
  createdAt              DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company              Company                    @relation(fields: [companyId], references: [id], onDelete: Restrict)
  warehouse            Warehouse                  @relation("TransactionSourceWarehouse", fields: [warehouseId], references: [id], onDelete: Restrict)
  destinationWarehouse Warehouse?                 @relation("TransactionDestinationWarehouse", fields: [destinationWarehouseId], references: [id], onDelete: Restrict)
  reversedTransaction  InventoryTransaction?      @relation("TransactionReversalLink", fields: [reversedTransactionId], references: [id], onDelete: Restrict)
  reversalOriginOf     InventoryTransaction?      @relation("TransactionReversalLink")
  createdByEmployee    Employee?                  @relation("TransactionCreatedBy", fields: [createdByEmployeeId], references: [id], onDelete: SetNull)
  submittedByEmployee  Employee?                  @relation("TransactionSubmittedBy", fields: [submittedByEmployeeId], references: [id], onDelete: SetNull)
  approvedByEmployee   Employee?                  @relation("TransactionApprovedBy", fields: [approvedByEmployeeId], references: [id], onDelete: SetNull)
  postedByEmployee     Employee?                  @relation("TransactionPostedBy", fields: [postedByEmployeeId], references: [id], onDelete: SetNull)
  lines                InventoryTransactionLine[]
  ledgerEntries        InventoryLedgerEntry[]
  reconciliationAudit  StockReconciliation?       @relation("ReconciliationAdjustmentTx")

  @@unique([companyId, transactionNumber])
  @@index([companyId, warehouseId, status])
  @@index([transactionType, status])
  @@index([transactionDate(sort: Desc)])
  @@map("inventory_transactions")
}
```

---

### 3. `InventoryTransactionLine` (`inventory_transaction_lines`)
Individual inventory line items associated with a transaction header.

```prisma
model InventoryTransactionLine {
  id              BigInt               @id @default(autoincrement())
  transactionId   BigInt               @map("transaction_id")
  inventoryItemId BigInt               @map("inventory_item_id")
  warehouseId     BigInt               @map("warehouse_id")
  locationId      BigInt?              @map("location_id")
  batchId         BigInt?              @map("batch_id")
  stockStatus     StockStatus          @default(AVAILABLE) @map("stock_status")
  quantity        Decimal              @map("quantity") @db.Decimal(18, 4)
  direction       TransactionDirection
  unitCost        Decimal?             @map("unit_cost") @db.Decimal(18, 4)
  notes           String?              @db.Text
  createdAt       DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)

  transaction   InventoryTransaction             @relation(fields: [transactionId], references: [id], onDelete: Cascade)
  inventoryItem InventoryItem                    @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  warehouse     Warehouse                        @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location      WarehouseLocation?               @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch         InventoryBatch?                  @relation(fields: [batchId], references: [id], onDelete: Restrict)
  serials       InventoryTransactionLineSerial[]
  ledgerEntry   InventoryLedgerEntry?

  @@index([transactionId])
  @@index([inventoryItemId, warehouseId])
  @@map("inventory_transaction_lines")
}
```

#### Database Constraints on `inventory_transaction_lines`:
```sql
ALTER TABLE inventory_transaction_lines ADD CONSTRAINT chk_tx_lines_quantity_positive
  CHECK (quantity > 0.0000);
```

---

### 4. `InventoryTransactionLineSerial` (`inventory_transaction_line_serials`)
Traceability bridge mapping individual serial numbers to movement lines.

```prisma
model InventoryTransactionLineSerial {
  id                BigInt   @id @default(autoincrement())
  transactionLineId BigInt   @map("transaction_line_id")
  serialNumberId    BigInt   @map("serial_number_id")
  createdAt         DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  transactionLine InventoryTransactionLine @relation(fields: [transactionLineId], references: [id], onDelete: Cascade)
  serialNumber    InventorySerialNumber    @relation(fields: [serialNumberId], references: [id], onDelete: Restrict)

  @@unique([transactionLineId, serialNumberId])
  @@index([serialNumberId])
  @@map("inventory_transaction_line_serials")
}
```

---

### 5. `InventoryLedgerEntry` (`inventory_ledger_entries`)
Append-only, immutable book of record. Enforced by database trigger.

```prisma
model InventoryLedgerEntry {
  id                BigInt               @id @default(autoincrement())
  companyId         BigInt               @map("company_id")
  transactionId     BigInt               @map("transaction_id")
  transactionLineId BigInt               @unique @map("transaction_line_id")
  inventoryItemId   BigInt               @map("inventory_item_id")
  warehouseId       BigInt               @map("warehouse_id")
  locationId        BigInt?              @map("location_id")
  batchId           BigInt?              @map("batch_id")
  stockStatus       StockStatus          @map("stock_status")
  direction         TransactionDirection
  quantityIn        Decimal              @default(0.0000) @map("quantity_in") @db.Decimal(18, 4)
  quantityOut       Decimal              @default(0.0000) @map("quantity_out") @db.Decimal(18, 4)
  quantityBefore    Decimal              @map("quantity_before") @db.Decimal(18, 4)
  quantityAfter     Decimal              @map("quantity_after") @db.Decimal(18, 4)
  unitCost          Decimal?             @map("unit_cost") @db.Decimal(18, 4)
  transactionDate   DateTime             @map("transaction_date") @db.Timestamptz(6)
  createdAt         DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)

  company         Company                  @relation(fields: [companyId], references: [id], onDelete: Restrict)
  transaction     InventoryTransaction     @relation(fields: [transactionId], references: [id], onDelete: Restrict)
  transactionLine InventoryTransactionLine @relation(fields: [transactionLineId], references: [id], onDelete: Restrict)
  inventoryItem   InventoryItem            @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  warehouse       Warehouse                @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location        WarehouseLocation?       @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch           InventoryBatch?          @relation(fields: [batchId], references: [id], onDelete: Restrict)

  @@index([companyId, inventoryItemId, warehouseId, transactionDate(sort: Desc)])
  @@index([warehouseId, transactionDate(sort: Desc)])
  @@index([transactionId])
  @@map("inventory_ledger_entries")
}
```

#### Immutability Triggers & Invariants:
```sql
-- Mathematical consistency check constraint
ALTER TABLE inventory_ledger_entries ADD CONSTRAINT chk_ledger_equation
  CHECK (quantity_after = (quantity_before + quantity_in - quantity_out));

ALTER TABLE inventory_ledger_entries ADD CONSTRAINT chk_ledger_non_negative_in_out
  CHECK (quantity_in >= 0.0000 AND quantity_out >= 0.0000);

-- Native immutability trigger
CREATE OR REPLACE FUNCTION fn_prevent_inventory_ledger_tampering()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'DATABASE SECURITY VIOLATION: inventory_ledger_entries records are immutable and cannot be updated or deleted.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_inventory_ledger_immutability
  BEFORE UPDATE OR DELETE ON inventory_ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION fn_prevent_inventory_ledger_tampering();
```

---

### 6. `StockReservation` (`stock_reservations`)
Order-level inventory reservation header document.

```prisma
model StockReservation {
  id                    BigInt                   @id @default(autoincrement())
  companyId             BigInt                   @map("company_id")
  reservationNumber     String                   @map("reservation_number") @db.VarChar(50)
  referenceType         ReservationReferenceType @map("reference_type")
  referenceId           String?                  @map("reference_id") @db.VarChar(100)
  status                ReservationStatus        @default(DRAFT)
  expiresAt             DateTime                 @map("expires_at") @db.Timestamptz(6)
  notes                 String?                  @db.Text
  createdByEmployeeId   BigInt?                  @map("created_by_employee_id")
  cancelledByEmployeeId BigInt?                  @map("cancelled_by_employee_id")
  createdAt             DateTime                 @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                 @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company             Company                @relation(fields: [companyId], references: [id], onDelete: Restrict)
  createdByEmployee   Employee?              @relation("ReservationCreatedBy", fields: [createdByEmployeeId], references: [id], onDelete: SetNull)
  cancelledByEmployee Employee?              @relation("ReservationCancelledBy", fields: [cancelledByEmployeeId], references: [id], onDelete: SetNull)
  lines               StockReservationLine[]

  @@unique([companyId, reservationNumber])
  @@index([companyId, status, expiresAt])
  @@index([referenceType, referenceId])
  @@map("stock_reservations")
}
```

---

### 7. `StockReservationLine` (`stock_reservation_lines`)
Item-level quantity allocations within a reservation document.

```prisma
model StockReservationLine {
  id                BigInt             @id @default(autoincrement())
  reservationId     BigInt             @map("reservation_id")
  inventoryItemId   BigInt             @map("inventory_item_id")
  warehouseId       BigInt             @map("warehouse_id")
  locationId        BigInt?            @map("location_id")
  batchId           BigInt?            @map("batch_id")
  quantityRequested Decimal            @map("quantity_requested") @db.Decimal(18, 4)
  quantityReserved  Decimal            @map("quantity_reserved") @db.Decimal(18, 4)
  quantityFulfilled Decimal            @default(0.0000) @map("quantity_fulfilled") @db.Decimal(18, 4)
  quantityReleased  Decimal            @default(0.0000) @map("quantity_released") @db.Decimal(18, 4)
  createdAt         DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt         DateTime           @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  reservation   StockReservation   @relation(fields: [reservationId], references: [id], onDelete: Cascade)
  inventoryItem InventoryItem      @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  warehouse     Warehouse          @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location      WarehouseLocation? @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch         InventoryBatch?    @relation(fields: [batchId], references: [id], onDelete: Restrict)

  @@index([reservationId])
  @@index([inventoryItemId, warehouseId])
  @@map("stock_reservation_lines")
}
```

#### Reservation Mathematical Constraints:
```sql
ALTER TABLE stock_reservation_lines ADD CONSTRAINT chk_reservation_lines_math
  CHECK (
    quantity_reserved >= 0.0000 AND
    quantity_fulfilled >= 0.0000 AND
    quantity_released >= 0.0000 AND
    (quantity_fulfilled + quantity_released) <= quantity_reserved
  );
```

---

### 8. `StockReconciliation` (`stock_reconciliations`)
Formal cycle count or balance-to-ledger audit execution.

```prisma
model StockReconciliation {
  id                    BigInt               @id @default(autoincrement())
  companyId             BigInt               @map("company_id")
  reconciliationNumber  String               @map("reconciliation_number") @db.VarChar(50)
  warehouseId           BigInt               @map("warehouse_id")
  reconciliationDate    DateTime             @default(now()) @map("reconciliation_date") @db.Timestamptz(6)
  status                ReconciliationStatus @default(IN_PROGRESS)
  totalItemsChecked     Int                  @default(0) @map("total_items_checked")
  discrepantItemsCount  Int                  @default(0) @map("discrepant_items_count")
  executedByEmployeeId  BigInt?              @map("executed_by_employee_id")
  approvedByEmployeeId  BigInt?              @map("approved_by_employee_id")
  resolvedTransactionId BigInt?              @unique @map("resolved_transaction_id")
  notes                 String?              @db.Text
  createdAt             DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime             @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company             Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  warehouse           Warehouse                 @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  executedByEmployee  Employee?                 @relation("ReconciliationExecutedBy", fields: [executedByEmployeeId], references: [id], onDelete: SetNull)
  approvedByEmployee  Employee?                 @relation("ReconciliationApprovedBy", fields: [approvedByEmployeeId], references: [id], onDelete: SetNull)
  resolvedTransaction InventoryTransaction?     @relation("ReconciliationAdjustmentTx", fields: [resolvedTransactionId], references: [id], onDelete: SetNull)
  lines               StockReconciliationLine[]

  @@unique([companyId, reconciliationNumber])
  @@index([companyId, warehouseId, status])
  @@map("stock_reconciliations")
}
```

---

### 9. `StockReconciliationLine` (`stock_reconciliation_lines`)
Item-level variance detection and count results.

```prisma
model StockReconciliationLine {
  id                     BigInt      @id @default(autoincrement())
  reconciliationId       BigInt      @map("reconciliation_id")
  inventoryItemId        BigInt      @map("inventory_item_id")
  locationId             BigInt?     @map("location_id")
  batchId                BigInt?     @map("batch_id")
  stockStatus            StockStatus @default(AVAILABLE) @map("stock_status")
  balanceOnHand          Decimal     @map("balance_on_hand") @db.Decimal(18, 4)
  ledgerCalculatedOnHand Decimal     @map("ledger_calculated_on_hand") @db.Decimal(18, 4)
  physicalCountedQty     Decimal?    @map("physical_counted_qty") @db.Decimal(18, 4)
  varianceQuantity       Decimal     @map("variance_quantity") @db.Decimal(18, 4)
  isResolved             Boolean     @default(false) @map("is_resolved")
  notes                  String?     @db.Text
  createdAt              DateTime    @default(now()) @map("created_at") @db.Timestamptz(6)

  reconciliation StockReconciliation @relation(fields: [reconciliationId], references: [id], onDelete: Cascade)
  inventoryItem  InventoryItem       @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location       WarehouseLocation?  @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch          InventoryBatch?     @relation(fields: [batchId], references: [id], onDelete: Restrict)

  @@index([reconciliationId])
  @@index([inventoryItemId])
  @@map("stock_reconciliation_lines")
}
```

---

## 4. State Machines & Operational Transitions

### Inventory Transaction Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Draft
    DRAFT --> SUBMITTED : Submit
    DRAFT --> CANCELLED : Cancel
    SUBMITTED --> APPROVED : Approve
    SUBMITTED --> CANCELLED : Reject
    APPROVED --> POSTED : Atomic Post Execution
    POSTED --> REVERSED : Inverse Reversal Post
    POSTED --> [*] : Permanent Record
    REVERSED --> [*] : Permanent Record
```

### Stock Reservation Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Reservation
    DRAFT --> ACTIVE : Confirm Allocation
    DRAFT --> CANCELLED : Discard
    ACTIVE --> PARTIALLY_FULFILLED : Dispatch Partial Qty
    PARTIALLY_FULFILLED --> FULFILLED : Dispatch Remaining Qty
    ACTIVE --> FULFILLED : Dispatch Full Qty
    ACTIVE --> PARTIALLY_RELEASED : Release Partial Qty
    PARTIALLY_RELEASED --> RELEASED : Release Remaining Qty
    ACTIVE --> RELEASED : Release Full Qty
    ACTIVE --> EXPIRED : Current Time > expires_at
    PARTIALLY_FULFILLED --> EXPIRED : Current Time > expires_at (Remaining Released)
    FULFILLED --> [*]
    RELEASED --> [*]
    EXPIRED --> [*]
    CANCELLED --> [*]
```

---

## 5. Row-Level Security (RLS) Policy Specifications

### `stock_balances` RLS
- **SELECT**:
  ```sql
  CREATE POLICY rls_stock_balances_select ON stock_balances
    FOR SELECT TO authenticated
    USING (
      company_id = auth_company_id() AND
      has_warehouse_scope(warehouse_id) AND
      has_permission('inventory.stock.view')
    );
  ```
- **INSERT, UPDATE, DELETE**: Strictly prohibited via public API; mutations execute through server actions / security definer routines.

### `inventory_transactions` & `lines` RLS
- **SELECT**:
  ```sql
  CREATE POLICY rls_inventory_transactions_select ON inventory_transactions
    FOR SELECT TO authenticated
    USING (
      company_id = auth_company_id() AND
      has_warehouse_scope(warehouse_id) AND
      has_permission('inventory.stock.view')
    );
  ```

### `inventory_ledger_entries` RLS
- **SELECT**:
  ```sql
  CREATE POLICY rls_inventory_ledger_entries_select ON inventory_ledger_entries
    FOR SELECT TO authenticated
    USING (
      company_id = auth_company_id() AND
      has_warehouse_scope(warehouse_id) AND
      has_permission('inventory.stock.view')
    );
  ```
- **UPDATE, DELETE**: Prohibited unconditionally by both RLS and DB trigger.

