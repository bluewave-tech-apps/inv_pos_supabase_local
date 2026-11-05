# Tasks: Inventory Items & Multi-Warehouse Tracking Module

**Input**: Design documents from `/specs/006-inventory-items-tracking/`  
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)  
**Branch**: `006-inventory-items-tracking`  

---

## Format: `[ID] [P?] [Story] Description with exact file path`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`, `[US4]`, `[US5]`, `[US6]`, `[US7]`, `[US8]`)
- Every task includes an explicit, concrete file path

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, directory structure creation, permission catalog registration, screen navigation definitions, and default role assignment matrix.

- [X] T001 Create module directory structure for inventory items tracking module, schemas, services, queries, components, and tests per implementation plan in `src/modules/inventory/` and `src/test/inventory/`
- [X] T002 [P] Register 12 new inventory items, warehouse, reorder, storage, batch, serial, document, and audit permissions in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T003 [P] Register 5 new inventory screens (Inventory Items Directory, Item Detail Management, Central Batches, Enterprise Serials, Inventory Audit) in `src/modules/rbac/registry/screens.registry.ts`
- [X] T004 Update role permissions matrix in `src/modules/rbac/registry/default-roles.ts` to assign new inventory permissions to Super Admin, Branch Manager, Warehouse Manager, and Inventory Controller roles

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema evolution, Prisma migrations, PostgreSQL check constraints, partial unique indexes, RLS policies, seeders, and core audit logging service.

**⚠️ CRITICAL**: Must complete before any user story implementation can begin.

- [X] T005 Update `prisma/schema.prisma` with 7 new enums (`InventoryItemStatus`, `TrackingIssueStrategy`, `ReorderPlanningMethod`, `StorageConstraintScope`, `BatchStatus`, `SerialNumberStatus`, `DocumentCategory`) and 10 models (`InventoryItem`, `InventoryItemTrackingPolicy`, `InventoryItemWarehouseSetting`, `InventoryReorderPolicy`, `InventoryReorderPolicyHistory`, `InventoryItemStorageConstraint`, `InventoryBatch`, `InventorySerialNumber`, `InventoryItemDocument`, `InventoryItemAuditLog`) plus relations to `Company`, `ProductVariant`, `UnitOfMeasure`, `Warehouse`, `WarehouseLocation`, `Employee`
- [X] T006 Create and apply Prisma migration `prisma/migrations/20261105000000_inventory_items_tracking_foundation/migration.sql` with 10 inventory tracking tables and relations
- [X] T007 Apply PostgreSQL check constraints and partial unique indexes (`uq_inventory_item_default_warehouse`, `uq_reorder_policy_company_default`, `uq_reorder_policy_warehouse_override`, `chk_reorder_quantities_positive`, `chk_reorder_math_range`, `chk_fefo_requires_batch_and_expiry`, `chk_batch_expiry_after_mfg`, `chk_temp_range`, `chk_humidity_range`, `chk_qty_range`, `chk_scope_validity`, `uq_storage_item_default`, `uq_storage_warehouse_override`, `uq_storage_location_override`) in `prisma/migrations/20261105000000_inventory_items_tracking_foundation/migration.sql`
- [X] T008 [P] Apply PostgreSQL Row-Level Security (RLS) policies for all 10 inventory tables, enforcing company isolation, warehouse/branch scopes, and append-only immutability for audit logs in `prisma/migrations/20261105000001_inventory_items_rls/migration.sql`
- [X] T009 Run database seeders to populate new permissions and screen catalog via `scripts/seed-permissions.ts` and `scripts/seed-modules-screens.ts`
- [X] T010 [P] Implement core audit logging helper service `inventory-audit.service.ts` for recording immutable JSONB before/after snapshots in `src/modules/inventory/services/inventory-audit.service.ts`
- [X] T011 [P] Configure Supabase Storage private bucket `inventory-documents` initialization script in `scripts/setup-inventory-storage-bucket.ts`

**Checkpoint**: Foundation ready — database tables, partial unique indexes, RLS policies, permission catalog, and audit infrastructure in place.

---

## Phase 3: User Story 1 - Inventory Item Master Creation & Optional Variant Stock Tracking (Priority: P1) 🎯 MVP

