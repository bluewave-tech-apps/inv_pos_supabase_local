# Developer Quickstart: Foundational Master Data & Lookups Management

**Feature**: Foundational Master Data Modules (A–E) & Lookups Management  
**Branch**: `002-foundational-master-data`  

---

## 1. Prerequisites & Environment Setup

Ensure your local environment has PostgreSQL running (local Supabase or standalone PostgreSQL 15+ with `btree_gist` extension enabled).

Check your `.env` has a valid database URL:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres"
```

Verify dependencies are installed:
```bash
pnpm install
```

---

## 2. Database Migrations & Reference Seeding

1. **Apply Prisma Schema & SQL Migrations**:
   ```bash
   pnpm prisma migrate dev
   ```

2. **Generate Prisma Client**:
   ```bash
   pnpm prisma generate
   ```

3. **Run Idempotent Master-Data Seeds**:
   ```bash
   pnpm tsx scripts/seed-foundation.ts
   ```
   *Seeds ISO 3166-1 countries, ISO 4217 currencies, metric & count unit categories, base units, warehouse types, statuses, zone types, location types, and tax categories.*

---

## 3. Starting the Application

Launch the development server:
```bash
pnpm dev
```

Open your browser to:
- Application Home: `http://localhost:3000`
- Lookups Hub: `http://localhost:3000/lookups`

---

## 4. Lookups Navigation Directory

All screens are accessible via the **Lookups** collapsible section in the sidebar:

### A — Geography
- **Countries**: `/lookups/geography/countries`
- **Regions**: `/lookups/geography/regions`
- **Address Types**: `/lookups/geography/address-types`
- **Addresses**: `/lookups/geography/addresses`

### B — Organization
- **Company Profile**: `/lookups/organization/company`
- **Branch Types**: `/lookups/organization/branch-types`
- **Branches**: `/lookups/organization/branches`
- **Departments**: `/lookups/organization/departments`
- **Business Activities**: `/lookups/organization/business-activities`

### C — Warehouse Setup
- **Warehouse Types**: `/lookups/warehouse/types`
- **Warehouse Statuses**: `/lookups/warehouse/statuses`
- **Warehouses**: `/lookups/warehouse/warehouses`
- **Zone Types**: `/lookups/warehouse/zone-types`
- **Zones**: `/lookups/warehouse/zones`
- **Location Types**: `/lookups/warehouse/location-types`
- **Locations**: `/lookups/warehouse/locations`
- **Storage Conditions**: `/lookups/warehouse/storage-conditions`

### D — Units & Measurements
- **Unit Categories**: `/lookups/measurements/categories`
- **Units of Measure**: `/lookups/measurements/units`

### E — Financial Setup
- **Currencies**: `/lookups/financial/currencies`
- **Exchange Rates**: `/lookups/financial/exchange-rates`
- **Tax Types**: `/lookups/financial/tax-types`
- **Tax Categories**: `/lookups/financial/tax-categories`
- **Tax Jurisdictions**: `/lookups/financial/tax-jurisdictions`
- **Taxes**: `/lookups/financial/taxes`
- **Tax Rates**: `/lookups/financial/tax-rates`

---

## 5. Running Verification Tests

Run the foundational master-data test suite with Vitest:

```bash
# Run all foundation tests
pnpm vitest run src/test/foundation/index.test.ts

# Run domain-specific tests
pnpm vitest run src/test/foundation/geography.test.ts
pnpm vitest run src/test/foundation/organization.test.ts
pnpm vitest run src/test/foundation/warehouse.test.ts
pnpm vitest run src/test/foundation/units.test.ts
pnpm vitest run src/test/foundation/currency.test.ts
pnpm vitest run src/test/foundation/tax.test.ts
```

