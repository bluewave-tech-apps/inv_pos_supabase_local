# Implementation Plan: Refund Management Module

**Branch**: `017-refund-management` | **Date**: 2026-11-15 | **Spec**: [spec.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/017-refund-management/spec.md)  
**Input**: Feature specification from `/specs/017-refund-management/spec.md`

## Summary

Design and implement an enterprise, production-ready **Refund Management Module** inside the existing single-company Inventory & POS application, unifying both the **Management Refund Interface** and **POS Refund Workflow** over one shared Refund Domain Service (`src/modules/refunds/`). The module separates three independent concerns—(1) Refund Request & Multi-Level Approval, (2) Physical Return Receiving, Inspection & Split Inventory Dispositions, and (3) Financial Refund Payment Execution, Retries & Reconciliation—while strictly reusing the existing `InventoryTransaction` / `StockBalance` ledger, `PaymentTransaction` / `RefundTransaction` financial ledger, `PosSessionCashMovement` drawer ledger, `EventOutbox`, `SecurityAuditLog`, and Supabase RLS RBAC engine without duplicating ledgers or mutating original `POSTED` sales invoices.

## Technical Context

**Language/Version**: TypeScript 5.7.3 (strict mode), React 19.0.0, Node.js 22  
**Primary Dependencies**: TanStack Start (`@tanstack/react-start` ^1.112.0), TanStack Router (`@tanstack/react-router`), TanStack Query (`@tanstack/react-query` v5), TanStack Table v8, Prisma 7 (`@prisma/client` ^7.10.1 + `@prisma/adapter-pg`), Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod (`^3.24.2`), `decimal.js` (`^10.6.0`), Zustand v5, React Hook Form, Framer Motion, shadcn/ui + Radix + Tailwind CSS 4, `lucide-react`, `i18next` / `react-i18next` (EN/AR, LTR/RTL)  
**Storage**: PostgreSQL (Supabase Local) with Prisma 7 ORM and Supabase Row-Level Security (RLS)  
**Testing**: Vitest (`^3.0.7`) via `pnpm test` (`vitest run`)  
**Target Platform**: Web Application (SSR/Client via TanStack Start + Vite 6) with POS & Back-Office Management workflows  
**Project Type**: Full-stack modular web application (`src/modules/<domain>/*` + `src/routes/*` + `prisma/*`)  
**Performance Goals**: POS invoice lookup & eligible refund execution < 60s end-to-end; paginated refund lists (default 25 rows, max 100); zero N+1 queries via indexed joins and SQL/Prisma aggregations for all 15 reports  
**Constraints**: Single-company architecture; `NUMERIC(18,4)` / `decimal.js` only (zero floats); zero mutation/deletion of original `SalesInvoice` / `SalesInvoiceLine` / completed refunds; no open DB transactions during external payment provider calls; mandatory `COMMENT ON TABLE/COLUMN`; backend RBAC + PostgreSQL RLS on every table  
**Scale/Scope**: 12 normalized refund tables + `app_notifications` + bridges to existing `sales_returns`/`sales_exchanges`/`payment_transactions`/`inventory_transactions`; 40+ `refunds.*` permissions across 8 roles; 9 Management & Config screens + unified POS refund drawer; 15 scoped reports; bilingual EN/AR (LTR/RTL)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