**Goal**: Establish authoritative inventory item master records bound 1:1 to stockable product variants with unique inventory codes and stock UOMs; reject non-stock/service variants; prevent duplicate items in the same company; manage status lifecycle (`ACTIVE`, `INACTIVE`, `ARCHIVED`).

**Independent Test**: Create an inventory item for a stockable variant, verify rejection of non-stock variants, verify duplicate rejection within the company, and test deactivation/archiving lifecycle rules.

### Tests for User Story 1

- [X] T012 [P] [US1] Unit and integration tests for inventory item creation, stockable variant validation, duplicate rejection, and status lifecycle in `src/test/inventory/inventory-items.spec.ts`

### Implementation for User Story 1

- [X] T013 [P] [US1] Create Zod validation schemas and TypeScript types in `src/modules/inventory/schemas/inventory-item.schema.ts` and `src/modules/inventory/types/inventory-items.types.ts` matching `contracts/inventory-items-api.contract.ts`
- [X] T014 [US1] Implement `inventory-items.service.ts` with item CRUD, stockable product variant verification, duplicate item check, UOM validation, deactivation/archiving rules, and audit logging in `src/modules/inventory/services/inventory-items.service.ts`
- [X] T015 [US1] Implement TanStack Start Server Functions (`getInventoryItemsServerFn`, `getInventoryItemByIdServerFn`, `createInventoryItemServerFn`, `updateInventoryItemServerFn`, `archiveInventoryItemServerFn`) with permission guards in `src/modules/inventory/api/inventory-items.server.ts`
- [X] T016 [P] [US1] Implement Zustand store for item directory filters, search, and pagination in `src/modules/inventory/stores/inventory-items.store.ts` and React Query hooks in `src/modules/inventory/queries/useInventoryItems.ts`
- [X] T017 [P] [US1] Implement Inventory Items Master Table component with TanStack Table, search, variant badges, status filters, and pagination in `src/modules/inventory/components/InventoryItemsTable.tsx`
- [X] T018 [P] [US1] Implement Create/Edit Inventory Item modal dialog with React Hook Form and Zod validation in `src/modules/inventory/components/InventoryItemForm.tsx`
- [X] T019 [US1] Implement TanStack Router route for inventory items master directory in `src/routes/inventory/index.tsx`
- [X] T020 [US1] Implement TanStack Router route for inventory item details shell and general info tab in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Story 1 fully functional and testable independently. Master inventory items can be created, edited, filtered, archived, and inspected.

---

## Phase 4: User Story 2 - Multi-Warehouse Operational Capability & Default Assignment (Priority: P1)

**Goal**: Assign inventory items to authorized warehouses with independent capability toggles (`is_receiving_allowed`, `is_issuing_allowed`, `is_transfer_allowed`, `is_purchasing_allowed`), atomic default warehouse promotion via PostgreSQL partial unique index, and service branch boundary validation.

**Independent Test**: Assign an item to two warehouses, toggle distinct capabilities, designate one as default, verify atomic clearing of previous default, and attempt cross-company or unauthorized warehouse assignment (verifying rejection).

### Tests for User Story 2

- [X] T021 [P] [US2] Unit and integration tests for warehouse assignment, capability toggles, service branch validation, and atomic default warehouse promotion in `src/test/inventory/inventory-warehouse-settings.spec.ts`

### Implementation for User Story 2

- [X] T022 [P] [US2] Create Zod schemas and TypeScript types for warehouse settings in `src/modules/inventory/schemas/inventory-warehouse.schema.ts` and `src/modules/inventory/types/inventory-warehouse.types.ts` matching `contracts/inventory-warehouse-settings-api.contract.ts`
- [X] T023 [US2] Implement assignment creation, capability updates, branch authorization check via `warehouse_service_branches`, and atomic default promotion transaction in `src/modules/inventory/services/inventory-warehouse.service.ts`
- [X] T024 [US2] Implement TanStack Start Server Functions (`getWarehouseSettingsServerFn`, `assignWarehouseServerFn`, `updateWarehouseCapabilitiesServerFn`, `setDefaultWarehouseServerFn`, `removeWarehouseAssignmentServerFn`) in `src/modules/inventory/api/inventory-warehouse.server.ts`
- [X] T025 [P] [US2] Implement React Query hooks for warehouse assignments in `src/modules/inventory/queries/useInventoryWarehouses.ts`
- [X] T026 [P] [US2] Implement Warehouse Assignment Matrix component with capability switches, default warehouse radio button, and status badges in `src/modules/inventory/components/WarehouseAssignmentMatrix.tsx`
- [X] T027 [US2] Integrate Warehouse Assignment tab into item details route in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1 and 2 functional. Items are mapped to multiple warehouses with operational capabilities and an unambiguous default warehouse.

