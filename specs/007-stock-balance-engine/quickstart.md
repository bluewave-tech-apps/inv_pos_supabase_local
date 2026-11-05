# Quickstart Guide: Stock Balance & Centralized Inventory Stock Engine

**Feature Branch**: `007-stock-balance-engine`  
**Module**: Stock Balance & Centralized Inventory Stock Engine  
**Prerequisites**: Feature 001-006 Foundation migrations applied, pnpm installed.

---

## 1. Overview & Key Capabilities

The Stock Balance Management Module is the operational heart of the Inventory & POS application. It guarantees:
- **Zero Store Physical Balances**: Physical stock exists strictly in warehouses; store availability is calculated dynamically from active, approved `store_warehouses` assignments.
- **Single Centralized Posting Engine**: All stock-affecting events (opening balance, receipts, sales, adjustments, transfers, reversals) execute atomically through `StockPostingEngine` with pessimistic row-level locking (`SELECT ... FOR UPDATE`).
- **Mathematical Immutability**: Every posted line generates an unalterable `inventory_ledger_entries` record. Updating or deleting ledger rows is blocked by database triggers.
- **Zero Negative Stock**: Absolute prohibition of negative on-hand or negative reserved stock.

---

## 2. Environment Setup & Database Migrations

### Apply Migrations
Ensure the local Supabase Postgres instance is running and execute Prisma migration:
```bash
# Generate Prisma Client with new stock models
pnpm prisma:generate

# Apply database migration (including check constraints and immutability triggers)
pnpm prisma:migrate
```

### Verify Test Environment
Run the test suite to verify that schema invariants and posting engine rules pass:
```bash
pnpm test src/test/inventory/stock-balance-engine.spec.ts
```

---

## 3. Core Operational Walkthroughs

### Walkthrough 1: Posting an Opening Stock Balance

Opening stock is the verifiable baseline count for newly activated facilities.

```typescript
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

const engine = new StockPostingEngine();

const result = await engine.postTransaction({
  companyId: '1',
  warehouseId: '1',
  transactionType: 'OPENING_BALANCE',
  transactionNumber: 'OB-202611-0001',
  idempotencyKey: 'idemp-opening-w1-item100-20261105',
  lines: [
    {
      inventoryItemId: '100',
      warehouseId: '1',
      locationId: '10', // Optional specific bin
      batchId: null,
      stockStatus: 'AVAILABLE',
      quantity: '100.0000',
      direction: 'IN',
      unitCost: '45.0000',
      notes: 'Initial warehouse baseline count',
    },
  ],
}, 'emp-system-admin');

console.log('Opening Balance Posted:', result.transactionId, result.postedAt);
```

**Result**:
- `stock_balances` record created/updated: `quantity_on_hand = 100.0000`, `quantity_reserved = 0.0000`.
- `inventory_ledger_entries` recorded: `quantity_before = 0.0000`, `quantity_in = 100.0000`, `quantity_after = 100.0000`.

---

### Walkthrough 2: Querying Real-Time Store Sellable Availability

Retail stores query dynamic available stock across their authorized warehouse assignments without maintaining artificial store balance tables.

```typescript
import { StoreAvailabilityService } from '@/modules/inventory/services/store-availability.service';

const availabilityService = new StoreAvailabilityService();

const storeStock = await availabilityService.getStoreAvailability({
  storeId: 'store-cairo-mall',
  inventoryItemIds: ['100'],
  includeWarehouseBreakdown: true,
});

console.log('Store Sellable Quantity:', storeStock.items[0].totalStoreAvailable);
console.log('Warehouse Breakdown:', storeStock.items[0].warehouseBreakdown);
```

**Output**:
```json
{
  "storeId": "store-cairo-mall",
  "items": [
    {
      "inventoryItemId": "100",
      "inventoryCode": "INV-BEV-001",
      "totalStoreAvailable": "150.0000",
      "totalStoreOnHand": "170.0000",
      "totalStoreReserved": "20.0000",
      "warehouseBreakdown": [
        {
          "warehouseName": "Main Regional Hub",
          "priority": 1,
          "quantityOnHand": "100.0000",
          "quantityReserved": "20.0000",
          "quantityAvailable": "80.0000"
        },
        {
          "warehouseName": "Cairo Retail Depot",
          "priority": 2,
          "quantityOnHand": "70.0000",
          "quantityReserved": "0.0000",
          "quantityAvailable": "70.0000"
        }
      ]
    }
  ]
}
```

---

### Walkthrough 3: Concurrent POS Checkout (Overselling Prevention)

When two cashiers attempt to sell the last remaining stock simultaneously:

