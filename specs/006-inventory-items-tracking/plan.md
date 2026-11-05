# Implementation Plan: Inventory Items & Multi-Warehouse Tracking Module

**Branch**: `006-inventory-items-tracking` | **Date**: 2026-11-05 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/006-inventory-items-tracking/spec.md`

---

## Summary

Implement a production-ready, enterprise-grade Inventory Items & Multi-Warehouse Tracking Module for the Inventory & POS application. The module establishes authoritative inventory master records bound 1:1 to stockable product variants, governs multi-warehouse assignments and capabilities, provides hierarchical reorder policy calculations with sub-20ms resolution, enforces 3-tier physical/environmental storage constraints, provides batch/lot governance with FEFO/FIFO issue strategies, ensures company-wide unique serial numbers, and logs all changes to an immutable audit trail with PostgreSQL Row-Level Security (RLS) enforcement.

The architecture strictly adheres to enterprise ERP decoupling principles:
1. **Decoupled Master Data**: Zero physical stock quantities (`on_hand`, `reserved`, `available`) reside inside item master or tracking tables; stock balances are owned exclusively by the future Stock Ledger module.
2. **Optional Tracking**: Non-stock goods (services, digital products, consulting) remain unburdened by inventory records.
3. **Multi-Warehouse Eligibility**: Fine-grained capability toggles (`can_receive`, `can_issue`, `can_transfer`, `can_purchase`) and partial unique index guaranteeing exactly one active default warehouse per item.
4. **Multi-Tier Reorder Policy Hierarchy**: Warehouse Override > Company Default > Unconfigured, guarded by mathematical range checks (`min_stock <= reorder_point <= max_stock`) and historical version logging.
5. **Hierarchical Storage Constraints**: Location Override > Warehouse Override > Item Default for environmental and capacity compliance.
6. **Batch & Expiry Governance**: Enforces that FEFO issue strategy strictly requires both batch and expiration tracking; blocks issue operations against expired or recalled lots.
7. **Company-Wide Serial Registry**: Unique index on `(company_id, serial_number)` across all products with a 6-stage operational state machine.
8. **Compliance Document Attachments**: Integrates Supabase Storage with metadata tracked in PostgreSQL.
9. **Tamper-Proof Audit & Security**: Append-only audit logs with before/after JSONB diffs, plus ABAC/RLS scoping by Company, Branch, and Warehouse.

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
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; Supabase Storage (`inventory-documents` bucket) for compliance files.  
**Testing**: Vitest v3.0.7 (unit, integration, schema validation, contract tests)  
**Target Platform**: Web (modern desktop and tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (TanStack Start SSR + React 19)  
**Performance Goals**:
- Reorder policy resolution: < 20ms deterministically (SC-002).
- Storage constraint hierarchy resolution: < 20ms.
- Master item list filtering and pagination: < 300ms across 10,000+ items.
- Atomic default warehouse promotion: < 50ms with zero race conditions.  
**Constraints**:
- Single company enterprise scope (zero `tenant_id` columns).
- Zero physical stock balance columns in inventory item master tables (FR-004, SC-004, BR-015).
- Absolute prohibition of negative stock across all tables and validations (FR-022, SC-004).
- Partial unique index for single active default warehouse per item.
- Strict company-wide serial number uniqueness (`company_id + serial_number`).
- PostgreSQL Row-Level Security (RLS) enforcement matching employee role assignments and branch/warehouse scopes.  
**Scale/Scope**: Support 50,000+ inventory items, 500+ warehouses, 1,000,000+ serial numbers, and high-frequency replenishment resolution queries.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 with unit, schema, and integration coverage. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, Tailwind CSS 4, Lucide React icons, Framer Motion animations. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages inventory filter drawers, assignment matrix modals, and view toggles. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server Functions via `createServerFn` with client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies enforcing branch & warehouse scopes. | **PASS** |
| **VIII. Decoupled Stock Balances** | Master item and tracking tables contain zero physical stock balances; physical stock resides in the ledger module. | **PASS** |
| **IX. Negative Stock Prohibition** | Absolute prohibition of negative stock across all database constraints and operational logic. | **PASS** |
| **X. Company-Wide Serial Uniqueness** | `UNIQUE (company_id, serial_number)` constraint guarantees enterprise-wide uniqueness. | **PASS** |
| **XI. Immutable Audit Trail** | Tamper-proof append-only audit log in `inventory_item_audit_logs` with JSONB old/new snapshots. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/006-inventory-items-tracking/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical audit & architecture decisions
├── data-model.md        # Phase 1 complete relational entities & schema architecture
├── quickstart.md        # Phase 1 operational & setup quickstart guide
├── contracts/           # Phase 1 interface contracts & DTO schemas
│   ├── inventory-items-api.contract.ts
│   ├── inventory-warehouse-settings-api.contract.ts
│   ├── inventory-reorder-policies-api.contract.ts
│   ├── inventory-storage-constraints-api.contract.ts
│   ├── inventory-tracking-api.contract.ts
│   └── inventory-documents-api.contract.ts
└── tasks.md             # Phase 2 task execution breakdown (/speckit.tasks)
```