---

## Phase 5: User Story 3 - Multi-Tier Reorder Policy Governance & Replenishment Planning (Priority: P1)

**Goal**: Establish hierarchical reorder policies (Warehouse Override > Company Default > Unconfigured), enforce mathematical parameter range constraints (`min_stock <= reorder_point <= max_stock`) and non-negative quantities, ensure sub-20ms resolution queries, and log immutable version history in `inventory_reorder_policy_history`.

**Independent Test**: Define a company default reorder policy, add a warehouse override with higher safety stock, verify the override takes precedence for that warehouse while other warehouses inherit company defaults, and verify mathematical range error upon invalid threshold inputs.

### Tests for User Story 3

- [X] T028 [P] [US3] Unit and integration tests for reorder policy creation, range validation (`min <= reorder_point <= max`), hierarchical fallback resolution, and history logging in `src/test/inventory/inventory-reorder-policies.spec.ts`

### Implementation for User Story 3

- [X] T029 [P] [US3] Create Zod schemas and TypeScript types for reorder policies in `src/modules/inventory/schemas/inventory-reorder.schema.ts` and `src/modules/inventory/types/inventory-reorder.types.ts` matching `contracts/inventory-reorder-policies-api.contract.ts`
- [X] T030 [US3] Implement reorder policy service with upsert for company default and warehouse overrides, range validation, sub-20ms resolution algorithm, and history snapshot logging in `src/modules/inventory/services/inventory-reorder.service.ts`
- [X] T031 [US3] Implement TanStack Start Server Functions (`getReorderPoliciesServerFn`, `resolveEffectiveReorderPolicyServerFn`, `upsertReorderPolicyServerFn`, `deleteReorderPolicyServerFn`, `getReorderPolicyHistoryServerFn`) in `src/modules/inventory/api/inventory-reorder.server.ts`
- [X] T032 [P] [US3] Implement React Query hooks for reorder policies and resolution queries in `src/modules/inventory/queries/useInventoryReorder.ts`
- [X] T033 [P] [US3] Implement Reorder Policy Editor component with Min/Max/Safety inputs, planning method selector, and history diff viewer in `src/modules/inventory/components/ReorderPolicyEditor.tsx`
- [X] T034 [US3] Integrate Reorder Policies tab into item details route in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1, 2, and 3 functional. Replenishment parameters are deterministically resolved with sub-20ms performance and tamper-proof history.

---

## Phase 6: User Story 4 - Hierarchical Storage & Environmental Constraints (Priority: P2)

**Goal**: Manage 3-tier physical and environmental storage constraints (Location Override > Warehouse Override > Item Default), validate that location constraints belong to the specified warehouse, enforce temperature/humidity/weight envelopes, and identify origin levels during resolution.

**Independent Test**: Set an item default temperature range (2°C - 8°C), create a warehouse override, add a bin location override, verify hierarchical resolution returns bin values, and verify rejection when minimum temperature exceeds maximum.

### Tests for User Story 4

- [X] T035 [P] [US4] Unit and integration tests for 3-tier storage constraint resolution, location validity check, and environmental range checks in `src/test/inventory/inventory-storage-constraints.spec.ts`

### Implementation for User Story 4

