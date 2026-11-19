# Data Model & Relational Architecture: Fulfillment & Shipment Management Module

**Feature Branch**: `020-fulfillment-shipment-management`  
**Date**: 2026-11-19  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Relational Entity-Relationship Diagram

```mermaid
erDiagram
    SalesOrder ||--o{ Fulfillment : "originates"
    Warehouse ||--o{ Fulfillment : "fulfills"
    Branch ||--o{ Fulfillment : "governs"
    Company ||--o{ Fulfillment : "owns"
    
    Fulfillment ||--o{ FulfillmentLineItem : "contains"
    Fulfillment ||--o{ PickingTask : "directs"
    Fulfillment ||--o{ QualityInspectionRecord : "audits"
    Fulfillment ||--o{ Package : "packs into"
    Fulfillment ||--o{ Shipment : "ships via"
    Fulfillment ||--o{ FulfillmentStatusHistory : "tracks"
    Fulfillment ||--o{ FulfillmentException : "reports"
    
    FulfillmentLineItem ||--o{ PickingTaskItem : "picked in"
    FulfillmentLineItem ||--o{ QualityInspectionItem : "inspected in"
    FulfillmentLineItem ||--o{ PackageItem : "packed in"
    FulfillmentLineItem ||--o{ ShipmentItem : "dispatched in"
    FulfillmentLineItem }o--|| StockReservation : "reserves via"
    
    PickingTask ||--o{ PickingTaskItem : "includes"
    PickingTaskItem ||--o{ PickingItemSerial : "verifies"
    
    QualityInspectionRecord ||--o{ QualityInspectionItem : "contains"
    
    Package ||--o{ PackageItem : "contains"
    Shipment ||--o{ Package : "groups"
    
    Shipment ||--o{ ShipmentItem : "manifests"
    Shipment ||--|| ShipmentAddressSnapshot : "snapshots"
    Shipment ||--o{ ShipmentHandover : "records"
    Shipment ||--o{ ProofOfDelivery : "captures"
    Shipment ||--o{ DeliveryReview : "evaluates"
    Shipment ||--o{ ShipmentStatusHistory : "logs"
    Shipment }o--|| InventoryTransaction : "posts Goods Issue into"
    
    ExternalDeliveryMapping }o--|| Shipment : "maps"
    ExternalDeliveryEvent }o--|| Shipment : "updates"
    Company ||--o{ FulfillmentConfiguration : "configures"
```

---

## 2. Relational Schema Specification (Prisma & PostgreSQL)

### 2.1 Enums

```prisma
enum FulfillmentStatus {
  DRAFT
  PENDING_ALLOCATION
  ALLOCATED
  WAITING_STOCK
  RESERVED
  PICKING
  PICKED
  QUALITY_CHECK
  QUALITY_FAILED
  QUALITY_PASSED
  PACKING
  PACKED
  READY_FOR_DISPATCH
  READY_FOR_PICKUP
  DISPATCHED
  PARTIALLY_FULFILLED
  COMPLETED
  CANCELLED
}

enum FulfillmentPriority {
  LOW
  NORMAL
  HIGH
  URGENT
}

enum PickingTaskStatus {
  PENDING
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum QualityInspectionOutcome {
  PASSED
  PARTIALLY_PASSED
  FAILED
  PENDING_REINSPECTION
}

enum PackageType {
  BOX
  PALLET
  ENVELOPE
  CRATE
  CUSTOM
}

enum ShipmentType {
  COURIER_DELIVERY
  COMPANY_DELIVERY
  CUSTOMER_PICKUP
  INTERNAL_TRANSFER_DELIVERY
}

enum ShipmentStatus {
  DRAFT
  READY_FOR_DISPATCH
  PENDING_PROVIDER
  DISPATCHED
  IN_TRANSIT
  DELIVERY_FAILED
  DELIVERED
  AWAITING_REVIEW
  RETURNED
  CANCELLED
}

enum ExceptionType {
  PICKING_SHORTAGE
  DAMAGED_STOCK
  QUALITY_FAILURE
  RESERVATION_CONFLICT
  DELIVERY_FAILED
  FLEETBASE_SYNC_FAILED
  COUNT_LOCK_BLOCKED
}

enum ExceptionSeverity {
  LOW
  MEDIUM
  HIGH
  CRITICAL
}

enum ExceptionStatus {
  OPEN
  INVESTIGATING
  RESOLVED
  IGNORED
}

enum DeliveryReviewStatus {
  APPROVED
  REJECTED
}
```

