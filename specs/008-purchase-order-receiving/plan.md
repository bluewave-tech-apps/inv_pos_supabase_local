# Implementation Plan: Purchase Order & Purchase Receive Management Module

**Branch**: `008-purchase-order-receiving` | **Date**: 2026-11-09 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/008-purchase-order-receiving/spec.md`

---

## Summary

Implement a production-grade, enterprise-class **Purchase Order & Purchase Receive Management Module** for the single-company Inventory, Warehouse, and POS system. 

The module introduces structured commercial procurement through Purchase Orders (`purchase_orders`), multi-tier approval workflows integrating with the existing Approval Engine, goods receiving against approved orders (`purchase_receipts`), flexible Unit of Measure (UOM) conversions normalized to Base UOM, granular defect classification (`Accepted`, `Damaged Stock`, `Damaged Rejected`, `Rejected`, and `Quarantine`), atomic inventory posting via the centralized `StockPostingEngine` (`src/modules/stock-balance/services/stock-posting-engine.service.ts`), actual supplier price variance tracking, controlled full and partial receipt reversals with stock availability validation, company-wide serial number and batch registration, and comprehensive procurement intelligence reporting.

### Core Architectural Pillars
1. **Single-Warehouse Integrity**: Every Purchase Order and Purchase Receipt belongs strictly to one company, one supplier, one branch, and one physical warehouse facility.
2. **Universal Base UOM Tracking**: All line fulfillment, remaining balance tracking, and ledger movements operate strictly in the product's Base Unit of Measure (Base UOM) to eliminate cross-unit rounding errors.
3. **Atomic Stock Engine Posting**: Inbound stock movements bypass direct database updates; posting delegates exclusively to `StockPostingEngine` inside ACID transactions with deterministic pessimistic row-level locking (`SELECT ... FOR UPDATE`).
4. **Defect & Damage Isolation**: Non-sellable goods (`Damaged Stock`) are segregated into dedicated damaged stock balances/locations; supplier rejections (`Damaged Rejected`, `Rejected`) never enter inventory and are tracked solely for vendor delivery scoring.
5. **Commercial Price Stability**: Baseline PO unit prices are preserved as the official inventory receiving valuation; actual supplier delivery price discrepancies are isolated in `purchase_price_variances` for audit and future Accounts Payable 3-way matching.
6. **Controlled Reversals**: Receipts cannot be edited or deleted once posted; corrections execute via formal `PurchaseReceiptReversal` documents with pre-flight stock availability checks preventing negative inventory.
7. **Zero-Trust Security & Scoping**: Native Supabase PostgreSQL Row-Level Security (RLS) enforcing company, branch, and warehouse scoping combined with granular RBAC permissions.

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
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all quantities and currency values.  
**Testing**: Vitest v3.0.7 (unit, integration, concurrency, RLS policies, contract tests)  
**Target Platform**: Web (desktop & tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (SSR + React 19)  
**Performance Goals**:
- Purchase Order creation & validation: < 3 minutes for 20 line items (SC-001).
- Pessimistic row-lock hold duration: p99 < 5ms per transaction under concurrent receiving load.
- Goods receiving line loading & remaining calculation: < 500ms across 100 lines (SC-009).
- Sub-second dashboard KPI rendering across 1,000,000+ historical transactions.  
**Constraints**:
- Single-company enterprise scope (zero `tenant_id` columns).
- Single-warehouse PO policy (each PO strictly bound to one branch and warehouse).
- Absolute prohibition of negative stock balances under all circumstances (FR-038, SC-005).
- Mandatory routing of all inventory modifications through `StockPostingEngine`.
- Native PostgreSQL triggers enforcing write-once immutability on posted receipts and ledger entries.
- PostgreSQL Row-Level Security (RLS) enforcing company, branch, and warehouse scoping.  
**Scale/Scope**: Support 50,000+ catalog items, 5,000+ suppliers, 500+ warehouses, 1,000,000+ historical purchase orders and receipts with sub-second analytical reporting.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 with unit, integration, and concurrency coverage. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, Tailwind CSS 4, Lucide React icons, Framer Motion animations. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages PO draft line items, receiving carts, filter bars, and modal states. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions with cached client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies enforcing branch & warehouse scopes. | **PASS** |
| **VIII. Decoupled Stock Balances** | Inbound stock balances update warehouse locations; master catalog items maintain zero physical balances. | **PASS** |
| **IX. Centralized Stock Engine** | All physical stock updates route through `StockPostingEngine` inside ACID transactions. | **PASS** |
| **X. Negative Stock Prohibition** | Absolute prohibition of negative on-hand or reversed stock enforced via DB constraints and engine checks. | **PASS** |
| **XI. Immutable Perpetual Ledger** | Tamper-proof append-only ledger in `inventory_ledger_entries` enforced by PostgreSQL write-once trigger. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/008-purchase-order-receiving/
├── spec.md              # Feature specification (completed)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── purchase-orders-api.contract.ts
│   ├── purchase-receiving-api.contract.ts
│   ├── quality-inspection-api.contract.ts
│   ├── receipt-reversals-api.contract.ts
│   └── purchasing-reports-api.contract.ts
└── checklists/          # Feature checklists & validation gates (completed)
    └── requirements.md
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── purchasing/                     # NEW Purchasing & Receiving Module
│   │   ├── api/                        # Server Functions & API route handlers
│   │   │   ├── purchase-orders.api.ts
│   │   │   ├── purchase-receiving.api.ts
│   │   │   ├── quality-inspections.api.ts
│   │   │   ├── receipt-reversals.api.ts
│   │   │   ├── supplier-pricing.api.ts
│   │   │   └── purchasing-reports.api.ts
│   │   ├── components/                 # Atomic UI Components
│   │   │   ├── dashboard/              # Purchasing & Receiving KPI Cards
│   │   │   ├── orders/                 # PO Form, Lines Table, Detail View, Approval Dialog
│   │   │   ├── receiving/              # Goods Receiving Dock, Barcode Entry, Classification Form
│   │   │   ├── inspection/             # QA Inspection Dialog & Classification Matrix
│   │   │   ├── reversals/              # Reversal Dialog & Stock Check Warning
│   │   │   └── reports/                # Price Variance, Delivery Performance, Damaged Goods Tables
│   │   ├── schemas/                    # Zod validation schemas
│   │   │   ├── purchase-order.schema.ts
│   │   │   ├── purchase-receipt.schema.ts
│   │   │   ├── quality-inspection.schema.ts
│   │   │   ├── receipt-reversal.schema.ts
│   │   │   └── purchasing-settings.schema.ts
│   │   ├── services/                   # Business Logic & DB Transactions
│   │   │   ├── purchase-order.service.ts
│   │   │   ├── purchase-receive.service.ts
│   │   │   ├── quality-inspection.service.ts
│   │   │   ├── receipt-reversal.service.ts
│   │   │   ├── supplier-pricing.service.ts
│   │   │   └── purchasing-reports.service.ts
│   │   ├── stores/                     # Zustand stores for PO lines & Receiving sessions
│   │   │   ├── purchase-order.store.ts
│   │   │   └── purchase-receive.store.ts
│   │   ├── types/                      # TypeScript domain types & interfaces
│   │   │   └── purchasing.types.ts
│   │   └── index.ts                    # Public module exports
│   └── rbac/
│       └── registry/                   # RBAC Catalog Registrations
│           ├── modules.registry.ts     # Verified registered module (key: 'purchasing', id: 5)
│           ├── screens.registry.ts     # Purchasing screens registered
│           └── permissions.catalog.ts  # Complete purchasing permissions registered
├── test/
│   └── purchasing/                     # Automated Vitest Test Suite
│       ├── purchase-order.spec.ts      # PO calculations, discounts, taxes, approval
│       ├── purchase-receive.spec.ts    # Receiving, UOM conversions, over-receiving check
│       ├── quality-inspection.spec.ts  # Quantity reconciliation & defect classification
│       ├── stock-posting.spec.ts       # StockPostingEngine integration & ledger verification
│       ├── receipt-reversal.spec.ts    # Reversals, available stock checks, negative prevention
│       └── concurrency.spec.ts         # Pessimistic locking & idempotency replay tests
prisma/
├── schema.prisma                       # Updated schema with 15 purchasing & supplier models
└── migrations/
    ├── 20261109000000_suppliers_foundation/
    ├── 20261109000001_purchasing_module_foundation/
    └── 20261109000002_purchasing_rls_and_permissions/
```