```typescript
// Scenario: Item 100 has only 1 available unit remaining.
// Cashier A and Cashier B submit checkout requests at the exact same millisecond.

const [resultA, resultB] = await Promise.allSettled([
  engine.postTransaction({
    companyId: '1',
    warehouseId: '1',
    transactionType: 'SALES_ISSUE',
    idempotencyKey: 'pos-lane-1-tx-999',
    lines: [{ inventoryItemId: '100', warehouseId: '1', quantity: '1.0000', direction: 'OUT' }],
  }),
  engine.postTransaction({
    companyId: '1',
    warehouseId: '1',
    transactionType: 'SALES_ISSUE',
    idempotencyKey: 'pos-lane-2-tx-888',
    lines: [{ inventoryItemId: '100', warehouseId: '1', quantity: '1.0000', direction: 'OUT' }],
  }),
]);

// resultA will succeed (status: 'fulfilled')
// resultB will fail with InsufficientStockException (status: 'rejected')
// quantity_on_hand safely drops to 0.0000. It NEVER becomes negative.
```

---

### Walkthrough 4: Stock Reservation & Incremental Fulfillment

Guarantees customer order fulfillment without premature physical deduction.

```typescript
import { StockReservationsService } from '@/modules/inventory/services/stock-reservations.service';

const reservationService = new StockReservationsService();

// Step 1: Create Order Reservation for 30 units
const reservation = await reservationService.createReservation({
  companyId: '1',
  referenceType: 'SALES_ORDER',
  referenceId: 'SO-2026-9001',
  expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(), // 1 hour TTL
  lines: [
    { inventoryItemId: '100', warehouseId: '1', quantityRequested: '30.0000' }
  ],
});
// On Hand: 100 | Reserved: 30 | Available: 70

// Step 2: Fulfill partial shipment of 10 units
await reservationService.fulfillReservation({
  reservationId: reservation.id,
  idempotencyKey: 'fulfill-so-9001-batch-1',
  lines: [
    { reservationLineId: reservation.lines[0].id, quantityToFulfill: '10.0000' }
  ],
});
// On Hand: 90 | Reserved: 20 | Available: 70
```

---

### Walkthrough 5: Inter-Warehouse Transfer with In-Transit Accounting

```typescript
// Step 1: Dispatch from Origin (Warehouse 1)
const dispatchTx = await engine.postTransaction({
  companyId: '1',
  warehouseId: '1',
  destinationWarehouseId: '2',
  transactionType: 'TRANSFER_DISPATCH',
  idempotencyKey: 'transfer-w1-to-w2-dispatch-001',
  lines: [
    { inventoryItemId: '100', warehouseId: '1', quantity: '25.0000', direction: 'OUT', stockStatus: 'AVAILABLE' },
    { inventoryItemId: '100', warehouseId: '2', quantity: '25.0000', direction: 'IN', stockStatus: 'IN_TRANSIT' },
  ],
});
// Origin W1 Available drops by 25. Destination W2 In-Transit increases by 25.

// Step 2: Confirm Receipt at Destination (Warehouse 2)
const receiptTx = await engine.postTransaction({
  companyId: '1',
  warehouseId: '2',
  transactionType: 'TRANSFER_RECEIPT',
  idempotencyKey: 'transfer-w1-to-w2-receipt-001',
  lines: [
    { inventoryItemId: '100', warehouseId: '2', quantity: '25.0000', direction: 'OUT', stockStatus: 'IN_TRANSIT' },
    { inventoryItemId: '100', warehouseId: '2', quantity: '25.0000', direction: 'IN', stockStatus: 'AVAILABLE' },
  ],
});
// In-Transit resolves to 0; Destination W2 Available increases by 25.
```

---

### Walkthrough 6: Transaction Reversal

```typescript
// Reversing a mistaken transaction creates compensatory inverse ledger entries
const reversalResult = await engine.reverseTransaction({
  transactionId: 'tx-mistaken-receipt-id',
  reversalReason: 'Mistaken duplicate purchase order entry by receiving clerk',
  idempotencyKey: 'rev-tx-mistaken-receipt-id',
});

console.log('Reversal Posted:', reversalResult.transactionId);
```

---

### Walkthrough 7: Automated Stock Reconciliation & Discrepancy Auditing

```typescript
import { StockReconciliationsService } from '@/modules/inventory/services/stock-reconciliations.service';

const reconcileService = new StockReconciliationsService();

// Run audit sweep across Warehouse 1
const audit = await reconcileService.startReconciliation({
  companyId: '1',
  warehouseId: '1',
  notes: 'Quarterly cycle count sweep',
});

console.log('Audit Status:', audit.status); // 'BALANCED' or 'DISCREPANCY_DETECTED'
console.log('Discrepant Items:', audit.discrepantItemsCount);
```

---

## 4. Key Architectural Rules for Developers

1. **Never write `prisma.stockBalance.update()` or `insert()` directly in business routes**: Always invoke `StockPostingEngine.postTransaction()`.
2. **Never query physical stock on `Store` records**: Use `StoreAvailabilityService.getStoreAvailability()`.
3. **Always pass an `idempotencyKey`**: Guarantees network safety and replay protection.
4. **Never attempt to `UPDATE` or `DELETE` on `inventory_ledger_entries`**: Use `reverseTransaction()`.
5. **Always use string / Decimal for quantities**: Never use JavaScript floating-point numbers (`0.1 + 0.2 = 0.30000000000000004`).

