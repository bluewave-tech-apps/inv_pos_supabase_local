# Implementation Plan: Stock Balance & Centralized Inventory Stock Engine Module

**Branch**: `007-stock-balance-engine` | **Date**: 2026-11-05 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/007-stock-balance-engine/spec.md`

---

## Summary

Implement a production-grade, enterprise-class Stock Balance & Centralized Inventory Stock Engine Module for the Inventory & POS application. The engine establishes authoritative inventory stock balances across all physical warehouses, enforces atomic document-driven postings with pessimistic row-level locking (`SELECT ... FOR UPDATE`), records an immutable perpetual inventory ledger with database write-once triggers, dynamically computes retail store sellable availability across authorized warehouses without artificial store balances, manages the complete reservation lifecycle with automated 60-second expiration, supports two-step inter-warehouse transfers with virtual in-transit accounting, provides cryptographic transaction reversals, runs automated balance-to-ledger reconciliation audits, and enforces zero-trust Supabase Row-Level Security (RLS) and dynamic RBAC facility scoping.

### Core Architectural Pillars
1. **Decoupled Physical Balances**: Physical stock quantities (`on_hand`, `reserved`, `available`) reside strictly in warehouse `stock_balances`; catalog masters (`inventory_items`) and retail outlets (`stores`) maintain zero stock balance columns.
2. **Dynamic Store Availability**: Retail stores aggregate sellable stock dynamically from active, approved store-to-warehouse assignments (`store_warehouses`), respecting warehouse priority routing and capability toggles.
3. **Centralized Atomic Posting Engine**: All stock-altering business events (POS sales, receipts, adjustments, transfers, returns, reversals) route through `StockPostingEngine` inside isolated ACID transactions with deterministic lock ordering to prevent deadlocks and overselling.
4. **Zero-Tolerance Negative Stock**: DB check constraints and application-level verification strictly prevent negative on-hand and negative reserved quantities. Emergency overrides require explicit RBAC permissions and approval policies.
5. **Perpetual Immutable Ledger**: Every posted line generates an immutable record in `inventory_ledger_entries` satisfying $\text{quantity\_after} = \text{quantity\_before} + \text{quantity\_in} - \text{quantity\_out}$. Table updates/deletions are blocked by native PostgreSQL triggers.
6. **Time-Bounded Reservation Lifecycle**: Guarantees order allocations without premature physical deductions, with dual background cron and lazy reactive expiration within 60 seconds.
7. **Two-Step In-Transit Transfers**: Dispatch decrements origin on-hand and increments destination in-transit; receipt clears in-transit and increments destination available, with auditable damage and shortage adjustments.
8. **Automated Reconciliation Engine**: Compares operational balances to historical ledger sums across 10,000+ items in under 3 seconds without table locking, enforcing formal, authorized reconciliation documents for corrections.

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
- `decimal.js` v10.6.0  
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all inventory quantities.  
**Testing**: Vitest v3.0.7 (unit, concurrency, schema validation, contract tests)  
**Target Platform**: Web (modern desktop and tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (TanStack Start SSR + React 19)  
**Performance Goals**:
- Dynamic store availability query: < 50ms across 10+ assigned warehouses (SC-004).
- Pessimistic row-lock hold duration: p99 < 5ms per transaction under concurrent load.
- Automated reconciliation sweep: < 3 seconds across 10,000 items (SC-007).
- First-page stock balance rendering: < 500ms across 1,000,000+ ledger entries (SC-010).
- Overdue reservation expiration: < 60 seconds of expiration time (SC-009).  
**Constraints**:
- Single company enterprise scope (zero `tenant_id` columns).
- Zero physical stock balances in retail store or product catalog tables (FR-003, FR-004).
- Absolute prohibition of negative stock across standard operational postings (FR-008, SC-002).
- Composite uniqueness on multi-dimensional balances: PostgreSQL 15+ `UNIQUE NULLS NOT DISTINCT`.
- Native PostgreSQL trigger enforcing write-once immutability on `inventory_ledger_entries`.
- PostgreSQL Row-Level Security (RLS) enforcing company, branch, and warehouse scoping.  
**Scale/Scope**: Support 50,000+ inventory items, 500+ warehouses, 1,000,000+ serial numbers, and 10,000,000+ historical ledger movements with sub-second analytical reporting.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 with unit, concurrency, and contract coverage. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, Tailwind CSS 4, Lucide React icons, Framer Motion animations. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages stock balance filters, view toggles, and modal states. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server Functions via `createServerFn` with client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies enforcing branch & warehouse scopes. | **PASS** |
| **VIII. Decoupled Stock Balances** | Master item and store tables contain zero physical stock balances; physical stock resides strictly in warehouse balances. | **PASS** |
| **IX. Centralized Stock Engine** | All inventory-affecting events route through `StockPostingEngine` inside ACID transactions. | **PASS** |
| **X. Negative Stock Prohibition** | Absolute prohibition of negative on-hand or reserved stock enforced via DB check constraints and application checks. | **PASS** |
| **XI. Immutable Perpetual Ledger** | Tamper-proof append-only ledger in `inventory_ledger_entries` enforced by PostgreSQL write-once trigger. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/007-stock-balance-engine/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions
├── data-model.md        # Phase 1 complete relational entities & schema architecture
├── quickstart.md        # Phase 1 developer & operational quickstart guide
├── contracts/           # Phase 1 interface contracts & DTO schemas
│   ├── stock-posting-engine.contract.ts
│   ├── store-availability-api.contract.ts
│   ├── stock-balances-api.contract.ts
│   ├── stock-reservations-api.contract.ts
│   ├── inventory-ledger-api.contract.ts
│   └── stock-reconciliations-api.contract.ts
└── checklists/          # Feature checklists & validation gates
```