---

### 2.2 Core Models

#### `Fulfillment`
The operational warehouse preparation unit linked to exactly one Sales Order and one Warehouse.

```prisma
model Fulfillment {
  id                     BigInt               @id @default(autoincrement())
  companyId              BigInt               @map("company_id")
  branchId               BigInt               @map("branch_id")
  warehouseId            BigInt               @map("warehouse_id")
  salesOrderId           BigInt               @map("sales_order_id")
  fulfillmentNumber      String               @unique @map("fulfillment_number") @db.VarChar(50)
  status                 FulfillmentStatus    @default(DRAFT)
  priority               FulfillmentPriority  @default(NORMAL)
  sourceChannel          String?              @map("source_channel") @db.VarChar(50)
  posSessionId           BigInt?              @map("pos_session_id")
  shippingAddressId      BigInt?              @map("shipping_address_id")
  crossBranchApproved    Boolean              @default(false) @map("cross_branch_approved")
  crossBranchApprovedById BigInt?             @map("cross_branch_approved_by_id")
  crossBranchApprovedAt  DateTime?            @map("cross_branch_approved_at") @db.Timestamptz(6)
  notes                  String?              @db.Text
  allocatedAt            DateTime?            @map("allocated_at") @db.Timestamptz(6)
  pickedAt               DateTime?            @map("picked_at") @db.Timestamptz(6)
  packedAt               DateTime?            @map("packed_at") @db.Timestamptz(6)
  completedAt            DateTime?            @map("completed_at") @db.Timestamptz(6)
  cancelledAt            DateTime?            @map("cancelled_at") @db.Timestamptz(6)
  cancelledByEmployeeId  BigInt?              @map("cancelled_by_employee_id")
  cancellationReason     String?              @map("cancellation_reason") @db.Text
  createdAt              DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime             @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company                Company              @relation(fields: [companyId], references: [id], onDelete: Restrict)
  branch                 Branch               @relation(fields: [branchId], references: [id], onDelete: Restrict)
  warehouse              Warehouse            @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  salesOrder             SalesOrder           @relation(fields: [salesOrderId], references: [id], onDelete: Restrict)
  shippingAddress        Address?             @relation(fields: [shippingAddressId], references: [id], onDelete: Restrict)
  crossBranchApprovedBy  Employee?            @relation("FulfillmentCrossBranchApprover", fields: [crossBranchApprovedById], references: [id], onDelete: SetNull)
  cancelledByEmployee    Employee?            @relation("FulfillmentCanceller", fields: [cancelledByEmployeeId], references: [id], onDelete: SetNull)

  lines                  FulfillmentLineItem[]
  pickingTasks           PickingTask[]
  inspections            QualityInspectionRecord[]
  packages               Package[]
  shipments              Shipment[]
  statusHistory          FulfillmentStatusHistory[]
  exceptions             FulfillmentException[]

  @@unique([companyId, fulfillmentNumber])
  @@index([salesOrderId, status])
  @@index([warehouseId, status])
  @@index([branchId, status])
  @@map("fulfillments")
}
```

#### `FulfillmentLineItem`
Tracks operational unit-normalized quantities and references the central inventory stock reservation.

