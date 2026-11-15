# Developer Quickstart: Sales Management Module

**Feature**: `016-sales-management`  
**Date**: 2026-11-14  

---

## 1. Overview

This quickstart guides developers through setting up, running database migrations, executing core workflows, and running automated test suites for the **Sales Management Module**.

---

## 2. Prerequisites

- Node.js 20+
- `pnpm` (Corepack enabled or global)
- Local Supabase running with PostgreSQL 15+
- Active environment variables in `.env`:
  ```env
  DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
  DIRECT_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
  ```

---

## 3. Database Migration & Schema Update

Apply the Prisma schema updates and run the migration:

```bash
# 1. Format and validate the schema
pnpm prisma format

# 2. Apply migrations locally
pnpm prisma migrate dev --name sales_management_foundation

# 3. Regenerate the Prisma Client
pnpm prisma generate
```

---

## 4. Running the Seed Script

Seed baseline sales types, default policies, customer credit profiles, and RBAC permissions:

```bash
pnpm tsx prisma/seeds/sales-management.seed.ts
```

This registers:
- Sales Types: `CASH`, `CREDIT_30`, `WHOLESALE`, `COD`, `B2B_CONTRACT`.
- Default Policies for Retail POS, Direct Sales, and B2B Portal.
- 34 granular permissions under `sales.<resource>.<action>`.

---

## 5. Core Workflow Walkthrough

### Scenario A: Standard Sales Order Confirmation & Reservation
```typescript
import { salesOrderService } from '@/modules/sales/services/sales-order.service';

// 1. Create Draft Order
const draftOrder = await salesOrderService.createSalesOrder({
  branchId: '1',
  customerId: '10',
  lines: [
    {
      inventoryItemId: '101',
      warehouseId: '1',
      orderedQuantity: '25.0000',
      unitOfMeasureId: '1',
    },
  ],
}, 'emp_123');

// 2. Confirm Order (Triggers Stock Reservation)
const confirmedOrder = await salesOrderService.confirmSalesOrder({
  salesOrderId: draftOrder.id.toString(),
  enforceCreditLimit: true,
}, 'emp_123');

console.log('Confirmed & Reserved:', confirmedOrder.status); // CONFIRMED
```

### Scenario B: Multi-Warehouse Split Fulfillment & Dispatch
```typescript
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';

// 1. Initiate Fulfillment Task from Warehouse 1
const fulfillment = await salesFulfillmentService.createFulfillment({
  salesOrderId: confirmedOrder.id.toString(),
  warehouseId: '1',
  lines: [
    {
      salesOrderLineId: confirmedOrder.lines[0].id.toString(),
      requestedQuantity: '15.0000',
    },
  ],
}, 'emp_picker');

// 2. Complete Picking & Packing Verification
await salesFulfillmentService.updatePicking({
  fulfillmentId: fulfillment.id.toString(),
  lines: [{ fulfillmentLineId: fulfillment.lines[0].id.toString(), pickedQuantity: '15.0000' }],
});

await salesFulfillmentService.verifyPacking({
  fulfillmentId: fulfillment.id.toString(),
  lines: [{ fulfillmentLineId: fulfillment.lines[0].id.toString(), packedQuantity: '15.0000' }],
});

// 3. Dispatch (Triggers official Inventory Goods Issue)
const dispatchResult = await salesFulfillmentService.dispatchFulfillment({
  fulfillmentId: fulfillment.id.toString(),
  idempotencyKey: `dispatch_${Date.now()}`,
}, 'emp_dispatcher');

console.log('Goods Issue Posted:', dispatchResult.inventoryTransactionId);
```

### Scenario C: Coordinated POS Checkout
```typescript
import { posCheckoutService } from '@/modules/pos/services/pos-checkout.service';

const receipt = await posCheckoutService.checkout({
  posSessionId: '5',
  posTerminalId: 'term_counter_1',
  items: [
    {
      inventoryItemId: '101',
      quantity: '2.0000',
      unitPrice: '150.0000',
      discountAmount: '0.0000',
      taxRate: '15.00',
    },
  ],
  payments: [
    {
      paymentMethod: 'CASH',
      amount: '345.0000',
    },
  ],
  idempotencyKey: `pos_checkout_${Date.now()}`,
}, 'cashier_456');

console.log('POS Invoice Issued:', receipt.invoiceNumber);
```

---

## 6. Running Automated Tests

Run the full Vitest suite testing the 12 business scenarios, concurrency, and RLS:

```bash
# Run unit & domain tests
pnpm vitest run src/test/sales/

# Run concurrency & race condition test suite
pnpm vitest run src/test/sales/sales-concurrency.test.ts

# Run RLS security tests
pnpm vitest run src/test/sales/sales-rls.test.ts
```
