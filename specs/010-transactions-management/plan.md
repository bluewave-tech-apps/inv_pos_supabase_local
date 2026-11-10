# Implementation Plan: Enterprise Transactions Management System

**Branch**: `010-transactions-management` | **Date**: 2026-11-09 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/010-transactions-management/spec.md`  

---

## Summary

Implement a production-grade, enterprise ERP **Transactions Management System (Phase 10)** unifying Point of Sale (POS), Internal Sales Orders, Sales Invoices, Purchasing Integration, Purchase Returns, Sales Returns, Product Exchanges, Stock Transfers, Multi-Tender Payments, Customer & Supplier Balances, Document Numbering, and Printing Subsystem.

The system connects these commercial frontends to the repository's foundational **`StockPostingEngine`** (`007-stock-balance-engine`), enforcing atomic database transactions, deterministic row-level locking (`SELECT ... FOR UPDATE`), immutable inventory ledger generation (`inventory_ledger_entries`), and real-time stock balances (`stock_balances`). Zero negative stock, strict idempotency, Separation of Duties, and PostgreSQL Row-Level Security (RLS) are universally enforced without introducing multi-tenancy.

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
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all currency values and quantities; zero floating-point arithmetic.  
**Testing**: Vitest v3.0.7 (unit, integration, concurrency locking, and idempotency tests)  
**Target Platform**: Web (desktop & tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (SSR + React 19)  
**Performance Goals**:
- POS checkout execution latency: < 1,500ms from confirmation to invoice commit and receipt payload rendering (SC-001).
- Concurrency-safe sequence generation: zero duplicate numbers under 50 simultaneous transactions per branch (SC-007).
- Transaction audit lineage queries: < 1,000ms for complete document trees (SC-008).  
**Constraints**:
- Single-company enterprise scope (zero `tenant_id` columns, universal `company_id`).
- Absolute prohibition of negative stock (`quantity_on_hand >= 0`) (FR-008, SC-003).
- Prohibition of direct stock balance updates from UI; all movements must delegate to `StockPostingEngine` (FR-002).
- Strict idempotency on all critical operations via unique `idempotency_key` (FR-003, SC-002).
- Zero self-approval allowance for transactions, discounts, returns, or refunds (FR-087, SC-005).
- Historical pricing snapshots preserved for returns and reversals (FR-038, SC-004).  
**Scale/Scope**: Support 100,000+ monthly transactions, 50+ concurrent POS terminals, multi-branch fulfillment, and 1,000,000+ ledger entries.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 covering all 38 mandatory test scenarios. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, shadcn/ui, Tailwind CSS 4, Lucide React icons, Framer Motion. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages POS carts, drawer floats, and return wizards. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions with cached client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching DB constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies and row locking. | **PASS** |
| **VIII. Decoupled Stock Balances** | Central Transactions Engine delegates physical stock movements strictly to `StockPostingEngine`. | **PASS** |
| **IX. Separation of Duties** | Enforced at service and approval engine layers; self-approval strictly rejected. | **PASS** |
| **X. Concurrency Safety** | Pessimistic locking (`SELECT ... FOR UPDATE`) with deterministic key sorting. | **PASS** |
| **XI. Immutable Audit Logs** | Write-once append-only tables for `inventory_ledger_entries` and `document_print_logs`. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/010-transactions-management/
├── spec.md              # Feature specification (completed & clarified)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── transactions-core.contract.ts
│   ├── pos-sales.contract.ts
│   ├── sales-orders-invoices.contract.ts
│   ├── returns-exchanges.contract.ts
│   ├── purchasing-transactions.contract.ts
│   ├── payments-balances.contract.ts
│   └── document-printing.contract.ts
└── checklists/          # Feature checklists & validation gates (completed)
    └── requirements.md
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── transactions/                   # Central Transactions Engine & Registry
│   │   ├── api/                        # Server Functions for unified transactions & audit
│   │   ├── components/                 # Transactions Dashboard, Detail, Lineage Graph
│   │   ├── schemas/                    # Zod validation schemas
│   │   ├── services/                   # TransactionPostingEngine, ReversalService, AuditService
│   │   ├── stores/                     # Zustand stores for transactions UI
│   │   └── types/                      # Transaction DTOs and contracts
│   ├── pos/                            # Point of Sale Module
│   │   ├── api/                        # POS Checkout, Sessions, Cash Movements Server Functions
│   │   ├── components/                 # Cashier Terminal UI, Product Grid, Cart, Split Tender Modal
│   │   ├── schemas/                    # POS checkout and session Zod schemas
│   │   ├── services/                   # POSSalesService, POSSessionService
│   │   └── stores/                     # usePOSCartStore, usePOSSessionStore
│   ├── sales/                          # Internal Sales Orders & Invoices Module
│   │   ├── api/                        # Sales Orders, Fulfillment, Invoicing Server Functions
│   │   ├── components/                 # Sales Order Wizard, Split Fulfillment Dialog, Invoice List
│   │   ├── schemas/                    # Sales Order & Invoice Zod schemas
│   │   └── services/                   # SalesOrderService, SalesInvoiceService, FulfillmentService
│   ├── returns/                        # Sales Returns, Inspections & Exchanges
│   │   ├── api/                        # Returns, Product Inspections, Exchanges Server Functions
│   │   ├── components/                 # Invoice Lookup, Condition Selector, Exchange Wizard
│   │   ├── schemas/                    # Return and Exchange Zod schemas
│   │   └── services/                   # SalesReturnService, InspectionService, ExchangeService
│   ├── payments/                       # Payments & Customer/Supplier Balances
│   │   ├── api/                        # Payment Transactions, Allocations, Refunds Server Functions
│   │   ├── components/                 # Payment Modal, Multi-Invoice Allocation Table, Balance Cards
│   │   ├── schemas/                    # Payment and Refund Zod schemas
│   │   └── services/                   # PaymentService, AllocationService, BalanceService
│   └── documents/                      # Sequences, Templates & Printing
│       ├── api/                        # Sequence Generator, Template Management Server Functions
│       ├── components/                 # Thermal Receipt Preview, A4 Invoice Preview, Template Editor
│       ├── schemas/                    # Sequence and Template Zod schemas
│       └── services/                   # DocumentSequenceService, DocumentRenderingService, PrintService
├── routes/
│   ├── transactions/
│   │   ├── index.tsx                   # Unified Transactions Dashboard
│   │   └── $transactionId.tsx          # Transaction Detail & Audit Lineage
│   ├── pos/
│   │   ├── index.tsx                   # POS Terminal Interface
│   │   └── sessions.tsx                # POS Drawer Sessions & Shift Reconciliation
│   ├── sales/
│   │   ├── orders/                     # Sales Orders List & Create
│   │   └── invoices/                   # Sales Invoices List & Details
│   ├── returns/
│   │   ├── index.tsx                   # Sales Returns List
│   │   ├── new.tsx                     # Create Sales Return (with Inspection)
│   │   └── exchanges.tsx               # Product Exchanges
│   ├── payments/
│   │   ├── index.tsx                   # Payments Dashboard
│   │   └── balances.tsx                # Customer & Supplier Aging Balances
│   └── documents/
│       ├── templates.tsx               # Invoice & Receipt Templates
│       └── sequences.tsx               # Sequence Configuration
└── tests/
    ├── transactions/                   # Central Posting Engine & Reversals Vitest Tests
    ├── pos/                            # POS Checkout, Sessions, & Concurrency Vitest Tests
    ├── sales/                          # Sales Orders & Split Fulfillment Tests
    ├── returns/                        # Returns, Dispositions, & Exchanges Tests
    └── payments/                       # Payment Allocations & Reconciliation Tests
```

