# Developer & Operational Quickstart Guide: Fulfillment & Shipment Management Module

**Feature Branch**: `020-fulfillment-shipment-management`  
**Date**: 2026-11-19  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Overview

This guide provides operational walkthroughs, API testing recipes, and integration verification procedures for the **Fulfillment & Shipment Management Module**.

The module coordinates:
- Multi-warehouse order allocation and concurrency-safe stock reservation.
- Warehouse picking tasks with batch/serial verification, shortages, and damaged stock condition reclassification.
- Configurable quality inspections and multi-package packing with barcode, tare/gross weight, and dimensions.
- Shipment creation with immutable delivery address snapshots, Goods Issue orchestration strictly via the Inventory domain, and secure customer pickup.
- In-workflow POS delivery/pickup selection without double inventory deductions.
- Configurable Proof of Delivery (POD) stored in private access-controlled storage, and optional manager Delivery Review.
- Fleetbase last-mile dispatch, driver assignment, and signature-verified webhook tracking.

---

## 2. Environment & Prerequisites

1. **Node & Package Manager**: Node.js 22+, `pnpm` (Rule 1).
2. **Database**: PostgreSQL 15+ running locally with Supabase.
3. **Database Migration & Client Generation**:
   ```powershell
   pnpm prisma generate
   ```
4. **Environment Variables**:
   Verify the following are present in `.env`:
   ```bash
   # Private storage bucket for Proof of Delivery
   SUPABASE_POD_STORAGE_BUCKET="pod-documents"
   
   # Optional Fleetbase Configuration
   FLEETBASE_API_KEY="fltb_live_..."
   FLEETBASE_WEBHOOK_SECRET="whsec_..."
   ```

---

## 3. End-to-End Operational Lifecycle Walkthrough

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer / Cashier
    actor Picker as Warehouse Picker
    actor Packer as Warehouse Packer
    actor Dispatcher as Dispatch Officer
    actor Driver as Driver / Fleetbase
    participant POS as POS / Sales Engine
    participant Ful as Fulfillment Engine
    participant Res as StockReservationsService
    participant Post as StockPostingEngine
    participant Flt as Fleetbase SDK

    Customer->>POS: 1. POS Checkout with Delivery / Pickup
    POS->>POS: 2. Commit SalesOrder & SalesInvoice
    POS->>Ful: 3. Create Fulfillment (PENDING_ALLOCATION)
    Ful->>Res: 4. Concurrency-Safe Stock Reservation (SELECT ... FOR UPDATE)
    Res-->>Ful: 5. Reservation Confirmed -> Status: ALLOCATED
    Ful->>Picker: 6. Assign Picking Task
    Picker->>Ful: 7. Scan Items & Serials -> Confirm Pick (No stock deduction)
    Ful->>Packer: 8. Create Packages (Weigh & Measure) -> Status: PACKED
    Packer->>Ful: 9. Seal Packages & Create Shipment (Immutable Address Snapshot)
    Dispatcher->>Post: 10. Post Goods Issue via Inventory Domain (SALES_ISSUE)
    Post->>Post: 11. Deduct On-Hand & Consume Reservation -> Status: READY_FOR_DISPATCH
    alt Fleetbase Dispatch
        Ful->>Flt: 12. Create External Delivery Order
        Flt-->>Driver: 13. Dispatch Driver
        Driver->>Ful: 14. Webhook: In Transit -> Status: IN_TRANSIT
    end
    Driver->>Ful: 15. Submit POD (Photo/Signature/OTP) -> Status: DELIVERED
    opt Delivery Review Enabled
        Ful->>Dispatcher: 16. Awaiting Review -> Manager Approves
    end
    Ful->>Ful: 17. Close Fulfillment & Complete Order
```

---

## 4. Key Testing Recipes (Vitest)

### 4.1 Running the Test Suite
Execute the dedicated test suites:
```powershell
# Run all fulfillment & shipment tests
pnpm test src/test/fulfillment

# Run POS delivery checkout integration tests
pnpm test src/test/pos/pos-delivery-checkout.test.ts

# Run concurrency reservation tests
pnpm test src/test/fulfillment/reservation-concurrency.test.ts
```

### 4.2 Concurrency Reservation Verification
Simulates two simultaneous orders attempting to reserve the last unit:
```typescript
it('ensures only one order can reserve the last available unit under concurrency', async () => {
  const [res1, res2] = await Promise.allSettled([
    fulfillmentService.allocateFulfillment({ companyId, fulfillmentId: order1FulfillmentId }),
    fulfillmentService.allocateFulfillment({ companyId, fulfillmentId: order2FulfillmentId }),
  ]);
  
  const fulfilledCount = [res1, res2].filter(r => r.status === 'fulfilled').length;
  expect(fulfilledCount).toBe(1);
});
```

### 4.3 Zero Double Inventory Deduction Verification
Verifies that POS delivery checkout creates a reservation without deducting on-hand stock, and that on-hand stock is deducted exactly once when Goods Issue is posted:
```typescript
it('guarantees zero double inventory deductions between POS and warehouse dispatch', async () => {
  const initialStock = await stockBalanceService.getOnHandBalance(warehouseId, itemId);
  
  // 1. POS Checkout with Store Delivery
  const checkout = await posCheckoutService.checkout(deliveryCartInput);
  const midStock = await stockBalanceService.getOnHandBalance(warehouseId, itemId);
  expect(midStock).toEqual(initialStock); // Zero immediate on-hand deduction
  
  // 2. Warehouse Preparation & Goods Issue Dispatch
  await fulfillmentService.dispatchShipment(checkout.shipmentId);
  const finalStock = await stockBalanceService.getOnHandBalance(warehouseId, itemId);
  expect(finalStock).toEqual(initialStock.minus(cartQuantity)); // Deducted exactly once
});
```
