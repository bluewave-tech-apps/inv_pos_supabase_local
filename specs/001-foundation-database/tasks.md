# Tasks: Foundation Database (Phases A–E)

**Input**: Design documents from `/specs/001-foundation-database/`  
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)  
**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Maps task directly to user story (`[US1]`, `[US2]`, `[US3]`, `[US4]`, `[US5]`, `[US6]`)
- Every task includes an explicit, concrete file path

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, directory structure, and high-precision arithmetic utilities.

- [X] T001 Create domain module directory structures for foundation phases in `src/modules/{geography,organization,warehouse,units,finance}` and `src/test/foundation/`
- [X] T002 [P] Implement exact high-precision decimal arithmetic helpers using `decimal.js` in `src/lib/math/decimal.ts`
- [X] T003 [P] Verify PostgreSQL connection pool, adapter setup, and `btree_gist` extension availability in `src/lib/db/prisma.ts`

---

## Phase 2: Foundational (Database Schema, Migrations & Reference Seeding)

**Purpose**: Core database tables, composite foreign keys, partial unique indexes, and GiST exclusion constraints that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story service or API can run until this foundational phase is fully applied and generated.

- [X] T004 Create comprehensive Prisma 7 schema definitions covering all 30 entities across Phases A through E in `prisma/schema.prisma`
- [X] T005 Create native PostgreSQL SQL migration implementing 30 normalized tables, composite foreign keys `(parent_location_id, warehouse_id)` and `(zone_id, warehouse_id)`, partial unique index `uq_base_unit_per_category`, and temporal GiST exclusion constraints on `currency_rates` and `tax_rates` in `prisma/migrations/20261101000000_foundation_phases_a_to_e/migration.sql`
- [X] T006 Execute Prisma migration and generate typed client output in `src/generated/prisma/`
- [X] T007 Implement idempotent reference seed script for ISO countries, currencies, unit categories, base units, warehouse types, statuses, zone types, location types, and tax categories in `scripts/seed-foundation.ts`

**Checkpoint**: Foundation database layer ready — all tables, constraints, indexes, and client types available.

---

## Phase 3: User Story 1 - Company Structure & Branch Organizational Setup (Priority: P1) 🎯 MVP

**Goal**: Establish the enterprise company profile, assign locked base accounting currency, configure branch hierarchies, and structure internal departments.

**Independent Test**: Can be tested by creating the primary company, locking default currency, registering branches (Head Office, Distribution, Retail) and hierarchical departments, while verifying duplicate branch codes and circular parentage are strictly rejected.

### Tests for User Story 1 ⚠️
- [X] T008 [P] [US1] Create integration and validation test suite for company, branches, and department hierarchy in `src/test/foundation/organization.test.ts`

### Implementation for User Story 1
- [X] T009 [P] [US1] Define Zod validation schemas and TypeScript types for company, branch, and department DTOs in `src/modules/organization/schemas/organization.schema.ts` and `src/modules/organization/types/organization.types.ts`
- [X] T010 [US1] Implement organization service for company profile, base currency lock enforcement, branch hierarchy resolution, and cycle prevention in `src/modules/organization/services/organization.service.ts`
- [X] T011 [US1] Implement TanStack Start server functions for company profile, branch management, and department tree endpoints in `src/modules/organization/api/organization.server.ts`

**Checkpoint**: User Story 1 is fully functional and independently testable. Core enterprise context is operational.

---

## Phase 4: User Story 2 - Standardized Geography & Reusable Address Registry (Priority: P1)

**Goal**: Provide standardized ISO countries, multi-tier administrative regions, normalized physical addresses with GPS coordinates, and primary address links for branches and warehouses.

**Independent Test**: Can be tested by registering countries, configuring regional hierarchies (Country -> Governorate -> City), creating coordinate-validated addresses, and verifying geographic consistency and single-primary address enforcement per type.

### Tests for User Story 2 ⚠️
- [X] T012 [P] [US2] Create integration and validation test suite for countries, regions, coordinate boundaries, and address associations in `src/test/foundation/geography.test.ts`

### Implementation for User Story 2
- [X] T013 [P] [US2] Define Zod validation schemas and TypeScript types for geography and address DTOs in `src/modules/geography/schemas/geography.schema.ts` and `src/modules/geography/types/geography.types.ts`
- [X] T014 [US2] Implement geography service for country listings, recursive region hierarchy queries, address normalization, and branch/warehouse address mappings in `src/modules/geography/services/geography.service.ts`
- [X] T015 [US2] Implement TanStack Start server functions for country, region, address, and entity-address link endpoints in `src/modules/geography/api/geography.server.ts`

**Checkpoint**: User Stories 1 and 2 operate harmoniously. Physical addresses are attached to organizational branches.

---

