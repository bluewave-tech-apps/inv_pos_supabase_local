# Implementation Plan: Foundational Master Data Modules (A–E) & Lookups Management

**Branch**: `002-foundational-master-data` | **Date**: 2026-11-02 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/002-foundational-master-data/spec.md`

## Summary

Implement the complete, production-grade Foundational Master Data solution for the single-company Inventory & Warehouse Management System across all five functional domains (Phases A–E):
- **Domain A: Geography & Addresses** (Countries, hierarchical Regions, Address Types, normalized Addresses, Branch/Warehouse Address junctions).
- **Domain B: Organization & Branches** (Single-company Profile, locked base accounting currency, Branch hierarchy, Department trees, and Business Activities).
- **Domain C: Warehouse Foundation** (Warehouses, functional Zones, multi-tier physical Storage Locations with same-warehouse boundary isolation, and Storage Conditions).
- **Domain D: Units & Measurements** (Unit Categories, single Base Unit enforcement, and 12-decimal high-precision linear conversion factors).
- **Domain E: Currencies & Taxes** (ISO 4217 Currencies, point-in-time Exchange Rates with non-overlapping GiST exclusion constraints, Tax Jurisdictions, Tax Types/Categories, and Date-bracketed Tax Rates).

The implementation delivers full-stack execution: PostgreSQL/Prisma normalized schema, transactional backend services, TanStack Start server functions, Zod validation contracts, and responsive frontend CRUD management screens accessible under a dedicated, collapsible **Lookups** navigation menu in the application sidebar.

## Technical Context

**Language/Version**: TypeScript 5.7+ / Node.js 20+  
**Primary Dependencies**: `@tanstack/react-start` 1.114+, `@tanstack/react-router` 1.114+, `@tanstack/react-query` 5.62+, `@tanstack/react-table` 8.21+, Prisma 7.10.1 (`@prisma/client`, `@prisma/adapter-pg`), Zod 3.24.2, `decimal.js` 10.5+, `lucide-react`, `framer-motion` 12+, Tailwind CSS 4+  
**Storage**: PostgreSQL 15+ / Supabase (with `btree_gist` extension for temporal range exclusions)  
**Testing**: Vitest 3.0.7 (unit, integration, and database constraint tests)  
**Target Platform**: Web application (Desktop & Mobile responsive) / Linux Server / Supabase Cloud or Local Docker  
**Project Type**: Full-stack enterprise web application with TanStack Start server functions and client-side React UI  
**Performance Goals**: Sub-5ms database queries for point-in-time rate lookups and location tree queries; sub-500ms list page filtering and search; sub-30s complete record creation/edit cycle; zero precision drift in conversions  
**Constraints**: Single-company only (strictly NO `tenant_id` or multi-tenant logic); strict 3NF normalization; NO floating-point numbers for financial/factor values; ON DELETE RESTRICT on referenced master data; non-overlapping temporal rate intervals; NO RBAC in this phase  
**Scale/Scope**: 30 database tables, 5 functional domains, ~25 CRUD management screens/dialogs under Lookups, enterprise ERP foundation supporting 100k+ storage locations, multi-branch operations, and multi-currency accounting  

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Rule | Compliance Status | Details |
|---|:---:|---|
| **Single-Company Invariant** | PASS | Strictly no `tenant_id` or multi-tenant schemas. Verified single-company entity model (`Company`). |
| **No RBAC in this Phase** | PASS | No roles, permissions, policies, or access gates introduced. Uses existing layout/auth shell. |
| **Relational Integrity** | PASS | Foreign keys on all relationships; junction tables with composite primary keys; ON DELETE RESTRICT on all business-critical master records. |
| **Numeric Precision** | PASS | All monetary rates and unit conversion factors use `NUMERIC(24, 12)`; tax rates use `NUMERIC(9, 6)`; weights/volumes use `NUMERIC(18, 3)`. Zero IEEE-754 floating-point numbers. |
| **Temporal Range Integrity** | PASS | PostgreSQL `daterange` with `btree_gist` exclusion constraints guarantees no overlapping active exchange rates or tax rates. |
| **Boundary Isolation** | PASS | Warehouse locations enforce composite foreign key `(parent_location_id, warehouse_id)` and `(zone_id, warehouse_id)` to guarantee zero cross-warehouse contamination. |
| **Base Unit Multiplicity** | PASS | Partial unique index `uq_base_unit_per_category` guarantees exactly one base unit per measurement category. |
| **Navigation & Lookups Architecture** | PASS | All 5 domains organized under `/lookups/*` route tree and categorized collapsible sidebar items. |

**Gate Result**: ALL GATES PASS. Zero constitutional violations.

## Project Structure

### Documentation (this feature)

```text
specs/002-foundational-master-data/
├── spec.md              # Feature specification
├── plan.md              # This file (Implementation Plan)
├── research.md          # Phase 0: Technical decisions & UI/UX rationale
├── data-model.md        # Phase 1: 30-table schema, constraint specification & UI mapping
├── quickstart.md        # Phase 1: Developer quickstart & setup guide
├── checklists/
│   └── requirements.md  # Specification quality checklist
└── contracts/           # Phase 1: Service contracts & DTO schemas
    ├── lookups.contract.md
    ├── geography.contract.md
    ├── organization.contract.md
    ├── warehouse.contract.md
    ├── units.contract.md
    └── finance.contract.md
```

### Source Code (repository layout)

```text
src/
├── components/
│   ├── layout/
│   │   ├── AppSidebar.tsx           # Lookups collapsible navigation section
│   │   └── AppNavbar.tsx            # Breadcrumbs and global lookup search
│   ├── lookups/                     # Reusable Lookups UI components
│   │   ├── LookupDataTable.tsx      # Standard table with search, filters, sorting, pagination
│   │   ├── LookupFormDialog.tsx     # Reusable modal dialog for create/edit operations
│   │   ├── LookupPageHeader.tsx     # Standard page header with breadcrumbs and action buttons
│   │   ├── LookupStatusBadge.tsx    # Active/Inactive status indicator
│   │   └── DependentSelect.tsx      # Cascading dropdown for parent-child relationships
│   └── ui/                          # Base design system primitives (buttons, inputs, dialogs, etc.)
├── modules/                         # Domain backend modules
│   ├── geography/
│   │   ├── api/geography.server.ts
│   │   ├── schemas/geography.schema.ts
│   │   ├── services/geography.service.ts
│   │   └── types/geography.types.ts
│   ├── organization/
│   │   ├── api/organization.server.ts
│   │   ├── schemas/organization.schema.ts
│   │   ├── services/organization.service.ts
│   │   └── types/organization.types.ts
│   ├── warehouse/
│   │   ├── api/warehouse.server.ts
│   │   ├── schemas/warehouse.schema.ts
│   │   ├── services/warehouse.service.ts
│   │   └── types/warehouse.types.ts
│   ├── units/
│   │   ├── api/units.server.ts
│   │   ├── schemas/units.schema.ts
│   │   ├── services/units.service.ts
│   │   └── types/units.types.ts
│   └── finance/
│       ├── api/{currency,tax}.server.ts
│       ├── schemas/{currency,tax}.schema.ts
│       ├── services/{currency,tax}.service.ts
│       └── types/{currency,tax}.types.ts
├── routes/
│   └── lookups/
│       ├── index.tsx                # Lookups hub dashboard
│       ├── geography/
│       │   ├── countries.tsx        # Countries list & dialog
│       │   ├── regions.tsx          # Regions hierarchy tree & list
│       │   ├── address-types.tsx    # Address types management
│       │   └── addresses.tsx        # Addresses catalog & GPS coordinates
│       ├── organization/
│       │   ├── company.tsx          # Single-company enterprise profile & base currency
│       │   ├── branch-types.tsx     # Branch types management
│       │   ├── branches.tsx         # Branches list & parent hierarchy
│       │   ├── departments.tsx      # Departments tree & branch linking
│       │   └── business-activities.tsx # Commercial activities & primary designation
│       ├── warehouse/
│       │   ├── types.tsx            # Warehouse types
│       │   ├── statuses.tsx         # Warehouse statuses (Draft, Active, Inactive, Closed)
│       │   ├── warehouses.tsx       # Warehouses list & policy configuration
│       │   ├── zone-types.tsx       # Warehouse zone types
│       │   ├── zones.tsx            # Functional warehouse zones
│       │   ├── location-types.tsx   # Storage location types
│       │   ├── locations.tsx        # Hierarchical storage locations tree & capacity
│       │   └── storage-conditions.tsx # Environmental condition thresholds
│       ├── measurements/
│       │   ├── categories.tsx       # Unit categories
│       │   └── units.tsx            # Units of measure & base unit linear factors
│       └── financial/
│           ├── currencies.tsx       # Currencies list & base currency indicators
│           ├── exchange-rates.tsx   # Date-bracketed exchange rates
│           ├── tax-types.tsx        # Tax types
│           ├── tax-categories.tsx   # Tax categories
│           ├── tax-jurisdictions.tsx # Territorial tax jurisdictions
│           ├── taxes.tsx            # Statutory taxes
│           └── tax-rates.tsx        # Date-bracketed tax rates
└── test/
    └── foundation/                  # Vitest integration & constraint test suites
        ├── geography.test.ts
        ├── organization.test.ts
        ├── warehouse.test.ts
        ├── units.test.ts
        ├── currency.test.ts
        ├── tax.test.ts
        └── index.test.ts
```

**Structure Decision**: The application follows a modular architecture separating server-side business logic and schemas in `src/modules/*` from TanStack Router file-based pages in `src/routes/lookups/*`. Shared Lookups presentation components live in `src/components/lookups/`.

## Complexity Tracking

> Zero constitutional violations. No complexity exemptions required.
