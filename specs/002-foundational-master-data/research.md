# Research & Technical Decisions: Foundational Master Data Modules (A–E) & Lookups Management

**Feature**: Foundational Master Data Modules (A–E) & Lookups Management  
**Branch**: `002-foundational-master-data`  
**Status**: Completed  
**Author**: Antigravity Full-Stack & Database Architecture Specialist  

---

## 1. Executive Summary

This research document analyzes and resolves architectural, user interface, database, and operational decisions for delivering the five foundational master-data modules (Phases A–E) within the single-company Inventory & Warehouse Management System:
- **Domain A**: Geography & Addresses (Countries, administrative Regions, Address Types, normalized Addresses, Branch/Warehouse Address junctions)
- **Domain B**: Organization & Branches (Single-company Company Profile, locked base currency, Branch hierarchy, Departments, Business Activities)
- **Domain C**: Warehouse Foundation (Warehouse Types, Statuses, Warehouses with negative stock control, Zone Types, Zones, Location Types, multi-tier Storage Locations, Storage Conditions)
- **Domain D**: Units & Measurements (Unit Categories, single Base Unit enforcement, 12-decimal high-precision linear conversions)
- **Domain E**: Currencies & Taxes (ISO 4217 Currencies, point-in-time Exchange Rates with GiST non-overlapping exclusion constraints, Tax Jurisdictions, Tax Types/Categories, Date-bracketed Tax Rates)

The design adheres strictly to single-company enterprise constraints (zero `tenant_id`), no RBAC in this phase, strict 3NF database normalization, and a unified, responsive **Lookups** navigation hub.

---

## 2. Architectural Decisions & Technical Rationale

### Decision 1: Navigation Hierarchy & Route Organization under Lookups

- **Decision**: Group all 25+ master-data entities into a dedicated, collapsible **Lookups** section in the application navigation sidebar (`src/components/layout/AppSidebar.tsx`), with TanStack Router file-based routes residing under `src/routes/lookups/*`:
  - `/lookups` (Dashboard hub with domain overview cards and quick links)
  - `/lookups/geography/{countries,regions,address-types,addresses}`
  - `/lookups/organization/{company,branch-types,branches,departments,business-activities}`
  - `/lookups/warehouse/{types,statuses,warehouses,zone-types,zones,location-types,locations,storage-conditions}`
  - `/lookups/measurements/{categories,units}`
  - `/lookups/financial/{currencies,exchange-rates,tax-types,tax-categories,tax-jurisdictions,taxes,tax-rates}`
- **Rationale**:
  - Provides a single, predictable location for administrators to manage all foundational reference tables.
  - Collapsible sub-sections in the sidebar prevent vertical scrolling clutter while preserving domain context.
  - Consistent URL structure allows direct deep-linking, browser history navigation, and synchronized breadcrumbs in the top navigation bar.
- **Alternatives Considered**:
  - *Scattering lookup screens into functional modules (e.g. Warehouses under `/inventory`, Currencies under `/finance`)*: Rejected because system administrators need a centralized reference registry, and the project requirement explicitly mandates consolidating all 5 groups under Lookups.
  - *A single massive settings page with 25 tabs*: Rejected due to high bundle size, degraded rendering performance, and cumbersome navigation on mobile screens.

---

### Decision 2: CRUD Presentation Strategy (Modal Dialogs vs Dedicated Pages)

- **Decision**: Adopt a hybrid presentation pattern based on entity complexity:
  1. **Standard Reference Lookups** (Address Types, Branch Types, Business Activities, Warehouse Types, Warehouse Statuses, Zone Types, Location Types, Storage Conditions, Unit Categories, Tax Types, Tax Categories, Tax Jurisdictions):
     - Use full-width data tables on dedicated list routes with inline **Modal Dialogs (`LookupFormDialog`)** for Create and Edit operations.
  2. **Hierarchical & Relational Entities** (Regions, Branches, Departments, Warehouses, Storage Locations, Units of Measure, Currency Rates, Taxes, Tax Rates):
     - Provide responsive list views with expandable tree tables or slide-over detail panels displaying parent-child relationships and dependent sub-records.
  3. **Single-Company Profile** (`/lookups/organization/company`):
     - Implement a dedicated single-record form (no list table, since exactly one company profile exists) showing legal details, registration identifiers, and the locked default accounting currency.
