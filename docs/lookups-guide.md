# Foundational Master Data & Lookups Management Guide

This document provides a comprehensive operational, architectural, and user manual for the **Foundational Master Data Modules (Domains A–E)** and the **Lookups Management System** implemented under specification `002-foundational-master-data`.

---

## 1. Architectural Principles & System Invariants

The foundational master data architecture establishes enterprise-grade operational stability for inventory, point of sale, procurement, and accounting workflows:

### 1.1 Single-Company Invariant
* **Strictly Single-Company**: In alignment with the core system constitution, the application manages a single enterprise. There is **no multi-tenancy** and no `tenant_id` columns exist on any foundational database table.
* **Locked Base Currency**: The enterprise defines a single primary base currency (e.g. `EGP` or `USD`) in its company profile. Once operational journal entries or inventory transactions begin, changing this base currency is strictly locked to prevent historical accounting divergence.

### 1.2 Strict 3NF Database Normalization
* **Zero Duplication**: Master data entities (countries, currencies, units, addresses, branches, warehouses) are strictly normalized in Third Normal Form (3NF).
* **Reference Integrity**: All foreign keys utilize `ON DELETE RESTRICT` or `ON DELETE CASCADE` where explicitly governed (e.g. cascaded child storage locations within the same parent warehouse), preventing orphaned transaction records.
* **Composite Foreign Keys**: Hierarchical warehouse storage locations enforce composite foreign keys ensuring child bins belong to the exact same warehouse as their parent aisles and racks.

### 1.3 High-Precision Mathematical Integrity
* **No Floating-Point Arithmetic**: All monetary amounts, exchange rates, and unit conversion factors use PostgreSQL `NUMERIC(24, 12)` and JavaScript `Decimal` / string-serialized representations.
* **Zero Conversion Drift**: Linear conversion arithmetic guarantees bidirectional determinism when converting between dimensional units (e.g. Tons -> Kilograms -> Grams).

### 1.4 Temporal Exclusion Constraints (`btree_gist`)
* **GiST Overlap Prevention**: Historical currency exchange rates and statutory tax rates utilize PostgreSQL `btree_gist` exclusion constraints.
* Overlapping validity date intervals (`[effective_from, effective_to)`) for the same currency pair or tax definition are rejected at the database engine level, preventing runtime ambiguity during document date lookups.

---

## 2. Reusable Lookups UI Component Suite

All 25 Lookups screens are built on top of a standardized, accessible UI component kit located in `src/components/lookups/`:

| Component | File Path | Purpose & Capabilities |
| :--- | :--- | :--- |
| `LookupPageHeader` | `src/components/lookups/LookupPageHeader.tsx` | Standardized header displaying title, subtitle, icon, breadcrumb path, and primary "Create" trigger button. |
| `LookupStatusBadge` | `src/components/lookups/LookupStatusBadge.tsx` | Visual pill displaying `Active` (Emerald) or `Inactive` (Slate) with glowing dot indicator. |
| `LookupFormDialog` | `src/components/lookups/LookupFormDialog.tsx` | Accessible modal dialog handling create/edit state, form validation feedback, loading spinners, and cancel/submit actions. |
| `DependentSelect` | `src/components/lookups/DependentSelect.tsx` | Cascading select dropdown that updates options dynamically when parent values change (e.g. Country -> Region, Warehouse -> Zone). |
| `LookupDataTable` | `src/components/lookups/LookupDataTable.tsx` | Core data grid featuring 250ms debounced search, active/inactive segmented filtering, column sorting, pagination, shimmer loading states, and safe deactivation confirmation dialogs. |

---

## 3. Navigation Hub & Shell Integration

Master Data Lookups are accessible through three unified mechanisms:

1. **Collapsible Sidebar Menu**: Under the **Master Data / Lookups** section in `AppSidebar.tsx`, grouped into:
   - **Organization**: Company Profile, Branch Types, Branches, Departments, Business Activities.
   - **Warehouse Setup**: Types, Statuses, Warehouses, Zone Types, Zones, Location Types, Storage Locations, Storage Conditions.
   - **Geography**: Countries, Administrative Regions, Address Types, Addresses.
   - **Units & Measurements**: Unit Categories, Units of Measure.
   - **Financial Setup**: Currencies, Exchange Rates, Tax Types, Tax Categories, Tax Jurisdictions, Taxes, Tax Rates.
2. **Lookups Hub Dashboard (`/lookups`)**:
   - A visual overview featuring domain statistic cards, quick action links, and system health indicators.