1. **Single Source of Truth (No Duplicate Ledgers)**: PASS — Reuses `transactionPostingEngine.postSalesReturnStock` (inventory ledger), `PaymentTransaction` / `RefundTransaction` / `CustomerCredit` (payments/transactions), `PosSessionCashMovement` (cash drawer), and `EventOutbox` (events).
2. **Original Sales Immutability**: PASS — Original `sales_invoices`, `sales_invoice_lines` (except cumulative `returned_quantity` under `FOR UPDATE`), and original `payment_transactions` remain immutable.
3. **Decimal Precision**: PASS — All DB columns use `DECIMAL(18,4)` / `DECIMAL(18,6)` and all service calculations use `decimal.js` via `currency-math.ts`.
4. **Concurrency & Idempotency**: PASS — `SELECT ... FOR UPDATE` on `sales_invoice_lines`, unique `idempotency_key` on `refund_requests` and `refund_payments`, unique `inventory_movement_id` on `refund_item_dispositions`, and `FOR UPDATE SKIP LOCKED` on `event_outbox`.
5. **Transaction Safety for External Payments**: PASS — Pending `refund_payments` + `event_outbox` commit atomically before provider adapter HTTP calls; attempts append immutably to `refund_payment_attempts`.
6. **Defense-in-Depth Security**: PASS — Backend `RefundAuthorizationService` enforces permission + branch/warehouse/terminal scope + amount limits + self-approval ban + `GRANT`/`DENY` overrides, backed by Supabase RLS using `SECURITY DEFINER` helpers with `SET search_path = public, auth, pg_temp`.
7. **Existing System Alignment**: PASS — Unifies legacy `SalesReturnService` & `PosReturnsService` onto the shared `RefundService` without breaking existing `010`/`014`/`016` tests.

## Project Structure

### Documentation (this feature)

```text
specs/017-refund-management/
├── spec.md                                        # Business specification (validated)
├── checklists/
│   └── requirements.md                            # Spec quality checklist (16/16 passed)
├── research.md                                    # Phase 0: Mandatory Existing System Analysis & Decisions
├── data-model.md                                  # Phase 1: 12 Refund tables + Notifications + State Machines
├── quickstart.md                                  # Phase 1: 6-phase rollout & verification guide
├── contracts/
│   ├── refund-requests.contract.ts                # Core refund CRUD, eligible invoice, submit, cancel, history
│   ├── refund-approvals-inspection.contract.ts    # Approvals, receiving, inspection, dispositions, exchanges
│   └── refund-payments-config-reports.contract.ts # Payments, retries, reconciliation, config, 15 reports, events
└── plan.md                                        # This implementation plan
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                  # Add Refund enums/models + bridges to existing models
└── migrations/
    ├── 20261115000001_refund_core_tables/         # Reasons, policies, rules, requests, items, approvals, attachments, history
    ├── 20261115000002_refund_inspection_payment/  # Inspections, dispositions, payments, attempts, app_notifications
    └── 20261115000003_refund_rls_comments_rbac/   # SQL COMMENTs, RLS policies, immutability triggers, RBAC seed

src/
├── locales/
│   ├── en/refunds.json                            # English refund labels, statuses, receipts, reports
│   └── ar/refunds.json                            # Arabic RTL refund labels, statuses, receipts, reports
├── modules/
│   ├── refunds/
│   │   ├── adapters/                              # Payment provider adapters (cash, card, wallet, bank, store-credit)
│   │   ├── api/                                   # TanStack Start server functions & query hooks
│   │   ├── components/                            # Atomic UI (ui/blocks/pages): Dashboard, List, CreateWizard, Details, Approval, Inspection, Payment, Config, Reports, Receipt
│   │   ├── schemas/                               # Zod validation schemas aligned with contracts & DB constraints
│   │   ├── services/
│   │   │   ├── refund.service.ts                  # Orchestration (create, draft update, submit, cancel, exchange, reversal)
│   │   │   ├── refund-calculation.service.ts      # Snapshot pricing, pro-rata tax/discount, promotion clawback math
│   │   │   ├── refund-policy.service.ts           # Policy rule matching, window/channel/category checks, approval gating
│   │   │   ├── refund-approval.service.ts         # Multi-level approvals & strict self-approval prevention
│   │   │   ├── refund-inspection.service.ts       # Receiving, condition & serial/batch inspection
│   │   │   ├── refund-inventory.service.ts        # Split dispositions -> transactionPostingEngine & PurchaseReturn link
│   │   │   ├── refund-payment.service.ts          # Pending payment + outbox, provider execution, retries, cash session, reconciliation
│   │   │   ├── refund-status.service.ts           # Validated 3-track state machine + immutable status history
│   │   │   ├── refund-authorization.service.ts    # RBAC `refunds.*`, branch/warehouse/terminal scope, amount limits
│   │   │   ├── refund-outbox-worker.service.ts    # `FOR UPDATE SKIP LOCKED` async payment & notification worker
│   │   │   └── refund-reporting.service.ts        # Dashboard KPIs + 15 scoped operational & financial reports
│   │   ├── stores/                                # Zustand UI state (wizard/POS refund draft state)
│   │   └── types/                                 # Strict TypeScript DTOs
│   ├── notifications/                             # Shared navbar notification service + hooks + AppNavbar bell integration
│   ├── pos/                                       # Refactor pos-returns.service.ts & PosReturnExchangeWorkbench to call RefundService
│   ├── returns/                                   # Bridge legacy SalesReturnService callers to RefundService
│   └── rbac/registry/                             # Register `refunds` module, screens, 40+ `refunds.*` permissions & 8 roles
├── routes/
│   ├── api/refunds/                               # REST endpoints matching contracts/
│   └── refunds/                                   # Management UI routes (index dashboard, list, new, $refundId, approve, inspect, payment, config, reports)
└── test/refunds/                                  # Unit, integration, RBAC/RLS security, concurrency, and E2E scenario tests
```