- [X] T036 [P] [US4] Create Zod schemas and TypeScript types for storage constraints in `src/modules/inventory/schemas/inventory-storage.schema.ts` and `src/modules/inventory/types/inventory-storage.types.ts` matching `contracts/inventory-storage-constraints-api.contract.ts`
- [X] T037 [US4] Implement storage constraint service with 3-tier resolution algorithm, location ownership verification, range validation, and audit recording in `src/modules/inventory/services/inventory-storage.service.ts`
- [X] T038 [US4] Implement TanStack Start Server Functions (`getStorageConstraintsServerFn`, `resolveEffectiveStorageConstraintsServerFn`, `upsertStorageConstraintServerFn`, `deleteStorageConstraintServerFn`) in `src/modules/inventory/api/inventory-storage.server.ts`
- [X] T039 [P] [US4] Implement React Query hooks for storage constraints in `src/modules/inventory/queries/useInventoryStorage.ts`
- [X] T040 [P] [US4] Implement Storage Constraint Modal & Matrix component showing effective rules with origin badges in `src/modules/inventory/components/StorageConstraintModal.tsx`
- [X] T041 [US4] Integrate Storage Constraints tab into item details route in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1 through 4 functional. Storage environments and physical handling bounds are validated across item, warehouse, and location tiers.

---

## Phase 7: User Story 5 - Batch/Lot Tracking, Shelf-Life & Strategic Issue Governance (Priority: P2)

**Goal**: Configure tracking policies (enforcing that `FEFO` issue strategy mandates both batch and expiry tracking), register batches with manufacture and expiry dates (`expiry_date >= manufacture_date`), manage quarantine/recall statuses, and strictly prohibit issuing expired or recalled lots.

**Independent Test**: Enable batch/expiry tracking with FEFO strategy, register a batch with valid dates, attempt creating a batch where expiry is earlier than manufacture date (verifying rejection), flag batch as `EXPIRED` or `RECALLED`, and verify issue blocking.

### Tests for User Story 5

- [X] T042 [P] [US5] Unit and integration tests for tracking policy validation (FEFO rule), batch creation, expiry date checks, and issue blocking on expired/recalled lots in `src/test/inventory/inventory-batches.spec.ts`

### Implementation for User Story 5

- [X] T043 [P] [US5] Create Zod schemas and TypeScript types for tracking policies and batches in `src/modules/inventory/schemas/inventory-tracking.schema.ts` and `src/modules/inventory/types/inventory-tracking.types.ts` matching `contracts/inventory-tracking-api.contract.ts`
- [X] T044 [US5] Implement tracking policy and batch management service with FEFO verification, batch receipt, status transition, and active lot validation in `src/modules/inventory/services/inventory-batch.service.ts`
- [X] T045 [US5] Implement TanStack Start Server Functions (`updateTrackingPolicyServerFn`, `getBatchesServerFn`, `createBatchServerFn`, `updateBatchStatusServerFn`, `getAvailableBatchesForIssueServerFn`) in `src/modules/inventory/api/inventory-tracking.server.ts`
- [X] T046 [P] [US5] Implement React Query hooks for tracking policies and batch operations in `src/modules/inventory/queries/useInventoryBatches.ts`
- [X] T047 [P] [US5] Implement Tracking Policy Settings component with issue strategy dropdown and shelf-life input in `src/modules/inventory/components/TrackingPolicySettings.tsx`
- [X] T048 [P] [US5] Implement Batch Registry Table component with status badges, quarantine actions, and expiry alerts in `src/modules/inventory/components/BatchRegistryTable.tsx`
- [X] T049 [US5] Implement Central Batches & Lots monitoring route in `src/routes/inventory/batches.tsx` and integrate Batch tab into `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1 through 5 functional. Regulated goods have verifiable batch identities, expiration controls, and automated issue blocking.

---

## Phase 8: User Story 6 - Serial Number Registration & Enterprise-Wide Uniqueness (Priority: P2)

**Goal**: Register individual serial numbers with enterprise-wide uniqueness enforced by `(company_id, serial_number) UNIQUE`, validate optional batch parent association, and govern 6-stage lifecycle transitions (`REGISTERED` → `IN_STOCK` → `RESERVED` → `ISSUED` → `RETURNED` → `DEFECTIVE`).

**Independent Test**: Register unique serial numbers, attempt to register an identical serial number for a different variant in the same company (verifying rejection), link a serial to a parent batch, and execute valid status transitions.

### Tests for User Story 6

- [X] T050 [P] [US6] Unit and integration tests for enterprise-wide serial uniqueness rejection across variants, batch link validation, and lifecycle state transitions in `src/test/inventory/inventory-serial-numbers.spec.ts`

### Implementation for User Story 6

- [X] T051 [P] [US6] Create Zod schemas and TypeScript types for serial number registration and status transitions in `src/modules/inventory/schemas/inventory-serial.schema.ts` and `src/modules/inventory/types/inventory-serial.types.ts` matching `contracts/inventory-tracking-api.contract.ts`
- [X] T052 [US6] Implement serial number service with bulk registration, duplicate detection, batch parent validation, and lifecycle state transition handling in `src/modules/inventory/services/inventory-serial.service.ts`
- [X] T053 [US6] Implement TanStack Start Server Functions (`getSerialNumbersServerFn`, `registerSerialNumbersServerFn`, `updateSerialStatusServerFn`, `lookupSerialServerFn`) in `src/modules/inventory/api/inventory-serials.server.ts`
- [X] T054 [P] [US6] Implement React Query hooks for serial number queries and mutations in `src/modules/inventory/queries/useInventorySerials.ts`
- [X] T055 [P] [US6] Implement Serial Registry Table and registration modal with barcode scanner support and lifecycle timeline in `src/modules/inventory/components/SerialRegistryTable.tsx`
- [X] T056 [US6] Implement Enterprise Serial Tracking view route in `src/routes/inventory/serials.tsx` and integrate Serial tab into `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1 through 6 functional. Serialized units maintain end-to-end chain of custody with guaranteed company-wide uniqueness.