3. **Command Palette (`Cmd/Ctrl + K`)**:
   - Every lookup screen is indexed with fuzzy keywords (e.g., `"currency"`, `"exchange rate"`, `"warehouse location"`, `"tax"`, `"branch"`) for instant keyboard navigation.

---

## 4. Domain Modules Reference

### Domain A: Organization Structure & Branches (`/lookups/organization/*`)

- **Company Profile (`/lookups/organization/company`)**:
  - Maintains the legal entity name, trade name, tax registration number, commercial registry, and locked base currency.
- **Branch Types (`/lookups/organization/branch-types`)**:
  - Classifies branch operations (e.g., `HEADQUARTERS`, `REGIONAL_OFFICE`, `RETAIL_STORE`, `DISTRIBUTION_HUB`).
- **Branches (`/lookups/organization/branches`)**:
  - Multi-tier branch network supporting hierarchical parent-child relationships with cycle prevention.
  - Enforces unique branch codes per company.
- **Departments (`/lookups/organization/departments`)**:
  - Internal divisions (e.g., Sales, Logistics, QA, Accounting) mapped to branches with parent-child nesting.
- **Business Activities (`/lookups/organization/business-activities`)**:
  - International standard classification (ISIC) of economic activities with primary activity designation.

### Domain B: Physical Warehouse Network & Topology (`/lookups/warehouse/*`)

- **Warehouse Types (`/lookups/warehouse/types`)**:
  - Operational designations (e.g., `DISTRIBUTION_CENTER`, `RETAIL_OUTLET`, `COLD_STORAGE`, `TRANSIT_HUB`).
- **Warehouse Statuses (`/lookups/warehouse/statuses`)**:
  - Lifecycle state (e.g., `ACTIVE`, `MAINTENANCE`, `DECOMMISSIONED`).
- **Warehouses (`/lookups/warehouse/warehouses`)**:
  - Facilities assigned to physical branches.
  - Includes policy flags such as `allowNegativeStock` for inventory valuation integrity.
- **Zones & Zone Types (`/lookups/warehouse/zones`, `/lookups/warehouse/zone-types`)**:
  - Logical storage areas (e.g., `RECEIVING`, `BULK_STORAGE`, `PICK_FACE`, `QUARANTINE`, `SHIPPING`).
- **Storage Locations (`/lookups/warehouse/locations`)**:
  - Multi-tier coordinate hierarchy: `Aisle -> Rack -> Shelf -> Bin`.
  - Enforces composite foreign keys ensuring all parent/child locations belong to the identical warehouse.
  - Features real-time volume ($m^3$) and weight ($kg$) capacity utilization indicators.
- **Storage Conditions (`/lookups/warehouse/storage-conditions`)**:
  - Environmental limits including minimum/maximum temperature ranges (°C) and humidity thresholds (%).

### Domain C: Geography & Standardized Addresses (`/lookups/geography/*`)

- **Countries (`/lookups/geography/countries`)**:
  - ISO 3166-1 alpha-2 (2-letter) and alpha-3 (3-letter) standard codes, dial phone codes, and official names.
- **Administrative Regions (`/lookups/geography/regions`)**:
  - Hierarchical geographical subdivisions (e.g., Country -> State/Governorate -> City -> District).
- **Address Types (`/lookups/geography/address-types`)**:
  - Purpose classifications (e.g., `HEADQUARTERS`, `BILLING`, `SHIPPING`, `WAREHOUSE`).
- **Address Catalog (`/lookups/geography/addresses`)**:
  - Fully normalized physical addresses with latitude and longitude GPS validation (`[-90, 90]`, `[-180, 180]`).
  - Seamlessly linked to branches and warehouses with `isPrimary` designation.

### Domain D: Units of Measure & High Precision (`/lookups/measurements/*`)

- **Unit Categories (`/lookups/measurements/categories`)**:
  - Physical measurement dimensions: `MASS`, `VOLUME`, `LENGTH`, `AREA`, `COUNT`.
- **Units of Measure (`/lookups/measurements/units`)**:
  - Enforces **exactly one base unit per category** using PostgreSQL partial unique index `uq_base_unit_per_category`.
  - Linear conversion factor to base unit stored with 12 decimal places (`NUMERIC(24, 12)`).
  - Includes an interactive high-precision live conversion simulator directly in the management screen.

### Domain E: Financial Currencies, Exchange Rates & Taxes (`/lookups/financial/*`)

- **Currencies (`/lookups/financial/currencies`)**:
  - ISO 4217 currency catalog (e.g., `EGP`, `USD`, `EUR`, `SAR`, `AED`).
  - Highlights the locked enterprise base currency.
