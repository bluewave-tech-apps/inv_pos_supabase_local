# Data Model & Relational Architecture: Stock Count & Stocktaking Management Module

**Feature Branch**: `019-stock-count-management`  
**Date**: 2026-11-17  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Relational Entity-Relationship Diagram

```mermaid
erDiagram
    Company ||--o{ InventoryCountPlan : "owns"
    Company ||--o{ InventoryCountSession : "owns"
    Warehouse ||--o{ InventoryCountSession : "fulfills"
    WarehouseLocation ||--o{ InventoryCountSessionScope : "includes"
    
    InventoryCountPlan ||--o{ InventoryCountPlanScope : "defines"
    InventoryCountPlan ||--o{ InventoryCountSession : "originates"
    
    InventoryCountSession ||--o{ InventoryCountSessionScope : "contains"
    InventoryCountSession ||--o{ InventoryCountSnapshotItem : "captures"
    InventoryCountSession ||--o{ InventoryCountAssignment : "assigns"
    InventoryCountSession ||--o{ InventoryCountEntry : "records"
    InventoryCountSession ||--o{ InventoryCountVariance : "evaluates"
    InventoryCountSession ||--o{ InventoryCountRecount : "escalates"
    InventoryCountSession ||--o{ InventoryCountOperationalLock : "activates"
    
    InventoryCountSnapshotItem ||--o{ InventoryCountVariance : "reconciles"
    InventoryCountVariance ||--o{ InventoryCountRecount : "requires"
    
    InventoryCountSession }o--|| InventoryTransaction : "posts adjustment into"
    InventoryCountOperationalLock }o--|| PosTerminal : "restricts"
    InventoryCountAutomationRule ||--o{ InventoryCountAutomationLog : "executes"
```

---

## 2. Relational Entities Specification

### 2.1 `inventory_count_plans`
Defines reusable count configurations, cycle counting policies, default operational modes, and discrepancy thresholds.

```prisma
model InventoryCountPlan {
  id                   String                  @id @default(uuid()) @db.Uuid
  companyId            BigInt                  @map("company_id")
  planNumber           String                  @unique @map("plan_number") @db.VarChar(50)
  name                 String                  @db.VarChar(150)
  description          String?                 @db.Text
  countType            InventoryCountType      @map("count_type")
  defaultLockMode      StockCountLockMode      @default(SOFT_LOCK) @map("default_lock_mode")
  isBlindCount         Boolean                 @default(true) @map("is_blind_count")
  varianceThresholdQty Decimal?                @map("variance_threshold_qty") @db.Decimal(18, 4)
  varianceThresholdPct Decimal?                @map("variance_threshold_pct") @db.Decimal(5, 2)
  varianceThresholdVal Decimal?                @map("variance_threshold_val") @db.Decimal(18, 4)
  recountThresholdPct  Decimal?                @map("recount_threshold_pct") @db.Decimal(5, 2)
  recountThresholdVal  Decimal?                @map("recount_threshold_val") @db.Decimal(18, 4)
  requireSegregation   Boolean                 @default(true) @map("require_segregation_of_duties")
  cronSchedule         String?                 @map("cron_schedule") @db.VarChar(100)
  isActive             Boolean                 @default(true) @map("is_active")
  createdByEmployeeId  BigInt?                 @map("created_by_employee_id")
  updatedByEmployeeId  BigInt?                 @map("updated_by_employee_id")
  createdAt            DateTime                @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime                @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company              Company                 @relation(fields: [companyId], references: [id], onDelete: Restrict)
  createdByEmployee    Employee?               @relation("CountPlanCreatedBy", fields: [createdByEmployeeId], references: [id], onDelete: SetNull)
  updatedByEmployee    Employee?               @relation("CountPlanUpdatedBy", fields: [updatedByEmployeeId], references: [id], onDelete: SetNull)
  scopes               InventoryCountPlanScope[]
  sessions             InventoryCountSession[]
  automationRules      InventoryCountAutomationRule[]

  @@index([companyId, isActive, countType])
  @@map("inventory_count_plans")
}
```

### 2.2 `inventory_count_sessions`
Primary transactional entity managing the stock count lifecycle, warehouse scoping, snapshot references, and posting outcomes.

