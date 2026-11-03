# Tasks: Store Management & Warehouse Assignment

**Input**: Design documents from `/specs/005-store-warehouse-assignment/`  
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)  
**Branch**: `005-store-warehouse-assignment`  

---

## Format: `[ID] [P?] [Story] Description with exact file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`, `[US4]`, `[US5]`, `[US6]`)
- Every task includes an explicit, concrete file path

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, directory structure, permission catalog registration, and screen navigation definitions.

- [X] T001 Create module directory structure for organization store module, schemas, services, components, and tests per implementation plan in `src/modules/organization/` and `src/tests/stores/`
- [X] T002 [P] Register 21 new store and warehouse permissions in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T003 [P] Register 6 new store and warehouse screens in `src/modules/rbac/registry/screens.registry.ts`
- [X] T004 Update role permissions matrix in `src/modules/rbac/registry/default-roles.ts` to assign new store permissions to Super Admin, Branch Manager, and Store Manager roles

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema evolution, Prisma migrations, PostgreSQL partial unique indexes, RLS policies, and seeder execution.

**⚠️ CRITICAL**: Must complete before any user story implementation can begin.

- [X] T005 Update `prisma/schema.prisma` with `StoreType` and `AssignmentApprovalStatus` enums, `is_central` on `Warehouse`, evolved `Store` model, `StoreWarehouse` model, and `WarehouseServiceBranch` model
- [X] T006 Create and apply Prisma migration `20261104000000_store_management_foundation/migration.sql` with evolved stores, warehouse_service_branches, and store_warehouses tables
- [X] T007 Apply PostgreSQL partial unique indexes (`uq_store_default_sales_source`, `uq_store_default_fulfillment_source`, `uq_store_default_replenishment_source`) and check constraints in `prisma/migrations/20261104000000_store_management_foundation/migration.sql`
- [X] T008 [P] Apply PostgreSQL Row-Level Security (RLS) policies for `stores`, `store_warehouses`, and `warehouse_service_branches` in `prisma/migrations/20261104000001_stores_rls_policies/migration.sql`
- [X] T009 Run database seeder scripts to populate permissions and screens catalog via `scripts/seed-permissions.ts` and `scripts/seed-modules-screens.ts`

**Checkpoint**: Foundation ready — database tables, indexes, RLS policies, and permission catalog in place.

---

## Phase 3: User Story 1 - Enterprise Store Master & Operational Profile Management (Priority: P1) 🎯 MVP

**Goal**: Establish physical and logical stores bound to active branches with unique store codes per branch, store types, currency binding, and operational toggles.

**Independent Test**: Create a store under an active branch, verify duplicate code rejection within branch, verify same code permitted in another branch, and view store profile in the directory.

### Tests for User Story 1

- [X] T010 [P] [US1] Unit and integration tests for store creation, code uniqueness per branch, and branch validation in `src/tests/stores/store-crud.test.ts`

### Implementation for User Story 1

- [X] T011 [P] [US1] Create Zod validation schemas and TypeScript types in `src/modules/organization/schemas/store.schema.ts` and `src/modules/organization/types/store.types.ts`
- [X] T012 [US1] Implement `stores.service.ts` with store creation, branch verification, duplicate checks, update logic, and audit logging in `src/modules/organization/services/stores.service.ts`
- [X] T013 [US1] Implement TanStack Start Server Functions (`getStoresServerFn`, `getStoreByIdServerFn`, `createStoreServerFn`, `updateStoreServerFn`) with permission guards in `src/modules/organization/api/stores.server.ts`
- [X] T014 [P] [US1] Implement Zustand store filter state in `src/modules/organization/stores/store-filter.store.ts` and React Query hooks in `src/modules/organization/hooks/useStores.ts`
- [X] T015 [P] [US1] Implement Store Table component with search, branch filter, type filter, status badge, and pagination in `src/modules/organization/components/StoreListTable.tsx`
- [X] T016 [P] [US1] Implement Create/Edit Store modal dialog with React Hook Form and Zod validation in `src/modules/organization/components/StoreFormDialog.tsx`
- [X] T017 [US1] Implement TanStack Router route for Store List in `src/routes/lookups/organization/stores.tsx`