- **Historical Exchange Rates (`/lookups/financial/exchange-rates`)**:
  - Manages rates across types (`ACCOUNTING`, `SPOT`, `BUDGET`).
  - PostgreSQL GiST non-overlapping exclusion constraint `uq_currency_rate_period_exclude` prevents overlapping date windows.
  - Provides a point-in-time rate query simulator to test exchange rates for specific past or future transaction dates.
- **Tax Types & Tax Categories (`/lookups/financial/tax-types`, `/lookups/financial/tax-categories`)**:
  - Statutory classifications (e.g., `VAT`, `SALES_TAX`, `WITHHOLDING`, `STANDARD`, `REDUCED`, `EXEMPT`).
- **Tax Jurisdictions (`/lookups/financial/tax-jurisdictions`)**:
  - Governing tax authorities (e.g., `EGY-ETA` - Egyptian Tax Authority, `ZATCA` - Saudi Zakat & Tax Authority).
- **Statutory Taxes (`/lookups/financial/taxes`)**:
  - Configurable tax rules linked to jurisdictions and tax categories, supporting compound tax calculations.
- **Date-Effective Tax Rates (`/lookups/financial/tax-rates`)**:
  - Percentage rates constrained between `0.00` and `100.00%`.
  - Guarded by GiST exclusion constraint `uq_tax_rate_period_exclude` ensuring deterministic point-in-time tax lookups.

---

## 5. Operations & CLI Reference

### 5.1 Seeding Foundation Reference Data
To initialize or refresh reference master data in a clean development or test database:

```bash
npx tsx scripts/seed-foundation.ts
```

The script is **completely idempotent** using `upsert` queries. Repeated executions will safely update existing records without generating duplicate key violations.

### 5.2 Running Foundation Test Suites
All 8 foundation test suites can be executed via Vitest:

```bash
# Run all foundation tests
pnpm vitest run src/test/foundation/

# Run individual domain tests
pnpm vitest run src/test/foundation/navigation.test.ts
pnpm vitest run src/test/foundation/organization.test.ts
pnpm vitest run src/test/foundation/warehouse.test.ts
pnpm vitest run src/test/foundation/geography.test.ts
pnpm vitest run src/test/foundation/units.test.ts
pnpm vitest run src/test/foundation/currency.test.ts
pnpm vitest run src/test/foundation/tax.test.ts
pnpm vitest run src/test/foundation/index.test.ts
```

### 5.3 Building for Production
To verify full TypeScript type checking and bundle output:

```bash
# Typecheck
pnpm typecheck

# Full client + SSR production build
pnpm build
```

---

## 6. Verification Status

| User Story | Modules / Scope | Automated Tests | Screen Implemented | Production Build |
| :--- | :--- | :--- | :--- | :--- |
| **US1** | Lookups Navigation & Command Palette | `navigation.test.ts` (3 tests) | `/lookups`, `AppSidebar`, `CommandSearchDialog` | Pass |
| **US2** | Organization, Branches, Departments | `organization.test.ts` (6 tests) | `company.tsx`, `branch-types.tsx`, `branches.tsx`, `departments.tsx`, `business-activities.tsx` | Pass |
| **US3** | Warehouse Network, Zones, Locations | `warehouse.test.ts` (7 tests) | `types.tsx`, `statuses.tsx`, `warehouses.tsx`, `zone-types.tsx`, `zones.tsx`, `location-types.tsx`, `locations.tsx`, `storage-conditions.tsx` | Pass |
| **US4** | Geography, Regions, Addresses | `geography.test.ts` (6 tests) | `countries.tsx`, `regions.tsx`, `address-types.tsx`, `addresses.tsx` | Pass |
| **US5** | Units of Measure & High Precision | `units.test.ts` (7 tests) | `categories.tsx`, `units.tsx` | Pass |
| **US6** | Currencies & Historical Rates | `currency.test.ts` (6 tests) | `currencies.tsx`, `exchange-rates.tsx` | Pass |
| **US7** | Taxes, Jurisdictions & Tax Rates | `tax.test.ts` (6 tests) | `tax-types.tsx`, `tax-categories.tsx`, `tax-jurisdictions.tsx`, `taxes.tsx`, `tax-rates.tsx` | Pass |
| **US8** | Standard List, Search, Filter & Audit | `LookupDataTable.tsx` audit | Debounced search (250ms), status toggle modal, delete protection | Pass |
| **Suite** | System Integration Suite | `index.test.ts` (1 test) | Full cross-domain integration | Pass |