```prisma
model InventoryCountSession {
  id                    String                    @id @default(uuid()) @db.Uuid
  companyId             BigInt                    @map("company_id")
  warehouseId           BigInt                    @map("warehouse_id")
  planId                String?                   @map("plan_id") @db.Uuid
  sessionNumber         String                    @unique @map("session_number") @db.VarChar(50)
  name                  String                    @db.VarChar(150)
  countType             InventoryCountType        @map("count_type")
  lockMode              StockCountLockMode        @default(SOFT_LOCK) @map("lock_mode")
  status                StockCountSessionStatus   @default(DRAFT)
  isBlindCount          Boolean                   @default(true) @map("is_blind_count")
  scheduledStartDate    DateTime?                 @map("scheduled_start_date") @db.Timestamptz(6)
  scheduledEndDate      DateTime?                 @map("scheduled_end_date") @db.Timestamptz(6)
  startedAt             DateTime?                 @map("started_at") @db.Timestamptz(6)
  completedAt           DateTime?                 @map("completed_at") @db.Timestamptz(6)
  approvedAt            DateTime?                 @map("approved_at") @db.Timestamptz(6)
  postedAt              DateTime?                 @map("posted_at") @db.Timestamptz(6)
  snapshotCapturedAt    DateTime?                 @map("snapshot_captured_at") @db.Timestamptz(6)
  totalItemsCounted     Int                       @default(0) @map("total_items_counted")
  discrepantItemsCount  Int                       @default(0) @map("discrepant_items_count")
  totalVarianceQuantity Decimal                   @default(0.0000) @map("total_variance_quantity") @db.Decimal(18, 4)
  totalVarianceValue    Decimal                   @default(0.0000) @map("total_variance_value") @db.Decimal(18, 4)
  adjustmentTransactionId BigInt?                 @unique @map("adjustment_transaction_id")
  supervisorEmployeeId  BigInt?                   @map("supervisor_employee_id")
  approvedByEmployeeId  BigInt?                   @map("approved_by_employee_id")
  postedByEmployeeId    BigInt?                   @map("posted_by_employee_id")
  cancelledByEmployeeId BigInt?                   @map("cancelled_by_employee_id")
  reopenedByEmployeeId  BigInt?                   @map("reopened_by_employee_id")
  notes                 String?                   @db.Text
  cancellationReason    String?                   @map("cancellation_reason") @db.Text
  reopenReason          String?                   @map("reopen_reason") @db.Text
  version               Int                       @default(1)
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  warehouse             Warehouse                 @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  plan                  InventoryCountPlan?       @relation(fields: [planId], references: [id], onDelete: SetNull)
  supervisorEmployee    Employee?                 @relation("CountSupervisor", fields: [supervisorEmployeeId], references: [id], onDelete: SetNull)
  approvedByEmployee    Employee?                 @relation("CountApprovedBy", fields: [approvedByEmployeeId], references: [id], onDelete: SetNull)
  postedByEmployee      Employee?                 @relation("CountPostedBy", fields: [postedByEmployeeId], references: [id], onDelete: SetNull)
  cancelledByEmployee   Employee?                 @relation("CountCancelledBy", fields: [cancelledByEmployeeId], references: [id], onDelete: SetNull)
  reopenedByEmployee    Employee?                 @relation("CountReopenedBy", fields: [reopenedByEmployeeId], references: [id], onDelete: SetNull)
  adjustmentTransaction InventoryTransaction?     @relation("CountAdjustmentTx", fields: [adjustmentTransactionId], references: [id], onDelete: SetNull)

  scopes                InventoryCountSessionScope[]
  snapshots             InventoryCountSnapshotItem[]
  assignments           InventoryCountAssignment[]
  entries               InventoryCountEntry[]
  variances             InventoryCountVariance[]
  recounts              InventoryCountRecount[]
  operationalLocks      InventoryCountOperationalLock[]

  @@index([companyId, warehouseId, status])
  @@index([warehouseId, startedAt(sort: Desc)])
  @@map("inventory_count_sessions")
}
```

### 2.3 `inventory_count_snapshot_items`
Immutable baseline snapshot captured at session release.

```prisma
model InventoryCountSnapshotItem {
  id                String             @id @default(uuid()) @db.Uuid
  countSessionId    String             @map("count_session_id") @db.Uuid
  inventoryItemId   BigInt             @map("inventory_item_id")
  warehouseId       BigInt             @map("warehouse_id")
  locationId        BigInt?            @map("location_id")
  batchId           BigInt?            @map("batch_id")
  stockStatus       StockStatus        @default(AVAILABLE) @map("stock_status")
  snapshotQuantity  Decimal            @map("snapshot_quantity") @db.Decimal(18, 4)
  unitCost          Decimal            @map("unit_cost") @db.Decimal(18, 4)
  valuationValue    Decimal            @map("valuation_value") @db.Decimal(18, 4)
  capturedAt        DateTime           @default(now()) @map("captured_at") @db.Timestamptz(6)

  countSession      InventoryCountSession @relation(fields: [countSessionId], references: [id], onDelete: Cascade)
  inventoryItem     InventoryItem      @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  warehouse         Warehouse          @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location          WarehouseLocation? @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch             InventoryBatch?    @relation(fields: [batchId], references: [id], onDelete: Restrict)
  variance          InventoryCountVariance?

  @@unique([countSessionId, inventoryItemId, warehouseId, locationId, batchId, stockStatus], map: "uq_count_snapshot_dimensions")
  @@index([countSessionId, inventoryItemId])
  @@map("inventory_count_snapshot_items")
}
```