### Source Code Architecture

```text
prisma/
├── schema.prisma                                     # Updated with stock balance & ledger models
└── migrations/
    ├── 20261106000000_stock_balance_engine_foundation/migration.sql
    └── 20261106000001_stock_balance_engine_rls/migration.sql

src/
├── modules/
│   └── inventory/
│       ├── services/
│       │   ├── stock-posting-engine.service.ts        # Centralized atomic posting engine
│       │   ├── store-availability.service.ts          # Dynamic store sellable availability & routing
│       │   ├── stock-balances.service.ts              # Balance queries, locks & KPI aggregations
│       │   ├── stock-reservations.service.ts          # Reservation lifecycle & expiration worker
│       │   ├── inventory-ledger.service.ts            # Immutable ledger & point-in-time reconstruction
│       │   └── stock-reconciliations.service.ts       # Automated variance detection & adjustment
│       ├── api/
│       │   ├── stock-balances.server.ts               # Server function RPC endpoints for balances
│       │   ├── store-availability.server.ts           # Server function RPC endpoints for store availability
│       │   ├── stock-transactions.server.ts           # Server function RPC endpoints for transactions & posting
│       │   ├── stock-reservations.server.ts           # Server function RPC endpoints for reservations
│       │   ├── inventory-ledger.server.ts             # Server function RPC endpoints for ledger queries
│       │   └── stock-reconciliations.server.ts        # Server function RPC endpoints for reconciliation
│       ├── schemas/
│       │   ├── stock-posting.schema.ts                # Zod schemas for posting inputs & options
│       │   ├── stock-balance.schema.ts                # Zod schemas for balance queries & filters
│       │   ├── stock-reservation.schema.ts            # Zod schemas for reservation lifecycle
│       │   └── stock-reconciliation.schema.ts         # Zod schemas for cycle counts & variance
│       ├── stores/
│       │   ├── stock-balances-store.ts                # Zustand client state for balance filters & views
│       │   └── stock-ledger-store.ts                  # Zustand client state for ledger queries & drawer
│       ├── types/
│       │   └── stock-balance.types.ts                 # Domain TypeScript interfaces & DTOs
│       └── components/
│           ├── stock-balances/
│           │   ├── StockBalanceTable.tsx              # High-performance TanStack Table with shadcn/ui
│           │   ├── StockKPICards.tsx                  # Real-time operational KPI metric cards
│           │   ├── StockBalanceFilterDrawer.tsx       # Facility & status multi-dimensional filters
│           │   └── StockDetailModal.tsx               # Granular location, batch & serial breakdown
│           ├── store-availability/
│           │   ├── StoreAvailabilityMatrix.tsx        # Dynamic store-to-warehouse sellable matrix
│           │   └── WarehouseRoutingBreakdown.tsx      # Priority allocation preview drawer
│           ├── stock-transactions/
│           │   ├── OpeningStockModal.tsx              # Opening stock initialization wizard
│           │   ├── StockAdjustmentModal.tsx           # Manual discrepancy adjustment modal
│           │   ├── TransferDispatchModal.tsx          # Inter-warehouse transfer dispatch wizard
│           │   ├── TransferReceiptModal.tsx           # Inter-warehouse transfer receipt & shortage modal
│           │   └── TransactionReversalDialog.tsx      # Compensatory reversal confirmation dialog
│           ├── stock-reservations/
│           │   ├── StockReservationTable.tsx          # Active & historical reservations table
│           │   ├── CreateReservationModal.tsx         # Manual/order reservation creation dialog
│           │   └── FulfillReservationModal.tsx        # Partial/full fulfillment dispatch dialog
│           ├── inventory-ledger/
│           │   ├── InventoryLedgerTable.tsx           # Keyset-paginated chronological ledger table
│           │   └── HistoricalReconstructionDialog.tsx # Point-in-time balance reconstruction dialog
│           └── stock-reconciliation/
│               ├── StockReconciliationTable.tsx       # Audit runs and variance alert panel
│               ├── StartReconciliationModal.tsx       # Cycle count initiator dialog
│               └── DiscrepancyResolutionModal.tsx     # Authorized adjustment approval workflow
├── routes/
│   └── inventory/
│       ├── stock/
│       │   ├── index.tsx                              # Stock Balances directory & KPI dashboard
│       │   ├── store-availability.tsx                 # Retail store dynamic availability view
│       │   ├── transactions.tsx                       # Inventory transactions document history
│       │   ├── reservations.tsx                       # Stock reservations management view
│       │   ├── ledger.tsx                             # Perpetual immutable ledger audit view
│       │   └── reconciliation.tsx                     # Stock reconciliation & cycle counts view
└── test/
    └── inventory/
        ├── stock-posting-engine.spec.ts               # Concurrency, row-locking & atomicity tests
        ├── store-availability.spec.ts                 # Multi-warehouse dynamic aggregation tests
        ├── stock-reservations.spec.ts                 # Reservation lifecycle & expiration tests
        ├── inventory-ledger-immutability.spec.ts      # Immutability trigger & equation verification
        ├── stock-transfers.spec.ts                    # Two-step transfer & in-transit control tests
        ├── stock-reversals.spec.ts                    # Compensatory mirror transaction tests
        └── stock-reconciliation.spec.ts               # Automated variance sweep tests
```

**Structure Decision**: Cleanly grouped inside `src/modules/inventory/` under the existing enterprise inventory domain. The domain services (`services/`) encapsulate heavy business rules, row-level locking, and transactional boundaries. Server Functions (`api/*.server.ts`) expose strictly validated RPC endpoints to TanStack Start routes (`routes/inventory/stock/*`). Tests in `test/inventory/` verify ACID guarantees and high-concurrency invariants.

---

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

*No violations identified. The architecture strictly complies with all constitutional principles, avoids duplicate stock accounting, uses database partial unique indexes and PostgreSQL 15+ `UNIQUE NULLS NOT DISTINCT`, guarantees mathematical ledger immutability via native triggers, and enforces multi-layered validation.*
