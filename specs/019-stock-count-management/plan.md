# Implementation Plan: Stock Count & Stocktaking Management Module

**Branch**: `019-stock-count-management` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/019-stock-count-management/spec.md`  

---

## Summary

Implement a production-grade, enterprise **Stock Count & Stocktaking Management Module** that natively extends the existing Inventory and POS system without introducing duplicate or parallel inventory tracking.

The module provides end-to-end stocktaking lifecycle control (`DRAFT` → `SCHEDULED` → `RELEASED` → `IN_PROGRESS` → `COUNT_COMPLETED` → `UNDER_REVIEW` → `PENDING_APPROVAL` → `APPROVED` → `POSTED` → `CLOSED`), Scope-Based POS Operational Locking (`HARD_FREEZE`, `SOFT_LOCK`, `SNAPSHOT_COUNT`), mobile/barcode counting with strict backend Blind Count protection, cutoff-aware snapshot variance calculation, multi-round recounts preserving historical counts, segregation of duties, and atomic adjustment posting directly into the existing `StockPostingEngine`.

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
- `@zxing/browser` v0.2.1 & `@zxing/library` v0.23.0 (camera and handheld barcode scanning)  
**Storage**: PostgreSQL 15+ (local Supabase stack) with RLS; `DECIMAL(18, 4)` for all quantities and valuation costs; zero floating-point arithmetic.  
**Testing**: Vitest v3.0.7 (unit, integration, concurrency locking, and idempotency tests)  
**Target Platform**: Web (desktop & tablet browsers), handheld barcode scanner terminals, Node.js server runtime  
**Project Type**: Full-stack enterprise web application (SSR + React 19)  
**Performance Goals**:
- Active POS operational lock lookup: < 50ms (indexed scope evaluation).
- POS notification push to active terminals: < 2,000ms.
- Mobile barcode scan & entry submission: < 3,000ms per item.
- Snapshot capture for 50,000+ warehouse items: < 5,000ms background execution.  
**Constraints**:
- Single-company enterprise scope (universal `company_id`, zero multi-tenant columns).
- Zero parallel inventory systems; all stock balance and ledger mutations delegate to existing `StockPostingEngine`.
- POS cash drawer, shift handover, and non-stock operations must NEVER be terminated or blocked by a count session.
- Blind count expected quantities and stock balances must be stripped at the backend/API layer, not just in UI.
- Historical count entries are immutable; multi-round recounts append new rounds without overwriting Round 1.
- Strict segregation of duties: counters cannot approve their own count when policy mandates independent approval.  
**Scale/Scope**: Support full warehouse physical counts (up to 100,000 SKUs), multi-warehouse cycle count schedules, concurrent counting teams, and 100% audit logging.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 covering all 22 business rules, POS locking, and reconciliation. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, shadcn/ui, Tailwind CSS 4, Lucide React icons, Framer Motion. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages mobile scanning state, offline queues, and count session filters. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions with cached client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching DB constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies and row-level locks. | **PASS** |
| **VIII. Decoupled Stock Balances** | Count adjustment postings strictly delegate to existing `StockPostingEngine`. | **PASS** |
| **IX. Separation of Duties** | Enforced at service and approval engine layers; self-approval strictly rejected. | **PASS** |
| **X. Concurrency Safety** | Scope locks and postings use pessimistic locking (`SELECT ... FOR UPDATE`) with deterministic key sorting. | **PASS** |
| **XI. Immutable Audit Logs** | Write-once append-only tables for `inventory_count_entries` and `inventory_ledger_entries`. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/019-stock-count-management/
├── spec.md              # Feature specification (completed & clarified)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── count-plans.contract.ts
│   ├── count-sessions.contract.ts
│   ├── count-execution.contract.ts
│   ├── count-variances.contract.ts
│   ├── count-approvals.contract.ts
│   ├── count-locks.contract.ts
│   ├── count-reports.contract.ts
│   └── count-automation.contract.ts
├── checklists/          # Feature checklists & validation gates (completed)
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── stock-count/                                # Stock Count & Stocktaking Domain
│   │   ├── api/                                    # Server Functions (RPC / Mutations)
│   │   │   ├── count-plans.server.ts
│   │   │   ├── count-sessions.server.ts
│   │   │   ├── count-execution.server.ts
│   │   │   ├── count-variances.server.ts
│   │   │   ├── count-approvals.server.ts
│   │   │   ├── count-locks.server.ts
│   │   │   ├── count-reports.server.ts
│   │   │   └── count-automation.server.ts
│   │   ├── components/                             # UI Components (Atomic Design)
│   │   │   ├── dashboard/                          # Count Dashboard & KPI cards
│   │   │   ├── plans/                              # Plan Builder & Scope Selector
│   │   │   ├── sessions/                           # Session List, Detail & Lifecycle Modal
│   │   │   ├── execution/                          # Barcode Scanner & Mobile Count Pad
│   │   │   ├── variances/                          # Variance Review & Investigation Modal
│   │   │   ├── recounts/                           # Recount Dispatch & Round Comparison
│   │   │   ├── approvals/                          # Multi-Tier Approval Center
│   │   │   ├── reports/                            # Accuracy, Shrinkage & Lock Reports
│   │   │   └── automation/                         # ABC & Schedule Rule Configurator
│   │   ├── hooks/                                  # React Query Hooks & Scanner Listeners
│   │   │   ├── useStockCountSessions.ts
│   │   │   ├── useStockCountExecution.ts
│   │   │   └── useStockCountLocks.ts
│   │   ├── schemas/                                # Zod validation schemas
│   │   ├── services/                               # Domain Business Logic Services
│   │   │   ├── count-plan.service.ts
│   │   │   ├── count-session.service.ts
│   │   │   ├── count-snapshot.service.ts
│   │   │   ├── count-execution.service.ts
│   │   │   ├── count-variance-engine.service.ts
│   │   │   ├── count-recount.service.ts
│   │   │   ├── count-approval.service.ts
│   │   │   ├── count-lock.service.ts               # POS Operational Lock Interceptor
│   │   │   ├── count-reports.service.ts
│   │   │   └── count-automation.service.ts
│   │   ├── stores/                                 # Zustand State Stores
│   │   │   ├── stock-count-scanner.store.ts
│   │   │   └── stock-count-offline.store.ts
│   │   └── types/                                  # Domain TypeScript Types
│   ├── pos/
│   │   ├── components/
│   │   │   └── layout/
│   │   │       └── PosStockCountBanner.tsx         # Real-time cashier notification banner
│   │   └── services/
│   │       └── pos-sales.service.ts                # Integrated with StockCountLockService
│   └── rbac/
│       └── registry/
│           └── permissions.catalog.ts              # Extended with inventory.count.* permissions
├── routes/
│   └── inventory/
│       └── count/
│           ├── index.tsx                           # /inventory/count (Dashboard)
│           ├── plans.tsx                           # /inventory/count/plans
│           ├── sessions.tsx                        # /inventory/count/sessions
│           ├── $sessionId.tsx                      # /inventory/count/$sessionId (Detail)
│           ├── execute.$sessionId.tsx              # /inventory/count/execute/$sessionId
│           ├── variances.$sessionId.tsx            # /inventory/count/variances/$sessionId
│           ├── recounts.$sessionId.tsx             # /inventory/count/recounts/$sessionId
│           ├── approvals.tsx                       # /inventory/count/approvals
│           ├── reports.tsx                         # /inventory/count/reports
│           └── automation.tsx                      # /inventory/count/automation
└── test/
    ├── inventory/
    │   ├── stock-count-lifecycle.test.ts
    │   ├── stock-count-variance-engine.test.ts
    │   └── stock-count-blind-security.test.ts
    └── pos/
        └── pos-stock-count-locking.test.ts
```

---

## Complexity Tracking

| Requirement / Pattern | Why Needed | Simpler Alternative Rejected Because |
| :--- | :--- | :--- |
| **Scope-Based Locking Table** (`inventory_count_operational_locks`) | Fine-grained isolation per warehouse/location/item. Unrelated stores continue operating normally. | Global POS lockout rejected because it paralyzes business across unaffected retail stores. |
| **Cutoff Reconciliation Formula** | Accounts for valid inventory movements posted between snapshot and physical count cutoff. | Comparing physical count directly to an outdated snapshot produces false shrinkage and phantom discrepancies. |
| **Backend DTO Projections for Blind Count** | Ensures non-supervisors cannot inspect expected quantities via developer tools or network requests. | Client-side UI column hiding is insecure and trivial to bypass via DevTools. |
| **Append-Only Recount Entries** | Preserves Round 1, Round 2, Round 3 entries for forensic auditing and counter evaluation. | Overwriting count entries destroys the audit trail and hides recount discrepancy history. |
