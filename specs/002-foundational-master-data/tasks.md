# Tasks: Foundational Master Data Modules (A–E) & Lookups Management

**Input**: Design documents from `/specs/002-foundational-master-data/`  
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)  
**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `- [ ] [ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Maps task directly to user story (`[US1]`, `[US2]`, `[US3]`, `[US4]`, `[US5]`, `[US6]`, `[US7]`, `[US8]`)
- Every task includes an explicit, concrete file path

---

## Phase 1: Setup (Shared Infrastructure & Reusable Lookups Components)

**Purpose**: Establish the Lookups UI component library and route scaffolding for standardized master-data presentation.

- [x] T001 Create Lookups shared component directory `src/components/lookups` and route directory tree `src/routes/lookups`
- [x] T002 [P] Implement standard page header with breadcrumbs and primary action button in `src/components/lookups/LookupPageHeader.tsx`
- [x] T003 [P] Implement standard active/inactive status badge in `src/components/lookups/LookupStatusBadge.tsx`
- [x] T004 [P] Implement reusable create/edit modal dialog wrapper with form state in `src/components/lookups/LookupFormDialog.tsx`
- [x] T005 [P] Implement reusable cascading dependent dropdown component in `src/components/lookups/DependentSelect.tsx`
- [x] T006 Implement reusable data table with search, status filters, column sorting, pagination, and empty/loading states in `src/components/lookups/LookupDataTable.tsx`

---

## Phase 2: Foundational (Lookups Navigation Hub & Shell Integration)

**Purpose**: Core navigation and routing infrastructure that MUST be complete before user story screens can be browsed.

**⚠️ CRITICAL**: Lookups route shell and sidebar integration must be operational before individual CRUD screens can be reached.

- [x] T007 Integrate collapsible Lookups navigation section with Geography, Organization, Warehouse Setup, Units & Measurements, and Financial Setup in `src/components/layout/AppSidebar.tsx`
- [x] T008 Implement Lookups hub dashboard route with domain cards and summary links in `src/routes/lookups/index.tsx`
- [x] T009 [P] Update global navigation breadcrumbs and route resolver for Lookups hierarchy in `src/components/layout/AppNavbar.tsx`

**Checkpoint**: Lookups navigation structure is functional and ready to host domain CRUD screens.

---

## Phase 3: User Story 1 - Unified Lookups Navigation & Discovery (Priority: P1) 🎯 MVP

**Goal**: Establish responsive, touch-friendly Lookups discovery, collapsible sidebar groups, active route highlighting, and quick search.

**Independent Test**: Can be verified by navigating through sidebar menus, toggling collapse states on desktop and mobile drawer, verifying active menu highlights across `/lookups/*` sub-routes, and searching for Lookups routes in the command palette.

### Tests for User Story 1 ⚠️
- [x] T010 [P] [US1] Create navigation and route breadcrumb test suite in `src/test/foundation/navigation.test.tsx`

### Implementation for User Story 1
- [x] T011 [US1] Implement active route highlighting, badge counts, and mobile drawer dismiss in `src/components/layout/AppSidebar.tsx`
- [x] T012 [US1] Integrate Lookups route definitions and keyboard shortcuts into the command palette in `src/components/layout/CommandSearchDialog.tsx`

**Checkpoint**: User Story 1 complete. Lookups workspace is fully navigable across desktop and mobile.

---

## Phase 4: User Story 2 - Organization Profile, Branches & Departments Management (Priority: P1)

**Goal**: Provide single-company profile management with locked base currency, branch types, hierarchical branches, and branch departments.

**Independent Test**: Can be verified by updating the single company profile, creating branches with unique codes, linking parent branches, building department trees, and confirming duplicate branch codes or circular parentage are strictly rejected.

### Tests for User Story 2 ⚠️
- [x] T013 [P] [US2] Create integration tests for company profile lock, branch code uniqueness, and department hierarchy in `src/test/foundation/organization.test.ts`

### Implementation for User Story 2
- [x] T014 [P] [US2] Implement Company Profile form screen with locked base currency display in `src/routes/lookups/organization/company.tsx`
- [x] T015 [P] [US2] Implement Branch Types CRUD management screen in `src/routes/lookups/organization/branch-types.tsx`
- [x] T016 [US2] Implement Branches list, hierarchy tree, and create/edit modal in `src/routes/lookups/organization/branches.tsx`
- [x] T017 [P] [US2] Implement Departments management screen with branch dependent selector in `src/routes/lookups/organization/departments.tsx`
- [x] T018 [P] [US2] Implement Business Activities list and company primary activity assignment in `src/routes/lookups/organization/business-activities.tsx`

**Checkpoint**: User Story 2 complete. Enterprise organization structure, branches, and departments are fully operational.

---

## Phase 5: User Story 3 - Warehouse Network, Zones & Hierarchical Storage Locations (Priority: P1)

**Goal**: Provision warehouses under branches, define functional zones, build multi-tier storage location trees (Aisle -> Rack -> Shelf -> Bin) with capacity limits, and configure environmental storage condition thresholds.

**Independent Test**: Can be verified by creating a warehouse under a branch, assigning status and negative stock policy, creating zones, building a nested location hierarchy, and verifying same-warehouse composite foreign key enforcement.

### Tests for User Story 3 ⚠️
- [x] T019 [P] [US3] Create integration tests for warehouse status lifecycle, location tree nesting, and storage conditions in `src/test/foundation/warehouse.test.ts`

### Implementation for User Story 3
- [x] T020 [P] [US3] Implement Warehouse Types CRUD screen in `src/routes/lookups/warehouse/types.tsx`
- [x] T021 [P] [US3] Implement Warehouse Statuses CRUD screen in `src/routes/lookups/warehouse/statuses.tsx`
- [x] T022 [US3] Implement Warehouses CRUD screen with branch selection, status badges, and negative stock policy toggle in `src/routes/lookups/warehouse/warehouses.tsx`
- [x] T023 [P] [US3] Implement Warehouse Zone Types CRUD screen in `src/routes/lookups/warehouse/zone-types.tsx`
- [x] T024 [US3] Implement Warehouse Zones CRUD screen with warehouse dependent selector in `src/routes/lookups/warehouse/zones.tsx`
- [x] T025 [P] [US3] Implement Location Types CRUD screen in `src/routes/lookups/warehouse/location-types.tsx`
- [x] T026 [US3] Implement Warehouse Storage Locations hierarchical tree table with capacity indicators and same-warehouse validation in `src/routes/lookups/warehouse/locations.tsx`
- [x] T027 [P] [US3] Implement Environmental Storage Conditions and warehouse threshold ranges screen in `src/routes/lookups/warehouse/storage-conditions.tsx`

**Checkpoint**: User Story 3 complete. Physical warehouse infrastructure and multi-tier location coordinates are functional.

---

## Phase 6: User Story 4 - Standardized Geography & Reusable Address Catalog (Priority: P2)

**Goal**: Maintain ISO countries, multi-tier administrative regions, normalized addresses with GPS coordinates, and primary address links for branches and warehouses.

**Independent Test**: Can be verified by creating countries with ISO-2/3 validation, building regional hierarchies, creating addresses with coordinate boundary validation, and linking typed addresses to branches and warehouses.

### Tests for User Story 4 ⚠️
- [x] T028 [P] [US4] Create integration tests for country ISO validation, regional hierarchy, and address coordinates in `src/test/foundation/geography.test.ts`

### Implementation for User Story 4
- [x] T029 [P] [US4] Implement Countries CRUD management screen with ISO code validation in `src/routes/lookups/geography/countries.tsx`
- [x] T030 [US4] Implement Administrative Regions management screen with Country -> Parent Region cascading selector in `src/routes/lookups/geography/regions.tsx`
- [x] T031 [P] [US4] Implement Address Types CRUD screen in `src/routes/lookups/geography/address-types.tsx`
- [x] T032 [US4] Implement Addresses catalog screen with GPS coordinate validation and branch/warehouse linking in `src/routes/lookups/geography/addresses.tsx`

**Checkpoint**: User Story 4 complete. Standardized geography and reusable physical addresses are active.

---

## Phase 7: User Story 5 - Standardized Units of Measure & High-Precision Conversions (Priority: P2)

**Goal**: Manage dimensional unit categories, enforce single base unit per category, and provide high-precision linear conversion factors with an interactive conversion calculator.

**Independent Test**: Can be verified by reviewing unit categories, adding units of measure with exact 12-decimal factors, verifying multiple base units per category are rejected, and computing conversions between compatible units.

### Tests for User Story 5 ⚠️
- [x] T033 [P] [US5] Create unit tests for base unit uniqueness and linear conversion arithmetic in `src/test/foundation/units.test.ts`

### Implementation for User Story 5
- [x] T034 [P] [US5] Implement Unit Categories CRUD management screen in `src/routes/lookups/measurements/categories.tsx`
- [x] T035 [US5] Implement Units of Measure CRUD screen with base unit badge, decimal precision, and linear conversion calculator widget in `src/routes/lookups/measurements/units.tsx`

**Checkpoint**: User Story 5 complete. Measurement units and conversions operate with zero mathematical rounding drift.

---

## Phase 8: User Story 6 - Multi-Currency Management & Historical Exchange Rates (Priority: P2)

**Goal**: Maintain ISO 4217 currencies and historical exchange rates with non-overlapping effective dates, providing deterministic point-in-time rate retrieval.

**Independent Test**: Can be verified by creating ISO currencies, adding exchange rates with date intervals, verifying overlapping intervals are rejected by GiST exclusion constraints, and querying rates for document dates.

### Tests for User Story 6 ⚠️
- [x] T036 [P] [US6] Create integration tests for ISO currency codes, exchange rate schedules, and GiST exclusion constraints in `src/test/foundation/currency.test.ts`

### Implementation for User Story 6
- [x] T037 [P] [US6] Implement Currencies CRUD screen with base currency indicator in `src/routes/lookups/financial/currencies.tsx`
- [x] T038 [US6] Implement Historical Currency Exchange Rates screen with currency pair filter and date range pickers in `src/routes/lookups/financial/exchange-rates.tsx`

**Checkpoint**: User Story 6 complete. Multi-currency foundation and historical exchange schedules are operational.

---

## Phase 9: User Story 7 - Tax Jurisdictions & Date-Effective Tax Rate Management (Priority: P2)

**Goal**: Define tax jurisdictions, statutory tax types, categories, and date-bracketed tax rates for point-in-time document tax calculations.

**Independent Test**: Can be verified by configuring tax jurisdictions, defining taxes, adding effective-dated tax rates, and confirming non-overlapping date enforcement and percentage limits [0, 100].

### Tests for User Story 7 ⚠️
- [x] T039 [P] [US7] Create integration tests for tax jurisdictions, statutory taxes, and date-effective tax rates in `src/test/foundation/tax.test.ts`

### Implementation for User Story 7
- [x] T040 [P] [US7] Implement Tax Types CRUD screen in `src/routes/lookups/financial/tax-types.tsx`
- [x] T041 [P] [US7] Implement Tax Categories CRUD screen in `src/routes/lookups/financial/tax-categories.tsx`
- [x] T042 [US7] Implement Tax Jurisdictions CRUD screen with country selection in `src/routes/lookups/financial/tax-jurisdictions.tsx`
- [x] T043 [US7] Implement Statutory Taxes CRUD screen with jurisdiction and tax category linking in `src/routes/lookups/financial/taxes.tsx`
- [x] T044 [US7] Implement Date-effective Tax Rates schedule screen with date interval validation in `src/routes/lookups/financial/tax-rates.tsx`

**Checkpoint**: User Story 7 complete. Statutory tax definitions and point-in-time rate schedules are operational.

---

## Phase 10: User Story 8 - Standard List, Search, Filter & Row Action Workflows (Priority: P3)

**Goal**: Standardize search debouncing, status filtering, column sorting, pagination, and safe deactivation flows across all 25 Lookups screens.

**Independent Test**: Can be verified by executing text searches, toggling active/inactive filters, sorting table headers, advancing pagination, and attempting to delete referenced records across all Lookups tables.

### Implementation for User Story 8
- [x] T045 [US8] Audit and verify search debouncing, status filters, and column sorting across all Lookups list views in `src/routes/lookups/**/*`
- [x] T046 [US8] Implement safe deactivation confirmation dialogs and foreign-key reference error alerts in `src/components/lookups/LookupDataTable.tsx`

**Checkpoint**: User Story 8 complete. All 25 Lookups management screens deliver a seamless, polished user experience.

---

## Phase 11: Polish & Verification

**Purpose**: System-wide test suite aggregation, reference seed verification, and full-stack production build validation.

- [x] T047 [P] Verify reference seed script execution and idempotency across repeated runs in `scripts/seed-foundation.ts`
- [x] T048 [P] Run unified Vitest test runner executing all foundation unit and integration test suites in `src/test/foundation/index.test.ts`
- [x] T049 Execute TypeScript type-check and full production build verification (`pnpm build`)
- [x] T050 [P] Create comprehensive Lookups architecture and user guide documentation in `docs/lookups-guide.md`

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    P1[Phase 1: Setup & UI Primitives] --> P2[Phase 2: Navigation Hub & Shell]
    P2 --> US1[Phase 3: US1 Lookups Navigation P1 🎯 MVP]
    P2 --> US2[Phase 4: US2 Organization & Branches P1]
    P2 --> US3[Phase 5: US3 Warehouse Topology P1]
    P2 --> US4[Phase 6: US4 Geography & Addresses P2]
    P2 --> US5[Phase 7: US5 Units & Measurements P2]
    P2 --> US6[Phase 8: US6 Currencies & Rates P2]
    P2 --> US7[Phase 9: US7 Taxes & Jurisdictions P2]
    US1 --> US8[Phase 10: US8 Table & Filter Polish P3]
    US2 --> US8
    US3 --> US8
    US4 --> US8
    US5 --> US8
    US6 --> US8
    US7 --> US8
    US8 --> Polish[Phase 11: Polish & Verification]
```