**Checkpoint**: User Story 1 fully functional and testable independently. Stores can be created, edited, filtered, and listed.

---

## Phase 4: User Story 2 - Multi-Warehouse Capability Assignment & Priority Routing (Priority: P1)

**Goal**: Associate multiple warehouses with stores with independent capability flags (`can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`), priorities, and date ranges.

**Independent Test**: Link local and central warehouses to a store, toggle distinct capabilities and priorities, and verify the capability matrix correctly gates operational queries.

### Tests for User Story 2

- [X] T018 [P] [US2] Unit and integration tests for warehouse assignment, capability toggles, priority ordering, and date validation in `src/tests/stores/warehouse-assignment.test.ts`

### Implementation for User Story 2

- [X] T019 [P] [US2] Create Zod schemas and TypeScript types for warehouse assignment in `src/modules/organization/schemas/store-warehouse.schema.ts` and `src/modules/organization/types/store-warehouse.types.ts`
- [X] T020 [US2] Implement assignment creation, capability update, priority management, and date validation in `src/modules/organization/services/store-warehouses.service.ts`
- [X] T021 [US2] Implement TanStack Start Server Functions (`getStoreWarehousesServerFn`, `assignWarehouseServerFn`, `updateAssignmentCapabilitiesServerFn`, `deactivateAssignmentServerFn`) in `src/modules/organization/api/store-warehouses.server.ts`
- [X] T022 [P] [US2] Implement React Query hooks for warehouse assignments in `src/modules/organization/hooks/useStoreWarehouses.ts`
- [X] T023 [US2] Implement Warehouse Assignment matrix component with capability toggles, priority input, and effective date picker in `src/modules/organization/components/WarehouseAssignmentMatrix.tsx`
- [X] T024 [US2] Implement Store Details screen route integrating General Info and Warehouse Assignment tabs in `src/routes/lookups/organization/stores.$storeId.tsx`

**Checkpoint**: User Stories 1 and 2 functional. Stores have associated warehouses with explicit capability toggles and priority rankings.

---

## Phase 5: User Story 3 - Default Operational Source Governance (Priority: P1)

**Goal**: Enforce exactly one active approved default sales source (`can_sell = true`), one fulfillment source, and one replenishment source with atomic database switching.

**Independent Test**: Set Warehouse A as default sales source, promote Warehouse B, verify Warehouse A's default is atomically cleared, and verify assigning a warehouse without `can_sell` is rejected.

### Tests for User Story 3

- [X] T025 [P] [US3] Unit and database transaction tests for single default source enforcement and atomic promotion in `src/tests/stores/default-sources.test.ts`

### Implementation for User Story 3

- [X] T026 [US3] Implement atomic transactional default source promotion logic and capability checks in `src/modules/organization/services/store-warehouses.service.ts`
- [X] T027 [US3] Implement `setDefaultSourcesServerFn` Server Function with audit logging in `src/modules/organization/api/store-warehouses.server.ts`
- [X] T028 [US3] Implement Default Sources selection UI component with radio badges and capability validation in `src/modules/organization/components/DefaultSourcesSelector.tsx`
- [X] T029 [US3] Implement operational helper query `getSellableWarehousesForStore` in `src/modules/organization/services/stores.service.ts` exposing prioritized sellable sources for POS checkout

**Checkpoint**: User Stories 1, 2, and 3 functional. Stores have deterministic default sources enforced at the database level.

---

## Phase 6: User Story 4 - Central Warehouse Service Authorization & Cross-Branch Approval Workflow (Priority: P2)

