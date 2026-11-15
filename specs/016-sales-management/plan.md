# Implementation Plan: Sales Management Module

**Branch**: `016-sales-management` | **Date**: 2026-11-14 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from [spec.md](./spec.md) and Phase 0 Architecture Audit

---

## Summary

Implement a centralized, enterprise-grade **Sales Management Module** managing the full commercial lifecycle inside the single-company Inventory & POS ERP system.

The module strictly preserves existing architectural boundaries:
- **Commercial & Financials**: `SalesOrder`, `SalesOrderLine`, `SalesInvoice`, `SalesInvoiceLine`, `SalesReturn`, `PaymentTransaction`, `PaymentAllocation`.
- **Fulfillment & Logistics**: Decoupled `SalesFulfillment` and `SalesFulfillmentLine` entities supporting split fulfillment across regional warehouses, picking lists, packing verification, and batch/serial assignment.
- **Inventory Integration**: Stock availability validation (`Available = On Hand - Reserved`), automated stock reservations in `StockReservation`, and atomic Goods Issue posting via official `InventoryTransaction` (`type: GOODS_ISSUE`) upon physical dispatch. Sales **never** mutates `StockBalance` directly.
- **POS Channel Integration**: Seamless in-store POS checkouts linking active cashier sessions, sales orders, payment records, inventory deductions, and fiscal receipts.
- **Credit & Approvals**: B2B `CustomerCreditProfile` exposure tracking preventing order/invoice double-counting, credit holds, and decoupled `SalesOrderApproval` state machine.
- **Security & RBAC**: 34 granular permissions under `sales.<resource>.<action>` mapped across 10 business roles, branch/warehouse scope enforcement, and fail-closed Supabase Row-Level Security (RLS).

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js 20+ (ESM runtime)  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0, `vite` v6.2.0
- `react` v19.0.0, `tailwindcss` v4.0.9, `shadcn/ui` (Radix primitives), `lucide-react` v1.16.0, `react-icons`, `framer-motion` v12.4.7
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg`)
- `zod` v3.24.2, `react-hook-form` v7.54.2, `@hookform/resolvers` v3.10.0
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2
- `decimal.js` v10.6.0, `react-i18next` v17.1.9

**Storage**: Local Supabase PostgreSQL 15+ (`btree_gist` enabled) with Row-Level Security (RLS) + Prisma 7; `DECIMAL(18, 4)` for all monetary figures and quantities.  
**Testing**: Vitest v3.0.7 (unit, module integration, RLS security, concurrent race conditions, and performance tests).  
**Target Platform**: Web (Admin ERP desktop/tablet responsive workspace via TanStack Start SSR + REST APIs).  
**Project Type**: Full-stack enterprise ERP module embedded into existing TanStack Start + Supabase/PostgreSQL repository.  
**Performance Goals**:
- Standard 50-line order pricing/tax calculation completes $\le 500\text{ms}$ (`SC-001`).
- In-store POS checkout executes $\le 2\text{s}$ (`SC-006`).
- Zero instances of negative stock balance under concurrent reservation attempts (`SC-002`).

**Constraints**:
- Single-company architecture (`company_id` on all tables, zero multi-tenancy).
- Negative stock is ALWAYS unconditionally forbidden.
- Issued sales invoices are legally and financially immutable; corrections require credit notes.
- Dispatched Goods Issue records are irreversible; post-dispatch adjustments require formal returns.
- Physical invariant: $\text{Dispatched} \le \text{Packed} \le \text{Picked} \le \text{Requested} \le \text{Ordered}$.
- Commercial invariant: $\text{Invoiced} \le \text{Billable Ordered}$.

**Scale/Scope**:
- 7 new database tables + extensions to existing transaction tables.
- 34 granular permissions mapped across 10 business roles.
- Complete backend domain services, REST APIs, and transactional outbox.
- 8 responsive frontend screen views.

---

## Constitution Check

*GATE: Evaluated pre-design and re-checked post-design.*

| Principle / Rule | Compliance Verification | Status |
|---|---|---|
| **Package Manager (`pnpm`)** | All scripts, Prisma commands, and dependencies run strictly through `pnpm`. | **PASS** |
| **Testing (`Vitest`)** | Comprehensive test suites under `src/test/sales/` covering all 12 critical business scenarios. | **PASS** |
| **UI (`shadcn/ui` + Tailwind 4 + Motion + Lucide)** | Standardized UI components using shadcn/ui, Tailwind CSS 4, `lucide-react`, and `framer-motion`. | **PASS** |
| **State & Data (`Zustand` + TanStack Query/Table + RHF + Zod)** | Server-state via TanStack Query; table grids via TanStack Table; forms via React Hook Form + Zod. | **PASS** |
| **Database (`Prisma 7` + Supabase RLS)** | Versioned SQL migrations, Prisma 7 client, check constraints, table/column comments, RLS policies. | **PASS** |
| **Domain Boundaries (Zero Duplication)** | Zero parallel inventory, payments, customer, or POS engines. Single source of truth preserved. | **PASS** |
| **Exact Decimal Math & Atomicity** | `Decimal.js` + `DECIMAL(18, 4)` + deterministic row locking (`SELECT FOR UPDATE`). | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/016-sales-management/
├── spec.md                                     # Stakeholder business specification
├── plan.md                                     # This implementation plan
├── research.md                                 # Technical decisions & architectural rationales
├── data-model.md                               # ERD, DDL schema, triggers, and RLS policies
├── quickstart.md                               # Developer guide & test verification
├── contracts/                                  # API & service contracts
│   ├── sales-orders.contract.ts
│   ├── sales-fulfillment.contract.ts
│   ├── sales-invoices.contract.ts
│   ├── sales-credit.contract.ts
│   └── pos-checkout.contract.ts
└── checklists/
    └── requirements.md                         # Spec quality checklist
```

