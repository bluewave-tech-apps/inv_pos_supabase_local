# Implementation Plan: Store Management & Warehouse Assignment

**Branch**: `005-store-warehouse-assignment` | **Date**: 2026-11-03 | **Spec**: [spec.md](./spec.md)  
**Input**: Store Management & Warehouse Assignment — Production-Ready ERP Module

---

## Summary

Implement an enterprise-grade Store Management and Warehouse Assignment module for the Inventory & POS application. The module establishes physical and logical sales locations (Retail, Online, Wholesale) bound to active operating branches, while strictly separating store sales operations from physical inventory balances. 

The architecture provides:
1. **Store Master Foundation (`stores`)**: Branch-scoped stores with unique store codes per branch, store types, currency binding, operational toggles (`allow_pos_sales`, `allow_online_orders`, `allow_returns`, `allow_negative_stock`), and pre-flight dependency validation for safe deactivation.
2. **Decoupled Inventory Ownership**: Zero physical inventory balances or ledger lines stored on stores; stock quantities belong exclusively to warehouses. Prepares the system for split order fulfillment without redundant transfer creation.
3. **Multi-Warehouse Assignment Matrix (`store_warehouses`)**: Many-to-many relationship supporting local branch warehouses and Central Warehouses. Features independent capability toggles (`can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`), priority routing, and date bounds.
4. **Deterministic Default Source Governance**: Partial unique indexes in PostgreSQL ensuring exactly one active default sales warehouse (`can_sell = true`), one default fulfillment warehouse, and one default replenishment warehouse per store, with atomic transactional promotion.
5. **Central Warehouse Service Authorization (`warehouse_service_branches`)**: Controlled authorization allowing company-level Central Warehouses to serve designated branches, featuring two-tier approval workflows and anti-self-approval enforcement.
6. **Dynamic RBAC & Screen Registry Integration**: Registers 21 granular permissions under `organization.store.*` and `organization.warehouse.*`, 6 standard screens in `screens.registry.ts`, and role mappings across default business roles.
7. **PostgreSQL Row-Level Security (RLS) & Audit Logging**: Enforces branch and warehouse scoping via existing security definer functions (`has_branch_scope`, `has_permission`) and captures all modifications in the append-only `security_audit_logs`.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js v26.1  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg.Pool`)
- `zod` v3.24.2, `react-hook-form` v7.54.2
- `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2  
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS  
**Testing**: Vitest v3.0.7 (unit, integration, schema validation, contract tests)  
**Target Platform**: Web (modern desktop and tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (TanStack Start SSR + React 19)  
**Performance Goals**:
- Store list search, branch filtering, and pagination: < 300ms across 500+ stores (SC-006).
- POS sellable warehouse resolution: < 100ms.
- Default source promotion transaction: < 100ms with zero race conditions.  
**Constraints**:
- Single company enterprise scope (zero `tenant_id` columns).
- Zero physical inventory balances on stores (BR-015, SC-005).
- Backward compatibility: preserve UUID primary key on `stores` to maintain foreign keys from `restaurant_tables`, `orders`, and `calendar_events`.
- Strict database partial unique indexes for single active defaults.
- Database RLS scope enforcement matching employee role assignments.  
**Scale/Scope**: Support 500+ stores, 2,000+ warehouse assignments, 50+ branches, and high-frequency POS terminal source lookups.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 with unit and integration coverage. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, shadcn-compatible structure, Tailwind CSS 4, Lucide React icons. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages store filtering, assignment modal state, and active tabs. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server Functions via `createServerFn` with client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies enforcing branch scopes. | **PASS** |
| **VIII. Decoupled Stock Balances** | Store records contain zero physical stock balances; inventory resides in warehouses. | **PASS** |
| **IX. Immutability & Audit Trail** | Sensitive updates, approvals, rejections, and default changes log to `security_audit_logs`. | **PASS** |
| **X. Backward Compatibility** | Preserves UUID primary keys on `stores` to protect existing starter modules. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/005-store-warehouse-assignment/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical audit & architecture decisions
├── data-model.md        # Phase 1 complete relational entities & dictionary
├── quickstart.md        # Phase 1 operational & setup quickstart guide
├── checklists/
│   └── requirements.md  # Spec quality validation checklist
├── contracts/           # Phase 1 interface contracts
│   ├── stores-api.contract.ts
│   ├── store-warehouses-api.contract.ts
│   └── service-branches-api.contract.ts
└── tasks.md             # Phase 2 task execution breakdown (/speckit.tasks)
```

### Source Code Architecture

```text
src/
├── generated/
│   └── prisma/                              # Prisma 7 generated client
├── modules/
│   ├── organization/
│   │   ├── api/
│   │   │   ├── stores.server.ts             # Store CRUD & status server functions
│   │   │   └── store-warehouses.server.ts   # Warehouse assignment & default source functions
│   │   ├── components/
│   │   │   ├── StoreListTable.tsx           # TanStack Table + filters
│   │   │   ├── StoreFormDialog.tsx          # Create/Edit Store modal with RHF + Zod
│   │   │   ├── StoreDetailView.tsx          # Store details & summary card
│   │   │   ├── WarehouseAssignmentMatrix.tsx# Capabilities & priority manager
│   │   │   └── AssignmentApprovalList.tsx   # Cross-branch approval review
│   │   ├── hooks/
│   │   │   ├── useStores.ts                 # React Query hooks for stores
│   │   │   └── useStoreWarehouses.ts        # React Query hooks for assignments
│   │   ├── schemas/
│   │   │   ├── store.schema.ts              # Zod validation schemas
│   │   │   └── store-warehouse.schema.ts    # Assignment & capability schemas
│   │   ├── services/
│   │   │   ├── stores.service.ts            # Business logic & atomic default switching
│   │   │   └── store-warehouses.service.ts  # Capability validation & approval logic
│   │   ├── stores/
│   │   │   └── store-filter.store.ts        # Zustand UI filter state
│   │   └── types/
│   │       ├── store.types.ts               # TypeScript interfaces & DTOs
│   │       └── store-warehouse.types.ts     # Assignment interfaces
│   ├── warehouse/
│   │   ├── api/
│   │   │   └── service-branches.server.ts   # Central Warehouse service authorization
│   │   ├── components/
│   │   │   └── WarehouseServiceBranches.tsx # Central Warehouse service manager
│   │   └── services/
│   │       └── service-branches.service.ts  # Service branch authorization logic
│   └── rbac/
│       └── registry/
│           ├── permissions.catalog.ts       # 21 new store & warehouse permissions
│           └── screens.registry.ts          # 6 new store management screens
├── routes/
│   └── lookups/
│       ├── organization/
│       │   ├── stores.tsx                   # Store list screen route
│       │   ├── stores.$storeId.tsx          # Store details route
│       │   └── stores.approvals.tsx         # Assignment approval inbox route
│       └── warehouse/
│           └── service-branches.tsx         # Central Warehouse service route
└── tests/
    └── stores/
        ├── store-crud.test.ts               # Store CRUD, code uniqueness, branch status
        ├── warehouse-assignment.test.ts     # Multi-warehouse capabilities, dates, priority
        ├── default-sources.test.ts          # Atomic default promotion, partial indexes
        ├── cross-branch-approval.test.ts    # Central WH service & cross-branch sign-off
        └── store-rls.test.ts                # PostgreSQL RLS branch scoping tests
```

---

## Implementation Phases Breakdown

### Phase 0: Outline & Research *(Completed)*
- Completed existing system audit of `companies`, `branches`, `warehouses`, and `stores`.
- Established backward-compatible schema migration path.
- Resolved Central Warehouse identification via `is_central` column.
- Designed atomic default source switching with PostgreSQL partial unique indexes.
- Output: [research.md](./research.md).

### Phase 1: Design & Contracts *(Completed)*
- Defined complete relational schema, foreign keys, triggers, and RLS policies in [data-model.md](./data-model.md).
- Authored type-safe DTO and Zod contracts in [contracts/](./contracts/).
- Created developer guide and operational quickstart in [quickstart.md](./quickstart.md).
- Updated agent context file via Spec-Kit scripts.

### Phase 2: Implementation Breakdown (Ready for `/speckit.tasks`)
The implementation will be decomposed into four dependency-ordered task packages:
1. **Package A: Database Schema, Prisma Migration & Seeding**
   - Migration for `stores` evolution, `warehouses.is_central`, `store_warehouses`, and `warehouse_service_branches`.
   - Creation of partial unique indexes for single defaults.
   - Application of PostgreSQL RLS policies.
   - Registration of 21 RBAC permissions and 6 screens in seeders.
2. **Package B: Backend Core Services & Server Functions**
   - `stores.service.ts`: Store validation, branch checks, safe deactivation.
   - `store-warehouses.service.ts`: Capability validation, atomic default promotion, priority ordering.
   - `service-branches.service.ts`: Central Warehouse branch service authorization.
   - Server Functions (`*.server.ts`) with permission guards.
3. **Package C: Frontend UI Components & TanStack Router Integration**
   - Store List with TanStack Table, search, filters, pagination, and status badges.
   - Create/Edit Store modal with React Hook Form and Zod validation.
   - Store Details view with summary and assigned warehouse cards.
   - Warehouse Assignment matrix modal with capability switches and priority inputs.
   - Assignment Approval review screen with rejection rationale modal.
   - Central Warehouse Service Management panel.
4. **Package D: Automated Testing & Verification**
   - Unit and integration tests covering all 24 required test scenarios (VAL-001 through VAL-022).
   - RLS authorization tests verifying cross-branch isolation.
