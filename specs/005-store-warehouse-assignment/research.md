# Phase 0: Technical Research & Architecture Decisions

**Feature**: Store Management & Warehouse Assignment  
**Branch**: `005-store-warehouse-assignment`  
**Date**: 2026-11-03  
**Status**: Completed  

---

## 1. System Context & Existing Architecture Audit

### 1.1 Existing Database Assets
A comprehensive inspection of `prisma/schema.prisma` and database migrations revealed the following foundational components:

- **Companies (`companies`)**: Root enterprise entity (`id BigInt`). Single company application; multi-tenancy columns (`tenant_id`) are forbidden.
- **Branches (`branches`)**: Operating branches (`id BigInt`, `company_id BigInt`, `branch_code VarChar(30)`, `name VarChar(150)`, `branch_type_id SmallInt`). Enforces `UNIQUE (company_id, branch_code)`. Stores must belong to an active branch.
- **Warehouses (`warehouses`)**: Physical and logistical facilities (`id BigInt`, `branch_id BigInt`, `warehouse_code VarChar(30)`, `warehouse_type_id SmallInt`, `warehouse_status_id SmallInt`). Enforces `UNIQUE (branch_id, warehouse_code)`.
- **Existing Starter Store Table (`stores`)**: Contains minimal stub columns (`id String @id @default(uuid())`, `name`, `code @unique`, `address`, `phone`, `is_active`). Foreign keys from `restaurant_tables`, `orders`, and `calendar_events` currently reference `stores.id (String/UUID)`.
- **RBAC & Scoping Infrastructure**: Comprehensive permission catalog (`permissions`), scoped role assignments (`employee_role_assignments`), and scope targets (`assignment_scopes` with `branch_id` and `warehouse_id`).
- **PostgreSQL RLS Functions**: Existing security definer helper functions:
  - `public.current_employee_id()`
  - `public.has_branch_scope(p_branch_id BIGINT)`
  - `public.has_warehouse_scope(p_warehouse_id BIGINT)`
  - `public.has_permission(p_permission_key VARCHAR, p_branch_id BIGINT, p_warehouse_id BIGINT)`

---

## 2. Architecture Decisions & Trade-off Analysis

### Decision 1: Evolving the Existing `stores` Model vs. Re-architecting Primary Key
- **Context**: The existing starter `stores` table uses `id String @id @default(uuid())` and is referenced by `restaurant_tables.store_id`, `orders.store_id`, and `calendar_events.store_id`. The user prompt suggested evolving `stores` with new operational fields (`branch_id`, `store_code`, `store_type`, `currency_id`, etc.).
- **Decision**: Keep `id String @id @default(uuid())` (PostgreSQL `UUID`) as the primary key. Evolve `stores` in-place by adding `branch_id BIGINT REFERENCES branches(id)`, `store_code VARCHAR(40)`, `store_type StoreType`, `currency_id SMALLINT REFERENCES currencies(id)`, `address_id BIGINT REFERENCES addresses(id)`, operational booleans, and audit foreign keys (`created_by_employee_id`, `updated_by_employee_id`).
- **Rationale**: Retaining UUID primary key prevents breaking existing starter modules (`restaurant_tables`, `orders`, `calendar_events`), ensures 100% backward compatibility, and matches other enterprise entity identifiers like `roles`, `permissions`, and `employee_role_assignments`.
- **Alternatives Considered**: Changing `stores.id` to `BIGINT autoincrement`. Rejected because it would require cascading column type alterations across all dependent tables and migrations for zero functional benefit.

---

### Decision 2: Central Warehouse Representation in PostgreSQL
- **Context**: Existing `warehouses` records currently have a mandatory `branch_id BIGINT` (e.g., Central Hub is hosted under `MAIN-HQ`). The business requirement dictates supporting company-level Central Warehouses that serve multiple branches.
- **Decision**: 
  1. Add `is_central BOOLEAN NOT NULL DEFAULT false` to `warehouses` (accompanied by an index on `is_central`).
  2. Treat warehouses with `is_central = true` or `warehouse_types.code = 'MAIN'` as Company-level Central Warehouses.
  3. Create `warehouse_service_branches` junction table to explicitly govern which branches a Central Warehouse is authorized to serve.
- **Rationale**: Minimal, non-destructive, backward-compatible migration. Existing warehouses continue to work seamlessly as local branch warehouses, while central distribution centers can be designated via `is_central = true` without modifying existing foreign keys or foreign data structures.
- **Alternatives Considered**: Making `branch_id` nullable in `warehouses`. Rejected because it breaks the existing composite constraint `UNIQUE (branch_id, warehouse_code)` and breaks existing warehouse queries assuming `branch_id IS NOT NULL`.

---

### Decision 3: Decoupled Inventory Ownership & Split Fulfillment Architecture
- **Context**: The business architecture explicitly forbids `store_stock_balances` or independent stock numbers inside stores (`BR-015`). Orders placed at stores can be fulfilled across Cairo and Central warehouses (`BR-013`).
- **Decision**:
  1. The Store module contains zero stock balance columns, ledger tables, or movement triggers.
  2. `store_warehouses` exposes a clear operational graph: `can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`, and `priority`.
  3. When an order requires split fulfillment, the future order fulfillment engine evaluates the store's approved `store_warehouses` records and dispatches reservations against the specific warehouse IDs directly.
  4. Direct sales from Central Warehouses deduct physical inventory from the Central Warehouse without generating an artificial inter-branch transfer document (`BR-014`).
- **Rationale**: Eliminates phantom stock discrepancies, maintains clean single-source-of-truth stock accounting at the warehouse bin level, and aligns with standard ERP tier-1 patterns (SAP, Dynamics 365, Odoo).