- **Rationale**:
  - Reference lookups have 3-5 simple fields (code, name, description, active status); navigating away to a separate page for a 3-field form introduces unnecessary latency and context loss.
  - Relational entities require cascading selectors and parent-child validation, which benefit from focused dialogs or detail sidebars.
- **Alternatives Considered**:
  - *Separate `/new` and `/$id/edit` pages for every entity*: Rejected as over-engineering for simple lookups, creating 50+ route files with identical simple forms.

---

### Decision 3: Dependent Dropdowns & Cascading Selection

- **Decision**: Build a standardized `DependentSelect` component using React Hook Form and TanStack Query:
  - **Country -> Region**: Selecting a country triggers a TanStack Query query filtered by `countryId`. The Region selector remains disabled or shows "Select country first" until a country is chosen.
  - **Warehouse -> Zone & Parent Location**: Selecting a warehouse filters available zones and parent locations strictly to records within that identical warehouse.
  - **Branch -> Parent Department**: Selecting a branch restricts parent department options to departments belonging to that exact branch.
  - **Unit Category -> Base Unit**: Selecting a unit category checks whether a base unit already exists; if one exists, the `is_base_unit` checkbox is disabled and annotated with a tooltip.
- **Rationale**:
  - Eliminates human error at the UI layer before reaching server validation.
  - Guarantees that users cannot select incompatible combinations (e.g., an Egyptian region for a US address, or a French warehouse location assigned to a German warehouse).
- **Alternatives Considered**:
  - *Unfiltered dropdowns with backend-only error rejection*: Poor user experience, forcing users to submit invalid forms before discovering relational mismatches.

---

### Decision 4: Reusable Data Table Component (`LookupDataTable`)

- **Decision**: Create a standardized `LookupDataTable` component powered by `@tanstack/react-table` that encapsulates:
  1. **Header Toolbar**: Title, item count badge, search input (debounced), status filter dropdown (All / Active / Inactive), and primary "Create New" button.
  2. **Sortable Columns**: Clickable table headers with ascending/descending visual indicators.
  3. **Status Badges**: Distinct visual styling for Active (green) and Inactive (neutral/red) records.
  4. **Row Actions Menu**: Dropdown menu with View Details, Edit, Deactivate/Activate, and Delete (with confirmation dialog).
  5. **Empty State**: Friendly illustration and "Create First Record" call-to-action when table is empty.
  6. **Loading State**: Shimmer skeleton rows matching table column count.
  7. **Pagination**: Page size selector (10, 25, 50, 100) and page navigation buttons.
- **Rationale**:
  - Enforces 100% visual and behavioral consistency across all 25+ lookup management screens.
  - Centralizes accessibility, responsive overflow, and keyboard navigation.

---

### Decision 5: Single-Company Architecture & Company Currency Lock

- **Decision**:
  - The system models exactly one `Company` record.
  - `Company.default_currency_id` is a foreign key to `currencies.id` representing the base accounting currency.
  - Once established and referenced by transactions or exchange rates, changing the base currency is locked.
  - Migration sequence:
    1. Create `currencies` table.
    2. Create `companies` table with `default_currency_id` referencing `currencies.id`.
    3. Seed default base currency (e.g., USD / EGP) before initializing company records.
- **Rationale**:
  - Single-company architecture eliminates multi-tenant query bloat, simplifies security, and ensures strict relational data integrity.
  - An accounting base currency cannot be modified arbitrarily without revaluing all general ledger balances, historical inventory costs, and open orders.

---

### Decision 6: High-Precision Decimal Representation