```prisma
model FulfillmentLineItem {
  id                   BigInt    @id @default(autoincrement())
  fulfillmentId        BigInt    @map("fulfillment_id")
  salesOrderLineId     BigInt    @map("sales_order_line_id")
  inventoryItemId      BigInt    @map("inventory_item_id")
  unitOfMeasureId      BigInt    @map("unit_of_measure_id")
  baseUnitOfMeasureId  BigInt    @map("base_unit_of_measure_id")
  conversionFactor     Decimal   @default(1.0000) @map("conversion_factor") @db.Decimal(18, 4)
  stockReservationId   BigInt?   @map("stock_reservation_id")
  
  // Operational Quantities (in order UOM)
  requestedQuantity    Decimal   @map("requested_quantity") @db.Decimal(18, 4)
  reservedQuantity     Decimal   @default(0.0000) @map("reserved_quantity") @db.Decimal(18, 4)
  pickedQuantity       Decimal   @default(0.0000) @map("picked_quantity") @db.Decimal(18, 4)
  acceptedQuantity     Decimal   @default(0.0000) @map("accepted_quantity") @db.Decimal(18, 4)
  packedQuantity       Decimal   @default(0.0000) @map("packed_quantity") @db.Decimal(18, 4)
  issuedQuantity       Decimal   @default(0.0000) @map("issued_quantity") @db.Decimal(18, 4)
  cancelledQuantity    Decimal   @default(0.0000) @map("cancelled_quantity") @db.Decimal(18, 4)
  
  notes                String?   @db.Text
  createdAt            DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  fulfillment          Fulfillment           @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  salesOrderLine       SalesOrderLine        @relation(fields: [salesOrderLineId], references: [id], onDelete: Restrict)
  inventoryItem        InventoryItem         @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  unitOfMeasure        UnitOfMeasure         @relation("FulfillmentLineUom", fields: [unitOfMeasureId], references: [id], onDelete: Restrict)
  baseUnitOfMeasure    UnitOfMeasure         @relation("FulfillmentLineBaseUom", fields: [baseUnitOfMeasureId], references: [id], onDelete: Restrict)
  stockReservation     StockReservation?     @relation(fields: [stockReservationId], references: [id], onDelete: SetNull)

  pickingItems         PickingTaskItem[]
  inspectionItems      QualityInspectionItem[]
  packageItems         PackageItem[]
  shipmentItems        ShipmentItem[]

  @@index([fulfillmentId])
  @@index([salesOrderLineId])
  @@index([inventoryItemId])
  @@map("fulfillment_line_items")
}
```

#### `PickingTask` & `PickingTaskItem`
Warehouse picking assignments with batch/serial capture and shortage/damage discovery.

```prisma
model PickingTask {
  id                     BigInt            @id @default(autoincrement())
  companyId              BigInt            @map("company_id")
  warehouseId            BigInt            @map("warehouse_id")
  fulfillmentId          BigInt            @map("fulfillment_id")
  taskNumber             String            @unique @map("task_number") @db.VarChar(50)
  status                 PickingTaskStatus @default(PENDING)
  assignedToEmployeeId   BigInt?           @map("assigned_to_employee_id")
  startedAt              DateTime?         @map("started_at") @db.Timestamptz(6)
  completedAt            DateTime?         @map("completed_at") @db.Timestamptz(6)
  notes                  String?           @db.Text
  createdAt              DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt              DateTime          @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company                Company           @relation(fields: [companyId], references: [id], onDelete: Restrict)
  warehouse              Warehouse         @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  fulfillment            Fulfillment       @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  assignedToEmployee     Employee?         @relation("PickingTaskAssignee", fields: [assignedToEmployeeId], references: [id], onDelete: SetNull)

  items                  PickingTaskItem[]

  @@index([warehouseId, status])
  @@index([assignedToEmployeeId, status])
  @@map("picking_tasks")
}

model PickingTaskItem {
  id                  BigInt               @id @default(autoincrement())
  pickingTaskId       BigInt               @map("picking_task_id")
  fulfillmentLineId   BigInt               @map("fulfillment_line_id")
  inventoryItemId     BigInt               @map("inventory_item_id")
  locationId          BigInt?              @map("location_id")
  batchId             BigInt?              @map("batch_id")
  requestedQuantity   Decimal              @map("requested_quantity") @db.Decimal(18, 4)
  pickedQuantity      Decimal              @default(0.0000) @map("picked_quantity") @db.Decimal(18, 4)
  shortageQuantity    Decimal              @default(0.0000) @map("shortage_quantity") @db.Decimal(18, 4)
  damagedQuantity     Decimal              @default(0.0000) @map("damaged_quantity") @db.Decimal(18, 4)
  notes               String?              @db.Text
  createdAt           DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)

  pickingTask         PickingTask          @relation(fields: [pickingTaskId], references: [id], onDelete: Cascade)
  fulfillmentLine     FulfillmentLineItem  @relation(fields: [fulfillmentLineId], references: [id], onDelete: Restrict)
  inventoryItem       InventoryItem        @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location            WarehouseLocation?   @relation(fields: [locationId], references: [id], onDelete: SetNull)
  batch               InventoryBatch?      @relation(fields: [batchId], references: [id], onDelete: SetNull)

  serials             PickingItemSerial[]

  @@index([pickingTaskId])
  @@index([fulfillmentLineId])
  @@map("picking_task_items")
}

model PickingItemSerial {
  id                      BigInt               @id @default(autoincrement())
  pickingTaskItemId       BigInt               @map("picking_task_item_id")
  inventorySerialNumberId BigInt               @map("inventory_serial_number_id")
  serialNumber            String               @map("serial_number") @db.VarChar(100)
  scannedAt               DateTime             @default(now()) @map("scanned_at") @db.Timestamptz(6)

  pickingTaskItem         PickingTaskItem       @relation(fields: [pickingTaskItemId], references: [id], onDelete: Cascade)
  inventorySerialNumber   InventorySerialNumber @relation(fields: [inventorySerialNumberId], references: [id], onDelete: Restrict)

  @@unique([pickingTaskItemId, inventorySerialNumberId])
  @@map("picking_item_serials")
}
```

