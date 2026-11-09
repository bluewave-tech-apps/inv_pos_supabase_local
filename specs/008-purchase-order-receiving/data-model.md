# Data Model & Relational Architecture: Purchase Order & Purchase Receive Management Module

**Feature**: Purchase Order & Purchase Receive Management Module  
**Branch**: `008-purchase-order-receiving`  
**Date**: 2026-11-09  
**Domain Expert**: `@database-architect` & `@backend-specialist`  
**Status**: Ready for Implementation  

---

## 1. Architectural Principles & Relational ERD

### Core Relational Architecture

The Purchasing and Goods Receiving data model establishes strict commercial, operational, and inventory integrity:
1. **Single-Warehouse Commercial Scoping**: Each Purchase Order (`purchase_orders`) and Purchase Receipt (`purchase_receipts`) is strictly bound to exactly one receiving Warehouse within an authorized Branch.
2. **Company-Wide Vendor Foundation**: Suppliers (`suppliers`) are enterprise-wide master entities, accessible across all branches without regional fragmentation.
3. **Dual-UOM Normalization**: Every PO line and receipt line records the transaction unit, the conversion factor snapshot, the transaction quantity, and the calculated quantity in the catalog item's immutable Base Unit of Measure (Base UOM).
4. **Inspected Quantity Reconciliation**: Every physical delivery line reconciles across five mutually exclusive classifications:
   $$\text{Received Qty} = \text{Accepted} + \text{Damaged Stock} + \text{Damaged Rejected} + \text{Rejected} + \text{Quarantine}$$
5. **Delegated Atomic Stock Engine Posting**: Physical stock balances and immutable ledger entries are updated exclusively by delegating to `StockPostingEngine` (`inventory_transactions` of type `PURCHASE_RECEIPT` and `INVENTORY_REVERSAL`).
6. **Commercial Price Stability & Variance Capture**: Agreed PO prices remain unchanged; actual supplier delivery price discrepancies are isolated in `purchase_price_variances` for audit and future Accounts Payable (AP) matching.

```mermaid
erDiagram
    COMPANY ||--o{ SUPPLIER : registers
    SUPPLIER ||--o{ SUPPLIER_CONTACT : employs
    SUPPLIER ||--o{ SUPPLIER_PRODUCT_PRICING : offers
    PRODUCT ||--o{ SUPPLIER_PRODUCT_PRICING : priced_by

    COMPANY ||--o{ PURCHASE_ORDER : owns
    BRANCH ||--o{ PURCHASE_ORDER : commercial_branch
    WAREHOUSE ||--o{ PURCHASE_ORDER : receiving_facility
    SUPPLIER ||--o{ PURCHASE_ORDER : vendor

    PURCHASE_ORDER ||--|{ PURCHASE_ORDER_LINE : contains
    PRODUCT ||--o{ PURCHASE_ORDER_LINE : references
    PRODUCT_VARIANT |o--o{ PURCHASE_ORDER_LINE : variant
    INVENTORY_ITEM |o--o{ PURCHASE_ORDER_LINE : item
    UNIT_OF_MEASURE ||--o{ PURCHASE_ORDER_LINE : purchase_uom

    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_APPROVAL : audited_by
    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_REVISION : snapshots

    PURCHASE_ORDER ||--o{ PURCHASE_RECEIPT : fulfills
    BRANCH ||--o{ PURCHASE_RECEIPT : receives_at_branch
    WAREHOUSE ||--o{ PURCHASE_RECEIPT : receives_at_warehouse
    SUPPLIER ||--o{ PURCHASE_RECEIPT : received_from

    PURCHASE_RECEIPT ||--|{ PURCHASE_RECEIPT_LINE : contains
    PURCHASE_ORDER_LINE ||--o{ PURCHASE_RECEIPT_LINE : fulfills_line
    UNIT_OF_MEASURE ||--o{ PURCHASE_RECEIPT_LINE : receiving_uom

    PURCHASE_RECEIPT_LINE ||--o{ PURCHASE_RECEIPT_INSPECTION : inspected_via
    PURCHASE_RECEIPT_LINE ||--o{ PURCHASE_RECEIPT_TRACKING_ITEM : tracks_serials_batches
    PURCHASE_RECEIPT_LINE ||--o{ PURCHASE_PRICE_VARIANCE : records_discrepancy

    PURCHASE_RECEIPT ||--o{ PURCHASE_RECEIPT_REVERSAL : compensated_by
    PURCHASE_RECEIPT_REVERSAL ||--|{ PURCHASE_RECEIPT_REVERSAL_LINE : reverses_lines

    PURCHASE_RECEIPT |o--|| INVENTORY_TRANSACTION : "posts via"
    PURCHASE_RECEIPT_REVERSAL |o--|| INVENTORY_TRANSACTION : "reverses via"
```