### 2.4 `inventory_count_entries`
Physical count entries submitted by warehouse counters. Append-only and immutable.

```prisma
model InventoryCountEntry {
  id                   String             @id @default(uuid()) @db.Uuid
  countSessionId       String             @map("count_session_id") @db.Uuid
  snapshotItemId       String?            @map("snapshot_item_id") @db.Uuid
  inventoryItemId      BigInt             @map("inventory_item_id")
  locationId           BigInt?            @map("location_id")
  batchId              BigInt?            @map("batch_id")
  roundNumber          Int                @default(1) @map("round_number") @db.SmallInt
  physicalQuantity     Decimal            @map("physical_quantity") @db.Decimal(18, 4)
  scannedBarcode       String?            @map("scanned_barcode") @db.VarChar(100)
  serialNumbersScanned String[]           @default([]) @map("serial_numbers_scanned")
  deviceInfo           String?            @map("device_info") @db.VarChar(150)
  notes                String?            @db.Text
  counterEmployeeId    BigInt             @map("counter_employee_id")
  createdAt            DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)

  countSession         InventoryCountSession @relation(fields: [countSessionId], references: [id], onDelete: Cascade)
  inventoryItem        InventoryItem      @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location             WarehouseLocation? @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch                InventoryBatch?    @relation(fields: [batchId], references: [id], onDelete: Restrict)
  counterEmployee      Employee           @relation(fields: [counterEmployeeId], references: [id], onDelete: Restrict)

  @@index([countSessionId, inventoryItemId, roundNumber])
  @@index([countSessionId, counterEmployeeId])
  @@map("inventory_count_entries")
}
```

### 2.5 `inventory_count_variances`
Reconciled discrepancies between physical counts and cutoff-adjusted expected stock.

```prisma
model InventoryCountVariance {
  id                   String             @id @default(uuid()) @db.Uuid
  countSessionId       String             @map("count_session_id") @db.Uuid
  snapshotItemId       String             @unique @map("snapshot_item_id") @db.Uuid
  inventoryItemId      BigInt             @map("inventory_item_id")
  locationId           BigInt?            @map("location_id")
  batchId              BigInt?            @map("batch_id")
  stockStatus          StockStatus        @default(AVAILABLE) @map("stock_status")
  snapshotQuantity     Decimal            @map("snapshot_quantity") @db.Decimal(18, 4)
  subsequentMovements  Decimal            @default(0.0000) @map("subsequent_movements") @db.Decimal(18, 4)
  expectedQuantity     Decimal            @map("expected_quantity") @db.Decimal(18, 4)
  finalCountedQuantity Decimal            @map("final_counted_quantity") @db.Decimal(18, 4)
  varianceQuantity     Decimal            @map("variance_quantity") @db.Decimal(18, 4)
  variancePercentage   Decimal            @default(0.00) @map("variance_percentage") @db.Decimal(5, 2)
  unitCost             Decimal            @map("unit_cost") @db.Decimal(18, 4)
  varianceValue        Decimal            @map("variance_value") @db.Decimal(18, 4)
  requiresRecount      Boolean            @default(false) @map("requires_recount")
  recountStatus        StockCountRecountStatus @default(NONE) @map("recount_status")
  investigationStatus  VarianceInvestigationStatus @default(NOT_REQUIRED) @map("investigation_status")
  investigationNotes   String?            @map("investigation_notes") @db.Text
  investigatorId       BigInt?            @map("investigator_id")
  resolutionReason     String?            @map("resolution_reason") @db.VarChar(200)
  isApproved           Boolean            @default(false) @map("is_approved")
  createdAt            DateTime           @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt            DateTime           @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  countSession         InventoryCountSession @relation(fields: [countSessionId], references: [id], onDelete: Cascade)
  snapshotItem         InventoryCountSnapshotItem @relation(fields: [snapshotItemId], references: [id], onDelete: Restrict)
  inventoryItem        InventoryItem      @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location             WarehouseLocation? @relation(fields: [locationId], references: [id], onDelete: Restrict)
  batch                InventoryBatch?    @relation(fields: [batchId], references: [id], onDelete: Restrict)
  investigator         Employee?          @relation(fields: [investigatorId], references: [id], onDelete: SetNull)
  recounts             InventoryCountRecount[]

  @@index([countSessionId, varianceQuantity])
  @@index([countSessionId, requiresRecount])
  @@map("inventory_count_variances")
}
```

### 2.6 `inventory_count_operational_locks`
Scope-based operational lock enforcing `HARD_FREEZE` / `SOFT_LOCK` against POS sales, commercial fulfillment, and warehouse transfers.