#### `QualityInspectionRecord` & `QualityInspectionItem`
Tracks multi-round quality audits and supervisor overrides.

```prisma
model QualityInspectionRecord {
  id                    BigInt                   @id @default(autoincrement())
  companyId             BigInt                   @map("company_id")
  fulfillmentId         BigInt                   @map("fulfillment_id")
  inspectionNumber      String                   @unique @map("inspection_number") @db.VarChar(50)
  roundNumber           Int                      @default(1) @map("round_number")
  inspectorEmployeeId   BigInt?                  @map("inspector_employee_id")
  overallOutcome        QualityInspectionOutcome @default(PASSED) @map("overall_outcome")
  isManagerOverride     Boolean                  @default(false) @map("is_manager_override")
  overrideByEmployeeId  BigInt?                  @map("override_by_employee_id")
  overrideReason        String?                  @map("override_reason") @db.Text
  notes                 String?                  @db.Text
  inspectedAt           DateTime                 @default(now()) @map("inspected_at") @db.Timestamptz(6)

  company               Company                  @relation(fields: [companyId], references: [id], onDelete: Restrict)
  fulfillment           Fulfillment              @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  inspectorEmployee     Employee?                @relation("QualityInspector", fields: [inspectorEmployeeId], references: [id], onDelete: SetNull)
  overrideByEmployee    Employee?                @relation("QualityOverrideApprover", fields: [overrideByEmployeeId], references: [id], onDelete: SetNull)

  items                 QualityInspectionItem[]

  @@index([fulfillmentId, roundNumber])
  @@map("quality_inspection_records")
}

model QualityInspectionItem {
  id                   BigInt                  @id @default(autoincrement())
  qualityInspectionId  BigInt                  @map("quality_inspection_id")
  fulfillmentLineId    BigInt                  @map("fulfillment_line_id")
  checkedQuantity      Decimal                 @map("checked_quantity") @db.Decimal(18, 4)
  passedQuantity       Decimal                 @map("passed_quantity") @db.Decimal(18, 4)
  failedQuantity       Decimal                 @default(0.0000) @map("failed_quantity") @db.Decimal(18, 4)
  failureReasonCode    String?                 @map("failure_reason_code") @db.VarChar(50)
  defectDescription    String?                 @map("defect_description") @db.Text

  qualityInspection    QualityInspectionRecord @relation(fields: [qualityInspectionId], references: [id], onDelete: Cascade)
  fulfillmentLine      FulfillmentLineItem     @relation(fields: [fulfillmentLineId], references: [id], onDelete: Restrict)

  @@index([qualityInspectionId])
  @@map("quality_inspection_items")
}
```

#### `Package` & `PackageItem`
Physical shipping packages with barcodes, weights, and seal lock post-dispatch.