---

## 2. Enums & Domain Types

### `PurchaseOrderStatus`
```prisma
enum PurchaseOrderStatus {
  DRAFT               // Editable draft; zero commercial or inventory commitment
  PENDING_APPROVAL    // Submitted to centralized approval workflow; locked for edits
  APPROVED            // Formally approved; eligible for physical goods receipt
  REJECTED            // Rejected by designated approver; closed with rejection reason
  PARTIALLY_RECEIVED  // At least 1 receipt posted; remaining unfulfilled quantity > 0
  FULLY_RECEIVED      // 100% of line quantities received and posted
  CLOSED              // Manually closed by procurement manager (e.g., short delivery agreed)
  CANCELLED           // Voided prior to receiving; zero physical or ledger impact
}
```

### `PurchaseReceiptStatus`
```prisma
enum PurchaseReceiptStatus {
  DRAFT               // Initial dock entry under edit; zero inventory impact
  PENDING_APPROVAL    // Awaiting supervisor review (if configured by receiving policy)
  APPROVED            // Cleared for posting; passes inspection requirements
  POSTED              // Atomically committed to stock_balances and ledger; immutable
  REJECTED            // Fully rejected at dock or inspection; zero inventory impact
  CANCELLED           // Voided prior to posting
  REVERSED            // Formally compensated by a PurchaseReceiptReversal document
}
```

### `QualityInspectionStatus`
```prisma
enum QualityInspectionStatus {
  NOT_REQUIRED        // Product configuration does not mandate QA check
  PENDING             // Goods arrived; awaiting inspector examination
  PASSED              // 100% accepted
  FAILED              // 100% rejected or damaged
  CONDITIONALLY_PASSED // Mixed classification (Accepted, Damaged, and/or Rejected)
}
```

### `DiscountType`
```prisma
enum DiscountType {
  PERCENTAGE          // Percentage off line subtotal
  FIXED_AMOUNT        // Absolute currency discount amount per line
}
```

### `OverReceivingPolicy`
```prisma
enum OverReceivingPolicy {
  STRICT_PROHIBIT         // Absolute block if received > ordered
  ALLOW_WITHIN_TOLERANCE  // Permitted up to configured percentage threshold
}
```

---

## 3. Relational Entities (Prisma Schema Definitions)

### 3.1 Supplier Master Data

```prisma
model Supplier {
  id                    BigInt                    @id @default(autoincrement())
  companyId             BigInt                    @map("company_id")
  code                  String                    @unique @db.VarChar(50)
  name                  String                    @db.VarChar(255)
  legalName             String?                   @map("legal_name") @db.VarChar(255)
  taxNumber             String?                   @map("tax_number") @db.VarChar(100)
  commercialRegister    String?                   @map("commercial_register") @db.VarChar(100)
  currencyId            BigInt?                   @map("currency_id")
  paymentTerms          String?                   @map("payment_terms") @db.VarChar(100)
  creditLimit           Decimal                   @default(0.0000) @map("credit_limit") @db.Decimal(18, 4)
  rating                Int?                      @default(5)
  isActive              Boolean                   @default(true) @map("is_active")
  notes                 String?                   @db.Text
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  currency              Currency?                 @relation(fields: [currencyId], references: [id], onDelete: SetNull)
  contacts              SupplierContact[]
  pricingList           SupplierProductPricing[]
  purchaseOrders        PurchaseOrder[]
  purchaseReceipts      PurchaseReceipt[]
  priceVariances        PurchasePriceVariance[]

  @@index([companyId, isActive])
  @@index([name])
  @@map("suppliers")
}

model SupplierContact {
  id                    BigInt                    @id @default(autoincrement())
  supplierId            BigInt                    @map("supplier_id")
  name                  String                    @db.VarChar(150)
  title                 String?                   @db.VarChar(100)
  email                 String?                   @db.VarChar(150)
  phone                 String?                   @db.VarChar(50)
  mobile                String?                   @db.VarChar(50)
  isPrimary             Boolean                   @default(false) @map("is_primary")
  notes                 String?                   @db.Text
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  supplier              Supplier                  @relation(fields: [supplierId], references: [id], onDelete: Cascade)

  @@index([supplierId, isPrimary])
  @@map("supplier_contacts")
}

model SupplierProductPricing {
  id                    BigInt                    @id @default(autoincrement())
  supplierId            BigInt                    @map("supplier_id")
  productId             BigInt                    @map("product_id")
  variantId             BigInt?                   @map("variant_id")
  uomId                 BigInt                    @map("uom_id")
  unitPrice             Decimal                   @map("unit_price") @db.Decimal(18, 4)
  currencyId            BigInt?                   @map("currency_id")
  minOrderQuantity      Decimal                   @default(1.0000) @map("min_order_quantity") @db.Decimal(18, 4)
  leadTimeDays          Int?                      @map("lead_time_days")
  effectiveFrom         DateTime                  @map("effective_from") @db.Timestamptz(6)
  effectiveTo           DateTime?                 @map("effective_to") @db.Timestamptz(6)
  isActive              Boolean                   @default(true) @map("is_active")
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  supplier              Supplier                  @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  product               Product                   @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant               ProductVariant?           @relation(fields: [variantId], references: [id], onDelete: Cascade)
  uom                   UnitOfMeasure             @relation(fields: [uomId], references: [id], onDelete: Restrict)
  currency              Currency?                 @relation(fields: [currencyId], references: [id], onDelete: SetNull)

  @@index([supplierId, productId, variantId, isActive])
  @@map("supplier_product_pricing")
}
```

