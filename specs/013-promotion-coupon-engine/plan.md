# Implementation Plan: Enterprise Promotion & Coupon Management Module

**Branch**: `013-promotion-coupon-engine` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/013-promotion-coupon-engine/spec.md`

---

## Summary

Implement a production-grade, single-company **Enterprise Promotion & Coupon Management Module (Feature 013)** deeply integrated into the existing Inventory, Price List, POS, Sales, Returns, Event Outbox, and RBAC/RLS architecture.

The architecture centers on one channel-independent backend `PromotionCalculationService` used identically by POS, Online Store readiness APIs, Internal Sales, and the Promotion Simulator. It guarantees:
- **Strict Lifecycle & Version Immutability**: 9 promotion statuses (`DRAFT` $\to$ `PENDING_APPROVAL` $\to$ `APPROVED` $\to$ `SCHEDULED`/`ACTIVE` $\to$ `PAUSED`/`EXPIRED` $\to$ `ARCHIVED`), separation of duties, and PostgreSQL trigger-enforced immutable published versions.
- **Typed Dynamic Conditions & Relational Scopes**: Nested `ALL`/`ANY`/`NONE` condition groups evaluated by typed TypeScript evaluators (zero dynamic SQL) and `ALL`/`INCLUDE`/`EXCLUDE` scope rules with full PostgreSQL foreign-key integrity.
- **Extensible Rewards & Price List Integration**: Percentage, Fixed Amount, Fixed Promotional Price (integrated with Feature 012 `PriceList`), Buy X Get Y (real gift sales lines with warehouse stock verification and deduction), Quantity/Volume tiers, Spend X Get Y, Bundle/Combo, and extensible definitions for Shipping, Payment, Customer-Segment, Happy Hour, Cashback, and Loyalty Multipliers.
- **Concurrency-Safe Atomic Coupons**: PostgreSQL `SELECT ... FOR UPDATE` + `CHECK` constraints + partial/unique indexes + idempotency keys for `VALIDATE`, `RESERVE`, `REDEEM`, `RELEASE`, and `EXPIRE`, plus brute-force rate limiting.
- **Deterministic Stacking & Penny-Reconciled Decimal Allocation**: `decimal.js` arithmetic with largest-remainder allocation ensuring exact invoice/line reconciliation and immutable historical snapshots for returns (`RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`).
- **13 Full-Featured Screens & POS Checkout Integration**: Built with TanStack Router/Start, React 19, `shadcn/ui`, TanStack Query/Table, React Hook Form + Zod, Zustand, Framer Motion, Lucide React, and `react-i18next` (`en`/`ar`), strictly governed by the existing RBAC + Supabase RLS architecture.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js (ESM, `tsx` runtime)  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg`)
- `zod` v3.24.2, `react-hook-form` v7.54.2, `@hookform/resolvers` v3.10.0
- `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2
- `decimal.js` v10.6.0, `react-i18next` v17.1.9  
**Storage**: Local Supabase PostgreSQL with Row-Level Security (RLS) + Prisma 7; `DECIMAL(18, 4)` for all monetary/quantity values; optional in-memory/Redis non-authoritative cache for active promotion metadata (PostgreSQL remains authoritative for all coupon limits and transactions).  
**Testing**: Vitest v3.0.7 (unit, integration, concurrency, RLS/authorization, POS, returns, and P95 latency benchmarks).  
**Target Platform**: Web (Desktop & POS Tablet browsers), Node.js SSR server runtime.  
**Project Type**: Full-stack enterprise ERP/POS web application (TanStack Start SSR + REST API routes + PostgreSQL/Supabase).  
**Performance Goals**:
- Promotion Calculation: P95 $\le 200\text{ms}$ (`SC-001`)
- Coupon Validation: P95 $\le 100\text{ms}$ (`SC-002`)
- Coupon Redemption: P95 $\le 250\text{ms}$ (`SC-002`)
- Promotion List API: P95 $\le 300\text{ms}$ (`SC-003`)
- Zero N+1 queries via batched active promotion loading & composite indexes.  
**Constraints**:
- Single-company architecture (`company_id` everywhere, zero `tenant_id`).
- Reuse all existing master, pricing, sales, inventory, returns, outbox, and RBAC tables; zero duplicate core entities.
- Zero floating-point math; zero client-trusted prices/discounts; zero stock mutation during simulations/previews.
- Immutable published versions & immutable historical transaction snapshots.  
**Scale/Scope**: 19 new database tables + 6 extended transaction tables, 13 UI screens, POS checkout integration, 14 outbox events, 11 RBAC business roles, and multi-channel REST + ServerFn endpoints.

---

## Constitution Check

*GATE: Evaluated pre-design and re-checked post-design.*

| Rule / Architectural Principle | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **Package Manager: `pnpm`** | All dependency, Prisma, and Vitest runs execute via `pnpm`. | **PASS** |
| **Testing: Vitest** | Comprehensive Vitest unit, integration, concurrency, RBAC/RLS, and benchmark suites in `src/test/promotions/`. | **PASS** |
| **UI: `shadcn/ui` + Tailwind 4 + Framer Motion + Lucide** | All 13 screens and POS dialogs use existing Radix/`shadcn/ui` primitives, Tailwind CSS 4, `lucide-react`, and `framer-motion`. | **PASS** |
| **State: Zustand + TanStack Query/Table + RHF + Zod** | Wizard/Simulator/POS cart state in Zustand; server queries/mutations in TanStack Query + `createServerFn`; grids in TanStack Table; forms in React Hook Form + Zod. | **PASS** |
| **Database: Prisma 7 + Supabase RLS** | Prisma 7 schema (`prisma/schema.prisma`) + SQL migrations for triggers, constraints, RLS, and RBAC seeds. | **PASS** |
| **i18n & SEO** | Translations in `en.json` and `ar.json`; route metadata via existing `src/lib/seo/meta.ts`. | **PASS** |
| **Single-Company & Zero Entity Duplication** | References `Company`, `Branch`, `Store`, `PosTerminal`, `Warehouse`, `Product`, `ProductVariant`, `Customer`, `CustomerGroup`, `PriceList`, `SalesOrder`, `SalesInvoice`, `SalesReturn`, `Employee` via foreign keys. | **PASS** |
| **Authoritative Server Pricing & Decimal Precision** | `PricingResolutionService` + `decimal.js` used exclusively; largest-remainder penny reconciliation guarantees zero rounding drift. | **PASS** |
| **Atomic Concurrency & Transactional Outbox** | `SELECT ... FOR UPDATE` + `CHECK` constraints + `idempotency_key` + `stageEventInOutbox(event, tx)`. | **PASS** |
| **RBAC & Separation of Duties** | Uses `authorizeOperation()`, `ApprovalPolicy`, `SecurityAuditLog`, and Supabase RLS helpers (`current_company_id()`, `has_permission()`). | **PASS** |

*Post-Design Re-Check*: All contracts in `contracts/` and tables in `data-model.md` satisfy every gate above with zero violations or exceptions required.

---

## Project Structure

### Documentation (this feature)

```text
specs/013-promotion-coupon-engine/
├── spec.md                              # Business specification (completed & validated)
├── plan.md                              # This implementation plan
├── research.md                          # Architecture discovery & technical decisions
├── data-model.md                        # Complete PostgreSQL/Prisma ERD, tables, triggers, RLS
├── quickstart.md                        # Developer & operational workflow guide
├── contracts/                           # Zod & TypeScript interface contracts
│   ├── promotions.contract.ts
│   ├── calculation-engine.contract.ts
│   ├── coupons.contract.ts
│   ├── pos-sales-returns.contract.ts
│   └── reports-events.contract.ts
└── checklists/
    └── requirements.md
