# Implementation Plan: Inventory Balance Transfer Module – Enterprise ERP

**Branch**: `011-inventory-transfers` | **Date**: 2026-11-10 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/011-inventory-transfers/spec.md`  

---

## Summary

Implement a production-grade, enterprise ERP **Inventory Balance Transfer Module (Phase 11)** providing complete multi-branch and inter-warehouse balance relocation, central warehouse replenishment, and discrepancy reconciliation.

The module strictly executes the approved **Three-Step Transfer Workflow** (Request/Approval -> Staging/Dispatch -> Receiving/Reconciliation) via an isolated **Company-Wide Virtual Transit Warehouse**. It delegates all stock balance modifications to the existing foundational **`StockPostingEngine`** (`007-stock-balance-engine`) and stock reservations to **`StockReservationsService`**, ensuring absolute ledger consistency, negative stock prohibition (`quantity_on_hand >= 0`), deterministic row-level locking (`SELECT ... FOR UPDATE`), transactional outbox events, and strict RBAC + ABAC data scoping without introducing multi-tenancy.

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
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all quantities and costs; zero floating-point arithmetic.  
**Testing**: Vitest v3.0.7 (unit, integration, concurrency locking, and idempotency tests)  
**Target Platform**: Web (desktop & tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (SSR + React 19)  
**Performance Goals**:
- Standard transfer list queries: < 500ms (NFR-01).
- Transfer detail queries: < 500ms (NFR-01).
- Normal posting operations (dispatch/receipt): < 1,000ms (NFR-01).
- Concurrency-safe approvals & reservations: zero over-reservations or deadlocks under 50 simultaneous requests (SC-006).  
**Constraints**:
- Single-company enterprise scope (zero `tenant_id` columns, universal `company_id`).
- Absolute prohibition of negative stock (`quantity_on_hand >= 0`) (FR-010, SC-002).
- Prohibition of direct stock balance updates from UI; all balance alterations MUST delegate to `StockPostingEngine` (FR-026, FR-038).
- Strict idempotency on all critical posting operations via unique `idempotency_key` (FR-028, SC-002).
- Zero self-approval allowance when independent approval is mandated by corporate policy (FR-009, SC-008).
- Source valuation layers strictly preserved across transfer movements (FR-049, SC-009).  
**Scale/Scope**: Support 10,000+ monthly transfers, 100+ warehouses/branches, 500+ concurrent warehouse operators, and full immutable audit trails.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 covering all 20 business scenarios and concurrency tests. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, shadcn/ui, Tailwind CSS 4, Lucide React icons, Framer Motion. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages transfer request drafts, picking scanners, and receiving inspection wizards. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions with cached client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching DB constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies and row locking. | **PASS** |
| **VIII. Decoupled Stock Balances** | Central Transfer Services delegate physical stock movements strictly to `StockPostingEngine`. | **PASS** |
| **IX. Separation of Duties** | Enforced at service and approval engine layers; self-approval strictly rejected. | **PASS** |
| **X. Concurrency Safety** | Pessimistic locking (`SELECT ... FOR UPDATE`) with deterministic key sorting. | **PASS** |
| **XI. Immutable Audit Logs** | Write-once append-only tables for `inventory_transfer_status_history` and `inventory_ledger_entries`. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/011-inventory-transfers/
├── spec.md              # Feature specification (completed & clarified)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── transfers-core.contract.ts
│   ├── transfers-picking.contract.ts
│   ├── transfers-dispatch.contract.ts
│   ├── transfers-receiving.contract.ts
│   ├── transfers-exceptions.contract.ts
│   └── transfers-reports.contract.ts
└── checklists/          # Feature checklists & validation gates (completed)
    └── requirements.md
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── transfers/                              # Inventory Balance Transfer Domain
│   │   ├── api/                                # Server Functions (RPC / Mutations)
│   │   │   ├── transfer-requests.api.ts
│   │   │   ├── transfer-approvals.api.ts
│   │   │   ├── transfer-pickings.api.ts
│   │   │   ├── transfer-dispatches.api.ts
│   │   │   ├── transfer-receipts.api.ts
│   │   │   ├── transfer-exceptions.api.ts
│   │   │   └── transfer-reports.api.ts
│   │   ├── components/                         # UI Screens & Blocks
│   │   │   ├── TransferDashboard.tsx           # Screen 1: Dashboard with KPI counters & filters
│   │   │   ├── TransferCreateForm.tsx          # Screen 2: Create Request Form
│   │   │   ├── TransferApprovalQueue.tsx       # Screen 3: Approval Queue & History
│   │   │   ├── TransferPickingWorkspace.tsx    # Screen 4: Picking Staging & Barcode Scanner
│   │   │   ├── TransferDispatchWorkspace.tsx   # Screen 5: Dispatch Note & Manifest Creation
│   │   │   ├── TransferReceivingWorkspace.tsx  # Screen 6: Receiving Dock & Quality Split Form
│   │   │   ├── TransferInvestigationView.tsx   # Screen 7: Discrepancy & Shortage Investigation
│   │   │   ├── TransferDetailView.tsx          # Screen 8: Complete Detail & Audit Timeline
│   │   │   ├── TransferReportsView.tsx         # Screen 9: In-Transit Aging & Movement Reports
│   │   │   └── TransferSettingsView.tsx        # Screen 10: Virtual Transit Warehouse Settings
│   │   ├── schemas/                            # Zod Validation Schemas
│   │   │   ├── transfer-request.schema.ts
│   │   │   ├── transfer-approval.schema.ts
│   │   │   ├── transfer-picking.schema.ts
│   │   │   ├── transfer-dispatch.schema.ts
│   │   │   ├── transfer-receiving.schema.ts
│   │   │   └── transfer-exception.schema.ts
│   │   ├── services/                           # Domain Services
│   │   │   ├── transfer-request.service.ts
│   │   │   ├── transfer-approval.service.ts
│   │   │   ├── transfer-reservation.service.ts
│   │   │   ├── transfer-picking.service.ts
│   │   │   ├── transfer-dispatch.service.ts
│   │   │   ├── transfer-receiving.service.ts
│   │   │   ├── transfer-exception.service.ts
│   │   │   ├── transfer-reconciliation.service.ts
│   │   │   └── transfer-reporting.service.ts
│   │   ├── stores/                             # Zustand UI Stores
│   │   │   ├── transfer-draft.store.ts
│   │   │   ├── transfer-picking.store.ts
│   │   │   └── transfer-receiving.store.ts
│   │   ├── types/                              # TypeScript Domain Interfaces
│   │   │   └── transfer.types.ts
│   │   └── index.ts
│   └── stock-balance/services/                 # Existing Reused Shared Engine
│       ├── stock-posting-engine.service.ts     # Reused for atomic TRANSFER_DISPATCH / RECEIPT
│       └── stock-reservations.service.ts       # Reused for reservations upon approval
```

