# Implementation Plan: Point of Sale (POS) Management Module

**Branch**: `014-pos-management-module` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/014-pos-management-module/spec.md`

---

## Summary

Implement a complete, production-ready **Point of Sale (POS) Management Module** integrated directly into the existing single-company Inventory and Sales Management ERP system.

Rather than duplicating core ERP entities or engines, this plan safely extends the existing `010-transactions-management` POS baseline (`PosTerminal`, `PosSession`, `PosSessionCashMovement`) and integrates seamlessly with:
- **Organization & Warehouse Rules**: `Company`, `Branch`, `Store`, `Warehouse`, `StoreWarehouse`, `WarehouseServiceBranch`.
- **Dynamic RBAC, ABAC & Governance**: `Employee`, `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `AssignmentScope`, `UserPermissionOverride`, `ApprovalPolicy`, `ApprovalAction`, `SecurityAuditLog`.
- **Catalog, Pricing & Promotions**: `Product`, `ProductVariant`, `ProductBarcode`, `UnitOfMeasure`, `ProductUnitConversion`, `Tax`, `PriceList` (`PricingResolutionService`), `Promotion`/`Coupon` (`PromotionCalculationService`).
- **Inventory, Sales, Invoices, Payments & Returns**: `InventoryItem`, `StockBalance`, `StockReservation`, `TransactionPostingEngine`, `StoreAvailabilityService`, `SalesOrder`, `SalesInvoice`, `SalesReturn`, `SalesExchange`, `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`, `InvoiceTemplate`, `DocumentPrintLog`, `DocumentSequence`, and `EventOutbox`.