### Parallel Execution Opportunities

- **Phase 1 UI Components**: `T002`, `T003`, `T004`, and `T005` can be developed in parallel before finalizing `T006`.
- **Domain Screens (after Phase 2)**:
  - Phase 4 (Organization), Phase 5 (Warehouse), Phase 6 (Geography), Phase 7 (Units), Phase 8 (Currencies), and Phase 9 (Taxes) can be executed in parallel by different developers because their database models and server functions are already established.
- **Within Each Story**: Tests marked `[P]` can be authored in parallel with or prior to screen implementation.

---

## Implementation Strategy

### MVP Scope (Phases 1, 2, and 3)
1. Complete **Phase 1: Setup** (T001 - T006) to deliver reusable Lookups UI primitives (`LookupDataTable`, `LookupFormDialog`, `DependentSelect`).
2. Complete **Phase 2: Foundational** (T007 - T009) to establish the Lookups navigation menu and hub dashboard.
3. Complete **Phase 3: User Story 1** (T010 - T012) to verify full navigation and search discovery.
4. **VALIDATE MVP**: The Lookups hub is live, responsive, and ready to host domain CRUD screens.

### Incremental Delivery (Phases 4 through 10)
- **Increment 1**: Deliver Organization & Branches screens (US2 - T014 through T018).
- **Increment 2**: Deliver Warehouse Foundation screens (US3 - T020 through T027).
- **Increment 3**: Deliver Geography & Addresses screens (US4 - T029 through T032).
- **Increment 4**: Deliver Units & Measurements screens (US5 - T034 through T035).
- **Increment 5**: Deliver Currencies & Historical Rates screens (US6 - T037 through T038).
- **Increment 6**: Deliver Tax Jurisdictions & Rates screens (US7 - T040 through T044).
- **Increment 7**: Standardize Table Workflows & Soft Deactivation (US8 - T045 through T046).
- **Final Polish**: Run tests, seed verification, and production build (Phase 11 - T047 through T050).