---

## Phase 9: User Story 7 - Digital Document Attachments & Storage Compliance (Priority: P3)

**Goal**: Upload and associate compliance certificates, MSDS sheets, and user manuals backed by Supabase Storage (`inventory-documents` bucket) with metadata tracked in PostgreSQL, certificate renewal notices, and signed download URLs.

**Independent Test**: Upload a compliance PDF document to an item, verify file storage in Supabase Storage, verify metadata in `inventory_item_documents`, generate a signed download URL, and test expired certificate renewal warning.

### Tests for User Story 7

- [X] T057 [P] [US7] Unit and integration tests for document metadata creation, expiration date tracking, and signed URL generation in `src/test/inventory/inventory-documents.spec.ts`

### Implementation for User Story 7

- [X] T058 [P] [US7] Create Zod schemas and TypeScript types for document attachments in `src/modules/inventory/schemas/inventory-documents.schema.ts` and `src/modules/inventory/types/inventory-documents.types.ts` matching `contracts/inventory-documents-api.contract.ts`
- [X] T059 [US7] Implement document service with Supabase Storage upload, metadata persistence, expiration detection, and signed URL creation in `src/modules/inventory/services/inventory-documents.service.ts`
- [X] T060 [US7] Implement TanStack Start Server Functions (`getItemDocumentsServerFn`, `uploadItemDocumentServerFn`, `deleteItemDocumentServerFn`, `getDocumentDownloadUrlServerFn`) in `src/modules/inventory/api/inventory-documents.server.ts`
- [X] T061 [P] [US7] Implement React Query hooks for document attachments in `src/modules/inventory/queries/useInventoryDocuments.ts`
- [X] T062 [P] [US7] Implement Compliance Document List component with upload dialog, expiration badges, and secure download links in `src/modules/inventory/components/ComplianceDocumentList.tsx`
- [X] T063 [US7] Integrate Compliance Documents tab into item details route in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: User Stories 1 through 7 functional. Compliance and safety documents are securely uploaded, audited, and accessible.

---

## Phase 10: User Story 8 - Immutable Audit Trails & Granular ABAC Scoping (Priority: P3)

**Goal**: Record and query immutable before/after change logs across inventory items, reorder policies, warehouse assignments, and storage constraints; enforce company, branch, and warehouse scoping across all inventory APIs via PostgreSQL RLS.

**Independent Test**: Perform modifications across reorder policies and warehouse settings, query `inventory_item_audit_logs` to confirm old/new JSONB snapshots, attempt direct UPDATE/DELETE on audit logs (verifying database rejection), and test cross-company tenant isolation.

