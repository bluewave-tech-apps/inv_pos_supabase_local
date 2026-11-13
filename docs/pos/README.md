# Enterprise Point of Sale (POS) Management Module — Production Documentation Index

**Feature**: `014-pos-management-module`  
**Stack**: TanStack Start · TanStack Router · React 19 · Prisma 7 (`@prisma/adapter-pg`) · PostgreSQL / Supabase SSR + RLS · Zod · `decimal.js` · Zustand 5 · TanStack Query & Table · `shadcn/ui` · Vitest 3  
**Database Isolation**: Single-company ERP (`company_id` scoped, zero `tenant_id`) with branch/store/warehouse hierarchy

---

## Documentation Deliverables

| Guide | Coverage |
| :--- | :--- |
| [Architecture, ERD & Defense-in-Depth Security](./architecture-and-security.md) | System topology, Entity-Relationship model, PostgreSQL triggers & partial unique indexes, 95-permission RBAC catalog, 7 role templates, contextual ABAC (`PosAuthorizationService`), `crypto.scrypt` operator PIN lifecycle, Separation of Duties (SoD), and 15-table Supabase RLS |
| [API Catalog, Hierarchical Settings & Operations](./api-settings-operations.md) | Complete REST API (`45` route handlers under `/api/pos/**`) & `createServerFn` API catalog, 7 setting groups across 4 resolution tiers, retail checkout/return/register/shift workflows, offline queue conflict resolution, and security/performance benchmark verification |

---

## Core Artifact & Deliverable Traceability

| Category | Deliverable Path | Scope & Purpose |
| :--- | :--- | :--- |
| **Specification & Plan** | [spec.md](../../specs/014-pos-management-module/spec.md) · [plan.md](../../specs/014-pos-management-module/plan.md) · [data-model.md](../../specs/014-pos-management-module/data-model.md) · [quickstart.md](../../specs/014-pos-management-module/quickstart.md) | Functional requirements, success criteria (`SC-001`–`SC-008`), schema design & quickstart guide |
| **Contracts** | [pos-terminals.contract.ts](../../specs/014-pos-management-module/contracts/pos-terminals.contract.ts) · [pos-rbac-employees.contract.ts](../../specs/014-pos-management-module/contracts/pos-rbac-employees.contract.ts) · [pos-registers-sessions.contract.ts](../../specs/014-pos-management-module/contracts/pos-registers-sessions.contract.ts) · [pos-checkout-returns.contract.ts](../../specs/014-pos-management-module/contracts/pos-checkout-returns.contract.ts) | Shared domain DTO & service boundary contracts |
| **SQL Migrations** | [20261113100001](../../prisma/migrations/20261113100001_pos_terminals_and_rbac/migration.sql) · [20261113100002](../../prisma/migrations/20261113100002_pos_cash_registers_and_sessions/migration.sql) · [20261113100003](../../prisma/migrations/20261113100003_pos_settings_approvals_offline/migration.sql) · [20261113100004](../../prisma/migrations/20261113100004_pos_rls_and_rbac_seed/migration.sql) | Schema DDL, triggers, partial unique indexes, RLS helpers/policies, 95 `pos.*` permissions & 7 role templates |
| **Services (17)** | `src/modules/pos/services/*.service.ts` | Terminal, device, employee, PIN, authorization (ABAC), settings, register, session/shift, pricing, promotion, offline pricing, sales checkout, returns/exchanges, approvals, reports/CSV, offline sync, audit/outbox |
| **Schemas & Types** | [pos.schema.ts](../../src/modules/pos/schemas/pos.schema.ts) · [pos-terminals.schema.ts](../../src/modules/pos/schemas/pos-terminals.schema.ts) · [pos-rbac.schema.ts](../../src/modules/pos/schemas/pos-rbac.schema.ts) · [pos-registers.schema.ts](../../src/modules/pos/schemas/pos-registers.schema.ts) · [pos.types.ts](../../src/modules/pos/types/pos.types.ts) | Zod request validators & strict TypeScript DTO types |
| **ServerFns (10)** | `src/modules/pos/api/pos-*.api.ts` | Typed TanStack Start server functions protected by `requireAuthorizedPosContext` |
| **REST Endpoints (45)** | `src/routes/api/pos/**` | JSON HTTP handlers wrapped with `jsonOk` / `jsonCreated` / `jsonError` & security headers |
| **Zustand Stores (3)** | [pos-cart.store.ts](../../src/modules/pos/stores/pos-cart.store.ts) · [pos-operator.store.ts](../../src/modules/pos/stores/pos-operator.store.ts) · [pos-offline-queue.store.ts](../../src/modules/pos/stores/pos-offline-queue.store.ts) | Client cart/session state, fast PIN cashier switching, persistent offline operation queue |
| **UI Routes (42)** | `src/routes/pos/**` (`20` `/pos/admin/**` routes + `22` operational routes including `/pos` hub & `/pos/receipt/$invoiceId`) | Permission-guarded retail & administration screens with `en`/`ar` i18n |
| **Verification Suites (11)** | `src/test/pos/*.spec.ts` | Integration, concurrency locking, 12-vector security/RLS isolation, E2E workflow & P95 latency benchmarks |

---

## Quick Verification Workflow

Run against a local PostgreSQL instance with migrations applied (`DATABASE_URL` configured in `.env`):

```powershell
# 1. Regenerate Prisma client & TanStack route tree
pnpm exec prisma generate
pnpm exec tsr generate

# 2. Verify all 11 POS test suites (unit, integration, concurrency, security/RLS, E2E & P95)
pnpm test src/test/pos

# 3. Verify specific suites
pnpm test src/test/pos/pos-security-rls.spec.ts
pnpm test src/test/pos/pos-e2e-performance.spec.ts
```