**Structure Decision**: A dedicated feature domain module located at `src/modules/purchasing/` following the existing feature-first architectural pattern (`stock-balance`, `products`, `warehouse`, `rbac`). Reuses `StockPostingEngine` in `src/modules/stock-balance/services/` for all physical inventory movements.

---

## Complexity Tracking

| Potential Complexity | Why Needed | Simpler Alternative Rejected Because |
| :--- | :--- | :--- |
| **Dual Pricing Capture** (PO Price vs Actual Delivery Price) | Required to capture actual vendor price discrepancies without altering the approved commercial contract or destabilizing inventory WAC valuation. | Directly overwriting PO price violates contract auditability; ignoring delivery slips prevents financial reconciliation. |
| **Inspected Quantity Reconciliation** (5-way classification) | Accurately accounts for Accepted, Damaged Stock, Damaged Rejected, Rejected, and Quarantine items in one physical shipment. | Merging damaged and rejected items obscures whether the warehouse has physical possession and corrupts available inventory counts. |
| **Compensating Reversal Pattern** | Posted receipts and ledger entries are legally and mathematically immutable in enterprise accounting. | Updating or deleting posted rows violates audit trails and breaks perpetual inventory ledger integrity. |
| **Pessimistic Row-Level Locking** (`SELECT ... FOR UPDATE`) | Prevents simultaneous receiving dock clerks from over-fulfilling remaining PO quantities under concurrent execution. | Optimistic concurrency alone leads to failed transactions and frustrating retries during busy truck unloading operations. |