```prisma
model InventoryCountOperationalLock {
  id                   String                  @id @default(uuid()) @db.Uuid
  countSessionId       String                  @map("count_session_id") @db.Uuid
  companyId            BigInt                  @map("company_id")
  warehouseId          BigInt                  @map("warehouse_id")
  locationId           BigInt?                 @map("location_id")
  inventoryItemId      BigInt?                 @map("inventory_item_id")
  lockMode             StockCountLockMode      @default(SOFT_LOCK) @map("lock_mode")
  status               StockCountLockStatus    @default(ACTIVE)
  activatedAt          DateTime                @default(now()) @map("activated_at") @db.Timestamptz(6)
  releasedAt           DateTime?               @map("released_at") @db.Timestamptz(6)
  activatedByEmployeeId BigInt?                @map("activated_by_employee_id")
  releasedByEmployeeId  BigInt?                @map("released_by_employee_id")
  releaseReason        String?                 @map("release_reason") @db.Text
  isEmergencyRelease   Boolean                 @default(false) @map("is_emergency_release")
  emergencyNotes       String?                 @map("emergency_notes") @db.Text

  countSession         InventoryCountSession   @relation(fields: [countSessionId], references: [id], onDelete: Cascade)
  company              Company                 @relation(fields: [companyId], references: [id], onDelete: Restrict)
  warehouse            Warehouse               @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  location             WarehouseLocation?      @relation(fields: [locationId], references: [id], onDelete: SetNull)
  inventoryItem        InventoryItem?          @relation(fields: [inventoryItemId], references: [id], onDelete: SetNull)
  activatedByEmployee  Employee?               @relation("CountLockActivatedBy", fields: [activatedByEmployeeId], references: [id], onDelete: SetNull)
  releasedByEmployee   Employee?               @relation("CountLockReleasedBy", fields: [releasedByEmployeeId], references: [id], onDelete: SetNull)

  @@index([companyId, warehouseId, status])
  @@index([warehouseId, locationId, inventoryItemId, status])
  @@map("inventory_count_operational_locks")
}
```

---

## 3. Enumerations Specification

```prisma
enum InventoryCountType {
  FULL_PHYSICAL
  PARTIAL
  CYCLE
  SURPRISE
  LOCATION
  BATCH
  SERIAL
}

enum StockCountLockMode {
  HARD_FREEZE
  SOFT_LOCK
  SNAPSHOT_COUNT
}

enum StockCountLockStatus {
  ACTIVE
  RELEASED
  OVERRIDDEN
}

enum StockCountSessionStatus {
  DRAFT
  SCHEDULED
  RELEASED
  IN_PROGRESS
  PAUSED
  COUNT_COMPLETED
  UNDER_REVIEW
  RECOUNT_REQUIRED
  PENDING_APPROVAL
  APPROVED
  POSTED
  CLOSED
  CANCELLED
  REJECTED
}

enum StockCountRecountStatus {
  NONE
  REQUESTED
  IN_PROGRESS
  COMPLETED
  RESOLVED
}

enum VarianceInvestigationStatus {
  NOT_REQUIRED
  PENDING
  INVESTIGATING
  RESOLVED_NORMAL
  RESOLVED_SHRINKAGE
  RESOLVED_DATA_ERROR
}
```

---

## 4. State Machine Transition Matrix

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Session
    DRAFT --> SCHEDULED : Schedule Calendar Date
    DRAFT --> RELEASED : Release Count & Activate Lock
    SCHEDULED --> RELEASED : Auto/Manual Release Trigger
    RELEASED --> IN_PROGRESS : Counters Begin Entries
    IN_PROGRESS --> PAUSED : Operational Interruption
    PAUSED --> IN_PROGRESS : Resume Operations
    IN_PROGRESS --> COUNT_COMPLETED : All Scope Counted
    COUNT_COMPLETED --> UNDER_REVIEW : Variance Engine Evaluates
    UNDER_REVIEW --> RECOUNT_REQUIRED : High Discrepancy Found
    RECOUNT_REQUIRED --> IN_PROGRESS : Dispatch Round 2 Assignment
    UNDER_REVIEW --> PENDING_APPROVAL : Variances Investigated
    PENDING_APPROVAL --> APPROVED : Manager/Auditor Approves
    PENDING_APPROVAL --> REJECTED : Rejected with Notes
    APPROVED --> POSTED : Atomic Posting to StockPostingEngine
    POSTED --> CLOSED : Release Locks & Finalize
    
    DRAFT --> CANCELLED : Cancelled before start
    RELEASED --> CANCELLED : Cancelled & Locks Released
    IN_PROGRESS --> CANCELLED : Cancelled & Zero Balance Impact
```
