# Phase 1: Operational & Developer Quickstart

**Feature**: Inventory Items & Multi-Warehouse Tracking Module  
**Branch**: `006-inventory-items-tracking`  
**Date**: 2026-11-05  
**Status**: Ready for Implementation  

---

## 1. Prerequisites & Environment Setup

Ensure the local environment has the required runtime and services active:
- **Node.js**: v20+ (project using v26.1)
- **Package Manager**: `pnpm`
- **Database**: Local Supabase PostgreSQL running on port 5433 (or standard configured direct port)
- **Environment Variables**: `.env` containing `DATABASE_URL`, `DIRECT_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

---

## 2. Database Migration & Schema Generation

Apply the schema changes and generate the Prisma 7 client:

```bash
# 1. Generate Prisma client
pnpm prisma:generate

# 2. Apply or create database migration
pnpm prisma migrate dev --name init_inventory_items_tracking
```

### Direct Migration Verification
To verify that tables, check constraints, and partial unique indexes exist in PostgreSQL:
```bash
# Verify tables exist
npx prisma db execute --stdin <<SQL
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name LIKE 'inventory_%';
SQL
```

Expected tables:
- `inventory_items`
- `inventory_item_tracking_policies`
- `inventory_item_warehouse_settings`
- `inventory_reorder_policies`
- `inventory_reorder_policy_history`
- `inventory_item_storage_constraints`
- `inventory_batches`
- `inventory_serial_numbers`
- `inventory_item_documents`
- `inventory_item_audit_logs`

---

## 3. Running Automated Tests

Run the test suite using Vitest:

```bash
# Run all unit and integration tests
pnpm test

# Run tests specifically targeting inventory items tracking
pnpm vitest run src/test/inventory
```

Test coverage targets:
- `inventory-items.spec.ts`: Master item creation, non-stock variant rejection, duplicate rejection.
- `inventory-warehouse-settings.spec.ts`: Multi-warehouse assignments, atomic default warehouse promotion.
- `inventory-reorder-policies.spec.ts`: Fallback resolution hierarchy, mathematical range checks, history logging.
- `inventory-storage-constraints.spec.ts`: 3-tier constraint resolution, temperature/humidity envelope checks.
- `inventory-tracking.spec.ts`: Batch registration, FEFO date constraints, enterprise-wide serial number uniqueness.

---

## 4. Operational API & Server Functions Walkthrough

### Step 1: Create Master Inventory Item for a Stockable Product Variant
```typescript
import { createInventoryItemServerFn } from '@/modules/inventory/api/inventory-items.server'

const item = await createInventoryItemServerFn({
  data: {
    productVariantId: '101', // Stockable product variant
    inventoryCode: 'INV-ESP-001',
    stockUomId: '1', // Kilogram
    description: 'Espresso Arabica Premium Roast - 1KG Pack',
    trackingPolicy: {
      isBatchTracked: true,
      isExpiryTracked: true,
      isSerialTracked: false,
      issueStrategy: 'FEFO',
      minShelfLifeDays: 90,
      requireSupplierBatch: true,
    },
  },
})
console.log('Created Inventory Item ID:', item.id)
```

### Step 2: Assign Warehouses & Set Default Facility
```typescript
import { 
  assignWarehouseItemServerFn, 
  setDefaultWarehouseServerFn 
} from '@/modules/inventory/api/inventory-warehouse.server'

// 1. Assign Central Distribution Center
await assignWarehouseItemServerFn({
  data: {
    inventoryItemId: item.id,
    warehouseId: '1', // Central Hub
    isDefault: true,
    isReceivingAllowed: true,
    isIssuingAllowed: true,
    isTransferAllowed: true,
    isPurchasingAllowed: true,
  },
})

// 2. Assign Cairo North Retail Backroom
await assignWarehouseItemServerFn({
  data: {
    inventoryItemId: item.id,
    warehouseId: '2', // Cairo North Store Backroom
    isDefault: false,
    isReceivingAllowed: true,
    isIssuingAllowed: true,
    isTransferAllowed: true,
    isPurchasingAllowed: false, // Cannot buy directly into retail store
  },
})