### Source Code Architecture

```text
src/
├── generated/
│   └── prisma/                              # Prisma 7 generated client
├── modules/
│   ├── inventory/
│   │   ├── api/
│   │   │   ├── inventory-items.server.ts             # Master item CRUD & status server functions
│   │   │   ├── inventory-warehouse.server.ts         # Warehouse assignment & default source functions
│   │   │   ├── inventory-reorder.server.ts           # Reorder policy & fallback resolution functions
│   │   │   ├── inventory-storage.server.ts           # 3-tier storage constraint resolution functions
│   │   │   ├── inventory-tracking.server.ts          # Batch & serial registration functions
│   │   │   └── inventory-documents.server.ts         # Compliance document attachment functions
│   │   ├── schemas/
│   │   │   ├── inventory-item.schema.ts              # Zod validation schemas for items & tracking
│   │   │   ├── inventory-reorder.schema.ts           # Zod validation schemas for reorder policies
│   │   │   └── inventory-tracking.schema.ts          # Zod validation schemas for batches & serials
│   │   ├── stores/
│   │   │   └── inventory-items-store.ts              # Zustand client state for item views and filters
│   │   ├── types/
│   │   │   └── inventory-items.types.ts              # Domain TypeScript types & interfaces
│   │   └── components/
│   │       ├── InventoryItemForm.tsx                 # Master item creation & editing form
│   │       ├── TrackingPolicySettings.tsx            # Batch/serial/expiry policy toggles
│   │       ├── WarehouseAssignmentMatrix.tsx         # Warehouse eligibility & default toggles
│   │       ├── ReorderPolicyEditor.tsx               # Min/Max/Safety stock policy editor
│   │       ├── StorageConstraintModal.tsx            # 3-tier storage constraint manager
│   │       ├── BatchRegistryTable.tsx                # Batch & lot management table
│   │       ├── SerialRegistryTable.tsx               # Serial number registration & status transitions
│   │       └── ComplianceDocumentList.tsx            # Attached compliance certificates & MSDS
├── routes/
│   └── inventory/
│       ├── index.tsx                                 # Inventory items master directory table
│       ├── $itemId.tsx                               # Item detail overview with tabbed management
│       ├── batches.tsx                               # Central batch & lot monitoring view
│       └── serials.tsx                               # Enterprise serial number tracking view
└── test/
    └── inventory/
        ├── inventory-items.spec.ts                   # Unit & integration tests for item master
        ├── inventory-warehouse-settings.spec.ts      # Assignment & default promotion tests
        ├── inventory-reorder-policies.spec.ts        # Fallback hierarchy & range validation tests
        ├── inventory-storage-constraints.spec.ts     # 3-tier constraint resolution tests
        └── inventory-tracking.spec.ts                # Batch FEFO & serial uniqueness tests
```

**Structure Decision**: Fully unified within `src/modules/inventory/` using feature-based architecture. Server Functions (`*.server.ts`) provide secure, validated RPC endpoints, while Zustand handles client-side filtering and dialog states. Routes under `src/routes/inventory/` provide intuitive operational interfaces matching modern ERP workflows.

---

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

*No violations identified. The architecture strictly complies with all constitutional principles, avoids duplicate stock accounting, uses database partial unique indexes for single active defaults, and enforces multi-layered validation.*
