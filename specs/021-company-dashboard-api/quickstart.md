# Quickstart & Verification Guide: Company-Wide Inventory & POS Dashboard API

**Feature**: `021-company-dashboard-api`  
**Date**: 2026-11-30

---

## 1. Local Development & Environment Check

```powershell
# Typecheck
pnpm run typecheck

# Run full Vitest suite (or targeted dashboard tests once created)
pnpm test
pnpm vitest run src/test/dashboard

# Prisma schema & migration check (after Phase 0 approval and Phase 1 migration)
pnpm run prisma:generate
```

---

## 2. Phase-by-Phase Execution & Verification Gates

1. **Phase 0 (Audit & Planning — Current Gate)**:
   - Review [phase-0-audit.md](./phase-0-audit.md), [data-model.md](./data-model.md), and [permission-matrix.md](./contracts/permission-matrix.md).
   - **Stop and obtain explicit approval** before applying Migration A (68 permissions + conservative role grants) or Migrations B–D.
2. **Phase 1 (Foundation & Security)**:
   - Apply approved Migration A (`prisma migrate dev`), update `permissions.catalog.ts` & `default-roles.ts`, verify `security_audit_logs` entry.
   - Implement `api-response.ts`, `dashboard-filters.schema.ts`, `requireDashboardAuth`, `DashboardAuthorizer`, `withDashboardRlsContext`, and `GET /api/dashboard/auth/permissions`.
   - Run RBAC & scope isolation test suite across all 10 required security personas.
3. **Phases 2–6 (Domain Endpoints)**:
   - Implement each domain incrementally (`Overview/Products/Inventory` → `Purchasing/Receiving` → `POS/Shifts` → `Stock Count/Transfers` → `Notifications/Analytics`), verifying each phase with Vitest integration & business-rule tests before advancing.
4. **Phase 7 (Realtime, Export, Performance & Docs)**:
   - Implement `useDashboardRealtime` + invalidation publishers, `DashboardExportService` (CSV/XLSX), Migration D indexes, `EXPLAIN ANALYZE` checks, and full regression suite (`pnpm test` + `pnpm run typecheck`).

---

## 3. Mandatory RBAC & Security Test Matrix (10 Personas)

| # | Persona | Expected Outcome |
|---|---|---|
| 1 | Unauthenticated requester | `401 UNAUTHORIZED` on every `/api/dashboard/*` endpoint |
| 2 | Authenticated user without `dashboard.view` | `403 FORBIDDEN` on every `/api/dashboard/*` endpoint |
| 3 | User with `dashboard.view` + `dashboard.overview.view` only | Overview succeeds with restricted valuation/cash fields redacted; domain tabs return `403` |
| 4 | User with tab permission (`dashboard.inventory.view` + `.balances.view`) | Balances return `unit_cost: null`, `valuation_amount: null` |
| 5 | User without detailed metric permission (`dashboard.pos.cash_variance.view`) | `/pos/cash-variances` returns `403`; `/pos/register-sessions` omits `cash_variance` |
| 6 | Branch-restricted manager (`BRANCH` scope = Branch A) | Branch A succeeds; `?branch_id=BranchB` or Branch B warehouse returns `403 SCOPE_VIOLATION` |
| 7 | Warehouse-restricted clerk (`WAREHOUSE` scope = WH-1) | Only WH-1 rows returned; `?warehouse_id=WH-2` returns `403 SCOPE_VIOLATION` |
| 8 | Employee B accessing Employee A's personal notification | `GET /read /acknowledge` returns `403 FORBIDDEN` |
| 9 | User exporting with `dashboard.export` but missing `valuation.view` | Export succeeds with `unit_cost` & `valuation_amount` columns excluded |
| 10 | User requesting `/analytics/cash-variance-trends` without `dashboard.analytics.financial.view` | `403 FORBIDDEN` |

---

## 4. Performance Benchmarking (`EXPLAIN ANALYZE`) & Target SLOs

Run `EXPLAIN (ANALYZE, BUFFERS)` in PostgreSQL on the primary CTEs behind:
- `GET /api/dashboard/overview/summary` (Target p95: `< 1000 ms`)
- `GET /api/dashboard/inventory/balances?branch_id=...&warehouse_id=...` (Target p95: `< 1500 ms` filtered, `< 2000 ms` paginated)
- `GET /api/dashboard/analytics/inventory-valuation` (Target: bounded date range + index scan on `idx_ledger_cost_lookup`)

Record actual measured timings in the Phase 7 performance report—never report target thresholds as achieved without observed measurements.
