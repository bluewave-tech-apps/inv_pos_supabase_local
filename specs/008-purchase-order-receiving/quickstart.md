# Quickstart Guide: Purchase Order & Purchase Receive Management Module

**Feature Branch**: `008-purchase-order-receiving`  
**Module**: Purchasing & Goods Receiving Management  
**Prerequisites**: Feature 001-007 foundation migrations applied, pnpm installed, local Supabase PostgreSQL running.

---

## 1. Overview & Key Capabilities

The Purchase Order and Purchase Receive Management Module delivers an end-to-end procurement and inventory inbound system:
- **Single-Warehouse Integrity**: POs and Goods Receipts belong strictly to one warehouse facility within an authorized branch.
- **Universal Base UOM Tracking**: Quantities, remaining balances, and fulfillment calculations operate strictly in the product's Base Unit of Measure (Base UOM).
- **Goods Classification**: Supports `Accepted`, `Damaged Stock` (routed to non-sellable status), `Damaged Rejected` (returned to vendor), `Rejected`, and `Quarantine`.
- **Atomic Stock Engine Posting**: Invokes `StockPostingEngine` inside ACID transactions with row-level locking to guarantee zero negative stock and append-only ledger entries.
- **Supplier Price Variance Intelligence**: Captures actual vendor prices at the dock, computing variance without altering approved commercial contracts or baseline inventory valuation.
- **Controlled Reversal Protocol**: Compensates posted receipts with compensating ledger entries while strictly verifying warehouse stock availability.

---

## 2. Environment Setup & Database Migrations

### Apply Migrations
```bash
# 1. Generate Prisma Client with new purchasing models
pnpm prisma:generate

# 2. Apply database migrations (including check constraints and immutability triggers)
pnpm prisma:migrate

# 3. Seed purchasing permissions, screens, and default role mappings
pnpm tsx scripts/seed-permissions.ts
pnpm tsx scripts/seed-modules-screens.ts
```

### Run Automated Tests
```bash
# Execute Vitest test suite for purchasing and receiving workflows
pnpm test src/test/purchasing/
```

---

## 3. Core Operational Walkthroughs

### Walkthrough 1: Creating and Submitting a Purchase Order

Draft a Purchase Order for 10 Cartons of Water Bottles (1 Carton = 24 Pieces) at 120.00 EGP per Carton.

```typescript
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';

const poService = new PurchaseOrderService();

const newPO = await poService.createPurchaseOrder({
  companyId: '1',
  branchId: '10', // Cairo Main Branch
  warehouseId: '101', // Central Finished Goods Warehouse
  supplierId: '500', // Al-Ahram Beverage Co.
  orderDate: '2026-11-09',
  expectedDeliveryDate: '2026-11-15',
  currencyId: '1', // EGP
  exchangeRate: '1.000000',
  paymentTerms: 'Net 30 Days',
  notes: 'Quarterly warehouse replenishment',
  lines: [
    {
      lineNumber: 1,
      productId: '2001',
      variantId: null,
      inventoryItemId: '4001',
      purchaseUomId: '12', // Carton
      conversionFactor: '24.000000', // 1 Carton = 24 Pieces
      orderedQuantity: '10.0000', // 10 Cartons = 240 Pieces
      unitPrice: '120.0000',
      discountType: 'PERCENTAGE',
      discountValue: '5.0000', // 5% discount
      taxRatePercent: '14.0000', // 14% Egyptian VAT
      isInspectionRequired: true,
      notes: 'Check bottle seal integrity upon arrival',
    },
  ],
}, 'emp-purchasing-officer');

console.log('PO Created:', newPO.poNumber, 'Status:', newPO.status); // PO-202611-00001, DRAFT

// Submit for Manager Approval
const submittedPO = await poService.submitPurchaseOrder({
  purchaseOrderId: newPO.id,
  comments: 'Submitted within budget limits for Q4',
}, 'emp-purchasing-officer');

console.log('PO Submitted:', submittedPO.status); // PENDING_APPROVAL
```

---

### Walkthrough 2: Approving the Purchase Order

Designated procurement manager reviews and approves the order.

```typescript
const approvedPO = await poService.approvePurchaseOrder({
  purchaseOrderId: newPO.id,
  comments: 'Approved per vendor contract terms',
}, 'emp-procurement-manager');

console.log('PO Approved:', approvedPO.status); // APPROVED
```

---

### Walkthrough 3: Receiving Goods with Alternate UOM & Defect Classification

The delivery arrives. The vendor delivered loose pieces instead of cartons. Out of 240 ordered pieces:
- 120 pieces delivered today.
- 110 pieces are Accepted.
- 6 pieces are classified as Damaged Stock (kept in damaged location).
- 4 pieces are Damaged Rejected (returned immediately to delivery driver).
- Actual supplier delivery price is 5.25 EGP/piece (PO price was 5.00 EGP/piece, computed as 120 / 24).