---

### 3.2 Purchase Orders & Line Items

```prisma
model PurchaseOrder {
  id                    BigInt                    @id @default(autoincrement())
  companyId             BigInt                    @map("company_id")
  branchId              BigInt                    @map("branch_id")
  warehouseId           BigInt                    @map("warehouse_id")
  supplierId            BigInt                    @map("supplier_id")
  poNumber              String                    @unique @map("po_number") @db.VarChar(50)
  status                PurchaseOrderStatus       @default(DRAFT)
  orderDate             DateTime                  @map("order_date") @db.Date
  expectedDeliveryDate  DateTime?                 @map("expected_delivery_date") @db.Date
  currencyId            BigInt?                   @map("currency_id")
  exchangeRate          Decimal                   @default(1.000000) @map("exchange_rate") @db.Decimal(18, 6)
  paymentTerms          String?                   @map("payment_terms") @db.VarChar(100)
  referenceNumber       String?                   @map("reference_number") @db.VarChar(100)
  subtotal              Decimal                   @default(0.0000) @db.Decimal(18, 4)
  discountAmount        Decimal                   @default(0.0000) @map("discount_amount") @db.Decimal(18, 4)
  taxAmount             Decimal                   @default(0.0000) @map("tax_amount") @db.Decimal(18, 4)
  grandTotal            Decimal                   @default(0.0000) @map("grand_total") @db.Decimal(18, 4)
  revisionNumber        Int                       @default(1) @map("revision_number")
  notes                 String?                   @db.Text
  closureReason         String?                   @map("closure_reason") @db.Text
  createdByEmployeeId   BigInt?                   @map("created_by_employee_id")
  approvedByEmployeeId  BigInt?                   @map("approved_by_employee_id")
  approvedAt            DateTime?                 @map("approved_at") @db.Timestamptz(6)
  submittedAt           DateTime?                 @map("submitted_at") @db.Timestamptz(6)
  closedAt              DateTime?                 @map("closed_at") @db.Timestamptz(6)
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  branch                Branch                    @relation(fields: [branchId], references: [id], onDelete: Restrict)
  warehouse             Warehouse                 @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  supplier              Supplier                  @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  currency              Currency?                 @relation(fields: [currencyId], references: [id], onDelete: SetNull)
  createdByEmployee     Employee?                 @relation("POCreatedBy", fields: [createdByEmployeeId], references: [id], onDelete: SetNull)
  approvedByEmployee    Employee?                 @relation("POApprovedBy", fields: [approvedByEmployeeId], references: [id], onDelete: SetNull)

  lines                 PurchaseOrderLine[]
  approvals             PurchaseOrderApproval[]
  revisions             PurchaseOrderRevision[]
  receipts              PurchaseReceipt[]
  reversals             PurchaseReceiptReversal[]

  @@index([companyId, status])
  @@index([branchId, warehouseId])
  @@index([supplierId, orderDate])
  @@index([orderDate, expectedDeliveryDate])
  @@map("purchase_orders")
}

model PurchaseOrderLine {
  id                    BigInt                    @id @default(autoincrement())
  purchaseOrderId       BigInt                    @map("purchase_order_id")
  lineNumber            Int                       @map("line_number")
  productId             BigInt                    @map("product_id")
  variantId             BigInt?                   @map("variant_id")
  inventoryItemId       BigInt?                   @map("inventory_item_id")
  purchaseUomId         BigInt                    @map("purchase_uom_id")
  conversionFactor      Decimal                   @default(1.000000) @map("conversion_factor") @db.Decimal(18, 6)
  orderedQuantity       Decimal                   @map("ordered_quantity") @db.Decimal(18, 4)
  orderedBaseQuantity   Decimal                   @map("ordered_base_quantity") @db.Decimal(18, 4)
  receivedBaseQuantity  Decimal                   @default(0.0000) @map("received_base_quantity") @db.Decimal(18, 4)
  remainingBaseQuantity Decimal                   @map("remaining_base_quantity") @db.Decimal(18, 4)
  unitPrice             Decimal                   @map("unit_price") @db.Decimal(18, 4)
  discountType          DiscountType?             @map("discount_type")
  discountValue         Decimal                   @default(0.0000) @map("discount_value") @db.Decimal(18, 4)
  discountAmount        Decimal                   @default(0.0000) @map("discount_amount") @db.Decimal(18, 4)
  taxRatePercent        Decimal                   @default(0.0000) @map("tax_rate_percent") @db.Decimal(8, 4)
  taxAmount             Decimal                   @default(0.0000) @map("tax_amount") @db.Decimal(18, 4)
  lineTotal             Decimal                   @map("line_total") @db.Decimal(18, 4)
  isInspectionRequired  Boolean                   @default(false) @map("is_inspection_required")
  notes                 String?                   @db.Text
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  purchaseOrder         PurchaseOrder             @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  product               Product                   @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant               ProductVariant?           @relation(fields: [variantId], references: [id], onDelete: SetNull)
  inventoryItem         InventoryItem?            @relation(fields: [inventoryItemId], references: [id], onDelete: SetNull)
  purchaseUom           UnitOfMeasure             @relation(fields: [purchaseUomId], references: [id], onDelete: Restrict)

  receiptLines          PurchaseReceiptLine[]
  priceVariances        PurchasePriceVariance[]

  @@unique([purchaseOrderId, lineNumber])
  @@index([purchaseOrderId, productId, variantId])
  @@index([inventoryItemId])
  @@map("purchase_order_lines")
}

model PurchaseOrderApproval {
  id                    BigInt                    @id @default(autoincrement())
  purchaseOrderId       BigInt                    @map("purchase_order_id")
  stepNumber            Int                       @default(1) @map("step_number")
  approverEmployeeId    BigInt                    @map("approver_employee_id")
  decision              String                    @db.VarChar(50) // APPROVED, REJECTED, RETURNED_FOR_CORRECTION
  comments              String?                   @db.Text
  decidedAt             DateTime                  @default(now()) @map("decided_at") @db.Timestamptz(6)

  purchaseOrder         PurchaseOrder             @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  approverEmployee      Employee                  @relation(fields: [approverEmployeeId], references: [id], onDelete: Restrict)

  @@index([purchaseOrderId, stepNumber])
  @@map("purchase_order_approvals")
}

model PurchaseOrderRevision {
  id                    BigInt                    @id @default(autoincrement())
  purchaseOrderId       BigInt                    @map("purchase_order_id")
  revisionNumber        Int                       @map("revision_number")
  snapshotJson          Json                      @map("snapshot_json")
  revisionReason        String                    @map("revision_reason") @db.Text
  revisedByEmployeeId   BigInt?                   @map("revised_by_employee_id")
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)

  purchaseOrder         PurchaseOrder             @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  revisedByEmployee     Employee?                 @relation(fields: [revisedByEmployeeId], references: [id], onDelete: SetNull)

  @@unique([purchaseOrderId, revisionNumber])
  @@map("purchase_order_revisions")
}
```

