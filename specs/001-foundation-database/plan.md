# Implementation Plan: Foundation Database (Phases A–E)

**Branch**: `001-foundation-database` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/001-foundation-database/spec.md`

## Summary

Implement a normalized, high-performance PostgreSQL/Prisma foundational database layer across 5 core enterprise modules:
- **Phase A: Geography & Addresses** (Countries, hierarchical Regions, normalized Addresses, and Branch/Warehouse Address junctions).
- **Phase B: Organization & Branches** (Single-company Company entity, locked base accounting currency, Branch hierarchy, Departments, and Business Activities).
- **Phase C: Warehouse Foundation** (Warehouses, functional Zones, multi-tier physical Storage Locations with same-warehouse composite foreign keys, and Storage Conditions).
- **Phase D: Units & Measurements** (Unit Categories, single Base Unit enforcement via partial unique indexes, and high-precision linear conversion factors).
- **Phase E: Currencies & Taxes** (ISO 4217 Currencies, historical Exchange Rates with non-overlapping GiST exclusion constraints, Tax Jurisdictions, Tax Types/Categories, and Date-bracketed Tax Rates).

## Technical Context

**Language/Version**: TypeScript 5.7+ / Node.js  
**Primary Dependencies**: Prisma 7.10.1 (`@prisma/client`, `@prisma/adapter-pg`), `@tanstack/react-start`, Zod 3.24.2, `decimal.js`, `pg`  
**Storage**: PostgreSQL 15+ / Supabase (with `btree_gist` extension for temporal range exclusions)  
**Testing**: Vitest 3.0.7 (unit, integration, and database constraint tests)  
**Target Platform**: Node.js / Linux Server / Supabase Cloud or Local Docker  
**Project Type**: Fullstack ERP web service with TanStack Start server functions and Prisma ORM data layer  
**Performance Goals**: Sub-5ms database queries for point-in-time rate lookups and tree traversals; sub-second complex location tree rendering; zero precision degradation in conversions  
**Constraints**: Single-company only (strictly NO `tenant_id`); strict 3NF normalization; NO floating-point for financial/factor numbers; ON DELETE RESTRICT for historical references; non-overlapping temporal ranges  
**Scale/Scope**: 30 database tables, 5 functional domains, enterprise ERP foundation supporting 100k+ locations, multi-branch operations, and multi-currency accounting  

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Rule | Compliance Status | Details |
|---|:---:|---|
| **Single-Company Invariant** | PASS | Strictly no `tenant_id` or multi-tenant schemas. Verified single-company entity model. |
| **Relational Integrity** | PASS | Foreign keys configured on all relationships; junction tables with composite primary keys; ON DELETE RESTRICT on all business-critical master records. |
| **Numeric Precision** | PASS | All monetary rates and unit conversion factors use `NUMERIC(24, 12)`; tax rates use `NUMERIC(9, 6)`; weights/volumes use `NUMERIC(18, 3)`. Zero IEEE-754 floating-point numbers. |
| **Temporal Range Integrity** | PASS | PostgreSQL `daterange` with `btree_gist` exclusion constraints guarantees no overlapping active exchange rates or tax rates. |
| **Boundary Isolation** | PASS | Warehouse locations enforce composite foreign key `(parent_location_id, warehouse_id)` and `(zone_id, warehouse_id)` to guarantee zero cross-warehouse contamination. |
| **Base Unit Multiplicity** | PASS | Partial unique index `uq_base_unit_per_category` guarantees exactly one base unit per measurement category. |

**Gate Result**: ALL GATES PASS. Zero constitutional violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-foundation-database/
├── spec.md              # Feature specification
├── plan.md              # This file (Implementation Plan)
├── research.md          # Phase 0: Technical decisions & rationale
├── data-model.md        # Phase 1: 30-table schema & constraint specification
├── quickstart.md        # Phase 1: Developer quickstart & setup guide
├── checklists/
│   └── requirements.md  # Specification quality checklist
├── contracts/           # Phase 1: Service contracts & DTO schemas
│   ├── geography.contract.md
│   ├── organization.contract.md
│   ├── warehouse.contract.md
│   ├── units.contract.md
│   └── finance.contract.md
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                           # Complete Prisma 7 schema matching PostgreSQL DDL
└── migrations/                             # Versioned SQL migrations
    └── 20261101000000_foundation_phases_a_to_e/
        └── migration.sql                   # Tables, composite FKs, partial indexes, GiST exclusions

src/
├── generated/prisma/                       # Generated Prisma Client
├── lib/
│   ├── db/
│   │   └── prisma.ts                       # Prisma Client connection pool (@prisma/adapter-pg)
│   └── math/
│       └── decimal.ts                      # Exact decimal arithmetic utilities (decimal.js)
├── modules/
│   ├── geography/
│   │   ├── api/geography.server.ts         # TanStack Start server functions
│   │   ├── schemas/geography.schema.ts     # Zod validation schemas
│   │   ├── services/geography.service.ts   # Core business logic & database queries
│   │   └── types/geography.types.ts        # TypeScript DTOs & interfaces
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
│       ├── api/finance.server.ts
│       ├── schemas/finance.schema.ts
│       ├── services/finance.service.ts
│       └── types/finance.types.ts
└── test/
    └── foundation/
        ├── geography.test.ts               # Country, region hierarchy, and address tests
        ├── organization.test.ts            # Company, branch hierarchy, department tests
        ├── warehouse.test.ts               # Warehouse topology, boundary isolation tests
        ├── units.test.ts                   # Base unit uniqueness, exact conversion tests
        └── finance.test.ts                 # Historical rate queries, non-overlapping tests

scripts/
└── seed-foundation.ts                      # Idempotent database seed script
```

**Structure Decision**: Modular domain-driven design under `src/modules/{domain}` adhering to the repository's existing TanStack Start conventions, with centralized Prisma client in `src/lib/db/prisma.ts`.

## Complexity Tracking

> Zero constitutional violations; no complexity exceptions required.
