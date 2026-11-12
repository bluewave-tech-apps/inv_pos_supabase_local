# Enterprise Data Model: Inventory Balance Transfer Module (Phase 11)

**Branch**: `011-inventory-transfers`  
**Date**: 2026-11-10  
**Feature Spec**: [`specs/011-inventory-transfers/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    Company ||--o{ Warehouse : operates
    Company ||--|| InventoryTransferSetting : configures
    Warehouse ||--o{ InventoryTransfer : origin_transfers
    Warehouse ||--o{ InventoryTransfer : dest_transfers
    Warehouse ||--o{ StockBalance : stores_balances
    Warehouse ||--o{ WarehouseLocation : subdivides

    InventoryTransfer ||--o{ InventoryTransferItem : itemizes
    InventoryTransfer ||--o{ InventoryTransferPicking : assigns_picking
    InventoryTransfer ||--o{ InventoryTransferDispatch : ships_dispatches
    InventoryTransfer ||--o{ InventoryTransferReceipt : receives_intakes
    InventoryTransfer ||--o{ InventoryTransferException : raises_exceptions
    InventoryTransfer ||--o{ InventoryTransferStatusHistory : logs_history
    InventoryTransfer ||--o{ StockReservation : links_reservations
    InventoryTransfer ||--o{ ApprovalAction : records_approvals

    InventoryTransferItem ||--o{ InventoryTransferPickingItem : picks_item
    InventoryTransferItem ||--o{ InventoryTransferDispatchItem : dispatches_item
    InventoryTransferItem ||--o{ InventoryTransferReceiptItem : receives_item
    InventoryTransferItem ||--o{ InventoryTransferException : exception_items
    InventoryTransferItem ||--|| InventoryItem : references_item
    InventoryTransferItem ||--|| ProductVariant : references_variant

    InventoryTransferPicking ||--o{ InventoryTransferPickingItem : contains
    InventoryTransferPicking ||--|| Employee : picker_assigned

    InventoryTransferDispatch ||--o{ InventoryTransferDispatchItem : contains
    InventoryTransferDispatch ||--|| InventoryTransaction : posts_dispatch_stock
    InventoryTransferDispatch ||--|| Employee : dispatched_by

    InventoryTransferReceipt ||--o{ InventoryTransferReceiptItem : contains
    InventoryTransferReceipt ||--|| InventoryTransaction : posts_receipt_stock
    InventoryTransferReceipt ||--|| Employee : received_by

    InventoryTransferException ||--|| Employee : investigated_by
    InventoryTransferException ||--|| Employee : resolved_by
    InventoryTransferException ||--o| InventoryTransaction : links_compensating_adj
```

---

## 2. Enumerations

```prisma
enum TransferStatus {
  DRAFT
  PENDING_APPROVAL
  APPROVED
  PARTIALLY_PICKED
  PICKED
  PARTIALLY_DISPATCHED
  IN_TRANSIT
  PARTIALLY_RECEIVED
  RECEIVED
  UNDER_INVESTIGATION
  COMPLETED
  CANCELLED
  REJECTED
}

enum TransferPriority {
  LOW
  NORMAL
  HIGH
  URGENT
}

enum PickingStatus {
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum DispatchStatus {
  DISPATCHED
  PARTIALLY_RECEIVED
  FULLY_RECEIVED
}

enum ReceiptStatus {
  RECEIVED
  EXCEPTION_PENDING
  RECONCILED
}

enum TransferExceptionCategory {
  SHORTAGE
  OVERAGE
  DAMAGED_GOODS
  WRONG_PRODUCT
  WRONG_BATCH
  WRONG_SERIAL
}

enum ExceptionStatus {
  OPEN
  UNDER_INVESTIGATION
  RESOLUTION_PROPOSED
  RESOLVED
  CLOSED
  REJECTED
}

enum ExceptionResolution {
  CONFIRMED_CARRIER_LOSS
  CONFIRMED_TRANSIT_THEFT
  LATE_DELIVERY_LOCATED
  RETURN_TO_SOURCE
  RECEIVING_COUNT_ERROR
  INVENTORY_WRITE_OFF
}
```

---

## 3. Relational Schema Definitions

### 3.1 Company Transfer Settings (`inventory_transfer_settings`)

```prisma
model InventoryTransferSetting {
  id                    Int      @id @default(autoincrement())
  companyId             BigInt   @unique @map("company_id")
  transitWarehouseId    BigInt   @map("transit_warehouse_id")
  allowPartialDispatch  Boolean  @default(true) @map("allow_partial_dispatch")
  allowPartialReceipt   Boolean  @default(true) @map("allow_partial_receipt")
  allowOverReceipt      Boolean  @default(false) @map("allow_over_receipt")
  requirePhotoOnDamage  Boolean  @default(true) @map("require_photo_on_damage")
  defaultAgingSlaHours  Int      @default(48) @map("default_aging_sla_hours")
  approvalPolicyId      String?  @map("approval_policy_id") @db.Uuid
  createdAt             DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company          Company         @relation(fields: [companyId], references: [id], onDelete: Cascade)
  transitWarehouse Warehouse       @relation("TransitWarehouseSettings", fields: [transitWarehouseId], references: [id], onDelete: Restrict)
  approvalPolicy   ApprovalPolicy? @relation(fields: [approvalPolicyId], references: [id], onDelete: SetNull)

  @@map("inventory_transfer_settings")
}
```

---

### 3.2 Inventory Transfer Header (`inventory_transfers`)

```prisma
model InventoryTransfer {
  id                     BigInt           @id @default(autoincrement())
  companyId              BigInt           @map("company_id")
  transferNumber         String           @unique @map("transfer_number") @db.VarChar(50)
  sourceWarehouseId      BigInt           @map("source_warehouse_id")
  destinationWarehouseId BigInt           @map("destination_warehouse_id")
  status                 TransferStatus   @default(DRAFT)
  priority               TransferPriority @default(NORMAL)
  reason                 String?          @db.Text
  notes                  String?          @db.Text
  expectedDispatchDate   DateTime?        @map("expected_dispatch_date") @db.Timestamptz(6)
  expectedReceiptDate    DateTime?        @map("expected_receipt_date") @db.Timestamptz(6)
  requestedByEmployeeId  BigInt           @map("requested_by_employee_id")
  submittedAt            DateTime?        @map("submitted_at") @db.Timestamptz(6)
  approvedAt             DateTime?        @map("approved_at") @db.Timestamptz(6)
  completedAt            DateTime?        @map("completed_at") @db.Timestamptz(6)
  cancelledAt            DateTime?        @map("cancelled_at") @db.Timestamptz(6)
  cancellationReason     String?          @map("cancellation_reason") @db.Text
  idempotencyKey         String?          @unique @map("idempotency_key") @db.VarChar(100)
  createdAt              DateTime         @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime         @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company              Company                         @relation(fields: [companyId], references: [id], onDelete: Cascade)
  sourceWarehouse      Warehouse                       @relation("TransferSourceWarehouse", fields: [sourceWarehouseId], references: [id], onDelete: Restrict)
  destinationWarehouse Warehouse                       @relation("TransferDestinationWarehouse", fields: [destinationWarehouseId], references: [id], onDelete: Restrict)
  requestedBy          Employee                        @relation("TransferRequesterEmployee", fields: [requestedByEmployeeId], references: [id], onDelete: Restrict)
  items                InventoryTransferItem[]
  pickings             InventoryTransferPicking[]
  dispatches           InventoryTransferDispatch[]
  receipts             InventoryTransferReceipt[]
  exceptions           InventoryTransferException[]
  statusHistory        InventoryTransferStatusHistory[]

  @@index([companyId, status])
  @@index([sourceWarehouseId, status])
  @@index([destinationWarehouseId, status])
  @@index([createdAt])
  @@map("inventory_transfers")
}
```

---

### 3.3 Inventory Transfer Items (`inventory_transfer_items`)

```prisma
model InventoryTransferItem {
  id                     BigInt   @id @default(autoincrement())
  transferId             BigInt   @map("transfer_id")
  inventoryItemId        BigInt   @map("inventory_item_id")
  productVariantId       BigInt   @map("product_variant_id")
  uomId                  Int      @map("uom_id")
  quantityRequested      Decimal  @map("quantity_requested") @db.Decimal(18, 4)
  quantityApproved       Decimal  @default(0.0000) @map("quantity_approved") @db.Decimal(18, 4)
  quantityPicked         Decimal  @default(0.0000) @map("quantity_picked") @db.Decimal(18, 4)
  quantityDispatched     Decimal  @default(0.0000) @map("quantity_dispatched") @db.Decimal(18, 4)
  quantityReceivedGood   Decimal  @default(0.0000) @map("quantity_received_good") @db.Decimal(18, 4)
  quantityReceivedDamaged Decimal @default(0.0000) @map("quantity_received_damaged") @db.Decimal(18, 4)
  quantityReconciledLoss Decimal  @default(0.0000) @map("quantity_reconciled_loss") @db.Decimal(18, 4)
  quantityCancelled      Decimal  @default(0.0000) @map("quantity_cancelled") @db.Decimal(18, 4)
  unitCost               Decimal? @map("unit_cost") @db.Decimal(18, 4)
  notes                  String?  @db.Text
  createdAt              DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  transfer        InventoryTransfer               @relation(fields: [transferId], references: [id], onDelete: Cascade)
  inventoryItem   InventoryItem                   @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  productVariant  ProductVariant                  @relation(fields: [productVariantId], references: [id], onDelete: Restrict)
  uom             Uom                             @relation(fields: [uomId], references: [id], onDelete: Restrict)
  pickingItems    InventoryTransferPickingItem[]
  dispatchItems   InventoryTransferDispatchItem[]
  receiptItems    InventoryTransferReceiptItem[]
  exceptions      InventoryTransferException[]

  @@unique([transferId, inventoryItemId])
  @@index([inventoryItemId])
  @@map("inventory_transfer_items")
}
```

---

### 3.4 Warehouse Picking Tasks & Items (`inventory_transfer_pickings`)

```prisma
model InventoryTransferPicking {
  id                       BigInt        @id @default(autoincrement())
  transferId               BigInt        @map("transfer_id")
  pickingNumber            String        @unique @map("picking_number") @db.VarChar(50)
  assignedPickerEmployeeId BigInt        @map("assigned_picker_employee_id")
  status                   PickingStatus @default(ASSIGNED)
  startedAt                DateTime?     @map("started_at") @db.Timestamptz(6)
  completedAt              DateTime?     @map("completed_at") @db.Timestamptz(6)
  notes                    String?       @db.Text
  createdAt                DateTime      @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                DateTime      @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  transfer       InventoryTransfer              @relation(fields: [transferId], references: [id], onDelete: Cascade)
  assignedPicker Employee                       @relation("TransferPickerEmployee", fields: [assignedPickerEmployeeId], references: [id], onDelete: Restrict)
  items          InventoryTransferPickingItem[]

  @@index([transferId, status])
  @@map("inventory_transfer_pickings")
}

model InventoryTransferPickingItem {
  id              BigInt   @id @default(autoincrement())
  pickingId       BigInt   @map("picking_id")
  transferItemId  BigInt   @map("transfer_item_id")
  inventoryItemId BigInt   @map("inventory_item_id")
  locationId      BigInt?  @map("location_id")
  batchId         BigInt?  @map("batch_id")
  quantityToPick  Decimal  @map("quantity_to_pick") @db.Decimal(18, 4)
  quantityPicked  Decimal  @default(0.0000) @map("quantity_picked") @db.Decimal(18, 4)
  barcodeScanned  String?  @map("barcode_scanned") @db.VarChar(100)
  serialNumbers   Json?    @map("serial_numbers")
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt       DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  picking       InventoryTransferPicking @relation(fields: [pickingId], references: [id], onDelete: Cascade)
  transferItem  InventoryTransferItem    @relation(fields: [transferItemId], references: [id], onDelete: Cascade)
  inventoryItem InventoryItem            @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location      WarehouseLocation?       @relation(fields: [locationId], references: [id], onDelete: SetNull)
  batch         InventoryBatch?          @relation(fields: [batchId], references: [id], onDelete: SetNull)

  @@index([pickingId])
  @@map("inventory_transfer_picking_items")
}
```

---

### 3.5 Dispatch Notes & Items (`inventory_transfer_dispatches`)

```prisma
model InventoryTransferDispatch {
  id                     BigInt         @id @default(autoincrement())
  transferId             BigInt         @map("transfer_id")
  dispatchNumber         String         @unique @map("dispatch_number") @db.VarChar(50)
  dispatchedByEmployeeId BigInt         @map("dispatched_by_employee_id")
  carrierName            String?        @map("carrier_name") @db.VarChar(150)
  driverName             String?        @map("driver_name") @db.VarChar(100)
  driverPhone            String?        @map("driver_phone") @db.VarChar(30)
  vehiclePlateNumber     String?        @map("vehicle_plate_number") @db.VarChar(30)
  manifestNumber         String?        @map("manifest_number") @db.VarChar(50)
  trackingNumber         String?        @map("tracking_number") @db.VarChar(100)
  trackingUrl            String?        @map("tracking_url") @db.Text
  inventoryTransactionId BigInt?        @map("inventory_transaction_id")
  status                 DispatchStatus @default(DISPATCHED)
  dispatchedAt           DateTime       @default(now()) @map("dispatched_at") @db.Timestamptz(6)
  notes                  String?        @db.Text
  idempotencyKey         String         @unique @map("idempotency_key") @db.VarChar(100)
  createdAt              DateTime       @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime       @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  transfer             InventoryTransfer               @relation(fields: [transferId], references: [id], onDelete: Cascade)
  dispatchedBy         Employee                        @relation("TransferDispatcherEmployee", fields: [dispatchedByEmployeeId], references: [id], onDelete: Restrict)
  inventoryTransaction InventoryTransaction?           @relation(fields: [inventoryTransactionId], references: [id], onDelete: SetNull)
  items                InventoryTransferDispatchItem[]
  receipts             InventoryTransferReceipt[]

  @@index([transferId, status])
  @@map("inventory_transfer_dispatches")
}

model InventoryTransferDispatchItem {
  id                 BigInt   @id @default(autoincrement())
  dispatchId         BigInt   @map("dispatch_id")
  transferItemId     BigInt   @map("transfer_item_id")
  inventoryItemId    BigInt   @map("inventory_item_id")
  batchId            BigInt?  @map("batch_id")
  quantityDispatched Decimal  @map("quantity_dispatched") @db.Decimal(18, 4)
  unitCost           Decimal  @map("unit_cost") @db.Decimal(18, 4)
  serialNumbers      Json?    @map("serial_numbers")
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  dispatch      InventoryTransferDispatch @relation(fields: [dispatchId], references: [id], onDelete: Cascade)
  transferItem  InventoryTransferItem     @relation(fields: [transferItemId], references: [id], onDelete: Cascade)
  inventoryItem InventoryItem             @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  batch         InventoryBatch?           @relation(fields: [batchId], references: [id], onDelete: SetNull)

  @@index([dispatchId])
  @@map("inventory_transfer_dispatch_items")
}
```

---

### 3.6 Goods Receipt Notes & Items (`inventory_transfer_receipts`)

```prisma
model InventoryTransferReceipt {
  id                     BigInt        @id @default(autoincrement())
  transferId             BigInt        @map("transfer_id")
  dispatchId             BigInt        @map("dispatch_id")
  receiptNumber          String        @unique @map("receipt_number") @db.VarChar(50)
  receivedByEmployeeId   BigInt        @map("received_by_employee_id")
  inventoryTransactionId BigInt?       @map("inventory_transaction_id")
  status                 ReceiptStatus @default(RECEIVED)
  receivedAt             DateTime      @default(now()) @map("received_at") @db.Timestamptz(6)
  notes                  String?       @db.Text
  proofDocumentUrls      Json?         @map("proof_document_urls")
  idempotencyKey         String        @unique @map("idempotency_key") @db.VarChar(100)
  createdAt              DateTime      @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime      @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  transfer             InventoryTransfer              @relation(fields: [transferId], references: [id], onDelete: Cascade)
  dispatch             InventoryTransferDispatch      @relation(fields: [dispatchId], references: [id], onDelete: Restrict)
  receivedBy           Employee                       @relation("TransferReceiverEmployee", fields: [receivedByEmployeeId], references: [id], onDelete: Restrict)
  inventoryTransaction InventoryTransaction?          @relation(fields: [inventoryTransactionId], references: [id], onDelete: SetNull)
  items                InventoryTransferReceiptItem[]

  @@index([transferId])
  @@index([dispatchId])
  @@map("inventory_transfer_receipts")
}

model InventoryTransferReceiptItem {
  id                      BigInt   @id @default(autoincrement())
  receiptId               BigInt   @map("receipt_id")
  transferItemId          BigInt   @map("transfer_item_id")
  inventoryItemId         BigInt   @map("inventory_item_id")
  destinationLocationId   BigInt?  @map("destination_location_id")
  damagedLocationId       BigInt?  @map("damaged_location_id")
  batchId                 BigInt?  @map("batch_id")
  quantityReceivedGood    Decimal  @default(0.0000) @map("quantity_received_good") @db.Decimal(18, 4)
  quantityReceivedDamaged Decimal  @default(0.0000) @map("quantity_received_damaged") @db.Decimal(18, 4)
  serialNumbersGood       Json?    @map("serial_numbers_good")
  serialNumbersDamaged    Json?    @map("serial_numbers_damaged")
  damageReason            String?  @map("damage_reason") @db.Text
  damagePhotoUrls         Json?    @map("damage_photo_urls")
  createdAt               DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt               DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  receipt             InventoryTransferReceipt @relation(fields: [receiptId], references: [id], onDelete: Cascade)
  transferItem        InventoryTransferItem    @relation(fields: [transferItemId], references: [id], onDelete: Cascade)
  inventoryItem       InventoryItem            @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  destinationLocation WarehouseLocation?       @relation("ReceiptGoodLocation", fields: [destinationLocationId], references: [id], onDelete: SetNull)
  damagedLocation     WarehouseLocation?       @relation("ReceiptDamagedLocation", fields: [damagedLocationId], references: [id], onDelete: SetNull)
  batch               InventoryBatch?          @relation(fields: [batchId], references: [id], onDelete: SetNull)

  @@index([receiptId])
  @@map("inventory_transfer_receipt_items")
}
```

---

### 3.7 Transfer Exceptions & Investigation Cases (`inventory_transfer_exceptions`)

```prisma
model InventoryTransferException {
  id                             BigInt                    @id @default(autoincrement())
  exceptionNumber                String                    @unique @map("exception_number") @db.VarChar(50)
  transferId                     BigInt                    @map("transfer_id")
  dispatchId                     BigInt?                   @map("dispatch_id")
  receiptId                      BigInt?                   @map("receipt_id")
  transferItemId                 BigInt                    @map("transfer_item_id")
  category                       TransferExceptionCategory
  quantityExpected               Decimal                   @map("quantity_expected") @db.Decimal(18, 4)
  quantityActual                 Decimal                   @map("quantity_actual") @db.Decimal(18, 4)
  quantityDiscrepancy            Decimal                   @map("quantity_discrepancy") @db.Decimal(18, 4)
  status                         ExceptionStatus           @default(OPEN)
  assignedInvestigatorEmployeeId BigInt?                   @map("assigned_investigator_employee_id")
  investigationNotes             String?                   @map("investigation_notes") @db.Text
  evidenceDocumentUrls           Json?                     @map("evidence_document_urls")
  proposedResolution             ExceptionResolution?      @map("proposed_resolution")
  resolutionNotes                String?                   @map("resolution_notes") @db.Text
  resolutionProposedAt           DateTime?                 @map("resolution_proposed_at") @db.Timestamptz(6)
  resolvedByEmployeeId           BigInt?                   @map("resolved_by_employee_id")
  resolvedAt                     DateTime?                 @map("resolved_at") @db.Timestamptz(6)
  adjustmentTransactionId        BigInt?                   @map("adjustment_transaction_id")
  createdAt                      DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                      DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  transfer              InventoryTransfer     @relation(fields: [transferId], references: [id], onDelete: Cascade)
  transferItem          InventoryTransferItem @relation(fields: [transferItemId], references: [id], onDelete: Cascade)
  assignedInvestigator  Employee?             @relation("TransferInvestigatorEmployee", fields: [assignedInvestigatorEmployeeId], references: [id], onDelete: SetNull)
  resolvedBy            Employee?             @relation("TransferResolutionApproverEmployee", fields: [resolvedByEmployeeId], references: [id], onDelete: SetNull)
  adjustmentTransaction InventoryTransaction? @relation(fields: [adjustmentTransactionId], references: [id], onDelete: SetNull)

  @@index([transferId, status])
  @@index([category, status])
  @@map("inventory_transfer_exceptions")
}
```

---

### 3.8 Transfer Lifecycle Status History (`inventory_transfer_status_history`)

```prisma
model InventoryTransferStatusHistory {
  id              BigInt   @id @default(autoincrement())
  transferId      BigInt   @map("transfer_id")
  fromStatus      String?  @map("from_status") @db.VarChar(40)
  toStatus        String   @map("to_status") @db.VarChar(40)
  action          String   @db.VarChar(50)
  actorEmployeeId BigInt?  @map("actor_employee_id")
  comments        String?  @db.Text
  metadata        Json?
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  transfer      InventoryTransfer @relation(fields: [transferId], references: [id], onDelete: Cascade)
  actorEmployee Employee?         @relation("TransferHistoryActorEmployee", fields: [actorEmployeeId], references: [id], onDelete: SetNull)

  @@index([transferId, createdAt])
  @@map("inventory_transfer_status_history")
}
```

---

## 4. State Machine & Transitions

```text
       +-------------------------------------------------------------+
       |                           DRAFT                             |
       +-------------------------------------------------------------+
                                      |
                              (submit for approval)
                                      v
       +-------------------------------------------------------------+
       |                      PENDING_APPROVAL                       |
       +-------------------------------------------------------------+
               |                                      |
         (rejected)                                (approved)
               v                                      v
      +-----------------+                   +--------------------+
      |    REJECTED     |                   |      APPROVED      |
      +-----------------+                   | (Stock Reserved)   |
                                            +--------------------+
                                                      |
                                          (generate picking task)
                                                      v
                                            +--------------------+
                                            |  PARTIALLY_PICKED  |
                                            |         or         |
                                            |       PICKED       |
                                            +--------------------+
                                                      |
                                              (dispatch post)
                                                      v
                                            +--------------------+
                                            |PARTIALLY_DISPATCHED|
                                            |         or         |
                                            |     IN_TRANSIT     |
                                            | (Transit Debit)    |
                                            +--------------------+
                                                      |
                                               (receiving post)
                                                      v
                                            +--------------------+
                                            | PARTIALLY_RECEIVED |
                                            |         or         |
                                            |      RECEIVED      |
                                            +--------------------+
                                               /              \
                                (no discrepancy)              (shortage / damaged)
                                       /                                \
                                      v                                  v
                            +--------------------+            +---------------------+
                            |     COMPLETED      |            | UNDER_INVESTIGATION |
                            +--------------------+            +---------------------+
                                                                         |
                                                            (resolve & post adj)
                                                                         v
                                                              +---------------------+
                                                              |      COMPLETED      |
                                                              +---------------------+
```

---

## 5. Row-Level Security (RLS) Policies

1. **`inventory_transfers`**:
   - `SELECT`: Allowed if employee has `transfers.request.view` AND has assignment scope matching `source_warehouse_id` OR `destination_warehouse_id` (or company-wide scope).
   - `INSERT`: Allowed if employee has `transfers.request.create` AND has assignment scope on `source_warehouse_id`.
   - `UPDATE`: Allowed for DRAFT records by creator/manager, or by specific role during state transitions.
   - `DELETE`: Allowed ONLY for DRAFT records; posted transfers can NEVER be deleted.
2. **`inventory_transfer_dispatches`**:
   - `SELECT`: Allowed for source or destination warehouse staff with transfer view permission.
   - `INSERT`: Restricted to employees with `transfers.dispatch.post` and scope on `source_warehouse_id`.
   - `UPDATE` / `DELETE`: Strictly prohibited (immutable document).
3. **`inventory_transfer_receipts`**:
   - `SELECT`: Allowed for source or destination warehouse staff.
   - `INSERT`: Restricted to employees with `transfers.receiving.post` and scope on `destination_warehouse_id`.
   - `UPDATE` / `DELETE`: Strictly prohibited (immutable document).
4. **`inventory_transfer_exceptions`**:
   - `SELECT`: Allowed for investigation officers, controllers, and warehouse managers.
   - `INSERT`: Automated upon receiving discrepancies, or manually with `transfers.exception.report`.
   - `UPDATE`: Restricted to assigned investigators and resolving controllers with `transfers.exception.resolve`.