---

## Implementation Stages

### Stage 1 (Phase A): Existing System Audit & Integration Verification
- Audit database schema, `ApprovalPolicy`, `StockPostingEngine`, `StockReservationsService`, and RBAC tables.
- Validate that zero entity conflicts exist and confirm exact additive schema modifications.

### Stage 2 (Phase B): Database Architecture & Migrations
- Create additive Prisma schema definitions for `InventoryTransfer`, `InventoryTransferItem`, `InventoryTransferPicking`, `InventoryTransferPickingItem`, `InventoryTransferDispatch`, `InventoryTransferDispatchItem`, `InventoryTransferReceipt`, `InventoryTransferReceiptItem`, `InventoryTransferException`, `InventoryTransferStatusHistory`, and `InventoryTransferSetting`.
- Apply migrations, foreign key constraints, indexes, and PostgreSQL RLS policies.
- Initialize the designated company-wide Virtual Transit Warehouse record.

### Stage 3 (Phase C): Backend Domain Services Implementation
- Implement `TransferRequestService` (Draft, Submit, Cancel).
- Implement `TransferApprovalService` (Multi-level approvals, Separation of Duties, stock re-validation).
- Implement `TransferReservationService` (Delegation to `StockReservationsService`).
- Implement `TransferPickingService` (Task generation, barcode scan, batch/serial assignment).
- Implement `TransferDispatchService` (Atomic dispatch, reservation release, movement from source to virtual transit).
- Implement `TransferReceivingService` (Inspection, good vs. damaged segregation, movement from transit to destination).
- Implement `TransferExceptionService` & `TransferReconciliationService` (Shortage cases, evidence gathering, authorized write-offs).
- Implement `TransferReportingService` (In-transit aging, movement analytics).

### Stage 4 (Phase D): RBAC & ABAC Scoping
- Register `inventory_transfers` module and associated screens in `modules` and `screens` tables.
- Seed granular permissions (`transfers.request.*`, `transfers.approval.*`, `transfers.dispatch.*`, etc.).
- Enforce warehouse assignment scope verification in server functions and Supabase RLS.

### Stage 5 (Phase E): Frontend ERP Interface Implementation
- Build Screen 1: Transfer Dashboard with metrics and tabbed filters.
- Build Screen 2: Transfer Request Form with real-time stock lookup.
- Build Screen 3: Approval Queue with multi-level review actions.
- Build Screen 4: Picking Workspace with barcode scanning integration.
- Build Screen 5: Dispatch Workspace with vehicle and carrier manifest capture.
- Build Screen 6: Receiving Workspace with good/damaged quantity split and photo uploads.
- Build Screen 7: Discrepancy Investigation Workspace.
- Build Screen 8: Transfer Detail View with interactive audit timeline.
- Build Screen 9: In-Transit Aging & Movement Reports.
- Build Screen 10: Transfer Settings View.

### Stage 6 (Phase F): Transactional Outbox Events & Notifications
- Implement domain event triggers (`inventory.transfer.created`, `approved`, `dispatched`, `received`, `shortage_reported`, etc.).
- Connect outbox worker to notify relevant actors (requesters, approvers, dispatchers, receivers, controllers).

### Stage 7 (Phase G): Comprehensive Testing & Verification
- Execute 20 business flow tests.
- Execute concurrency tests (competing approvals exceeding available stock).
- Execute security tests (ABAC warehouse scope violations, self-approval blocking).
- Validate 100% ledger balance reconciliation.

### Stage 8 (Phase H): Documentation & Rollout Guide
- Deliver API specifications, database documentation, ERD, and operational user guides.

---

## Complexity Tracking

> **Constitution Check passed with zero violations. No special complexity justification required.**