```prisma
model Package {
  id                  BigInt       @id @default(autoincrement())
  companyId           BigInt       @map("company_id")
  fulfillmentId       BigInt       @map("fulfillment_id")
  shipmentId          BigInt?      @map("shipment_id")
  packageNumber       String       @unique @map("package_number") @db.VarChar(50)
  packageBarcode      String       @unique @map("package_barcode") @db.VarChar(100)
  packageType         PackageType  @default(BOX) @map("package_type")
  grossWeightKg       Decimal?     @map("gross_weight_kg") @db.Decimal(10, 3)
  netWeightKg         Decimal?     @map("net_weight_kg") @db.Decimal(10, 3)
  lengthCm            Decimal?     @map("length_cm") @db.Decimal(10, 2)
  widthCm             Decimal?     @map("width_cm") @db.Decimal(10, 2)
  heightCm            Decimal?     @map("height_cm") @db.Decimal(10, 2)
  isLocked            Boolean      @default(false) @map("is_locked")
  packedByEmployeeId  BigInt?      @map("packed_by_employee_id")
  packedAt            DateTime     @default(now()) @map("packed_at") @db.Timestamptz(6)
  notes               String?      @db.Text

  company             Company      @relation(fields: [companyId], references: [id], onDelete: Restrict)
  fulfillment         Fulfillment  @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  shipment            Shipment?    @relation(fields: [shipmentId], references: [id], onDelete: SetNull)
  packedByEmployee    Employee?    @relation("PackagePacker", fields: [packedByEmployeeId], references: [id], onDelete: SetNull)

  items               PackageItem[]

  @@index([fulfillmentId])
  @@index([shipmentId])
  @@map("packages")
}

model PackageItem {
  id                 BigInt              @id @default(autoincrement())
  packageId          BigInt              @map("package_id")
  fulfillmentLineId  BigInt              @map("fulfillment_line_id")
  inventoryItemId    BigInt              @map("inventory_item_id")
  packedQuantity     Decimal             @map("packed_quantity") @db.Decimal(18, 4)
  unitOfMeasureId    BigInt              @map("unit_of_measure_id")

  package            Package             @relation(fields: [packageId], references: [id], onDelete: Cascade)
  fulfillmentLine    FulfillmentLineItem @relation(fields: [fulfillmentLineId], references: [id], onDelete: Restrict)
  inventoryItem      InventoryItem       @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  unitOfMeasure      UnitOfMeasure       @relation(fields: [unitOfMeasureId], references: [id], onDelete: Restrict)

  @@index([packageId])
  @@map("package_items")
}
```

#### `Shipment` & `ShipmentAddressSnapshot`
The physical delivery/pickup container with immutable destination snapshot and Goods Issue link.