**Structure Decision**: Modular monolith feature structure matching existing `src/modules/sales`, `src/modules/pos`, and `src/modules/stock-balance`, with TanStack Start routes (`src/routes/refunds/*` + `src/routes/api/refunds/*`) and a thin POS entry point delegating 100% of business rules to `src/modules/refunds/services/*`.

---

## RBAC Permission Catalog & Role Matrix

### Permission Catalog (`refunds.<action>`)
- **General**: `refunds.view`, `refunds.view_all`, `refunds.view_branch`, `refunds.view_own`, `refunds.view_details`, `refunds.view_history`, `refunds.view_audit`
- **Creation & Editing**: `refunds.create`, `refunds.create_pos`, `refunds.create_management`, `refunds.edit_draft`, `refunds.submit`, `refunds.cancel`
- **Approval**: `refunds.approve`, `refunds.reject`, `refunds.approve_high_value`, `refunds.override_policy`, `refunds.approve_without_receipt`, `refunds.approve_without_return`
- **Return & Inspection**: `refunds.receive_items`, `refunds.inspect_items`, `refunds.record_disposition`, `refunds.process_inventory`, `refunds.process_damaged_items`, `refunds.process_supplier_return`
- **Payment**: `refunds.process_payment`, `refunds.process_cash_refund`, `refunds.process_card_refund`, `refunds.process_wallet_refund`, `refunds.process_store_credit`, `refunds.retry_payment`, `refunds.reconcile_payment`
- **Exceptional**: `refunds.refund_without_invoice`, `refunds.refund_without_return`, `refunds.override_return_period`, `refunds.override_refund_limit`, `refunds.perform_reversal`
- **Config & Reports**: `refunds.view_reports`, `refunds.export`, `refunds.manage_reasons`, `refunds.manage_policies`, `refunds.manage_approval_rules`, `refunds.manage_settings`