## Phase 5: User Story 3 - Multi-level Warehouse & Storage Location Topology (Priority: P1)

**Goal**: Provision physical warehouses under branches, define functional zones, build multi-tier storage location trees (Aisle -> Rack -> Shelf -> Bin) with capacity limits, and configure environmental storage conditions with same-warehouse boundary isolation.

**Independent Test**: Can be tested by registering warehouses, assigning zones, nesting locations across 5 levels, configuring storage conditions, and verifying cross-warehouse location parenting and closed warehouse transactions are blocked.

### Tests for User Story 3 ⚠️
- [X] T016 [P] [US3] Create integration and validation test suite for warehouse lifecycle, location tree traversal, same-warehouse composite foreign keys, and storage condition ranges in `src/test/foundation/warehouse.test.ts`

### Implementation for User Story 3
- [X] T017 [P] [US3] Define Zod validation schemas and TypeScript types for warehouses, zones, locations, and conditions in `src/modules/warehouse/schemas/warehouse.schema.ts` and `src/modules/warehouse/types/warehouse.types.ts`
- [X] T018 [US3] Implement warehouse service for warehouse status lifecycle, zone management, recursive CTE location tree retrieval, and temperature/humidity condition rules in `src/modules/warehouse/services/warehouse.service.ts`
- [X] T019 [US3] Implement TanStack Start server functions for warehouse creation, zone management, location hierarchy queries, and storage condition endpoints in `src/modules/warehouse/api/warehouse.server.ts`

**Checkpoint**: Core physical inventory infrastructure is functional with 100% boundary isolation.

---

## Phase 6: User Story 4 - Standardized Measurement Units & Conversion Framework (Priority: P2)

**Goal**: Establish standard unit categories, enforce single base unit per category, and perform high-precision linear quantity conversions using decimal arithmetic.

**Independent Test**: Can be tested by creating unit categories, assigning a base unit (factor = 1.0), adding derived units (e.g. Ton = 1000, Gram = 0.001), executing intra-category conversions with exact precision, and verifying cross-category conversion rejections.

### Tests for User Story 4 ⚠️
- [X] T020 [P] [US4] Create integration and validation test suite for unit categories, base unit uniqueness constraint, and high-precision linear conversions in `src/test/foundation/units.test.ts`

### Implementation for User Story 4
- [X] T021 [P] [US4] Define Zod validation schemas and TypeScript types for unit categories, units of measure, and conversion DTOs in `src/modules/units/schemas/units.schema.ts` and `src/modules/units/types/units.types.ts`
- [X] T022 [US4] Implement unit measurement service with exact 12-decimal linear conversion formula in `src/modules/units/services/units.service.ts`
- [X] T023 [US4] Implement TanStack Start server functions for unit catalog listings and quantity conversion endpoints in `src/modules/units/api/units.server.ts`

**Checkpoint**: Units and conversions are operational with zero rounding loss.

---

## Phase 7: User Story 5 - Multi-Currency Management & Historical Exchange Rates (Priority: P2)

**Goal**: Maintain ISO 4217 currencies and historical exchange rates with non-overlapping effective dates, providing deterministic point-in-time rate retrieval for transaction dates.

**Independent Test**: Can be tested by configuring currencies, recording effective exchange rate intervals, querying rates by document date, and verifying that overlapping intervals and negative rates are strictly blocked by GiST exclusion constraints.

### Tests for User Story 5 ⚠️
- [X] T024 [P] [US5] Create integration and validation test suite for currency definitions, exchange rates, GiST non-overlapping exclusion constraint, and point-in-time rate queries in `src/test/foundation/currency.test.ts`

### Implementation for User Story 5
- [X] T025 [P] [US5] Define Zod validation schemas and TypeScript types for currencies and exchange rates in `src/modules/finance/schemas/currency.schema.ts` and `src/modules/finance/types/currency.types.ts`
- [X] T026 [US5] Implement currency service for currency management, historical exchange rate lookup for document dates, and rate interval insertion in `src/modules/finance/services/currency.service.ts`
- [X] T027 [US5] Implement TanStack Start server functions for currency listings and exchange rate retrieval endpoints in `src/modules/finance/api/currency.server.ts`

**Checkpoint**: Financial multi-currency foundation is operational without retrospective rate corruption.

---

## Phase 8: User Story 6 - Tax Jurisdictions & Date-Effective Tax Rates (Priority: P2)

**Goal**: Define tax jurisdictions, statutory tax types, categories, and date-bracketed tax rates for point-in-time document tax calculations.

**Independent Test**: Can be tested by configuring a tax jurisdiction linked to a country, defining statutory taxes (e.g. Standard VAT), creating date-bracketed rates (e.g. 14%), and verifying historical rate queries by document date and non-overlapping constraint enforcement.