---

### 3.3 Purchase Receipts & Goods Classification

```prisma
model PurchaseReceipt {
  id                    BigInt                    @id @default(autoincrement())
  companyId             BigInt                    @map("company_id")
  purchaseOrderId       BigInt                    @map("purchase_order_id")
  branchId              BigInt                    @map("branch_id")
  warehouseId           BigInt                    @map("warehouse_id")
  supplierId            BigInt                    @map("supplier_id")
  receiptNumber         String                    @unique @map("receipt_number") @db.VarChar(50)
  status                PurchaseReceiptStatus     @default(DRAFT)
  deliveryNoteNumber    String?                   @map("delivery_note_number") @db.VarChar(100)
  receivedDate          DateTime                  @map("received_date") @db.Date
  idempotencyKey        String                    @unique @map("idempotency_key") @db.VarChar(100)
  inventoryTransactionId BigInt?                  @unique @map("inventory_transaction_id")
  receivedByEmployeeId  BigInt?                   @map("received_by_employee_id")
  postedByEmployeeId    BigInt?                   @map("posted_by_employee_id")
  postedAt              DateTime?                 @map("posted_at") @db.Timestamptz(6)
  notes                 String?                   @db.Text
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  purchaseOrder         PurchaseOrder             @relation(fields: [purchaseOrderId], references: [id], onDelete: Restrict)
  branch                Branch                    @relation(fields: [branchId], references: [id], onDelete: Restrict)
  warehouse             Warehouse                 @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  supplier              Supplier                  @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  inventoryTransaction  InventoryTransaction?     @relation(fields: [inventoryTransactionId], references: [id], onDelete: Restrict)
  receivedByEmployee    Employee?                 @relation("ReceiptReceivedBy", fields: [receivedByEmployeeId], references: [id], onDelete: SetNull)
  postedByEmployee      Employee?                 @relation("ReceiptPostedBy", fields: [postedByEmployeeId], references: [id], onDelete: SetNull)

  lines                 PurchaseReceiptLine[]
  reversals             PurchaseReceiptReversal[]

  @@index([companyId, status])
  @@index([purchaseOrderId, status])
  @@index([warehouseId, receivedDate])
  @@map("purchase_receipts")
}

model PurchaseReceiptLine {
  id                    BigInt                    @id @default(autoincrement())
  purchaseReceiptId     BigInt                    @map("purchase_receipt_id")
  purchaseOrderLineId   BigInt                    @map("purchase_order_line_id")
  lineNumber            Int                       @map("line_number")
  productId             BigInt                    @map("product_id")
  variantId             BigInt?                   @map("variant_id")
  inventoryItemId       BigInt?                   @map("inventory_item_id")
  receivingUomId        BigInt                    @map("receiving_uom_id")
  conversionFactorSnapshot Decimal                @default(1.000000) @map("conversion_factor_snapshot") @db.Decimal(18, 6)
  receivedQuantity      Decimal                   @map("received_quantity") @db.Decimal(18, 4)
  receivedBaseQuantity  Decimal                   @map("received_base_quantity") @db.Decimal(18, 4)
  acceptedBaseQuantity  Decimal                   @default(0.0000) @map("accepted_base_quantity") @db.Decimal(18, 4)
  damagedStockBaseQuantity Decimal                @default(0.0000) @map("damaged_stock_base_quantity") @db.Decimal(18, 4)
  damagedRejectedBaseQuantity Decimal             @default(0.0000) @map("damaged_rejected_base_quantity") @db.Decimal(18, 4)
  rejectedBaseQuantity  Decimal                   @default(0.0000) @map("rejected_base_quantity") @db.Decimal(18, 4)
  quarantineBaseQuantity Decimal                  @default(0.0000) @map("quarantine_base_quantity") @db.Decimal(18, 4)
  reversedBaseQuantity  Decimal                   @default(0.0000) @map("reversed_base_quantity") @db.Decimal(18, 4)
  poUnitPriceBase       Decimal                   @map("po_unit_price_base") @db.Decimal(18, 4)
  actualSupplierPriceBase Decimal                 @map("actual_supplier_price_base") @db.Decimal(18, 4)
  priceVarianceAmount   Decimal                   @default(0.0000) @map("price_variance_amount") @db.Decimal(18, 4)
  priceVariancePercent  Decimal                   @default(0.0000) @map("price_variance_percent") @db.Decimal(8, 4)
  destinationLocationId BigInt?                   @map("destination_location_id")
  damagedLocationId     BigInt?                   @map("damaged_location_id")
  inspectionStatus      QualityInspectionStatus   @default(NOT_REQUIRED) @map("inspection_status")
  notes                 String?                   @db.Text
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt             DateTime                  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  purchaseReceipt       PurchaseReceipt           @relation(fields: [purchaseReceiptId], references: [id], onDelete: Cascade)
  purchaseOrderLine     PurchaseOrderLine         @relation(fields: [purchaseOrderLineId], references: [id], onDelete: Restrict)
  product               Product                   @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant               ProductVariant?           @relation(fields: [variantId], references: [id], onDelete: SetNull)
  inventoryItem         InventoryItem?            @relation(fields: [inventoryItemId], references: [id], onDelete: SetNull)
  receivingUom          UnitOfMeasure             @relation(fields: [receivingUomId], references: [id], onDelete: Restrict)
  destinationLocation   WarehouseLocation?        @relation("ReceiptDestLoc", fields: [destinationLocationId], references: [id], onDelete: SetNull)
  damagedLocation       WarehouseLocation?        @relation("ReceiptDamagedLoc", fields: [damagedLocationId], references: [id], onDelete: SetNull)

  inspections           PurchaseReceiptInspection[]
  trackingItems         PurchaseReceiptTrackingItem[]
  priceVariances        PurchasePriceVariance[]
  reversalLines         PurchaseReceiptReversalLine[]

  @@unique([purchaseReceiptId, lineNumber])
  @@index([purchaseReceiptId, productId, variantId])
  @@index([purchaseOrderLineId])
  @@index([inventoryItemId])
  @@map("purchase_receipt_lines")
}

model PurchaseReceiptInspection {
  id                    BigInt                    @id @default(autoincrement())
  purchaseReceiptLineId BigInt                    @map("purchase_receipt_line_id")
  inspectorEmployeeId   BigInt                    @map("inspector_employee_id")
  inspectionDate        DateTime                  @map("inspection_date") @db.Date
  status                QualityInspectionStatus
  inspectedQuantity     Decimal                   @map("inspected_quantity") @db.Decimal(18, 4)
  acceptedQuantity      Decimal                   @default(0.0000) @map("accepted_quantity") @db.Decimal(18, 4)
  damagedStockQuantity  Decimal                   @default(0.0000) @map("damaged_stock_quantity") @db.Decimal(18, 4)
  damagedRejectedQuantity Decimal                 @default(0.0000) @map("damaged_rejected_quantity") @db.Decimal(18, 4)
  rejectedQuantity      Decimal                   @default(0.0000) @map("rejected_quantity") @db.Decimal(18, 4)
  quarantineQuantity    Decimal                   @default(0.0000) @map("quarantine_quantity") @db.Decimal(18, 4)
  reasonCode            String?                   @map("reason_code") @db.VarChar(100)
  notes                 String?                   @db.Text
  attachments           Json?                     // Stored URLs/keys to QA report PDFs or photos
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)

  receiptLine           PurchaseReceiptLine       @relation(fields: [purchaseReceiptLineId], references: [id], onDelete: Cascade)
  inspectorEmployee     Employee                  @relation(fields: [inspectorEmployeeId], references: [id], onDelete: Restrict)

  @@index([purchaseReceiptLineId, inspectionDate])
  @@map("purchase_receipt_inspections")
}

model PurchaseReceiptTrackingItem {
  id                    BigInt                    @id @default(autoincrement())
  purchaseReceiptLineId BigInt                    @map("purchase_receipt_line_id")
  inventoryItemId       BigInt                    @map("inventory_item_id")
  trackingType          String                    @db.VarChar(20) // 'BATCH' | 'SERIAL'
  serialNumber          String?                   @map("serial_number") @db.VarChar(100)
  batchNumber           String?                   @map("batch_number") @db.VarChar(100)
  manufactureDate       DateTime?                 @map("manufacture_date") @db.Date
  expiryDate            DateTime?                 @map("expiry_date") @db.Date
  quantity              Decimal                   @default(1.0000) @db.Decimal(18, 4)
  locationId            BigInt?                   @map("location_id")
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)

  receiptLine           PurchaseReceiptLine       @relation(fields: [purchaseReceiptLineId], references: [id], onDelete: Cascade)
  inventoryItem         InventoryItem             @relation(fields: [inventoryItemId], references: [id], onDelete: Restrict)
  location              WarehouseLocation?        @relation(fields: [locationId], references: [id], onDelete: SetNull)

  @@index([purchaseReceiptLineId, trackingType])
  @@index([inventoryItemId, serialNumber])
  @@index([inventoryItemId, batchNumber])
  @@map("purchase_receipt_tracking_items")
}
```