```prisma
model Shipment {
  id                       BigInt             @id @default(autoincrement())
  companyId                BigInt             @map("company_id")
  branchId                 BigInt             @map("branch_id")
  fulfillmentId            BigInt             @map("fulfillment_id")
  shipmentNumber           String             @unique @map("shipment_number") @db.VarChar(50)
  shipmentType             ShipmentType       @default(COMPANY_DELIVERY) @map("shipment_type")
  status                   ShipmentStatus     @default(DRAFT)
  deliveryMethodCode       String?            @map("delivery_method_code") @db.VarChar(50)
  carrierCode              String?            @map("carrier_code") @db.VarChar(50)
  trackingNumber           String?            @map("tracking_number") @db.VarChar(100)
  fleetbaseOrderId         String?            @map("fleetbase_order_id") @db.VarChar(100)
  assignedDriverEmployeeId BigInt?            @map("assigned_driver_employee_id")
  goodsIssueTransactionId  BigInt?            @unique @map("goods_issue_transaction_id")
  deliveryFee              Decimal            @default(0.0000) @map("delivery_fee") @db.Decimal(18, 4)
  isLocked                 Boolean            @default(false) @map("is_locked")
  pickupVerificationCode   String?            @map("pickup_verification_code") @db.VarChar(20)
  dispatchedAt             DateTime?          @map("dispatched_at") @db.Timestamptz(6)
  deliveredAt              DateTime?          @map("delivered_at") @db.Timestamptz(6)
  notes                    String?            @db.Text
  createdAt                DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                DateTime           @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company                  Company            @relation(fields: [companyId], references: [id], onDelete: Restrict)
  branch                   Branch             @relation(fields: [branchId], references: [id], onDelete: Restrict)
  fulfillment              Fulfillment        @relation(fields: [fulfillmentId], references: [id], onDelete: Restrict)
  assignedDriverEmployee   Employee?          @relation("ShipmentDriver", fields: [assignedDriverEmployeeId], references: [id], onDelete: SetNull)
  goodsIssueTransaction    InventoryTransaction? @relation(fields: [goodsIssueTransactionId], references: [id], onDelete: Restrict)

  addressSnapshot          ShipmentAddressSnapshot?
  items                    ShipmentItem[]
  packages                 Package[]
  handovers                ShipmentHandover[]
  proofOfDelivery          ProofOfDelivery?
  deliveryReviews          DeliveryReview[]
  statusHistory            ShipmentStatusHistory[]

  @@index([fulfillmentId])
  @@index([companyId, status])
  @@index([branchId, status])
  @@index([fleetbaseOrderId])
  @@map("shipments")
}

model ShipmentAddressSnapshot {
  id                   BigInt    @id @default(autoincrement())
  shipmentId           BigInt    @unique @map("shipment_id")
  recipientName        String    @map("recipient_name") @db.VarChar(150)
  recipientPhone       String    @map("recipient_phone") @db.VarChar(50)
  secondaryPhone       String?   @map("secondary_phone") @db.VarChar(50)
  country              String    @db.VarChar(100)
  region               String?   @db.VarChar(100)
  city                 String    @db.VarChar(100)
  district             String?   @db.VarChar(100)
  street               String    @db.VarChar(255)
  building             String?   @db.VarChar(100)
  floor                String?   @db.VarChar(50)
  apartment            String?   @db.VarChar(50)
  postalCode           String?   @map("postal_code") @db.VarChar(30)
  latitude             Decimal?  @db.Decimal(10, 8)
  longitude            Decimal?  @db.Decimal(11, 8)
  deliveryInstructions String?   @map("delivery_instructions") @db.Text
  createdAt            DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  shipment             Shipment  @relation(fields: [shipmentId], references: [id], onDelete: Cascade)

  @@map("shipment_address_snapshots")
}

model ShipmentItem {
  id                 BigInt              @id @default(autoincrement())
  shipmentId         BigInt              @map("shipment_id")
  fulfillmentLineId  BigInt              @map("fulfillment_line_id")
  inventoryItemId    BigInt              @map("inventory_item_id")
  shippedQuantity    Decimal             @map("shipped_quantity") @db.Decimal(18, 4)
  unitOfMeasureId    BigInt              @map("unit_of_measure_id")

  shipment           Shipment            @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  fulfillmentLine    FulfillmentLineItem @relation(fields: [fulfillmentLineId], references: [id], onDelete: Restrict)
  inventoryItem      InventoryItem       @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  unitOfMeasure      UnitOfMeasure       @relation(fields: [unitOfMeasureId], references: [id], onDelete: Restrict)

  @@index([shipmentId])
  @@map("shipment_items")
}
```

#### Proof of Delivery, Handovers & Review