### Tests for User Story 6 ⚠️
- [X] T028 [P] [US6] Create integration and validation test suite for tax jurisdictions, statutory taxes, date-effective tax rates, and GiST exclusion constraints in `src/test/foundation/tax.test.ts`

### Implementation for User Story 6
- [X] T029 [P] [US6] Define Zod validation schemas and TypeScript types for tax jurisdictions, taxes, and tax rate DTOs in `src/modules/finance/schemas/tax.schema.ts` and `src/modules/finance/types/tax.types.ts`
- [X] T030 [US6] Implement tax service for jurisdiction definitions, statutory tax catalog, and point-in-time effective tax rate lookups in `src/modules/finance/services/tax.service.ts`
- [X] T031 [US6] Implement TanStack Start server functions for tax jurisdictions, tax definitions, and effective tax rate endpoints in `src/modules/finance/api/tax.server.ts`

**Checkpoint**: All 6 User Stories are fully implemented and verified independently.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: System-wide test suite aggregation, seed verification, query performance benchmarks, and documentation.

- [X] T032 [P] Create unified Vitest test runner executing all foundation database test suites in `src/test/foundation/index.test.ts`
- [X] T033 Verify seed script execution idempotency across repeated runs in `scripts/verify-seed.ts`
- [X] T034 Execute query performance benchmarks with `EXPLAIN (ANALYZE, BUFFERS)` on warehouse location tree traversal and point-in-time rate queries in `scripts/benchmark-queries.ts`
- [X] T035 [P] Generate complete Foundation Database architecture documentation and entity relationship diagram in `docs/foundation-database-architecture.md`
- [X] T036 Run quickstart validation procedure per `specs/001-foundation-database/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 completion — **BLOCKS all user stories** (Database schema and Prisma client must exist).
- **User Story 1 (Phase 3 - Priority P1)**: Depends on Phase 2. Forms the core enterprise MVP.
- **User Story 2 (Phase 4 - Priority P1)**: Depends on Phase 2. Can execute in parallel with or after US1.
- **User Story 3 (Phase 5 - Priority P1)**: Depends on Phase 2 (and references Branches from US1).
- **User Story 4 (Phase 6 - Priority P2)**: Depends on Phase 2. Independent of other stories.
- **User Story 5 (Phase 7 - Priority P2)**: Depends on Phase 2. Independent of other stories.
- **User Story 6 (Phase 8 - Priority P2)**: Depends on Phase 2. References Countries from US2.
- **Polish (Phase 9)**: Depends on all user stories being complete.

```mermaid
flowchart TD
    P1[Phase 1: Setup] --> P2[Phase 2: Foundational Schema & Migrations]
    P2 --> US1[Phase 3: US1 Company & Branches P1]
    P2 --> US2[Phase 4: US2 Geography & Addresses P1]
    P2 --> US4[Phase 6: US4 Units & Measurements P2]
    P2 --> US5[Phase 7: US5 Currencies & Rates P2]
    US1 --> US3[Phase 5: US3 Warehouse Topology P1]
    US2 --> US6[Phase 8: US6 Taxes & Jurisdictions P2]
    US3 --> Polish[Phase 9: Polish & Benchmarks]
    US4 --> Polish
    US5 --> Polish
    US6 --> Polish
```

---

## Parallel Execution Opportunities

- **Phase 1**: T002 and T003 can run in parallel.
- **Phase 2**: T004 (Prisma schema) leads to T005 (Migration SQL) and T006 (Client Gen).
- **Within Each User Story**:
  - All test files marked `[P]` can be authored in parallel.
  - Zod schemas and TypeScript types marked `[P]` can be authored in parallel with tests.
  - Services implement the logic to satisfy tests.
- **Cross-Story Parallelism (after Phase 2)**:
  - User Story 1 (Company/Branches), User Story 2 (Geography), and User Story 4 (Units) can be implemented simultaneously by separate developers.

---

## Implementation Strategy

### MVP First (User Story 1 + Foundational)
1. Complete **Phase 1: Setup** (T001 - T003)
2. Complete **Phase 2: Foundational** (T004 - T007)
3. Complete **Phase 3: User Story 1** (T008 - T011)
4. **VALIDATE MVP**: Verify Company and Branch hierarchy are functional and locked to base currency.

### Incremental Delivery (Phases 4 through 8)
- Increment 2: Add Geography & Address Registry (US2)
- Increment 3: Add Warehouse Topology & Boundary Isolation (US3)
- Increment 4: Add Units of Measure & Linear Conversions (US4)
- Increment 5: Add Currencies & Historical Exchange Rates (US5)
- Increment 6: Add Tax Jurisdictions & Date-Effective Tax Rates (US6)
- Increment 7: Run Polish, Benchmarks, and Verification (Phase 9)