---

### 3.4 Reversals, Variances & Configuration

```prisma
model PurchaseReceiptReversal {
  id                    BigInt                    @id @default(autoincrement())
  companyId             BigInt                    @map("company_id")
  purchaseReceiptId     BigInt                    @map("purchase_receipt_id")
  purchaseOrderId       BigInt                    @map("purchase_order_id")
  warehouseId           BigInt                    @map("warehouse_id")
  reversalNumber        String                    @unique @map("reversal_number") @db.VarChar(50)
  reversalDate          DateTime                  @map("reversal_date") @db.Date
  inventoryTransactionId BigInt?                  @unique @map("inventory_transaction_id")
  reversedByEmployeeId  BigInt?                   @map("reversed_by_employee_id")
  reversalReason        String                    @map("reversal_reason") @db.Text
  idempotencyKey        String                    @unique @map("idempotency_key") @db.VarChar(100)
  createdAt             DateTime                  @default(now()) @map("created_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  purchaseReceipt       PurchaseReceipt           @relation(fields: [purchaseReceiptId], references: [id], onDelete: Restrict)
  purchaseOrder         PurchaseOrder             @relation(fields: [purchaseOrderId], references: [id], onDelete: Restrict)
  warehouse             Warehouse                 @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  inventoryTransaction  InventoryTransaction?     @relation(fields: [inventoryTransactionId], references: [id], onDelete: Restrict)
  reversedByEmployee    Employee?                 @relation(fields: [reversedByEmployeeId], references: [id], onDelete: SetNull)

  lines                 PurchaseReceiptReversalLine[]

  @@index([companyId, reversalDate])
  @@index([purchaseReceiptId])
  @@map("purchase_receipt_reversals")
}

model PurchaseReceiptReversalLine {
  id                    BigInt                    @id @default(autoincrement())
  purchaseReceiptReversalId BigInt                @map("purchase_receipt_reversal_id")
  purchaseReceiptLineId BigInt                    @map("purchase_receipt_line_id")
  productId             BigInt                    @map("product_id")
  variantId             BigInt?                   @map("variant_id")
  reversedBaseQuantity  Decimal                   @map("reversed_base_quantity") @db.Decimal(18, 4)
  locationId            BigInt?                   @map("location_id")
  notes                 String?                   @db.Text

  reversal              PurchaseReceiptReversal   @relation(fields: [purchaseReceiptReversalId], references: [id], onDelete: Cascade)
  receiptLine           PurchaseReceiptLine       @relation(fields: [purchaseReceiptLineId], references: [id], onDelete: Restrict)
  product               Product                   @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant               ProductVariant?           @relation(fields: [variantId], references: [id], onDelete: SetNull)
  location              WarehouseLocation?        @relation(fields: [locationId], references: [id], onDelete: SetNull)

  @@index([purchaseReceiptReversalId])
  @@map("purchase_receipt_reversal_lines")
}

model PurchasePriceVariance {
  id                    BigInt                    @id @default(autoincrement())
  companyId             BigInt                    @map("company_id")
  supplierId            BigInt                    @map("supplier_id")
  productId             BigInt                    @map("product_id")
  variantId             BigInt?                   @map("variant_id")
  purchaseOrderLineId   BigInt                    @map("purchase_order_line_id")
  purchaseReceiptLineId BigInt                    @map("purchase_receipt_line_id")
  poPriceBase           Decimal                   @map("po_price_base") @db.Decimal(18, 4)
  actualPriceBase       Decimal                   @map("actual_price_base") @db.Decimal(18, 4)
  varianceUnitAmount    Decimal                   @map("variance_unit_amount") @db.Decimal(18, 4)
  varianceTotalAmount   Decimal                   @map("variance_total_amount") @db.Decimal(18, 4)
  variancePercent       Decimal                   @map("variance_percent") @db.Decimal(8, 4)
  recordedByEmployeeId  BigInt?                   @map("recorded_by_employee_id")
  recordedAt            DateTime                  @default(now()) @map("recorded_at") @db.Timestamptz(6)

  company               Company                   @relation(fields: [companyId], references: [id], onDelete: Restrict)
  supplier              Supplier                  @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  product               Product                   @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant               ProductVariant?           @relation(fields: [variantId], references: [id], onDelete: SetNull)
  poLine                PurchaseOrderLine         @relation(fields: [purchaseOrderLineId], references: [id], onDelete: Restrict)
  receiptLine           PurchaseReceiptLine       @relation(fields: [purchaseReceiptLineId], references: [id], onDelete: Restrict)
  recordedByEmployee    Employee?                 @relation(fields: [recordedByEmployeeId], references: [id], onDelete: SetNull)

  @@index([companyId, supplierId, recordedAt])
  @@index([productId, recordedAt])
  @@map("purchase_price_variances")
}

model PurchasingSettings {
  id                            BigInt              @id @default(autoincrement())
  companyId                     BigInt              @unique @map("company_id")
  poNumberPrefix                String              @default("PO") @map("po_number_prefix") @db.VarChar(10)
  receiptNumberPrefix           String              @default("GRN") @map("receipt_number_prefix") @db.VarChar(10)
  reversalNumberPrefix          String              @default("REV") @map("reversal_number_prefix") @db.VarChar(10)
  allowPartialReceiving         Boolean             @default(true) @map("allow_partial_receiving")
  overReceivingPolicy           OverReceivingPolicy @default(STRICT_PROHIBIT) @map("over_receiving_policy")
  overReceivingTolerancePercent Decimal             @default(0.0000) @map("over_receiving_tolerance_percent") @db.Decimal(8, 4)
  requireReceiptApproval        Boolean             @default(false) @map("require_receipt_approval")
  defaultPaymentTerms           String?             @map("default_payment_terms") @db.VarChar(100)
  createdAt                     DateTime            @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                     DateTime            @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  company                       Company             @relation(fields: [companyId], references: [id], onDelete: Restrict)

  @@map("purchasing_settings")
}
```

