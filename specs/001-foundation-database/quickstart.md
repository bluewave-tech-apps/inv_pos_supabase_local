# Developer Quickstart: Foundation Database (Phases A–E)

**Branch**: `001-foundation-database`  
**Target Environment**: PostgreSQL 15+ / Supabase (Local or Hosted) + Prisma 7 ORM  

---

## 1. Environment Setup

Verify that `.env` is configured with direct and pooled PostgreSQL connection strings:

```bash
# PostgreSQL Supabase Local
DATABASE_URL="postgresql://postgres:password@localhost:6543/inventory?pgbouncer=true"
DIRECT_URL="postgresql://postgres:password@localhost:5433/inventory"
```

Verify database connectivity:
```bash
pnpm prisma db execute --stdin --url "$env:DIRECT_URL" -- "SELECT 1;"
```

---

## 2. Apply Migrations

Run database migrations to provision the 30 normalized tables, composite foreign keys, partial unique indexes, and GiST exclusion constraints:

```bash
# Generate Prisma Client
pnpm prisma generate

# Apply pending migrations
pnpm prisma migrate dev --name init_foundation_phases_a_to_e
```

---

## 3. Seed Reference & Master Data

Execute the idempotent database seed script to populate system reference tables:
- **Countries**: ISO 3166-1 standard dataset (Egypt, UAE, Saudi Arabia, USA, Germany, etc.)
- **Currencies**: ISO 4217 standard dataset (EGP, USD, EUR, SAR, AED, GBP, KWD, JPY)
- **Unit Categories & Base Units**: Count (`PCS`), Mass (`KG`), Length (`M`), Volume (`L`), Area (`M2`), Time (`SEC`)
- **System Types & Statuses**: Address types, branch types, warehouse types, warehouse statuses, zone types, location types, storage conditions, tax types, tax categories.
- **Enterprise Profile**: Primary company entity initialized with its base accounting currency (`EGP` or `USD`).

```bash
pnpm prisma db seed
# or
node scripts/seed-foundation.js
```

---

## 4. Run Test Suites

Verify database constraints, unit conversions, rate queries, and edge cases with Vitest:

```bash
# Run all foundation tests
pnpm test src/test/foundation/

# Run specific domain test suites
pnpm test src/test/foundation/geography.test.ts
pnpm test src/test/foundation/organization.test.ts
pnpm test src/test/foundation/warehouse.test.ts
pnpm test src/test/foundation/units.test.ts
pnpm test src/test/foundation/finance.test.ts
```

---

## 5. Usage Examples

### Example A: Exact Unit Conversion
```typescript
import { convertUnitQuantity } from '@/modules/units/services/units.service'

// Converts 5 Metric Tons into Grams without rounding loss
const result = await convertUnitQuantity({
  sourceUnitCode: 'TON',
  targetUnitCode: 'G',
  quantity: '5.000',
})

console.log(result.convertedQuantity) // "5000000.000000000000"
```

### Example B: Historical Exchange Rate Retrieval for Transaction Date
```typescript
import { getEffectiveRate } from '@/modules/finance/services/currency.service'

// Retrieves exact rate applicable on invoice date
const rate = await getEffectiveRate({
  fromCurrencyCode: 'USD',
  toCurrencyCode: 'EGP',
  rateType: 'SPOT',
  documentDate: new Date('2026-03-15'),
})

console.log(rate.rate) // e.g. "50.450000000000"
```

### Example C: Hierarchical Warehouse Location Resolution
```typescript
import { getWarehouseLocationTree } from '@/modules/warehouse/services/location.service'

// Retrieves recursive aisle -> rack -> shelf -> bin tree
const tree = await getWarehouseLocationTree(warehouseId)
console.log(tree)
```