- **Decision**:
  - Monetary exchange rates (`rate`) and unit conversion factors (`factor_to_base`): `NUMERIC(24, 12)`
  - Tax rates (`rate`): `NUMERIC(9, 6)` (Percentage rates between 0 and 100 with 6 decimal places)
  - Location capacities (`max_weight`, `max_volume`): `NUMERIC(18, 3)`
  - GPS coordinates (`latitude`, `longitude`): `NUMERIC(10, 7)`
  - Temperature & humidity thresholds: `NUMERIC(5, 2)`
  - Arithmetic in TypeScript: Execute via `decimal.js` / Prisma `Decimal`; strictly prohibit native JavaScript floating-point arithmetic.
- **Rationale**:
  - IEEE-754 floating-point numbers produce rounding drift (e.g., `0.1 + 0.2 = 0.30000000000000004`). In inventory valuation, currency conversion, and micro-unit manufacturing, binary rounding errors compound into severe auditing discrepancies.

---

### Decision 7: Non-Overlapping Date Ranges (Currencies & Taxes)

- **Decision**: Implement PostgreSQL `daterange` exclusion constraints using the `btree_gist` extension:
  ```sql
  CREATE EXTENSION IF NOT EXISTS btree_gist;

  ALTER TABLE currency_rates
  ADD CONSTRAINT uq_currency_rate_period_exclude
  EXCLUDE USING gist (
      from_currency_id WITH =,
      to_currency_id WITH =,
      rate_type WITH =,
      daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[]') WITH &&
  );

  ALTER TABLE tax_rates
  ADD CONSTRAINT uq_tax_rate_period_exclude
  EXCLUDE USING gist (
      tax_id WITH =,
      daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[]') WITH &&
  );
  ```
- **Rationale**:
  - Guarantees at the database kernel level that no two active exchange rates or tax rates can be valid on the same calendar day for the same entity.
  - Completely eliminates race conditions in concurrent rate insertions.

---

### Decision 8: Safe Deletion vs Soft Deactivation

- **Decision**:
  - All master-data tables include `is_active BOOLEAN NOT NULL DEFAULT true`.
  - All foreign keys to master-data records specify `ON DELETE RESTRICT`.
  - When an administrator attempts to delete a record:
    1. The backend checks for referencing records across junction tables, child hierarchies, and business transactions.
    2. If references exist, deletion is rejected with a descriptive error message: "Cannot delete this record because it is referenced by X records. You may deactivate it instead."
    3. The UI offers a one-click "Deactivate Instead" button.
- **Rationale**:
  - Deleting reference data breaks historical audits, past purchase orders, invoices, and stock movement logs.
  - Soft deactivation keeps historical data intact while hiding deactivated items from future document dropdowns.

---

## 3. Technology Matrix & Library Standards

| Concern | Selected Standard | Justification |
|---|---|---|
| **Routing** | TanStack Router (File-based) | Native TypeScript type-safety for route parameters and search queries |
| **Data Fetching** | TanStack Query v5 + TanStack Start Server Functions | Automatic caching, stale-while-revalidate, optimistic mutations, full SSR support |
| **Forms & Validation** | React Hook Form + Zod | Client-side instant validation synchronized with backend schemas |
| **Data Tables** | TanStack Table v8 | Unstyled, high-performance table engine integrated with project Tailwind design system |
| **UI Components** | Tailwind CSS + Lucide Icons + Radix UI primitives | Consistent with repository's existing ClickHouse/Airtable theme |
| **ORM & DB** | Prisma 7 + PostgreSQL 15+ / Supabase | Strong typing, native connection pooling, raw SQL migrations for GiST constraints |
| **Math** | `decimal.js` | Exact 12-decimal and arbitrary-precision linear math |
| **Testing** | Vitest 3 | Fast, ESM-native unit and integration test runner |

---

## 4. Conclusion & Next Steps

All technical decisions for full-stack Foundational Master Data and Lookups navigation are resolved. The design proceeds to **Phase 1: Design & Contracts** (`data-model.md`, interface contracts in `contracts/`, and `quickstart.md`).