### Role-Permission Mapping (Adapting Existing `default-roles.ts`)
- **`cashier` / `pos_cashier`**: `refunds.view_own`, `refunds.view_details`, `refunds.create`, `refunds.create_pos`, `refunds.edit_draft` (own), `refunds.submit`, limited `refunds.process_cash_refund` / `refunds.process_store_credit` within policy & terminal session.
- **`senior_cashier`**: Cashier permissions + `refunds.view_branch` (scoped), `refunds.view_history`, limited `refunds.approve` / `refunds.reject` within branch/amount cap, `refunds.process_card_refund`, `refunds.process_wallet_refund`.
- **`branch_manager`** (and `store_manager` / `pos_manager`): `refunds.view`, `refunds.view_branch`, `refunds.view_details`, `refunds.view_history`, `refunds.view_audit` (assigned), `refunds.create_pos`, `refunds.create_management`, `refunds.edit_draft`, `refunds.submit`, `refunds.cancel`, `refunds.approve`, `refunds.reject`, `refunds.approve_high_value`, limited `refunds.override_policy` / `refunds.override_return_period` / `refunds.override_refund_limit`, `refunds.view_reports`.
- **`refund_officer`** *(new role)*: `refunds.view`, `refunds.view_own`, `refunds.view_branch` (assigned), `refunds.view_details`, `refunds.view_history`, `refunds.view_audit` (assigned), `refunds.create`, `refunds.create_management`, `refunds.edit_draft`, `refunds.submit`, `refunds.cancel`, `refunds.view_reports` (limited).
- **`inventory_officer`** *(new / aligned with `inventory_manager`)*: `refunds.view`, `refunds.view_details`, `refunds.view_history`, `refunds.view_audit` (warehouse-scoped), `refunds.receive_items`, `refunds.inspect_items`, `refunds.record_disposition`, `refunds.process_inventory`, `refunds.process_damaged_items`.
- **`warehouse_manager`**: Inventory Officer permissions + `refunds.process_supplier_return` + full warehouse-scoped stock disposition authority.
- **`accountant` (Finance Officer)**: `refunds.view`, `refunds.view_branch` / `refunds.view_all` (assigned scope), `refunds.view_details`, `refunds.view_history`, `refunds.view_audit`, `refunds.process_payment`, `refunds.process_cash_refund`, `refunds.process_card_refund`, `refunds.process_wallet_refund`, `refunds.process_store_credit`, `refunds.retry_payment`, `refunds.reconcile_payment`, `refunds.view_reports`, `refunds.export`.
- **`super_admin`**: All `refunds.*` permissions (still audited and subject to backend authorization & `DENY` overrides).

---

## Phased Delivery Plan

1. **Phase 1 — Core Refund Engine**: Migrations for core tables, `RefundCalculationService`, `RefundPolicyService`, `RefundStatusService`, `RefundService`, core APIs, unit & concurrency tests.
2. **Phase 2 — RBAC, RLS & Management UI**: `refunds.*` permission catalog, 8 roles, Supabase RLS + comments + triggers, Dashboard, Requests List, Create Refund, Details, and Approval screens + security tests.
3. **Phase 3 — POS Integration**: Refactor `PosReturnsService` & `PosReturnExchangeWorkbench` onto shared `RefundService`, cash register session rules, supervisor approval prompts, localized POS refund receipts + integration tests.
4. **Phase 4 — Inventory Integration**: `refund_inspections` + `refund_item_dispositions`, `RefundInspectionService`, `RefundInventoryService`, serial/batch checks, split dispositions via `transactionPostingEngine.postSalesReturnStock`, Inspection UI + integration tests.
5. **Phase 5 — Payment & Transactions Integration**: `refund_payments`, `refund_payment_attempts`, `app_notifications`, provider adapters, `RefundPaymentService`, `RefundOutboxWorkerService`, cash & card retry/reconciliation, `AppNavbar` notification bell + integration/concurrency tests.
6. **Phase 6 — Exchanges, Exceptions, Reports & Localization**: `EXCHANGE`, `ORDER_CANCELLATION`, `REFUND_WITHOUT_RETURN`, `isWithoutInvoice` exception workflow, Refund Configuration UI, 15 scoped reports, full AR/EN & RTL/LTR localization, and E2E Scenarios A–E.

## Complexity Tracking

No constitution violations; all architecture choices reuse existing project ledgers (`InventoryTransaction`, `PaymentTransaction`, `EventOutbox`, `SecurityAuditLog`) and follow the repository's established modular monolith pattern.