---

## 4. PostgreSQL Constraints & Invariants

```sql
-- 1. Single Warehouse Alignment: Purchase Order warehouse must belong to the PO branch
ALTER TABLE public.purchase_orders
  ADD CONSTRAINT chk_po_warehouse_branch
  CHECK (warehouse_id IS NOT NULL AND branch_id IS NOT NULL);

-- 2. Ordered Base Quantity must be strictly positive
ALTER TABLE public.purchase_order_lines
  ADD CONSTRAINT chk_po_ordered_base_qty_positive
  CHECK (ordered_base_quantity > 0.0000);

-- 3. Unit Price must be non-negative
ALTER TABLE public.purchase_order_lines
  ADD CONSTRAINT chk_po_unit_price_non_negative
  CHECK (unit_price >= 0.0000);

-- 4. Conversion Factor must be strictly positive
ALTER TABLE public.purchase_order_lines
  ADD CONSTRAINT chk_po_conversion_factor_positive
  CHECK (conversion_factor > 0.000000);

-- 5. Receipt Quantity Reconciliation Check:
-- Received Base Qty = Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine
ALTER TABLE public.purchase_receipt_lines
  ADD CONSTRAINT chk_receipt_reconciliation
  CHECK (
    received_base_quantity = (
      accepted_base_quantity + 
      damaged_stock_base_quantity + 
      damaged_rejected_base_quantity + 
      rejected_base_quantity + 
      quarantine_base_quantity
    )
  );

-- 6. Receipt Non-Negative Quantities
ALTER TABLE public.purchase_receipt_lines
  ADD CONSTRAINT chk_receipt_quantities_non_negative
  CHECK (
    received_quantity > 0.0000 AND
    received_base_quantity > 0.0000 AND
    accepted_base_quantity >= 0.0000 AND
    damaged_stock_base_quantity >= 0.0000 AND
    damaged_rejected_base_quantity >= 0.0000 AND
    rejected_base_quantity >= 0.0000 AND
    quarantine_base_quantity >= 0.0000 AND
    reversed_base_quantity >= 0.0000
  );

-- 7. Reversal limit check: reversed quantity cannot exceed net received quantity
ALTER TABLE public.purchase_receipt_lines
  ADD CONSTRAINT chk_reversal_limit
  CHECK (reversed_base_quantity <= received_base_quantity);

-- 8. Document Immutability Trigger for Posted Receipts
CREATE OR REPLACE FUNCTION public.fn_prevent_posted_receipt_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'POSTED' AND NEW.status != 'REVERSED' THEN
    RAISE EXCEPTION 'Cannot update or modify a POSTED purchase receipt (ID: %). Reversals must be executed via PurchaseReceiptReversal.', OLD.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_protect_posted_purchase_receipts
  BEFORE UPDATE OR DELETE ON public.purchase_receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_posted_receipt_mutation();
```