**Goal**: Govern branch access to company-level Central Warehouses and handle approval workflows for cross-branch store assignments with anti-self-approval enforcement.

**Independent Test**: Request Central WH access for a branch, approve via logistics director, assign Central WH to a branch store, review cross-branch approval inbox, and reject self-approval.

### Tests for User Story 4

- [X] T030 [P] [US4] Integration and approval policy tests for Central Warehouse service access, cross-branch assignment approvals, and anti-self-approval enforcement in `src/tests/stores/cross-branch-approval.test.ts`

### Implementation for User Story 4

- [X] T031 [P] [US4] Create Zod schemas and types for warehouse service branches in `src/modules/warehouse/schemas/service-branches.schema.ts` and `src/modules/warehouse/types/service-branches.types.ts`
- [X] T032 [US4] Implement `service-branches.service.ts` for service requests, approval, rejection, and active store dependency checks in `src/modules/warehouse/services/service-branches.service.ts`
- [X] T033 [US4] Implement assignment review service in `src/modules/organization/services/store-warehouses.service.ts` validating separation of duties against `ApprovalPolicy`
- [X] T034 [US4] Implement Server Functions (`requestWarehouseServiceServerFn`, `reviewWarehouseServiceServerFn`, `reviewAssignmentServerFn`) in `src/modules/warehouse/api/service-branches.server.ts` and `src/modules/organization/api/store-warehouses.server.ts`
- [X] T035 [P] [US4] Implement Assignment Approval Inbox component with pending list, requested capabilities, and rejection reason modal in `src/modules/organization/components/AssignmentApprovalList.tsx`
- [X] T036 [P] [US4] Implement Central Warehouse Service Branches component in `src/modules/warehouse/components/WarehouseServiceBranches.tsx`
- [X] T037 [US4] Implement routes for Assignment Approvals (`src/routes/lookups/organization/stores.approvals.tsx`) and Central Warehouse Service Management (`src/routes/lookups/warehouse/service-branches.tsx`)

**Checkpoint**: User Stories 1 through 4 functional. Cross-branch warehouse access and Central Warehouse service relationships are governed by explicit approval workflows.

---

## Phase 7: User Story 5 - Store Operational Lifecycle & Dependency-Aware Deactivation (Priority: P2)

**Goal**: Provide controlled store activation, deactivation, and reactivation with pre-flight checks verifying open orders and POS sessions while safeguarding historical records.

**Independent Test**: Deactivate an active store after verifying no pending orders, verify POS rejects sales from inactive store, verify historical records remain intact, and reactivate.

### Tests for User Story 5

- [X] T038 [P] [US5] Integration tests for dependency-aware deactivation, inactive store sale blocking, historical preservation, and reactivation in `src/tests/stores/store-lifecycle.test.ts`

### Implementation for User Story 5

- [X] T039 [US5] Implement pre-flight operational dependency validation (open orders, active restaurant tables, dependent warehouse services) in `src/modules/organization/services/stores.service.ts`
- [X] T040 [US5] Implement `updateStoreStatusServerFn` with audit trail recording in `src/modules/organization/api/stores.server.ts`
- [X] T041 [US5] Implement Deactivate/Reactivate confirmation modal with reason input and validation warnings in `src/modules/organization/components/StoreStatusDialog.tsx`

**Checkpoint**: User Stories 1 through 5 functional. Stores can transition through operational lifecycles safely without breaking historical transactions.

---

## Phase 8: User Story 6 - Assignment Audit History & Operational Visibility (Priority: P3)

**Goal**: Capture immutable audit logs for all store updates, capability changes, default shifts, and approvals with structured field diffs and operational visibility.

**Independent Test**: Execute capability edits and approvals, inspect audit history tab on store details, and verify actor, timestamp, old values, and new values match.

### Tests for User Story 6

- [X] T042 [P] [US6] Unit tests verifying security audit log emission for all store and assignment mutations in `src/tests/stores/store-audit.test.ts`