---

## Complexity Tracking

| Consideration | Design Decision | Justification |
| :--- | :--- | :--- |
| **Inventory Posting Isolation** | Delegate all stock updates to `StockPostingEngine` | Eliminates duplicated inventory deduction algorithms, guaranteeing ledger consistency. |
| **Pessimistic Row Locking** | `SELECT ... FOR UPDATE` on `stock_balances` | Mandatory to prevent negative inventory and double-selling under concurrent checkouts. |
| **Decoupled Payments & Invoices** | Standalone `payment_transactions` with `payment_allocations` | Enables partial payments, advance customer deposits, and multi-invoice settlement. |
| **Separation of Returns & Refunds** | Separate `sales_returns` and `refund_transactions` | Physical inventory inspection and monetary cash/credit payouts are independent operations. |
| **Linked Exchange Records** | `sales_exchanges` linking return and replacement invoices | Complete auditability of customer trade-ins with atomic net differential settlement. |
| **Atomic Document Numbering** | `UPDATE document_sequences ... RETURNING` | Concurrency-safe, collision-free sequential numbering under high-volume POS load. |

---

## Milestones & Phased Execution

```mermaid
flowchart TD
    M1["Milestone 1: Database Migration & RLS<br/>(Prisma Models, Indexes, RLS Policies)"] --> M2["Milestone 2: Backend Posting & Sequence Engine<br/>(TransactionPostingEngine, Sequences, POS Service)"]
    M2 --> M3["Milestone 3: Sales, Returns & Exchanges Integration<br/>(Sales Orders, Split Fulfillment, Return Inspection)"]
    M3 --> M4["Milestone 4: Payments, Balances & Document Printing<br/>(Allocations, Drawer Sessions, Thermal & A4 Layouts)"]
    M4 --> M5["Milestone 5: Frontend ERP & POS Screens<br/>(POS Cashier Interface, Invoices, Returns Wizard)"]
    M5 --> M6["Milestone 6: Verification, Reconciliation & 38-Test Suite<br/>(Concurrency, Idempotency, Zero-Drift Audit)"]
```