```prisma
model ShipmentHandover {
  id                       BigInt    @id @default(autoincrement())
  shipmentId               BigInt    @map("shipment_id")
  handoverType             String    @map("handover_type") @db.VarChar(50)
  recipientType            String    @map("recipient_type") @db.VarChar(50)
  recipientName            String    @map("recipient_name") @db.VarChar(150)
  recipientIdentifier      String?   @map("recipient_identifier") @db.VarChar(100)
  verificationCodeVerified Boolean   @default(false) @map("verification_code_verified")
  handoverByEmployeeId     BigInt?   @map("handover_by_employee_id")
  handoverAt               DateTime  @default(now()) @map("handover_at") @db.Timestamptz(6)
  notes                    String?   @db.Text

  shipment                 Shipment  @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  handoverByEmployee       Employee? @relation("ShipmentHandoverActor", fields: [handoverByEmployeeId], references: [id], onDelete: SetNull)

  @@index([shipmentId])
  @@map("shipment_handovers")
}

model ProofOfDelivery {
  id                   BigInt    @id @default(autoincrement())
  shipmentId           BigInt    @unique @map("shipment_id")
  recipientName        String?   @map("recipient_name") @db.VarChar(150)
  signatureAssetUrl    String?   @map("signature_asset_url") @db.Text
  photoAssetUrl        String?   @map("photo_asset_url") @db.Text
  otpCode              String?   @map("otp_code") @db.VarChar(20)
  isOtpVerified        Boolean   @default(false) @map("is_otp_verified")
  isManualConfirmed    Boolean   @default(false) @map("is_manual_confirmed")
  confirmedByEmployeeId BigInt?  @map("confirmed_by_employee_id")
  deliveryLatitude     Decimal?  @map("delivery_latitude") @db.Decimal(10, 8)
  deliveryLongitude    Decimal?  @map("delivery_longitude") @db.Decimal(11, 8)
  deliveryNotes        String?   @map("delivery_notes") @db.Text
  recordedAt           DateTime  @default(now()) @map("recorded_at") @db.Timestamptz(6)

  shipment             Shipment  @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  confirmedByEmployee  Employee? @relation("PodConfirmedBy", fields: [confirmedByEmployeeId], references: [id], onDelete: SetNull)

  @@map("proof_of_deliveries")
}

model DeliveryReview {
  id                  BigInt               @id @default(autoincrement())
  shipmentId          BigInt               @map("shipment_id")
  reviewerEmployeeId  BigInt               @map("reviewer_employee_id")
  reviewStatus        DeliveryReviewStatus @map("review_status")
  rejectionReasonCode String?              @map("rejection_reason_code") @db.VarChar(50)
  rejectionNotes      String?              @map("rejection_notes") @db.Text
  reviewedAt          DateTime             @default(now()) @map("reviewed_at") @db.Timestamptz(6)

  shipment            Shipment             @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  reviewerEmployee    Employee             @relation("DeliveryReviewerActor", fields: [reviewerEmployeeId], references: [id], onDelete: Restrict)

  @@index([shipmentId])
  @@map("delivery_reviews")
}
```

#### Audit Histories & Operational Exceptions

```prisma
model FulfillmentStatusHistory {
  id                  BigInt            @id @default(autoincrement())
  companyId           BigInt            @map("company_id")
  fulfillmentId       BigInt            @map("fulfillment_id")
  previousStatus      FulfillmentStatus @map("previous_status")
  newStatus           FulfillmentStatus @map("new_status")
  changedByEmployeeId BigInt?           @map("changed_by_employee_id")
  reason              String?           @db.Text
  operationType       String            @map("operation_type") @db.VarChar(50)
  metadata            Json?
  createdAt           DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)

  company             Company           @relation(fields: [companyId], references: [id], onDelete: Restrict)
  fulfillment         Fulfillment       @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  changedByEmployee   Employee?         @relation("FulfillmentStatusActor", fields: [changedByEmployeeId], references: [id], onDelete: SetNull)

  @@index([fulfillmentId, createdAt])
  @@map("fulfillment_status_histories")
}

model ShipmentStatusHistory {
  id                  BigInt         @id @default(autoincrement())
  companyId           BigInt         @map("company_id")
  shipmentId          BigInt         @map("shipment_id")
  previousStatus      ShipmentStatus @map("previous_status")
  newStatus           ShipmentStatus @map("new_status")
  changedByEmployeeId BigInt?        @map("changed_by_employee_id")
  externalEventId     String?        @map("external_event_id") @db.VarChar(100)
  reason              String?        @db.Text
  createdAt           DateTime       @default(now()) @map("created_at") @db.Timestamptz(6)

  company             Company        @relation(fields: [companyId], references: [id], onDelete: Restrict)
  shipment            Shipment       @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  changedByEmployee   Employee?      @relation("ShipmentStatusActor", fields: [changedByEmployeeId], references: [id], onDelete: SetNull)

  @@index([shipmentId, createdAt])
  @@map("shipment_status_histories")
}

model FulfillmentException {
  id                   BigInt            @id @default(autoincrement())
  companyId            BigInt            @map("company_id")
  fulfillmentId        BigInt            @map("fulfillment_id")
  exceptionType        ExceptionType     @map("exception_type")
  severity             ExceptionSeverity @default(MEDIUM)
  status               ExceptionStatus   @default(OPEN)
  reportedByEmployeeId BigInt?           @map("reported_by_employee_id")
  resolvedByEmployeeId BigInt?           @map("resolved_by_employee_id")
  description          String            @db.Text
  resolutionNotes      String?           @map("resolution_notes") @db.Text
  createdAt            DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)
  resolvedAt           DateTime?         @map("resolved_at") @db.Timestamptz(6)

  company              Company           @relation(fields: [companyId], references: [id], onDelete: Restrict)
  fulfillment          Fulfillment       @relation(fields: [fulfillmentId], references: [id], onDelete: Cascade)
  reportedByEmployee   Employee?         @relation("ExceptionReporter", fields: [reportedByEmployeeId], references: [id], onDelete: SetNull)
  resolvedByEmployee   Employee?         @relation("ExceptionResolver", fields: [resolvedByEmployeeId], references: [id], onDelete: SetNull)

  @@index([fulfillmentId, status])
  @@index([companyId, exceptionType, status])
  @@map("fulfillment_exceptions")
}
```