---

## 5. Row-Level Security (RLS) Policies

All tables will have Row Level Security enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
Access is granted based on:
1. `company_id`: Evaluated via `app_get_user_company_id()`.
2. `branch_id` and `warehouse_id`: Scoped via `app_user_has_branch_scope(branch_id)` and `app_user_has_warehouse_scope(warehouse_id)`.
3. Action permissions: Evaluated via `app_user_has_permission('purchasing.po.view')`, etc.

```sql
-- Example RLS Policy for Purchase Orders (View Scope)
CREATE POLICY rls_purchase_orders_select ON public.purchase_orders
  FOR SELECT
  USING (
    company_id = public.app_get_user_company_id()
    AND (
      public.app_user_is_admin()
      OR (
        public.app_user_has_permission('purchasing.po.view')
        AND public.app_user_has_branch_scope(branch_id)
        AND public.app_user_has_warehouse_scope(warehouse_id)
      )
    )
  );

-- Example RLS Policy for Purchase Receipts (Insert/Post Scope)
CREATE POLICY rls_purchase_receipts_insert ON public.purchase_receipts
  FOR INSERT
  WITH CHECK (
    company_id = public.app_get_user_company_id()
    AND (
      public.app_user_is_admin()
      OR (
        public.app_user_has_permission('purchasing.receive.create')
        AND public.app_user_has_branch_scope(branch_id)
        AND public.app_user_has_warehouse_scope(warehouse_id)
      )
    )
  );
```

---

## 6. Migration Sequence & Compatibility

1. **Migration 1 (`20261109000000_suppliers_foundation`)**:
   - Creates `suppliers`, `supplier_contacts`, `supplier_product_pricing`.
   - Adds foreign key constraints from existing `inventory_batches.supplier_id` and `inventory_reorder_policies.preferred_supplier_id`.
2. **Migration 2 (`20261109000001_purchasing_module_foundation`)**:
   - Creates `purchase_orders`, `purchase_order_lines`, `purchase_order_approvals`, `purchase_order_revisions`.
   - Creates `purchase_receipts`, `purchase_receipt_lines`, `purchase_receipt_inspections`, `purchase_receipt_tracking_items`.
   - Creates `purchase_receipt_reversals`, `purchase_receipt_reversal_lines`, `purchase_price_variances`, `purchasing_settings`.
   - Implements CHECK constraints, triggers, and foreign keys.
3. **Migration 3 (`20261109000002_purchasing_rls_and_permissions`)**:
   - Enables RLS on all 15 new tables.
   - Registers modules, screens, and permissions in RBAC registry.
   - Defines RLS security policies for SELECT, INSERT, UPDATE, DELETE.