```typescript
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';

const receiveService = new PurchaseReceiveService();

const draftReceipt = await receiveService.createPurchaseReceipt({
  companyId: '1',
  purchaseOrderId: approvedPO.id,
  branchId: '10',
  warehouseId: '101',
  supplierId: '500',
  deliveryNoteNumber: 'DN-99482',
  receivedDate: '2026-11-10',
  notes: 'Partial delivery - first batch',
  lines: [
    {
      purchaseOrderLineId: approvedPO.lines[0].id,
      lineNumber: 1,
      productId: '2001',
      variantId: null,
      inventoryItemId: '4001',
      receivingUomId: '1', // Piece (Alternative unit to Carton)
      conversionFactorSnapshot: '1.000000',
      receivedQuantity: '120.0000', // 120 Pieces
      acceptedBaseQuantity: '110.0000',
      damagedStockBaseQuantity: '6.0000',
      damagedRejectedBaseQuantity: '4.0000',
      rejectedBaseQuantity: '0.0000',
      quarantineBaseQuantity: '0.0000',
      actualSupplierPriceBase: '5.2500', // Discrepancy recorded
      destinationLocationId: '1001', // Main Sellable Rack
      damagedLocationId: '1009', // Damaged Holding Bin
      notes: '4 broken bottles returned to driver',
    },
  ],
}, 'emp-warehouse-receiver');

console.log('Receipt Draft Created:', draftReceipt.receiptNumber);
```

---

### Walkthrough 4: Atomic Inventory Posting

Post the receipt to update inventory through `StockPostingEngine`.

```typescript
const postResult = await receiveService.postPurchaseReceipt({
  purchaseReceiptId: draftReceipt.id,
  idempotencyKey: 'idemp-rcv-dn99482-wh101-20261110',
}, 'emp-warehouse-manager');

console.log('Receipt Posted Successfully!');
console.log('Inventory Transaction ID:', postResult.inventoryTransactionId);
console.log('Parent PO Status:', postResult.parentPurchaseOrderStatus); // PARTIALLY_RECEIVED
console.log('Ledger Entries Created:', postResult.ledgerEntriesCount); // 2 (110 Available, 6 Damaged)
```

**Verified System State Post-Execution**:
1. **Physical On-Hand**:
   - Location 1001: +110.0000 Pieces in `AVAILABLE` status.
   - Location 1009: +6.0000 Pieces in `DAMAGED` status (non-sellable).
   - Rejected: 4.0000 pieces recorded on receipt but 0 added to inventory.
2. **Parent PO**:
   - Ordered: 240.0000 Pieces (10 Cartons).
   - Received Base Quantity: 120.0000 Pieces.
   - Remaining Base Quantity: 120.0000 Pieces.
   - Status: `PARTIALLY_RECEIVED`.
3. **Price Variance**:
   - Recorded variance of +0.25 EGP/unit (+5.00%) on 120 units = +30.00 EGP total variance.
   - Baseline PO price (5.00 EGP) used for initial inventory valuation.

---

### Walkthrough 5: Reversing an Erroneously Posted Receipt

Suppose 10 pieces were miscounted in the Accepted category. The manager executes a partial reversal of 10 pieces.

```typescript
const reversalResult = await receiveService.reversePurchaseReceipt({
  companyId: '1',
  purchaseReceiptId: draftReceipt.id,
  reversalReason: 'Dock count adjustment: 10 units miscounted',
  idempotencyKey: 'idemp-rev-rcv-001-20261110',
  lines: [
    {
      purchaseReceiptLineId: draftReceipt.lines[0].id,
      reversedBaseQuantity: '10.0000',
      locationId: '1001',
    },
  ],
}, 'emp-warehouse-manager');

console.log('Reversal Posted:', reversalResult.reversalNumber);
console.log('Compensating Inventory Tx:', reversalResult.inventoryTransactionId);
```

**Verified System State Post-Reversal**:
- Location 1001 On-Hand: Decremented from 110 to 100.
- Ledger Entry: Compensating entry with `direction = 'OUT'` and `quantity_out = 10.0000`.
- Parent PO Remaining Quantity: Incremented from 120 to 130 Pieces.

---

## 4. Key Error Codes & Recovery Playbook

| Error Code | Root Cause | Operator Recovery Action |
| :--- | :--- | :--- |
| `ERR_PO_NOT_APPROVED` | Attempting to receive goods against a PO in `DRAFT` or `PENDING_APPROVAL`. | Direct procurement approver to formally approve the PO before receiving. |
| `ERR_RECONCILIATION_MISMATCH` | Receipt line sum of classified quantities does not equal received quantity. | Correct line quantities so that $\text{Accepted} + \text{Damaged} + \text{Rejected} + \text{Quarantine} = \text{Received}$. |
| `ERR_INSUFFICIENT_STOCK_FOR_REVERSAL` | Attempting to reverse a receipt line where stock has already been sold or transferred. | Stock no longer exists in bin. Do not reverse; initiate an Inventory Adjustment or Customer Return workflow. |
| `ERR_OVER_RECEIVING_BLOCKED` | Received quantity exceeds remaining unfulfilled PO quantity and policy is strict. | Initiate an authorized PO Revision to increase ordered quantity before posting receipt. |
| `ERR_UNAPPROVED_UOM_CONVERSION` | Alternative receiving unit lacks an active conversion factor in Product Catalog. | Add and approve the unit conversion in the Product Catalog prior to receiving. |
| `ERR_RECEIPT_ALREADY_POSTED` | Attempting to edit or post an already `POSTED` receipt. | Posted receipts are immutable. Use `PurchaseReceiptReversal` to correct mistakes. |