```

### Source Code Architecture (repository root)

```text
prisma/
├── schema.prisma                        # Add Promotion, Coupon, Application & Settings models + Sales/Return extensions
└── migrations/
    ├── 20261113000001_promotions_coupons_foundation/migration.sql
    ├── 20261113000002_promotions_immutability_and_constraints/migration.sql
    └── 20261113000003_promotions_rls_and_rbac_seed/migration.sql

src/
├── lib/
│   ├── events/domain-events.ts          # Add 14 Promotion & Coupon domain events
│   └── i18n/locales/{en,ar}.json        # Add promotions.* localization keys
├── modules/
│   ├── promotions/
│   │   ├── api/                         # TanStack Start createServerFn RPCs
│   │   │   ├── promotions.api.ts
│   │   │   ├── calculation.api.ts
│   │   │   ├── coupons.api.ts
│   │   │   ├── reports.api.ts
│   │   │   └── settings.api.ts
│   │   ├── schemas/                     # Zod schemas (mirroring contracts/)
│   │   │   ├── promotion.schema.ts
│   │   │   ├── condition.schema.ts
│   │   │   ├── reward.schema.ts
│   │   │   ├── coupon.schema.ts
│   │   │   └── calculation.schema.ts
│   │   ├── services/                    # Pure modular backend domain services
│   │   │   ├── promotion-management.service.ts
│   │   │   ├── promotion-versioning.service.ts
│   │   │   ├── promotion-approval.service.ts
│   │   │   ├── condition-evaluator.service.ts
│   │   │   ├── reward-evaluator.service.ts
│   │   │   ├── stacking-engine.service.ts
│   │   │   ├── discount-allocation.service.ts
│   │   │   ├── promotion-calculation.service.ts
│   │   │   ├── coupon-campaign.service.ts
│   │   │   ├── coupon-lifecycle.service.ts
│   │   │   ├── promotion-application.service.ts
│   │   │   ├── promotion-return-evaluator.service.ts
│   │   │   ├── promotion-reports.service.ts
│   │   │   ├── promotion-audit.service.ts
│   │   │   ├── promotion-settings.service.ts
│   │   │   └── promotion-cache.service.ts
│   │   ├── components/                  # Atomic UI blocks & wizards
│   │   │   ├── PromotionDashboardView.tsx
│   │   │   ├── PromotionsListTable.tsx
│   │   │   ├── PromotionWizard.tsx      # 7-step wizard
│   │   │   ├── ConditionBuilder.tsx     # Recursive ALL/ANY/NONE builder
│   │   │   ├── RewardBuilder.tsx
│   │   │   ├── ScopeChannelSelector.tsx
│   │   │   ├── StackingConfigForm.tsx
│   │   │   ├── PromotionDetailsTabs.tsx # 10 tabs
│   │   │   ├── PromotionSimulatorView.tsx
│   │   │   ├── CouponCampaignsTable.tsx
│   │   │   ├── CouponCampaignWizard.tsx
│   │   │   ├── CouponCodesTable.tsx
│   │   │   ├── CouponDetailsTabs.tsx
│   │   │   ├── PromotionApprovalsQueue.tsx
│   │   │   ├── PromotionReportsView.tsx
│   │   │   ├── PromotionSettingsForm.tsx
│   │   │   ├── PromotionAuditLogsTable.tsx
│   │   │   └── DiscountBreakdownCard.tsx
│   │   ├── stores/
│   │   │   └── promotion-wizard.store.ts
│   │   ├── types/
│   │   │   └── promotions.types.ts
│   │   ├── utils/
│   │   │   └── promotion-math.ts
│   │   └── index.ts
│   ├── pos/                             # Existing POS integrated with Promotion Engine
│   │   ├── api/pos-checkout.api.ts
│   │   ├── components/{POSCart.tsx,PosPromotionPanel.tsx,PosCouponInput.tsx,PosManualDiscountDialog.tsx}
│   │   ├── services/{pos-sales.service.ts,pos-promotion.service.ts}
│   │   └── stores/pos-cart.store.ts
│   ├── sales/services/{sales-order.service.ts,sales-invoice.service.ts}
│   ├── returns/services/sales-return.service.ts
│   └── rbac/registry/default-roles.ts   # Add promotion permissions & 11 business role mappings
├── routes/
│   ├── promotions/                      # 13 UI Screens
│   │   ├── index.tsx                    # /promotions
│   │   ├── dashboard.tsx                # /promotions/dashboard
│   │   ├── create.tsx                   # /promotions/create
│   │   ├── $promotionId.tsx             # /promotions/:id
│   │   ├── simulator.tsx                # /promotions/simulator
│   │   ├── approvals.tsx                # /promotions/approvals
│   │   ├── reports.tsx                  # /promotions/reports
│   │   ├── settings.tsx                 # /promotions/settings
│   │   ├── audit-logs.tsx               # /promotions/audit-logs
│   │   ├── coupon-campaigns/
│   │   │   ├── index.tsx                # /promotions/coupon-campaigns
│   │   │   └── create.tsx               # /promotions/coupon-campaigns/create
│   │   └── coupons/
│   │       ├── index.tsx                # /promotions/coupons
│   │       └── $couponId.tsx            # /promotions/coupons/:id
│   └── api/                             # Multi-channel REST API endpoints
│       ├── promotions/
│       │   ├── index.ts                 # GET/POST /api/promotions
│       │   ├── calculate.ts             # POST /api/promotions/calculate
│       │   ├── simulate.ts              # POST /api/promotions/simulate
│       │   └── $promotionId.{ts,submit.ts,approve.ts,reject.ts,publish.ts,pause.ts,resume.ts,archive.ts,duplicate.ts,performance.ts}
│       ├── coupon-campaigns/
│       │   ├── index.ts                 # GET/POST /api/coupon-campaigns
│       │   └── $campaignId.generate.ts  # POST /api/coupon-campaigns/:id/generate
│       ├── coupons/
│       │   ├── index.ts                 # GET /api/coupons
│       │   ├── validate.ts              # POST /api/coupons/validate
│       │   ├── reserve.ts               # POST /api/coupons/reserve
│       │   ├── redeem.ts                # POST /api/coupons/redeem
│       │   ├── release.ts               # POST /api/coupons/release
│       │   └── $couponId.{ts,assign.ts,disable.ts}
│       └── promotion-reports/
│           └── {performance,by-channel,by-branch,coupons,gifts,audit}.ts
└── test/promotions/                     # Automated unit, integration, concurrency, RBAC/RLS & perf tests
```

**Structure Decision**: Modular monolith inside `src/modules/promotions/` following the exact architecture of `src/modules/pricing/`, `src/modules/transfers/`, and `src/modules/pos/`. Core logic resides in framework-agnostic services (`services/`), wrapped by both TanStack Start `createServerFn` (`api/*.api.ts`) for UI screens and TanStack REST handlers (`src/routes/api/...`) for multi-channel external integration readiness.

---

## Phased Delivery Roadmap

1. **Phase 2 (Database & RBAC)**: Update `prisma/schema.prisma`, author the 3 SQL migrations (tables, immutability triggers & constraints, RLS policies + RBAC module/screen/permission/role seeds), update `default-roles.ts` and `domain-events.ts`, regenerate Prisma client, and verify migrations.
2. **Phase 3 (Backend Calculation, Coupon & Governance Engines)**: Implement `promotion-math.ts`, Zod schemas, `ConditionEvaluatorService`, `RewardEvaluatorService`, `StackingEngineService`, `DiscountAllocationService`, `PromotionCalculationService`, `PromotionManagementService`, `PromotionVersioningService`, `PromotionApprovalService`, `CouponCampaignService`, `CouponLifecycleService`, `PromotionSettingsService`, `PromotionAuditService`, `PromotionReportsService`, ServerFn APIs, and REST endpoints.
3. **Phase 4 (Frontend 13 Screens & Navigation)**: Implement all 13 routes, reusable builders (`PromotionWizard`, `ConditionBuilder`, `RewardBuilder`, `ScopeChannelSelector`, `StackingConfigForm`), simulator, coupon campaign & code management, approvals queue, reports, settings, audit logs, `AppSidebar.tsx` navigation, and `en`/`ar` i18n keys.
4. **Phase 5 (POS & Multi-Channel Checkout Integration)**: Wire `POSCart`, `PosSalesService`, `SalesOrderService`, and `SalesInvoiceService` to `PromotionCalculationService`, `CouponLifecycleService` (`RESERVE`/`REDEEM`/`RELEASE`), `TransactionPostingEngine` for real gift inventory lines, manual discount threshold approvals, and POS unavailability fallback.
5. **Phase 6 (Returns & Reporting)**: Wire `SalesReturnService` to `PromotionReturnEvaluatorService` (`RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`), gift return movements, over-refund guards, and live transaction-backed reports/dashboard.
6. **Phase 7 (QA, Authorization, Concurrency & Performance Verification)**: Run `pnpm typecheck`, unit tests, concurrency tests, RLS/RBAC negative tests, end-to-end checkout/return tests, and P95 latency benchmarks (`<= 200ms` calc, `<= 100ms` validate, `<= 250ms` redeem, `<= 300ms` list).

---

## Complexity Tracking

No constitution violations; all architecture choices align cleanly with the existing modular monolith, Prisma 7, Supabase RLS, `decimal.js`, and TanStack Start patterns.
