# Implementation Plan: Supplier Management Module

**Branch**: `009-supplier-management` | **Date**: 2026-11-09 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/009-supplier-management/spec.md`  

---

## Summary

Implement a production-grade, enterprise-class **Supplier Management Module** inside the existing Inventory, Purchasing, Warehouse, and POS system.

The module delivers complete supplier lifecycle management (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` / `SUSPENDED` / `BLOCKED`), multi-contact directories with primary designation, categorized multi-address directories (`HEAD_OFFICE`, `BILLING`, `DELIVERY`, `RETURN`), financial settings with payment modes (`CASH`, `CREDIT`, `BOTH`), AES-256-GCM encrypted and masked bank accounts with secondary verification, supplier-product catalog mappings with purchase UOM conversion validation, MOQs and lead times, effective-dated tiered pricing with non-overlapping volume price breaks, statutory document compliance with Supabase private storage and idempotent 30/7/1-day expiration alerting, centralized approval workflows with strict separation of duties, automated performance scorecards (evaluating on-time delivery, quality acceptance, order fulfillment, and price competitiveness from goods receipts), purchasing and warehouse receiving integration, and granular RBAC permissions under the `suppliers.<resource>.<action>` taxonomy.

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
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all currency values and quantities; Supabase Storage private bucket for encrypted compliance documents.  
**Testing**: Vitest v3.0.7 (unit, integration, lifecycle state machine, RLS, and contract tests)  
**Target Platform**: Web (desktop & tablet browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (SSR + React 19)  
**Performance Goals**:
- Supplier catalog search and multi-filtering: < 300ms across 10,000+ records.
- Contracted tiered price resolution for Purchase Orders: < 100ms (SC-004).
- Automated performance scorecard calculation: < 2 seconds for suppliers with 500+ receipts (SC-006).
- Guaranteed zero duplicate expiration alert dispatches (SC-005).  
**Constraints**:
- Single-company enterprise scope (zero `tenant_id` columns).
- Absolute prohibition of physical record deletion for suppliers with associated transactional history (FR-05).
- Zero allowance for self-approval of supplier onboarding, bank accounts, or price schedules (SC-007).
- AES-256-GCM encryption for bank account numbers and IBANs at rest with masked display and RBAC-gated unmasking (FR-17, SC-003).
- Zero direct inventory ledger manipulation; all stock adjustments flow strictly through the central Inventory Stock Engine upon Goods Receipt posting (FR-36, SC-008).
- PostgreSQL Row-Level Security (RLS) enforcing company and branch/warehouse scoping.  
**Scale/Scope**: Support 5,000+ active suppliers, 50,000+ catalog links, 100,000+ compliance documents and tiered pricing schedules with sub-second querying.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 with unit, integration, lifecycle, and concurrency tests. | **PASS** |
| **III. UI & Design System** | Radix UI primitives, Tailwind CSS 4, Lucide React icons, Framer Motion animations. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages supplier form wizards, filter states, document previews, and tabs. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions with cached client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching DB constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies and immutability triggers. | **PASS** |
| **VIII. Decoupled Stock Balances** | Supplier Module contains zero direct stock manipulation; delegates exclusively to Stock Engine via Receipts. | **PASS** |
| **IX. Separation of Duties** | Enforced at service and approval engine layers; self-approval strictly rejected. | **PASS** |
| **X. Data Protection & Encryption** | Banking coordinates encrypted with AES-256-GCM and masked for unauthorized viewers. | **PASS** |
| **XI. Immutable Audit Logs** | Write-once append-only tables for `supplier_status_history` and `supplier_evaluations`. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/009-supplier-management/
├── spec.md              # Feature specification (completed & clarified)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── suppliers-api.contract.ts
│   ├── supplier-contacts-addresses-api.contract.ts
│   ├── supplier-financials-banking-api.contract.ts
│   ├── supplier-products-pricing-api.contract.ts
│   ├── supplier-documents-api.contract.ts
│   ├── supplier-evaluations-api.contract.ts
│   └── supplier-reports-api.contract.ts
└── checklists/          # Feature checklists & validation gates (completed)
    └── requirements.md
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── suppliers/                      # NEW Supplier Management Module
│   │   ├── api/                        # Server Functions & API route handlers
│   │   │   ├── suppliers.api.ts
│   │   │   ├── supplier-contacts.api.ts
│   │   │   ├── supplier-addresses.api.ts
│   │   │   ├── supplier-banking.api.ts
│   │   │   ├── supplier-products.api.ts
│   │   │   ├── supplier-pricing.api.ts
│   │   │   ├── supplier-documents.api.ts
│   │   │   ├── supplier-evaluations.api.ts
│   │   │   └── supplier-reports.api.ts
│   │   ├── components/                 # Atomic UI Components
│   │   │   ├── dashboard/              # KPI Cards (Spend, Compliance, Active Vendors)
│   │   │   ├── list/                   # Supplier Catalog Table, Status Filters, Export
│   │   │   ├── wizard/                 # New Supplier Registration Modal / Form
│   │   │   ├── profile/                # Detail Tabs:
│   │   │   │   ├── SupplierOverviewTab.tsx
│   │   │   │   ├── SupplierContactsTab.tsx
│   │   │   │   ├── SupplierAddressesTab.tsx
│   │   │   │   ├── SupplierFinancialsTab.tsx
│   │   │   │   ├── SupplierProductsTab.tsx
│   │   │   │   ├── SupplierPricingTab.tsx
│   │   │   │   ├── SupplierDocumentsTab.tsx
│   │   │   │   ├── SupplierEvaluationTab.tsx
│   │   │   │   ├── SupplierPurchasingTab.tsx
│   │   │   │   └── SupplierAuditTab.tsx
│   │   │   └── reports/                # Spend Analytics, Compliance Matrix, Score Leaderboards
│   │   ├── schemas/                    # Zod validation schemas
│   │   │   ├── supplier.schema.ts
│   │   │   ├── supplier-contact.schema.ts
│   │   │   ├── supplier-address.schema.ts
│   │   │   ├── supplier-bank.schema.ts
│   │   │   ├── supplier-product.schema.ts
│   │   │   ├── supplier-pricing.schema.ts
│   │   │   ├── supplier-document.schema.ts
│   │   │   └── supplier-evaluation.schema.ts
│   │   ├── services/                   # Business Logic & DB Transactions
│   │   │   ├── supplier.service.ts
│   │   │   ├── supplier-contact.service.ts
│   │   │   ├── supplier-address.service.ts
│   │   │   ├── supplier-banking.service.ts
│   │   │   ├── supplier-product.service.ts
│   │   │   ├── supplier-pricing.service.ts
│   │   │   ├── supplier-document.service.ts
│   │   │   ├── supplier-evaluation.service.ts
│   │   │   ├── supplier-reports.service.ts
│   │   │   └── supplier-audit.service.ts
│   │   ├── stores/                     # Zustand stores for supplier list & wizard state
│   │   │   ├── supplier-list.store.ts
│   │   │   └── supplier-wizard.store.ts
│   │   ├── types/                      # TypeScript domain types & interfaces
│   │   │   └── supplier.types.ts
│   │   ├── utils/                      # Scorecard math, encryption & masking helpers
│   │   │   ├── scorecard-calculator.ts
│   │   │   └── banking-crypto.ts
│   │   └── index.ts                    # Public module exports
│   └── rbac/
│       └── registry/                   # RBAC Catalog Registrations
│           ├── modules.registry.ts     # Verified registered module (key: 'suppliers', id: 11)
│           ├── screens.registry.ts     # Supplier screens registered
│           └── permissions.catalog.ts  # Granular suppliers.* permissions registered
├── routes/
│   └── suppliers/                      # Web Routes for Supplier Module
│       ├── index.tsx                   # Supplier Catalog List View (/suppliers)
│       ├── new.tsx                     # Supplier Onboarding Wizard (/suppliers/new)
│       ├── $supplierId.tsx             # Master-Detail Tabbed Profile (/suppliers/:id)
│       └── reports.tsx                 # Analytics & Compliance Dashboard (/suppliers/reports)
├── test/
│   └── suppliers/                      # Automated Vitest Test Suite
│       ├── supplier-lifecycle.spec.ts  # State machine, DRAFT -> ACTIVE transitions
│       ├── contacts-addresses.spec.ts  # Primary contact & default address resolution
│       ├── financials-banking.spec.ts  # Encryption, masking, credit limit calculation
│       ├── products-pricing.spec.ts    # UOM mapping, tiered breaks, collision prevention
│       ├── documents-alerts.spec.ts    # Expiration sweeps, idempotent alerting
│       ├── scorecards.spec.ts          # Automated evaluation mathematical engine
│       ├── separation-of-duties.spec.ts# Self-approval prohibition enforcement
│       └── purchasing-integration.spec.ts # PO credit limits and suspension checks
prisma/
└── schema.prisma                       # Updated schema with supplier models & relations
```

---

## Complexity Tracking

| Feature / Pattern | Why Needed | Simpler Alternative Rejected Because |
| :--- | :--- | :--- |
| **AES-256-GCM Banking Encryption** | Bank account numbers and IBANs are sensitive financial credentials. | Plaintext storage exposes corporate banking details to any employee with database or basic UI read access. |
| **Separation of Duties Check** | Prohibits users from approving their own vendor onboarding, price updates, or bank account changes. | Single-user approval creates fraud vulnerability and violates statutory corporate procurement governance. |
| **Idempotent Document Alert Model** | Tracks each statutory expiration threshold (`30D`, `7D`, `1D`, `EXPIRED`) with unique constraints. | Simple scheduled queries without delivery tracking cause repeated email/notification spam every day a document remains expiring. |
| **Dual Pricing Tiers & Date Ranges** | Supports volume discounts (e.g. 1-49 vs 50-99 vs 100+) with effective date windows. | Single static price field cannot reflect volume-discount negotiations or future contracted price changes. |