Key architectural deliverables:
1. **Clean Separation of Lifecycles**: Independent lifecycle management for `PosTerminal`, `PosDevice`, `PosCashRegister`, `PosRegisterSession` (with partial unique `OPEN` constraint & `SELECT ... FOR UPDATE`), `PosSession`, `PosEmployeeShift` (with shift handover), and `PosTerminalEmployee`.
2. **Defense-in-Depth Security**: Dynamic database-driven RBAC (preserving all 10 existing `pos.*` keys + registering the complete 10-group POS Permission Catalog and 7 configurable role templates), contextual ABAC (`PosAuthorizationService`), salted `crypto.scrypt` PIN hashing (`EmployeePosCredential`) with brute-force lockout, and non-recursive Supabase PostgreSQL RLS (`has_pos_terminal_access()` + `has_permission()`).
3. **Server-Authoritative Atomic Checkout & Returns**: Zero trust in client prices/discounts/stock; deterministic row-locked `StockBalance` validation (`Available = On Hand - Reserved - Safety Stock`) supporting `BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`, and company-gated `ALLOW_NEGATIVE`; split/partial payments across `CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `GIFT_CARD`, `STORE_CREDIT`; idempotency keys; transactional outbox events.
4. **Complete UI Coverage**: All **20 Administration Screens** and **21 Operational POS Screens** built on the existing TanStack Start + React 19 + `shadcn/ui` + Tailwind CSS 4 + TanStack Query/Table + React Hook Form/Zod + Zustand + Framer Motion + `react-i18next` (`en`/`ar`) architecture.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js (ESM, `tsx` runtime)  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0, `vite` v6.2.0
- `react` v19.0.0, `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg`)
- `zod` v3.24.2, `react-hook-form` v7.54.2, `@hookform/resolvers` v3.10.0
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2
- `decimal.js` v10.6.0, `react-i18next` v17.1.9  
**Storage**: Local Supabase PostgreSQL with Row-Level Security (RLS) + Prisma 7; `DECIMAL(18, 4)` for all monetary and stock quantities; client IndexedDB/localStorage queue for authorized offline operations (`PosOfflineOperation` table for idempotent server sync).  
**Testing**: Vitest v3.0.7 (unit, integration, security/ABAC, RLS isolation, concurrency races, E2E workflows, and P95 latency checks).  
**Target Platform**: Web (Desktop Admin, POS Counter Touchscreens, Tablet/Mobile browsers, Kiosk mode) + Node.js SSR server runtime.  
**Project Type**: Full-stack enterprise ERP/POS web module integrated into TanStack Start + Supabase/PostgreSQL.  
**Framework & Infrastructure Alignment Note**: While the original prompt referenced Next.js 16 and Redis, the inspected repository (`package.json`, `src/router.tsx`, `src/modules/*`) runs exclusively on TanStack Start + Vite + Supabase Realtime + `EventOutbox` (with no Next.js or Redis). Per Rule #1 ("Use technologies already established; do not introduce alternative technologies without justification"), this plan builds natively on TanStack Start + Prisma 7 + Supabase + `EventOutbox`.  
**Performance Goals**:
- Operational POS checkout route ready in $\le 2\text{s}$ (`SC-001`)
- Barcode lookup & product search P95 $\le 500\text{ms}$ (`SC-001`)
- Local cart mutations $< 100\text{ms}$; server price/promo/tax recalc P95 $\le 500\text{ms}$ (`SC-002`)
- Zero N+1 queries; deterministic lock ordering prevents deadlocks under concurrent terminal load.  
**Constraints**:
- Single-company schema (`company_id` everywhere, zero `tenant_id`).
- Zero duplicate business entities or parallel inventory/invoice/payment/RBAC engines.
- Zero floating-point arithmetic; zero plaintext PIN storage or client PIN hash exposure.
- Backward compatibility with existing `010-transactions-management` POS invoices, sessions, and cash movements.  
**Scale/Scope**: 4 extended existing tables + 14 new normalized POS tables, 88+ granular permissions (including 10 preserved legacy `pos.*` keys), 7 configurable role templates, 41 UI screens (20 Admin + 21 Operational), 18 domain outbox events, and 7 hierarchical setting groups.

---

## Constitution Check

*GATE: Evaluated pre-design and re-checked post-design.*

Note: `.specify/memory/constitution.md` contains the uncustomized spec-kit template placeholders, so gates are evaluated against the active **User Global Rules v2.0** and **Repository Architecture Standards**:

| Rule / Architectural Principle | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **Package Manager: `pnpm`** | All CLI, Prisma, TypeScript, and Vitest tasks execute via `pnpm`. | **PASS** |
| **Testing: Vitest** | Automated unit, integration, concurrency, security, RLS, and E2E suites in `src/test/pos/`. | **PASS** |
| **UI: `shadcn/ui` + Tailwind 4 + Framer Motion + Lucide** | Reuses `src/components/ui/*`, Tailwind CSS 4, `lucide-react`, `react-icons`, `framer-motion`. | **PASS** |
| **State: Zustand + TanStack Query/Table + RHF + Zod** | Client cart/offline queue in Zustand; API data via TanStack Query + `createServerFn`; grids via TanStack Table; forms via React Hook Form + Zod. | **PASS** |
| **Database: Prisma 7 + Supabase RLS** | Prisma 7 schema (`prisma/schema.prisma`) + reversible SQL migrations for triggers, partial unique indexes, RLS policies, and RBAC seeds. | **PASS** |
| **Stack Reconciliation (TanStack Start vs Next.js)** | Repository uses TanStack Start/Router (observed in `package.json`), not Next.js (`proxy.ts`/`next-intl`/`next/image`). Preserving active ERP framework avoids introducing a conflicting stack. | **PASS (Justified)** |
| **i18n & SEO** | Translations added to `src/locales/en.json` and `src/locales/ar.json`; route metadata via `src/lib/seo/meta.ts`. | **PASS** |
| **Zero Entity/Engine Duplication** | Reuses `Store`, `Warehouse`, `Employee`, `Product`, `PriceList`, `Promotion`, `StockBalance`, `TransactionPostingEngine`, `SalesInvoice`, `SalesReturn`, `PaymentTransaction`, `ApprovalPolicy`, `SecurityAuditLog`, `EventOutbox`. | **PASS** |
| **RBAC + ABAC + RLS Defense in Depth** | Every `createServerFn`/API route validates `PosAuthorizationService` (RBAC + ABAC); PostgreSQL RLS enforces `current_company_id()`, `has_branch_scope()`, `has_pos_terminal_access()`, and `has_permission()`. | **PASS** |
| **Atomic Transactions & Decimal Precision** | `decimal.js` + `DECIMAL(18, 4)` + deterministic `SELECT ... FOR UPDATE` + `idempotency_key` + post-commit `EventOutbox`. | **PASS** |

*Post-Design Re-Check*: `data-model.md` and `contracts/*.ts` satisfy all gates above with zero unresolved violations.

---

## Project Structure

### Documentation (this feature)

```text
specs/014-pos-management-module/
├── spec.md                              # Business specification (validated)
├── plan.md                              # This implementation plan
├── research.md                          # Existing ERP analysis, gap analysis & decisions
├── data-model.md                        # Complete ERD, schema extensions, new tables, indexes & RLS
├── quickstart.md                        # Developer setup, migration & verification guide
├── contracts/                           # Zod & TypeScript interface contracts
│   ├── pos-terminals.contract.ts
│   ├── pos-rbac-employees.contract.ts
│   ├── pos-registers-sessions.contract.ts
│   └── pos-checkout-returns.contract.ts
└── checklists/
    └── requirements.md
```

### Source Code Architecture (repository root)

```text
prisma/
├── schema.prisma                        # Extend PosTerminal/PosSession/CashMovement/SalesInvoice/Enums + 14 new POS models
└── migrations/
    ├── 20261113100001_pos_terminals_warehouses_devices/migration.sql
    ├── 20261113100002_pos_registers_shifts_sessions/migration.sql
    ├── 20261113100003_pos_settings_carts_approvals_offline/migration.sql
    └── 20261113100004_pos_rls_and_rbac_seed/migration.sql

src/
├── lib/
│   └── events/domain-events.ts          # Add 18 POS domain event payload types
├── locales/
│   ├── en.json                          # Add pos.* localization keys (Admin + Operational)
│   └── ar.json                          # Add pos.* Arabic localization keys
├── modules/
│   ├── rbac/registry/
│   │   ├── permissions.catalog.ts       # Register full POS permission catalog (preserving 10 legacy keys)
│   │   ├── screens.registry.ts          # Register POS Admin & Operational screens
│   │   └── default-roles.ts             # Register 7 configurable POS business role templates
│   └── pos/
│       ├── api/                         # TanStack Start createServerFn RPCs (all ABAC-guarded)
│       │   ├── pos-terminals.api.ts
│       │   ├── pos-employees.api.ts
│       │   ├── pos-devices.api.ts
│       │   ├── pos-registers.api.ts
│       │   ├── pos-sessions.api.ts      # Extended with shift handover & force-close
│       │   ├── pos-checkout.api.ts      # Extended with server pricing, suspend/resume, approvals
│       │   ├── pos-returns.api.ts
│       │   ├── pos-settings.api.ts
│       │   ├── pos-reports.api.ts
│       │   └── pos-offline.api.ts
│       ├── schemas/                     # Zod schemas (syncing with contracts/)
│       ├── services/
│       │   ├── pos-authorization.service.ts   # Unified RBAC + ABAC + PIN + scope evaluator
│       │   ├── pos-pin.service.ts             # scrypt hashing, verification & brute-force lockout
│       │   ├── pos-terminal.service.ts        # Extended lifecycle, store/branch & warehouse validation
│       │   ├── pos-employee.service.ts        # N:M terminal assignments & performance metrics
│       │   ├── pos-device.service.ts          # Device & printer registration, heartbeat, revocation
│       │   ├── pos-register.service.ts        # Registers, register sessions, cash movements, reconciliation
│       │   ├── pos-session.service.ts         # Device/operating sessions & independent employee shifts
│       │   ├── pos-settings.service.ts        # Hierarchical Company->Branch->Store->Terminal resolver
│       │   ├── pos-sales.service.ts           # Refactored server-authoritative atomic checkout + suspended carts
│       │   ├── pos-returns.service.ts         # POS return/exchange facade over SalesReturnService
│       │   ├── pos-approval.service.ts        # Inline PIN + async queue approval bridge
│       │   ├── pos-offline-sync.service.ts    # Idempotent offline operation sync & conflict detection
│       │   ├── pos-reports.service.ts         # Dashboard KPIs, terminal/cash/employee reports, audit view
│       │   ├── pos-pricing.service.ts         # Existing (reused)
│       │   ├── pos-promotion.service.ts       # Existing (reused)
│       │   └── pos-offline-pricing.service.ts # Existing (reused)
│       ├── stores/
│       │   ├── pos-cart.store.ts              # Extended with shift/register/offline queue state
│       │   └── pos-operator.store.ts          # Active PIN-switched operator & lock state
│       └── components/                        # Reusable atomic UI/blocks for 20 Admin + 21 Operational screens
├── routes/
│   ├── pos/                             # 21 Operational POS screens (/pos, /pos/login, /pos/pin, /pos/search, /pos/scanner, /pos/cart, /pos/customers, /pos/discounts, /pos/payment, /pos/split-payment, /pos/confirmation, /pos/invoice/$invoiceId, /pos/receipt/$invoiceId, /pos/history, /pos/returns, /pos/suspended, /pos/open-register, /pos/close-register, /pos/cash-movements, /pos/approvals, /pos/offline-queue)
│   └── pos/admin/                       # 20 Admin POS screens (/pos/admin, /pos/admin/terminals, /pos/admin/terminals/create, /pos/admin/terminals/$terminalId/edit, /pos/admin/terminals/$terminalId, /pos/admin/terminals/$terminalId/employees, /pos/admin/terminals/$terminalId/warehouses, /pos/admin/devices, /pos/admin/registers, /pos/admin/register-sessions, /pos/admin/payment-methods, /pos/admin/settings/general, /pos/admin/settings/checkout, /pos/admin/settings/inventory, /pos/admin/settings/receipt, /pos/admin/roles, /pos/admin/approvals, /pos/admin/reports, /pos/admin/employee-performance, /pos/admin/audit-logs)
└── test/pos/                            # Unit, Integration, Security/ABAC, RLS, Concurrency & E2E suites
```

---

## Granular RBAC Permission Catalog, Role Matrix & Screen Registry

### Permission Catalog Reconciliation
All 10 existing `pos.*` keys (`pos.terminal.view`, `pos.sale.create`, `pos.discount.apply`, `pos.sale.void`, `pos.session.view`, `pos.session.open`, `pos.session.close`, `pos.session.cash_movement`, `pos.session.reconcile`, `pos.discount.override`) remain active alongside the full 10-group catalog (`pos.view`, `pos.create`, `pos.update`, `pos.delete`, `pos.activate`, `pos.deactivate`, `pos.suspend`, `pos.maintenance`, `pos.assign_employee`, `pos.remove_employee`, `pos.assign_warehouse`, `pos.change_default_warehouse`, `pos.assign_device`, `pos.manage_settings`, `pos.view_activity`, `pos.employee.*`, `pos.session.*`, `pos.checkout.*`, `pos.payment.*`, `pos.return.*`, `pos.cash.*`, `pos.warehouse.*`, `pos.reports.*`, `pos.audit.*`, `pos.device.*`).

### 7 Configurable Business Role Templates
1. **`pos_administrator` (POS Administrator)**: Terminal CRUD/lifecycle, warehouse/employee/device/payment/settings/receipt config, POS reports & audit view (no silent cash variance approval or self-override).
2. **`pos_manager` (POS Manager)**: Assigned terminal management, employee assignments, register open/close/reconcile/approve variance/force-close, sensitive operation approvals, returns approval, branch POS & performance reports.
3. **`senior_cashier` (Senior Cashier)**: Full checkout, higher discount threshold, authorized returns/exchanges/refunds, selected floor approvals (if policy permits), register open/close, own terminal transaction history.
4. **`cashier` (Cashier)**: Terminal login/PIN switch, scan/search, cart create/edit/suspend/resume, customer select, authorized discounts/payments, complete sale, receipt print/reprint, view permitted history.
5. **`sales_associate` (Sales Associate)**: Search products, check availability, build/suspend carts, select customers — **explicitly denied** payment collection, refunds, cash adjustments, and register closing.
6. **`stock_controller` (Stock Controller)**: View stock/availability/warehouse assignments, inspect discrepancies, assist with warehouse selection — **explicitly denied** checkout completion, payments, refunds, and register cash operations.
7. **`pos_auditor` (POS Auditor)**: Strictly read-only across transactions, register sessions, cash movements, approvals, audit logs, and report/audit exports.

### 20 Administration Screens + 21 Operational POS Screens
Every screen is registered in `screens.registry.ts` and `screens` table with its `requiredPermissionKey`, `RBACRouteGuard`, loading/empty/error/permission-denied states, and `PermissionGate` dynamic action visibility.

---

## Phased Implementation Roadmap (8 Phases)

1. **Phase 1: Existing System Analysis & Contracts** — *(Completed in `research.md`, `data-model.md`, `contracts/`)*
2. **Phase 2: Database Migrations & RLS Foundation** — Update `prisma/schema.prisma`, author the 4 versioned SQL migrations (terminal/warehouse/device extensions, register/session/shift separation + backfill, settings/suspended carts/approvals/offline queue, triggers/partial unique indexes/RLS helpers & policies), verify reversibility and `prisma generate`.
3. **Phase 3: RBAC, Employee Assignments, PIN Auth & ABAC Engine** — Seed POS module, screens, 88+ permissions, and 7 role templates; build `PosPinService`, `PosEmployeeService`, and `PosAuthorizationService`; verify negative security & RLS isolation tests.
4. **Phase 4: POS Administration Services & 20 Admin Screens** — Implement `PosTerminalService`, `PosDeviceService`, `PosSettingsService` (hierarchical resolver), payment method config, and the 20 Administration routes + components with `en`/`ar` i18n.
5. **Phase 5: Cash Registers, Register Sessions, POS Sessions & Shifts** — Implement `PosRegisterService` and `PosSessionService` (independent shifts, handover, concurrency-safe opening/closing, variance approval, force closure) + operational register/shift UI.
6. **Phase 6: Server-Authoritative Retail Checkout** — Refactor `PosSalesService` for authoritative pricing/promotions/taxes, row-locked stock validation (`BLOCK`/`MANAGER_APPROVAL`/`ALTERNATIVE_WAREHOUSE`/`BACKORDER`/`ALLOW_NEGATIVE`), split/partial payments, Gift Card adapter, suspended carts, and receipt printing (`DocumentPrintLog`) + Operational Checkout UI screens.
7. **Phase 7: Returns, Exchanges, Approvals, Reports & Offline Queue** — Implement `PosReturnsService`, `PosApprovalService`, `PosReportsService`, `PosOfflineSyncService`, transactional `EventOutbox` emitters, and remaining Operational screens (Returns & Exchange, Manager Approval, Offline Queue, Sales History).
8. **Phase 8: Comprehensive Verification & Production Readiness** — Execute full Vitest unit, integration, security (all 12 attack scenarios), RLS, concurrency (last unit, dual register open/close, idempotent retries), E2E workflow, and performance P95 benchmark suites; update `docs/` and produce final audit/readiness report.

---

## Remaining Risks & Technical Debt to Track

- **Legacy `PosSession` Columns**: Retaining `openingFloat`/`expectedCash`/`actualCash` as nullable legacy columns on `pos_sessions` preserves backward compatibility with existing `010-transactions-management` queries/tests; a future cleanup migration can deprecate direct reads once all consumers migrate to `pos_register_sessions`.
- **External Payment Terminals & Thermal Printers**: Browser-based POS relies on standard WebUSB/network-bridge or manual reference adapters for hardware peripherals and payment gateways until physical vendor SDKs are paired in store environments.
- **Unanswered Clarifications (Q2–Q5)**: Documented as architectural defaults in `research.md` Section 2 (Decision 6); revisit if business stakeholders require a full internal Gift Card ledger or stock reservations on suspended carts.
