# Phase 1: Quickstart & Developer Integration Guide

**Feature**: Store Management & Warehouse Assignment  
**Branch**: `005-store-warehouse-assignment`  
**Date**: 2026-11-03  

---

## 1. Overview
The Store Management module establishes physical and logical sales locations (Retail, Online, Wholesale) attached to operating branches. Stores do not hold physical stock; instead, they are mapped to one or more warehouses through an operational capability matrix (`can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`) and deterministic default sources.

---

## 2. Database Migration & Schema Update

### Step 1: Update Prisma Schema
In `prisma/schema.prisma`:
- Add `is_central Boolean @default(false)` to `Warehouse`.
- Update `Store` to include `branchId`, `storeCode`, `storeType`, `currencyId`, `addressId`, operational toggles, and audit relations.
- Add `StoreWarehouse` junction model.
- Add `WarehouseServiceBranch` junction model.

### Step 2: Apply Migration
```bash
# Generate Prisma Client
pnpm prisma:generate

# Create migration
pnpm prisma:migrate
```

### Step 3: Register Permissions & Screens
Run the seeder scripts to populate the 21 new permissions and screens:
```bash
pnpm tsx scripts/seed-permissions.ts
pnpm tsx scripts/seed-modules-screens.ts
```

---

## 3. Standard Operational Workflows

### 3.1 Creating a Retail Store
```typescript
import { createStoreServerFn } from '@/modules/organization/api/stores.server'

const newStore = await createStoreServerFn({
  data: {
    branchId: '1', // Cairo East Regional Hub
    storeCode: 'STR-CAI-01',
    name: '5th Settlement Flagship Store',
    storeType: 'RETAIL',
    currencyId: 1, // EGP
    allowPosSales: true,
    allowReturns: true,
    allowOnlineOrders: false,
    allowNegativeStock: false,
    isDefault: true,
    isActive: true,
  }
})
```

### 3.2 Assigning Warehouses & Capabilities
```typescript
import { assignWarehouseServerFn } from '@/modules/organization/api/store-warehouses.server'

// Assign Local Cairo Warehouse
await assignWarehouseServerFn({
  data: {
    storeId: newStore.id,
    warehouseId: '2', // Local branch warehouse
    canSell: true,
    canFulfill: true,
    canReplenish: true,
    canReceiveReturns: true,
    priority: 1,
    isDefaultSalesSource: true,
    isDefaultFulfillmentSource: true,
    isDefaultReplenishmentSource: true,
  }
})

// Assign Central Logistics Hub
await assignWarehouseServerFn({
  data: {
    storeId: newStore.id,
    warehouseId: '1', // Central Logistics Hub (is_central = true)
    canSell: true,
    canFulfill: true,
    canReplenish: true,
    canReceiveReturns: false,
    priority: 2,
    isDefaultSalesSource: false,
  }
})
```

### 3.3 Authorizing Central Warehouse Service for a Branch
```typescript
import { requestWarehouseServiceServerFn, reviewWarehouseServiceServerFn } from '@/modules/warehouse/api/service-branches.server'

// 1. Branch manager requests service access
const req = await requestWarehouseServiceServerFn({
  data: { warehouseId: '1', branchId: '2' } // Central WH -> Alexandria Branch
})

// 2. Central logistics director approves request
await reviewWarehouseServiceServerFn({
  data: { serviceId: req.id, action: 'APPROVE' }
})
```

### 3.4 Promoting Default Sources Atomically
```typescript
import { setDefaultSourcesServerFn } from '@/modules/organization/api/store-warehouses.server'

await setDefaultSourcesServerFn({
  data: {
    storeId: newStore.id,
    defaultSalesWarehouseId: '2',
    defaultFulfillmentWarehouseId: '1',
    defaultReplenishmentWarehouseId: '1',
  }
})
```

---

## 4. Querying Sellable Warehouses for POS Checkout
```typescript
import { getSellableWarehousesForStore } from '@/modules/organization/services/stores.service'

// Fetches active, approved warehouses permitted for selling with priority ordering
const sources = await getSellableWarehousesForStore(storeId)
// Output: [{ warehouseId: '2', warehouseName: 'Cairo Store Depot', priority: 1, isDefault: true }, ...]
```

---

## 5. Automated Testing & Verification
```bash
# Run Vitest test suite
pnpm test src/tests/stores
```

