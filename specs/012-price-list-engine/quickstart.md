# Developer & Operational Quickstart Guide: Price List Management & Centralized Pricing Engine

**Branch**: `012-price-list-engine` | **Date**: 2026-11-12 | **Spec**: [spec.md](./spec.md)  

---

## 1. Architecture & Core Workflow Overview

The **Pricing Resolution Engine** is the single enterprise authority for all commercial selling prices. No frontend component (POS screen, e-commerce web app, order form) calculates or hardcodes selling prices.

```text
[POS Cart / Sales Order]
          │
          ▼  (Context: Product, Variant, UOM, Qty, Customer, Branch, Store, Terminal, Timestamp)
[PricingResolutionService]
   ├── 1. Evaluate Active Assignments & Sort by Specificity Rank (700 -> 100)
   ├── 2. Resolve Specificity Ties via Priority (Detect CONFLICT if tied)
   ├── 3. Select Effective Published Version (effective_from <= timestamp, latest)
   ├── 4. Search Exact Variant Price in Version
   ├── 5. (If missing & enabled) Fallback to Base Product Price in same Version
   ├── 6. Normalize Quantity to Pricing UOM & Evaluate Volume Quantity Tiers
   └── 7. Return Immutable Pricing Snapshot (Unit Price, Tier, Currency, Source)
```

---

## 2. Core Service Usage

### 2.1 Single Item Resolution (POS Scan)

```typescript
import { pricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service';

const result = await pricingResolutionService.resolveItemPrice({
  companyId: '1',
  productId: '101',
  variantId: '205',
  unitOfMeasureId: '5',
  quantity: '12.0000',
  customerId: '55',
  storeId: 'store-downtown-01',
  branchId: '2',
  posTerminalId: 'term-001',
  transactionTimestamp: new Date().toISOString(),
});

console.log('Resolved Price:', result.finalUnitPrice);
console.log('Source:', result.priceSource); // 'VARIANT' | 'PRODUCT_FALLBACK'
console.log('Applied Tier ID:', result.quantityTierId);
```

### 2.2 Customer Change Recalculation (POS Cart)

```typescript
import { posPricingService } from '@/modules/pricing/services/pos-pricing.service';

// When customer changes in POS with items in the cart:
const diff = await posPricingService.recalculateCartOnCustomerChange({
  posTerminalId: 'term-001',
  storeId: 'store-downtown-01',
  branchId: '2',
  newCustomerId: 'vip-customer-88',
  cartLines: cartState.items,
});

if (diff.requiresConfirmation) {
  // Present comparison dialog to cashier
  // Displays old total vs new total, line-by-line differences
}
```

---

## 3. Database Migration & Setup

1. Run database migration to create pricing tables:
   ```bash
   pnpm prisma migrate dev --name init_price_list_engine
   ```
2. Verify table creation and triggers in PostgreSQL:
   ```sql
   SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'price_list%';
   ```
3. Seed default Company Retail Price List:
   ```bash
   pnpm tsx prisma/seeds/seed-pricing.ts
   ```

---

## 4. Running Verification Tests

```bash
# Run all unit tests for the pricing engine
pnpm vitest run src/modules/pricing/tests/pricing-resolution.test.ts

# Run specificity and conflict detection tests
pnpm vitest run src/modules/pricing/tests/specificity-resolution.test.ts

# Run POS cart customer change diff tests
pnpm vitest run src/modules/pricing/tests/pos-customer-change.test.ts

# Run full integration test suite
pnpm vitest run src/modules/pricing/
```