### Implementation for User Story 6

- [X] T043 [US6] Implement audit trail query service in `src/modules/organization/services/stores.service.ts` fetching `security_audit_logs` filtered by target store ID
- [X] T044 [US6] Implement `getStoreAuditHistoryServerFn` in `src/modules/organization/api/stores.server.ts`
- [X] T045 [US6] Implement Store Audit History tab component in `src/modules/organization/components/StoreAuditHistoryTab.tsx` displaying timeline, actor names, and formatted JSON diffs

**Checkpoint**: All user stories functional. Full operational transparency, audit logging, and change tracking active.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Row-Level Security verification, localization, full regression test execution, and quickstart validation.

- [X] T046 [P] End-to-end Row-Level Security (RLS) integration tests verifying branch and warehouse scope enforcement in `src/tests/stores/store-rls.test.ts`
- [X] T047 [P] Verify and update bilingual English/Arabic localization strings for stores and assignments in `src/locales/en/translation.json` and `src/locales/ar/translation.json`
- [X] T048 Run full test suite (`pnpm test src/tests/stores`) and verify TypeScript compilation (`pnpm typecheck`)
- [X] T049 Run quickstart validation script per `quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    P1[Phase 1: Setup] --> P2[Phase 2: Foundational]
    P2 --> P3[Phase 3: US1 - Store Master MVP]
    P3 --> P4[Phase 4: US2 - Multi-Warehouse Assignment]
    P4 --> P5[Phase 5: US3 - Default Sources]
    P2 --> P6[Phase 6: US4 - Central WH & Approvals]
    P3 --> P7[Phase 7: US5 - Lifecycle & Deactivation]
    P4 --> P8[Phase 8: US6 - Audit History]
    P5 & P6 & P7 & P8 --> P9[Phase 9: Polish & Cross-Cutting]
```

- **Setup (Phase 1)**: Can start immediately.
- **Foundational (Phase 2)**: Depends on Setup; BLOCKS all user story phases.
- **User Story 1 (Phase 3)**: Depends on Foundational completion. Serves as MVP.
- **User Story 2 (Phase 4)**: Depends on User Story 1.
- **User Story 3 (Phase 5)**: Depends on User Story 2.
- **User Story 4 (Phase 6)**: Can proceed in parallel with US2/US3 after Foundational is complete.
- **User Story 5 (Phase 7)**: Depends on User Story 1.
- **User Story 6 (Phase 8)**: Depends on User Story 2.
- **Polish (Phase 9)**: Runs after all user stories are complete.

---

## Parallel Execution Opportunities

### Parallel Opportunities within Foundational Phase
- `T002` (Permissions Catalog) and `T003` (Screens Registry) can run in parallel.
- `T007` (Partial Unique Indexes) and `T008` (RLS Policies) can run in parallel after `T006`.

### Parallel Opportunities across User Stories (Multi-Developer Strategy)
- **Developer 1**: US1 (Store Master MVP) → US2 (Warehouse Assignments) → US3 (Default Sources)
- **Developer 2**: US4 (Central Warehouse Service Authorization & Approvals)
- **Developer 3**: US5 (Lifecycle & Deactivation) & US6 (Audit History)

---

## Implementation Strategy: MVP First

1. **Step 1**: Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. **Step 2**: Implement Phase 3 (User Story 1 - Store Master).
3. **Step 3**: Validate User Story 1 independently (`pnpm test src/tests/stores/store-crud.test.ts`). This yields a fully operational, testable Store Master MVP.
4. **Step 4**: Layer in Phase 4 (Warehouse Assignments) and Phase 5 (Default Sources).
5. **Step 5**: Layer in Phase 6 (Central WH Approvals), Phase 7 (Lifecycle), and Phase 8 (Audit).
6. **Step 6**: Execute Phase 9 (Polish, RLS tests, localization, type check).