---

### Decision 4: Deterministic Default Source Enforcement via Partial Unique Indexes
- **Context**: Business rules require that each store has at most one active default sales warehouse, one default fulfillment warehouse, and one default replenishment warehouse (`BR-012`, `FR-006`, `VAL-014`). Furthermore, POS sales cannot be enabled without a valid sales source (`VAL-020`).
- **Decision**:
  1. In PostgreSQL, enforce default uniqueness via three partial unique indexes on `store_warehouses`:
     - `CREATE UNIQUE INDEX uq_store_default_sales ON store_warehouses(store_id) WHERE is_default_sales_source = true AND is_active = true;`
     - `CREATE UNIQUE INDEX uq_store_default_fulfill ON store_warehouses(store_id) WHERE is_default_fulfillment_source = true AND is_active = true;`
     - `CREATE UNIQUE INDEX uq_store_default_replenish ON store_warehouses(store_id) WHERE is_default_replenishment_source = true AND is_active = true;`
  2. Implement an atomic transaction in `stores.service.ts` for default switching: whenever a new warehouse is promoted to default, existing defaults are unset before the target row is flagged.
  3. Check constraints enforce that a warehouse cannot be a default sales source unless `can_sell = true` and `approval_status = 'APPROVED'`.
- **Rationale**: Guarantees database-level consistency that cannot be bypassed by concurrent frontend requests or batch processes.

---

### Decision 5: Two-Tier Approval Hierarchy & Segregation of Duties
- **Context**: Serving across branches involves two separate business decisions:
  1. Authorizing a Central Warehouse to serve a Branch (`warehouse_service_branches`).
  2. Authorizing a specific Store to use a Warehouse (`store_warehouses.approval_status`).
- **Decision**:
  - Keep approval workflows distinct:
    - Central Warehouse service approval requires `organization.warehouse.approve_service_access`.
    - Store-warehouse assignment approval requires `organization.store.approve_assignment`.
  - Anti-Self-Approval: The system checks `ApprovalPolicy` for document types `STORE_ASSIGNMENT` and `WAREHOUSE_SERVICE`. If `allow_self_approval = false`, the acting approver employee ID must not match `created_by_id`.
- **Rationale**: Prevents rogue store managers from authorizing their own cross-regional inventory access without regional supply-chain director sign-off.

---

### Decision 6: RBAC Permissions & Dynamic Catalog Integration
- **Context**: The system uses a dynamic database permission catalog (`permissions`) and standard roles (`roles`, `role_permissions`).
- **Decision**:
  Register the following standard permissions in `src/modules/rbac/registry/permissions.catalog.ts` under module `organization` (ID 14):
  - `organization.store.view`
  - `organization.store.create`
  - `organization.store.update`
  - `organization.store.deactivate`
  - `organization.store.activate`
  - `organization.store.view_details`
  - `organization.store.view_warehouses`
  - `organization.store.assign_warehouse`
  - `organization.store.update_assignment`
  - `organization.store.deactivate_assignment`
  - `organization.store.manage_sources`
  - `organization.store.manage_priorities`
  - `organization.store.approve_assignment`
  - `organization.store.reject_assignment`
  - `organization.warehouse.manage_service_branches`
  - `organization.warehouse.request_service_access`
  - `organization.warehouse.approve_service_access`
  - `organization.warehouse.reject_service_access`
  - `organization.warehouse.deactivate_service_access`
  - `organization.store.view_reports`
  - `organization.store.view_audit_logs`
  - `organization.store.export`
- **Rationale**: Conforms exactly to the existing `module.resource.action` naming convention and integrates seamlessly into the RBAC matrix UI.

---

### Decision 7: PostgreSQL Row-Level Security (RLS) & Scope Boundaries
- **Context**: Security requires that database operations are constrained by employee branch and warehouse scopes (`NFR-001`).
- **Decision**:
  Apply PostgreSQL RLS policies to `stores`, `store_warehouses`, and `warehouse_service_branches`:
  - `stores`: Users can read/write stores if they have corresponding permissions AND their active role scope covers `stores.branch_id` (via `public.has_branch_scope(branch_id)`).
  - `store_warehouses`: Scoped by either the store's branch or the assigned warehouse's scope.
  - `warehouse_service_branches`: Scoped by either the central warehouse's branch or the served branch.
- **Rationale**: Prevents data leaks across regional branches even if client queries or server endpoints are compromised.

---

## 3. Technology Matrix

| Concern | Selected Solution | Justification |
| :--- | :--- | :--- |
| **Language & Runtime** | TypeScript 5.7.3, Node.js v26.1 | Project standard, strict typing. |
| **Fullstack Framework** | TanStack Start (SSR) + TanStack Router | Project architecture, Server Functions via `createServerFn`. |
| **Database ORM** | Prisma 7.10.1 (`@prisma/adapter-pg` + `pg.Pool`) | Project standard, type-safe queries, migration engine. |
| **Database Security** | PostgreSQL RLS + Security Definer Helpers | Defense-in-depth, strict scope enforcement. |
| **State Management** | Zustand v5 + TanStack Query v5 | Client UI filter state + server cache management. |
| **Forms & Validation** | React Hook Form v7 + Zod v3.24.2 | Direct alignment with SQL constraints & localized errors. |
| **Icons & UI** | Lucide React + Tailwind CSS v4 + Radix UI | Standardized design system. |
| **Auditing** | `security_audit_logs` append-only table | Built-in enterprise audit trail. |

---

## 4. Phase 0 Conclusion
All technical unknowns, database compatibility constraints, schema evolution paths, and security policies are fully resolved. No `[NEEDS CLARIFICATION]` markers remain. The design is ready for Phase 1 (Data Model & Contracts).