### Source Code Architecture (repository root)

```text
src/
├── modules/
│   ├── sales/
│   │   ├── api/                                # REST API route handlers
│   │   │   ├── sales-orders.api.ts
│   │   │   ├── sales-fulfillment.api.ts
│   │   │   ├── sales-invoices.api.ts
│   │   │   └── sales-credit.api.ts
│   │   ├── services/                           # Business domain services
│   │   │   ├── sales-order.service.ts          # Order creation, pricing, confirmation
│   │   │   ├── sales-fulfillment.service.ts    # Pick, pack, dispatch & Goods Issue
│   │   │   ├── sales-invoice.service.ts        # Invoice creation, partial billing, voiding
│   │   │   ├── sales-credit.service.ts         # Credit limits, exposure, hold checks
│   │   │   ├── sales-policy.service.ts         # Channel & type policy resolution
│   │   │   └── sales-approval.service.ts       # Exception approval workflow
│   │   ├── schemas/                            # Zod DTO validation schemas
│   │   │   └── sales.schema.ts
│   │   ├── components/                         # React UI components
│   │   │   ├── SalesDashboard.tsx
│   │   │   ├── SalesOrdersList.tsx
│   │   │   ├── SalesOrderDetailView.tsx
│   │   │   ├── SalesOrderWizard.tsx
│   │   │   ├── FulfillmentDashboard.tsx
│   │   │   ├── PickingPackingView.tsx
│   │   │   ├── InvoicesListView.tsx
│   │   │   └── CustomerCreditView.tsx
│   │   └── types/                              # TypeScript interfaces & DTOs
│   │       └── sales.types.ts
│   └── pos/
│       └── services/
│           └── pos-checkout.service.ts         # Coordinated POS checkout orchestration
prisma/
├── schema.prisma                               # Extended schema definitions
├── migrations/
│   └── 20261114000001_sales_management_core/   # Core SQL migration
└── seeds/
    └── sales-management.seed.ts                # Seed script for policies & RBAC
src/test/
└── sales/                                      # Vitest automated test suites
    ├── sales-orders.test.ts
    ├── sales-fulfillment.test.ts
    ├── sales-invoicing.test.ts
    ├── sales-credit.test.ts
    ├── sales-concurrency.test.ts
    └── sales-rls.test.ts
```

---

## Implementation Execution Roadmap

### Phase 1 — Database & ERD Implementation
- Create incremental Prisma migration for `sales_types`, `sales_policies`, `customer_credit_profiles`, `customer_credit_holds`, `sales_order_approvals`, `sales_fulfillments`, `sales_fulfillment_lines`, and `sales_invoice_allocations`.
- Apply column comments, foreign keys, unique constraints, and check constraints.
- Implement immutability triggers on issued invoices and over-invoicing validation triggers.

### Phase 2 — Core Sales Domain Services
- Server-side calculation engine enforcing exact Decimal math.
- Integrate PriceListEngine snapshotting (tier, variant, customer group).
- Integrate PromotionCalculationService (coupons, percentage/fixed discounts).
- State transition validation (`DRAFT` $\to$ `PENDING_APPROVAL` $\to$ `CONFIRMED` $\to$ `PROCESSING` $\to$ `PARTIALLY_FULFILLED` $\to$ `FULFILLED` $\to$ `COMPLETED`).

### Phase 3 — Inventory & Multi-Warehouse Fulfillment Integration
- Integrate with `stock_reservations` upon order confirmation.
- Implement multi-warehouse split fulfillment tasks (`sales_fulfillments`).
- Staged warehouse workflows: picking list generation, packing verification, batch/serial assignment.
- Atomic Goods Issue dispatch posting: invokes `InventoryTransaction` (`type: GOODS_ISSUE`), writes ledger entries, consumes reservations, decrements physical stock.

### Phase 4 — Invoicing & Payments Integration
- Configurable invoice issuance policies (on confirmation, on dispatch, on delivery, manual).
- Multi-invoice support per sales order with line quantity tracking preventing over-invoicing.
- Payment allocation tracking via `payment_allocations`.
- Customer credit exposure calculation and automated credit hold enforcement.

### Phase 5 — POS & Channel Coordination
- Implement `posCheckoutService.checkout` coordinating sales order creation, payment capture, inventory deduction, and invoice generation in a single database transaction.
- Link POS transactions to sales orders and active cashier sessions.

### Phase 6 — Security, RBAC & Approval Workflows
- Register 34 permissions in `permissions.catalog.ts` under `sales.<resource>.<action>`.
- Map permissions across the 10 business roles.
- Implement Supabase Row-Level Security policies on all sales tables enforcing branch and warehouse scopes.
- Deploy `sales_order_approvals` state machine preventing unauthorized self-approval.

### Phase 7 — APIs & Outbox Events
- Deploy versioned REST endpoints (`/api/v1/sales/*`).
- Idempotency middleware ensuring zero duplicate checkouts or dispatches.
- Transactional outbox event publishing (`sales_outbox_events`).

### Phase 8 — Frontend User Interface
- Sales Dashboard with KPI metrics (revenue, orders, receivables, fulfillment rate).
- Sales Orders list with filtering, search, and status badges.
- Sales Order Wizard & Detail view with timeline audit trail.
- Warehouse Fulfillment dashboard with picking/packing action screens.
- Invoices and Customer Credit management views.

### Phase 9 — Testing & Acceptance Verification
- Execute automated Vitest suites covering all 12 business scenarios.
- Run concurrency stress tests verifying zero negative inventory under high-volume order confirmation.
- Validate RLS security boundaries across branches and warehouses.