### Tests for User Story 8

- [X] T064 [P] [US8] Integration tests verifying PostgreSQL RLS enforcement across company and warehouse boundaries, and audit log immutability (block UPDATE/DELETE) in `src/test/inventory/inventory-audit-rls.spec.ts`

### Implementation for User Story 8

- [X] T065 [P] [US8] Create Zod schemas and TypeScript types for audit log queries in `src/modules/inventory/schemas/inventory-audit.schema.ts` and `src/modules/inventory/types/inventory-audit.types.ts`
- [X] T066 [US8] Implement audit log query service and ABAC scope enforcement helper in `src/modules/inventory/services/inventory-audit-query.service.ts`
- [X] T067 [US8] Implement TanStack Start Server Function `getInventoryAuditLogsServerFn` with permission guards in `src/modules/inventory/api/inventory-audit.server.ts`
- [X] T068 [P] [US8] Implement React Query hooks for audit trail queries in `src/modules/inventory/queries/useInventoryAudit.ts`
- [X] T069 [P] [US8] Implement Item Audit History viewer component displaying JSONB diffs, actor details, and timestamps in `src/modules/inventory/components/InventoryAuditHistoryTable.tsx`
- [X] T070 [US8] Integrate Audit History tab into item details route in `src/routes/inventory/$itemId.tsx`

**Checkpoint**: All 8 User Stories functional. Auditing is immutable and tamper-proof; tenant and facility boundaries are strictly enforced.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: Navigation integration, module barrel exports, quickstart verification, performance benchmark validation, and final test suite run.

- [X] T071 [P] Update navigation sidebar and breadcrumbs to include new Inventory Items, Batches, and Serials routes in `src/components/layout/Sidebar.tsx`
- [X] T072 [P] Export inventory schemas, types, and server functions from module index in `src/modules/inventory/index.ts`
- [X] T073 Execute quickstart walkthrough verification per `specs/006-inventory-items-tracking/quickstart.md`
- [X] T074 Run full automated test suite for inventory module with Vitest (`pnpm vitest run src/test/inventory`)
- [X] T075 Verify reorder policy resolution performance benchmark (< 20ms) and storage constraint resolution in `src/test/inventory/inventory-reorder-policies.spec.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 — **BLOCKS all user stories**.
- **User Stories (Phase 3+)**: All depend on Phase 2 completion.
  - **User Story 1 (P1 - MVP)**: Can start immediately after Phase 2.
  - **User Story 2 (P1)**: Depends on US1 (requires `inventory_items` master record).
  - **User Story 3 (P1)**: Depends on US1 (can run in parallel with US2).
  - **User Story 4 (P2)**: Depends on US1 (can run in parallel with US2/US3).
  - **User Story 5 (P2)**: Depends on US1 (can run in parallel with US2/US3/US4).
  - **User Story 6 (P2)**: Depends on US1; integrates with US5 if both batch and serial tracking are active.
  - **User Story 7 (P3)**: Depends on US1 (can run in parallel with US2-US6).
  - **User Story 8 (P3)**: Depends on US1-US7 completion to audit full entity lifecycle.
- **Polish (Phase 11)**: Depends on all desired user stories being completed.

```mermaid
flowchart TD
    P1["Phase 1: Setup"] --> P2["Phase 2: Foundational (Prisma, Migrations, RLS)"]
    P2 --> US1["Phase 3: User Story 1 (Master Items) 🎯 MVP"]
    US1 --> US2["Phase 4: User Story 2 (Warehouse Assignment)"]
    US1 --> US3["Phase 5: User Story 3 (Reorder Policies)"]
    US1 --> US4["Phase 6: User Story 4 (Storage Constraints)"]
    US1 --> US5["Phase 7: User Story 5 (Batches & FEFO)"]
    US1 --> US6["Phase 8: User Story 6 (Serial Numbers)"]
    US5 -.-> US6
    US1 --> US7["Phase 9: User Story 7 (Compliance Documents)"]
    US2 --> US8["Phase 10: User Story 8 (Audit Trails & RLS)"]
    US3 --> US8
    US4 --> US8
    US5 --> US8
    US6 --> US8
    US7 --> US8
    US8 --> Polish["Phase 11: Polish & Verification"]