// 3. Atomically switch default warehouse if needed
await setDefaultWarehouseServerFn({
  data: {
    inventoryItemId: item.id,
    warehouseId: '2',
  },
})
```

### Step 3: Configure Reorder Policies & Resolve Replenishment Thresholds
```typescript
import { 
  saveReorderPolicyServerFn, 
  resolveReorderPolicyServerFn 
} from '@/modules/inventory/api/inventory-reorder.server'

// 1. Set Company-Wide Default Policy
await saveReorderPolicyServerFn({
  data: {
    inventoryItemId: item.id,
    warehouseId: null, // Company Default
    planningMethod: 'MIN_MAX',
    minStock: 50,
    safetyStock: 30,
    reorderPoint: 100,
    maxStock: 500,
    reorderQuantity: 200,
    leadTimeDays: 7,
    changeReason: 'Initial corporate coffee bean replenishment policy',
  },
})

// 2. Set Warehouse Override for Central Hub (higher capacity)
await saveReorderPolicyServerFn({
  data: {
    inventoryItemId: item.id,
    warehouseId: '1', // Central Hub Override
    planningMethod: 'MIN_MAX',
    minStock: 200,
    safetyStock: 100,
    reorderPoint: 500,
    maxStock: 2000,
    reorderQuantity: 1000,
    leadTimeDays: 14,
    changeReason: 'Central Hub bulk pallet replenishment buffer',
  },
})

// 3. Resolve for Central Hub -> Returns WAREHOUSE_OVERRIDE (reorderPoint = 500)
const centralPolicy = await resolveReorderPolicyServerFn({
  data: { inventoryItemId: item.id, warehouseId: '1' },
})

// 4. Resolve for Cairo North -> Returns COMPANY_DEFAULT (reorderPoint = 100)
const retailPolicy = await resolveReorderPolicyServerFn({
  data: { inventoryItemId: item.id, warehouseId: '2' },
})
```

### Step 4: Register Batch Lots & Enforce Expiration Guards
```typescript
import { createBatchServerFn, updateBatchStatusServerFn } from '@/modules/inventory/api/inventory-tracking.server'

// Register compliant batch
const batch = await createBatchServerFn({
  data: {
    inventoryItemId: item.id,
    batchNumber: 'LOT-202611-A',
    manufactureDate: '2026-11-01',
    expiryDate: '2027-11-01', // Strictly >= manufactureDate
    supplierBatchNumber: 'SUP-ROAST-99',
    qualityNotes: 'Passed moisture and roasting aroma inspection',
  },
})

// If batch fails audit, quarantine it:
await updateBatchStatusServerFn({
  data: {
    batchId: batch.id,
    status: 'QUARANTINED',
    quarantineReason: 'Packaging seal integrity test underway',
  },
})
```

### Step 5: Enterprise-Wide Serial Number Registration
```typescript
import { registerSerialNumbersServerFn } from '@/modules/inventory/api/inventory-tracking.server'

// Bulk register unique serial numbers
const serials = await registerSerialNumbersServerFn({
  data: {
    inventoryItemId: item.id,
    batchId: batch.id,
    serialNumbers: ['SN-ESP-2026-001', 'SN-ESP-2026-002', 'SN-ESP-2026-003'],
    warrantyStartDate: '2026-11-05',
    warrantyEndDate: '2028-11-05',
  },
})

// Attempting duplicate registration anywhere in the company throws 409 Conflict:
// await registerSerialNumbersServerFn({ data: { inventoryItemId: '200', serialNumbers: ['SN-ESP-2026-001'] } })
```

---

## 5. Security & Isolation Verification

All queries and mutations automatically execute within the authenticated employee's tenant and location context:
1. Cross-company access is blocked at the PostgreSQL Row-Level Security layer.
2. Warehouse-level configurations are restricted to employees whose `assignment_scopes` include the targeted warehouse or who possess enterprise permissions.
3. Every write operation writes an immutable record to `inventory_item_audit_logs`.