#### External Integration Mappings & Events

```prisma
model ExternalDeliveryMapping {
  id                 BigInt   @id @default(autoincrement())
  companyId          BigInt   @map("company_id")
  internalEntityType String   @map("internal_entity_type") @db.VarChar(50)
  internalEntityId   BigInt   @map("internal_entity_id")
  externalSystem     String   @default("FLEETBASE") @map("external_system") @db.VarChar(50)
  externalEntityId   String   @map("external_entity_id") @db.VarChar(100)
  externalMetadata   Json?    @map("external_metadata")
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt          DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company            Company  @relation(fields: [companyId], references: [id], onDelete: Restrict)

  @@unique([companyId, internalEntityType, internalEntityId, externalSystem])
  @@index([externalSystem, externalEntityId])
  @@map("external_delivery_mappings")
}

model ExternalDeliveryEvent {
  id              BigInt    @id @default(autoincrement())
  companyId       BigInt    @map("company_id")
  externalSystem  String    @default("FLEETBASE") @map("external_system") @db.VarChar(50)
  externalEventId String    @map("external_event_id") @db.VarChar(100)
  eventType       String    @map("event_type") @db.VarChar(100)
  status          String    @default("RECEIVED") @db.VarChar(30)
  rawPayload      Json      @map("raw_payload")
  processingError String?   @map("processing_error") @db.Text
  receivedAt      DateTime  @default(now()) @map("received_at") @db.Timestamptz(6)
  processedAt     DateTime? @map("processed_at") @db.Timestamptz(6)

  company         Company   @relation(fields: [companyId], references: [id], onDelete: Restrict)

  @@unique([externalSystem, externalEventId])
  @@index([status, receivedAt])
  @@map("external_delivery_events")
}
```

#### Configuration

```prisma
model FulfillmentConfiguration {
  id                           BigInt   @id @default(autoincrement())
  companyId                    BigInt   @map("company_id")
  branchId                     BigInt?  @map("branch_id")
  warehouseId                  BigInt?  @map("warehouse_id")
  allowPartialFulfillment      Boolean  @default(true) @map("allow_partial_fulfillment")
  autoAllocateOnConfirmation   Boolean  @default(true) @map("auto_allocate_on_confirmation")
  requireQualityInspection     Boolean  @default(false) @map("require_quality_inspection")
  requireMultiPackagePacking   Boolean  @default(false) @map("require_multi_package_packing")
  requireDeliveryReview        Boolean  @default(false) @map("require_delivery_review")
  podRequireRecipientName      Boolean  @default(true) @map("pod_require_recipient_name")
  podRequireSignature          Boolean  @default(false) @map("pod_require_signature")
  podRequirePhoto              Boolean  @default(false) @map("pod_require_photo")
  podRequireOtp                Boolean  @default(false) @map("pod_require_otp")
  podAllowManualConfirmation   Boolean  @default(true) @map("pod_allow_manual_confirmation")
  fleetbaseEnabled             Boolean  @default(false) @map("fleetbase_enabled")
  fleetbaseAutoDispatch        Boolean  @default(false) @map("fleetbase_auto_dispatch")
  fleetbaseHost                String?  @map("fleetbase_host") @db.VarChar(255)
  allocationPrecedence         Json?    @map("allocation_precedence")
  createdAt                    DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                    DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company                      Company    @relation(fields: [companyId], references: [id], onDelete: Restrict)
  branch                       Branch?    @relation(fields: [branchId], references: [id], onDelete: Cascade)
  warehouse                    Warehouse? @relation(fields: [warehouseId], references: [id], onDelete: Cascade)

  @@unique([companyId, branchId, warehouseId])
  @@map("fulfillment_configurations")
}
```
