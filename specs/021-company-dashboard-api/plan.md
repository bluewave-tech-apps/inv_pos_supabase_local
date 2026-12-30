# Implementation Plan: Company-Wide Inventory & POS Dashboard API

**Branch**: `021-company-dashboard-api` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/021-company-dashboard-api/spec.md`

---

## Summary

The **Company-Wide Inventory & POS Dashboard API** delivers a unified, role-authorized, real-time operational and analytical backend layer across 12 functional groups (**102 endpoints**) on top of the existing single-company operational system. Following the Phase 0 audit ([phase-0-audit.md](./phase-0-audit.md)), the implementation uses **TanStack Start file-based server routes** (`src/routes/api/dashboard/**/*.ts`) backed by a layered domain module (`src/modules/dashboard/`) and **PostgreSQL-native CTE aggregations** via Prisma 7 (`$queryRaw`), reusing existing RBAC evaluation (`evaluateEffectivePermission`, `resolveAuthorizedWarehouseScope`), math utilities (`pos-math.ts`, `count-math.ts`, `transfer-math.ts`, `purchasing-calculations.ts`, `resolveEffectiveReorderPolicy`), audit logging (`logSecurityEvent`), and Supabase Realtime Broadcast (without Redis). Zero duplicate operational tables or business calculations are introduced; only missing granular permissions (`68` keys alongside reused `dashboard.analytics.view`), per-employee notification receipts/severity, optional async export jobs, and justified indexes are proposed for approval prior to Phase 1 execution.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3 / Node.js 22 / Vite 6.2.0  
**Primary Dependencies**: TanStack Start (`@tanstack/react-start@^1.112.0`), TanStack Router (`^1.112.0`), React `^19.0.0`, TanStack Query (`^5.66.9`), TanStack Table (`^8.21.2`), Prisma 7 (`@prisma/adapter-pg@^7.10.1`, `pg@^8.13.3`), `@supabase/supabase-js@^2.49.1`, `@supabase/ssr@^0.5.2`, Zod (`^3.24.2`), Zustand (`^5.0.3`), `decimal.js@^10.6.0`, `date-fns@^4.4.0`, `i18next@^26.5.12`, Tailwind CSS `^4.0.9`, Lucide React (`^1.16.0`)  
**Storage**: PostgreSQL 17.6 (Supabase Local) via Prisma 7 (`prisma/schema.prisma` + `prisma/migrations/`); private Supabase Storage bucket (`dashboard-exports`) for large async exports if enabled  
**Testing**: Vitest 3.0.7 (`pnpm test`, node environment) + `tsc --noEmit` (`pnpm run typecheck`)  
**Target Platform**: Full-stack web application (Linux/Windows Node.js server runtime + modern desktop/tablet browsers)  
**Project Type**: Modular monolith web application (`src/modules/*` + `src/routes/api/*`)  
**Performance Goals**: Overview summary p95 `< 1s`; standard filtered APIs p95 `< 1.5s`; paginated detailed tables p95 `< 2s` (measured via `EXPLAIN ANALYZE` and integration benchmarks during Phase 7)  
**Constraints**:
- Single-company multi-branch/multi-warehouse scope resolved strictly from authenticated employee context (no client-supplied `company_id`, no multi-tenancy).
- Prisma connects as `postgres` owner role bypassing RLS by default; every dashboard query MUST enforce authentication (never `getTenantContext()` fallback), granular RBAC, `effective_from`/`effective_to` assignment checks, explicit SQL `company_id` + branch/warehouse predicates, and optional `withDashboardRlsContext` transaction context.
- Zero duplicate operational tables or business calculation logic; guard explicitly against the 6 verified existing-code quirks (`stock_status` double-counting, `WH-TRANSIT-VIRTUAL`, `total_items_counted` raw increment, unapproved count shrinkage, draft PO committed amounts, `QUARANTINE` typo).
- No Redis; Supabase Realtime uses scoped invalidation-only Broadcast channels.
- Export `.xlsx` support requires adding `exceljs` in Phase 7; PDF returns `422 UNSUPPORTED_FORMAT` unless a PDF generator package is explicitly approved.  
**Scale/Scope**: 102 HTTP endpoints across 12 API groups, 69 granular `dashboard.*` permissions (1 reused + 68 new), 11 UI tabs, bilingual EN/AR notifications & labels.

---

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked post-Phase 1 design.*

| Gate | Criterion | Status | Evaluation & Justification |
|---|---|---|---|
| **Gate 1: Single Source of Truth** | Zero duplicate operational tables or business calculation logic | **PASS** | All KPIs, balances, POs, receipts, POS sessions, shifts, counts, transfers, and notifications query existing operational tables and reuse `resolveEffectiveReorderPolicy`, `pos-math.ts`, `count-math.ts`, `transfer-math.ts`, `CountLockService`, and `purchasing-calculations.ts`. |
| **Gate 2: Mandatory Auth, RBAC & Scope** | Every endpoint authenticated, permission-checked, and scope-enforced | **PASS** | Dedicated `requireDashboardAuth` + `DashboardAuthorizer` rejects `employeeId: null`, checks assignment active windows, enforces `COMPANY`/`BRANCH`/`WAREHOUSE` scope, and maps all 102 endpoints explicitly in [permission-matrix.md](./contracts/permission-matrix.md). |
| **Gate 3: Read-Only Operational Integrity** | Dashboard APIs never mutate stock, purchasing, POS, or transfer records | **PASS** | 97 read-only `GET` endpoints; only permitted user actions are `notifications/:id/read`, `notifications/:id/acknowledge`, `notifications/read-all` (via `app_notification_receipts`), and audited `POST /export`. |
| **Gate 4: Financial & Sensitive Data Protection** | Inventory valuation uses costing policy; multi-currency obeys conversion rules; sensitive metrics gated | **PASS** | Valuation uses latest `inventory_ledger_entries.unit_cost` (never selling price); multi-currency converts via `currency_rates` or returns `by_currency` breakdown; valuation, PPV, sales, cash variance, and financial analytics require dedicated permissions. |
| **Gate 5: Entity & State Separation** | POS Terminal vs Register Session vs Shift; Stock Statuses; In-Transit Transfers | **PASS** | Distinct DTOs and queries keep `pos_terminals`, `pos_register_sessions`, and `pos_employee_shifts` separate; `AVAILABLE` stock excludes `WH-TRANSIT-VIRTUAL` and never double-subtracts `DAMAGED`/`QUARANTINED`; dispatched transfers never count as destination stock. |
| **Gate 6: Stack & Rules Conformance** | Conforms to repo conventions and ANTIGRAVITY RULES v2.0 | **PASS** | Uses pnpm, Vitest, TanStack Start/Router/Query/Table, Zod, Zustand, Prisma 7, Supabase Realtime (no Redis), Lucide React, i18next, TypeScript strict types. |

---

## Project Structure

### Documentation (this feature)

```text
specs/021-company-dashboard-api/
├── spec.md                              # Business specification (validated)
├── phase-0-audit.md                     # Mandatory Phase 0 DB, API, RBAC & RLS audit
├── plan.md                              # Implementation plan (this file)
├── research.md                          # 12 architectural & technical decisions
├── data-model.md                        # Complete DB source mapping & 4 proposed migrations
├── quickstart.md                        # Verification, RBAC matrix & benchmarking guide
├── checklists/
│   └── requirements.md                  # Spec quality checklist
└── contracts/
    ├── dashboard-common.contract.ts     # Shared Zod schemas, envelopes & UI auth contract
    ├── dashboard-endpoints.contract.ts  # All 102 endpoints & response DTOs
    ├── permission-matrix.md             # 69 permissions, role grants, 102-endpoint & UI matrices
    └── realtime-events.md               # Supabase Realtime broadcast & invalidation mapping
```

### Source Code (repository root)

```text
src/
├── routes/
│   └── api/
│       └── dashboard/
│           ├── auth.permissions.ts
│           ├── overview/                # summary.ts, kpis.ts, attention.ts, activity.ts, trends.ts
│           ├── products/                # summary.ts, statuses.ts, pending-approval.ts, catalog-health.ts, missing-data.ts, top-moving.ts, slow-moving.ts, non-moving.ts, $productId.ts
│           ├── inventory/               # summary.ts, balances.ts, low-stock.ts, out-of-stock.ts, valuation.ts, incoming.ts, reserved.ts, damaged.ts, movements.ts, by-warehouse.ts, by-location.ts, slow-moving.ts, integrity.ts
│           ├── purchasing/              # summary.ts, orders.ts, pending-approval.ts, awaiting-delivery.ts, partially-received.ts, overdue.ts, supplier-performance.ts, price-variance.ts, lead-time.ts
│           ├── receiving/               # summary.ts, pending.ts, history.ts, discrepancies.ts, inspection.ts, supplier-variance.ts
│           ├── pos/                     # summary.ts, terminals.ts, register-sessions.ts, active-sessions.ts, awaiting-close.ts, sales-summary.ts, payment-summary.ts, refunds.ts, cash-variances.ts
│           ├── shifts/                  # summary.ts, active.ts, upcoming.ts, completed.ts, exceptions.ts, attendance.ts, reconciliation.ts
│           ├── stock-count/             # summary.ts, active.ts, planned.ts, awaiting-review.ts, awaiting-approval.ts, variances.ts, recounts.ts, $countId.ts
│           ├── transfers/               # summary.ts, pending.ts, awaiting-approval.ts, preparing.ts, in-transit.ts, partial-receiving.ts, exceptions.ts, history.ts
│           ├── notifications/           # summary.ts, index.ts, unread.ts, critical.ts, $notificationId.ts, $notificationId.read.ts, $notificationId.acknowledge.ts, read-all.ts
│           ├── analytics/               # 16 analytics route files
│           └── export/                  # index.ts, $exportId.status.ts, $exportId.download.ts
├── modules/
│   └── dashboard/
│       ├── security/                    # auth-context.server.ts, authorizer.server.ts, rls-context.server.ts
│       ├── permissions/                 # dashboard-permissions.ts, permission-metadata.service.ts
│       ├── schemas/                     # dashboard-filters.schema.ts, dashboard-export.schema.ts
│       ├── services/                    # overview, products, inventory, purchasing, receiving, pos, shifts, stock-count, transfers, notifications, analytics, currency.service.ts
│       ├── repositories/                # PostgreSQL CTE repositories using prisma.$queryRaw
│       ├── export/                      # dashboard-export.service.ts, csv-formatter.ts, xlsx-formatter.ts
│       ├── realtime/                    # dashboard-realtime-publisher.server.ts, useDashboardRealtime.ts
│       ├── types/                       # dashboard.types.ts
│       └── utils/                       # api-response.ts, serialization.ts
└── test/
    └── dashboard/                       # API, RBAC (10 personas), business-rule, Realtime & regression suites
```

**Structure Decision**: Adapts the prompt's logical layout into the repository's real conventions (`src/routes/api/dashboard/**/*.ts` for TanStack Start HTTP routes and `src/modules/dashboard/` for layered security, validation, services, repositories, Realtime, and export), matching all 31 existing modules.

---

## Phased Implementation Roadmap (Aligned with Prompt Section 16)

1. **Phase 0 — Audit and API Planning *(Completed in this `/speckit-plan` output; awaiting approval)***:
   - Deliverables ready: [phase-0-audit.md](./phase-0-audit.md), [data-model.md](./data-model.md), [permission-matrix.md](./contracts/permission-matrix.md), [dashboard-endpoints.contract.ts](./contracts/dashboard-endpoints.contract.ts), [realtime-events.md](./contracts/realtime-events.md).
   - **Approval Gate**: Do NOT run any DB/permission migrations until Phase 0 findings and proposed Migrations A–D are approved.
2. **Phase 1 — API Foundation, Security & Permissions**:
   - Execute Migration A (`68` missing permissions + conservative role grants + audit log), update `permissions.catalog.ts` & `default-roles.ts`.
   - Implement `api-response.ts`, `dashboard-filters.schema.ts`, `requireDashboardAuth`, `DashboardAuthorizer`, `withDashboardRlsContext`, `GET /api/dashboard/auth/permissions`, and core RBAC tests.
3. **Phase 2 — Overview, Products & Inventory APIs**:
   - Implement 5 Overview endpoints, 9 Products endpoints, and 13 Inventory endpoints + business-rule tests (`AVAILABLE`-only stock, reorder overrides, ledger-cost valuation, negative stock integrity).
4. **Phase 3 — Purchasing & Receiving APIs**:
   - Implement 9 Purchasing endpoints and 6 Receiving endpoints + partial receiving, unit conversion, and PPV tests.
5. **Phase 4 — POS & Employee Shifts APIs**:
   - Implement 9 POS endpoints and 7 Shifts endpoints + strict entity separation and full cash-drawer variance tests.
6. **Phase 5 — Stock Count & Warehouse Transfers APIs**:
   - Implement 8 Stock Count endpoints and 8 Transfers endpoints + distinct-item progress, recount latest-round, lock scope, and in-transit exclusion tests.
7. **Phase 6 — Notifications & Analytics APIs**:
   - Apply approved Migration B (`app_notification_receipts` + `severity` + RLS hardening), implement 8 Notifications endpoints (with audit logging on acknowledge) and 16 Analytics endpoints (with multi-currency & financial permission gates).
8. **Phase 7 — Realtime, Export, Optimization & Documentation**:
   - Implement `useDashboardRealtime` + invalidation publishers, `DashboardExportService` (CSV + `exceljs` `.xlsx`, optional Migration C), Migration D indexes, `EXPLAIN ANALYZE` performance report, API documentation, and full regression tests.

---

## Complexity Tracking

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| `app_notification_receipts` + `severity` (Migration B) | Existing `app_notifications` lacks `acknowledged_at` and `severity`, and shares a single `is_read` boolean on broadcast rows (`recipient_employee_id IS NULL`) across all employees | Updating `app_notifications.is_read` directly causes Employee A reading/acknowledging a broadcast alert to mark it read/acknowledged for all other employees |
| Optional `dashboard_export_jobs` (Migration C) | Supports asynchronous status/download tracking (`GET /:exportId/status`, `/:exportId/download`) for large exports (>10k rows) without Redis/BullMQ | In-memory job map would be lost across server restarts and could not enforce database RLS ownership (`requested_by_employee_id`) |