```

---

## Parallel Execution Examples

### Parallel Example: User Story 1 (Master Items)
```bash
# Launch test and schema/types in parallel:
Task T012: "Unit and integration tests in src/test/inventory/inventory-items.spec.ts"
Task T013: "Zod schemas and types in src/modules/inventory/schemas/inventory-item.schema.ts"

# Once service (T014) is ready, launch UI components in parallel:
Task T016: "Zustand store and queries in src/modules/inventory/stores/inventory-items.store.ts"
Task T017: "Inventory Items Table in src/modules/inventory/components/InventoryItemsTable.tsx"
Task T018: "Inventory Item Form dialog in src/modules/inventory/components/InventoryItemForm.tsx"
```

### Parallel Example: User Story 2 (Warehouse Settings)
```bash
# Launch test and schema in parallel:
Task T021: "Unit tests in src/test/inventory/inventory-warehouse-settings.spec.ts"
Task T022: "Zod schemas and types in src/modules/inventory/schemas/inventory-warehouse.schema.ts"

# Once service (T023) is ready:
Task T025: "React Query hooks in src/modules/inventory/queries/useInventoryWarehouses.ts"
Task T026: "Warehouse Assignment Matrix in src/modules/inventory/components/WarehouseAssignmentMatrix.tsx"
```

### Parallel Example: User Story 3 (Reorder Policies)
```bash
# Launch test and schema in parallel:
Task T028: "Unit tests in src/test/inventory/inventory-reorder-policies.spec.ts"
Task T029: "Zod schemas and types in src/modules/inventory/schemas/inventory-reorder.schema.ts"

# Once service (T030) is ready:
Task T032: "React Query hooks in src/modules/inventory/queries/useInventoryReorder.ts"
Task T033: "Reorder Policy Editor in src/modules/inventory/components/ReorderPolicyEditor.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)
1. Complete **Phase 1: Setup** (permissions, screens, directory structure).
2. Complete **Phase 2: Foundational** (Prisma models, migrations, RLS, audit helper).
3. Complete **Phase 3: User Story 1** (master item creation, validation, table, form dialog, routes).
4. **STOP and VALIDATE**: Run `pnpm vitest run src/test/inventory/inventory-items.spec.ts` and test item onboarding in the browser.

### Incremental Delivery (Priority Order)
1. **Increment 1 (MVP)**: Setup + Foundational + User Story 1 → Master catalog operational.
2. **Increment 2**: User Story 2 (Multi-Warehouse Assignment & Default Source) → Multi-warehouse capabilities active.
3. **Increment 3**: User Story 3 (Hierarchical Reorder Policies) → Sub-20ms replenishment planning active.
4. **Increment 4**: User Story 4 (Hierarchical Storage Constraints) → Temperature, weight, and stack limits active.
5. **Increment 5**: User Story 5 (Batch/Lot Governance & FEFO) → Regulated perishable lot management active.
6. **Increment 6**: User Story 6 (Enterprise Serial Uniqueness) → Asset tracking and warranty lifecycle active.
7. **Increment 7**: User Story 7 (Digital Compliance Documents) → Supabase Storage document attachments active.
8. **Increment 8**: User Story 8 (Immutable Audit Trails & ABAC) + Polish → Enterprise audit readiness and final verification.

---

## Notes

- **Checklist Integrity**: Every single task strictly adheres to `- [ ] [TaskID] [P?] [Story?] Description with file path`.
- **Zero Stock Quantities in Master Tables**: Physical stock balances (`on_hand`, `reserved`, `available`) remain exclusively in the Stock Ledger module (FR-004, SC-004).
- **Sub-20ms Reorder Resolution**: B-Tree composite index on `(inventory_item_id, warehouse_id, is_active)` ensures deterministic performance.
- **Enterprise Serial Uniqueness**: Guarded by `UNIQUE (company_id, serial_number)` constraint at the database engine level.
- **Atomic Default Source**: Guarded by PostgreSQL partial unique index `WHERE is_default = true AND is_active = true`.

