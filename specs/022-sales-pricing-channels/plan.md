# Implementation Plan: Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

**Branch**: `022-sales-pricing-channels` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/022-sales-pricing-channels/spec.md` and Phase 0 Audit from `/specs/022-sales-pricing-channels/phase-0-audit.md`

---

## Summary

Extend the existing Inventory & POS modular monolith with six tightly integrated commercial capabilities governed by a single centralized backend Pricing Engine shared across Sales and POS:
1. **Default Sales Channel per User/Role** (deterministic User → Role Priority → Company fallback + strict server-side channel authorization).
2. **Price Override Limits** (multi-scope `Product/Variant > User > Role > Channel > Company` policies with hard-cap monotonicity and line/context-bound approvals).
3. **Customer-Specific Pricing** (additive `customer_pricing_rules` + version history resolved directly inside `PricingResolutionService` alongside `PriceListAssignment`).
4. **Minimum Selling Price** (product/variant/channel floor validated on post-discount, pre-tax net unit price with exception approvals and configurable promotion interaction).
5. **Price Change Audit** (immutable append-only `price_change_audit_logs` with DB-level `REVOKE UPDATE, DELETE` + trigger + RLS + Order Price History & filterable export).
6. **Channel-Specific Promotions** (fixing `PromotionCalculationService` channel mapping, adding `SALES_CHANNEL` UUID scope to `promotion_scopes`, and enforcing channel eligibility in `CouponLifecycleService`).

All configuration is surfaced through the unified `/sales/settings` hub (realizing the already-registered `sales.settings` screen) and embedded into Users, Roles, Customers, Products/Variants, Price Lists, Sales Orders, POS Checkout, and Promotions screens.

---

## Technical Context

**Language/Version**: TypeScript `^5.7.3`, React `^19.0.0`, Node.js (ESM), PostgreSQL 17.x (Supabase Local)  
**Primary Dependencies**: TanStack Start `^1.112.0`, TanStack Router `^1.112.0`, TanStack Query `^5.66.9`, TanStack Table `^8.21.2`, Prisma 7 (`^7.10.1` + `@prisma/adapter-pg`), Zod `^3.24.2`, React Hook Form `^7.54.2`, Zustand `^5.0.3`, `decimal.js@^10.6.0`, Framer Motion `^12.4.7`, shadcn/ui + Tailwind CSS `^4.0.9`, `i18next@^26.5.12`, `lucide-react`, `exceljs@^4.4.0`  
**Storage**: PostgreSQL via Prisma 7 (`prisma/schema.prisma`, additive SQL migrations in `prisma/migrations/`) with Supabase RLS (`public.current_company_id()`, `public.has_permission()`)  
**Testing**: Vitest `^3.0.7` (`pnpm test`, `pnpm typecheck`)  
**Target Platform**: Web / PWA (Desktop & POS Terminal browsers, EN + AR RTL)  
**Project Type**: Full-stack modular monolith web application (TanStack Start SSR + server functions + REST routes)  
**Performance Goals**: Single-line pricing resolution `< 50 ms`, 50-line bulk cart pricing `< 500 ms` with batched DB lookups (zero N+1 queries)  
**Constraints**: Additive migrations only; exact `DECIMAL` financial math (zero floats); zero mutation of historical confirmed orders/invoices; zero stock deduction on invoice issuance; strict fail-closed RBAC & RLS; idempotent permission seeds  
**Scale/Scope**: 6 new tables + 7 extended tables, 35+ additive RBAC permissions, 1 new `/sales/settings` route (9 tabs) + 14 extended existing screens

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Reuse & Single Source of Truth**: Extends existing `PricingResolutionService`, `PromotionCalculationService`, `SalesOrderService`, `PosSalesService`, `SalesChannelExecutionService`, `SalesApprovalService`, `PosApprovalService`, and RBAC registries — zero parallel engines or duplicate modules. **PASS**.
- **Financial & Data Integrity**: Uses `DECIMAL(18,4)` / `DECIMAL(7,4)` + `decimal.js`, immutable snapshots on confirmed orders, append-only `price_change_audit_logs` with `REVOKE UPDATE, DELETE` + trigger, and SHA-256 `approval_context_hash` binding. **PASS**.
- **Security & RBAC/RLS**: Server-authoritative pricing & channel validation, PostgreSQL RLS on all new tables, strict dual-control by default, idempotent seeds that never overwrite custom role permissions. **PASS**.
- **Test-First & Verification**: Dedicated unit, integration, concurrency, RBAC/RLS, and regression test suites covering Scenarios A–J before marking any phase complete. **PASS**.

*(Post-Design Re-Check: All data-model and contract artifacts preserve additive backward compatibility and zero breaking changes to existing APIs.)*

---

## Project Structure

### Documentation (this feature)

```text
specs/022-sales-pricing-channels/
├── phase-0-audit.md                     # Mandatory Phase 0 existing-system audit
├── spec.md                              # Feature specification (all clarifications resolved)
├── research.md                          # Architecture & policy design decisions
├── data-model.md                        # Additive Prisma/PostgreSQL schema & ERD
├── plan.md                              # This file (/speckit-plan output)
├── quickstart.md                        # Local migration, seeding & verification guide
├── checklists/
│   └── requirements.md                  # Spec quality validation checklist
├── contracts/
│   ├── pricing-engine.contract.ts       # Unified Pricing Engine & Channel Resolution DTOs
│   ├── sales-settings.contract.ts       # Override Policy, Customer Rule, Min Price & Audit DTOs
│   └── permission-matrix.md             # RBAC permission catalog & role matrix
└── tasks.md                             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                        # Additive columns & 6 new models
├── migrations/
│   ├── 20261202000001_sales_pricing_channels_schema/migration.sql
│   ├── 20261202000002_sales_pricing_channels_rls_and_immutability/migration.sql
│   └── 20261202000003_sales_pricing_channels_rbac_seed/migration.sql
└── seeds/
    └── sales-pricing-channels.seed.ts   # Idempotent seed for permissions & baseline policies

src/modules/
├── pricing/                             # Extended centralized Pricing Engine
│   ├── services/
│   │   ├── pricing-resolution.service.ts        # Unified Sales + POS resolution + UOM/FX/Tax
│   │   ├── customer-pricing-rule.service.ts     # NEW: Customer/Group rules + versioning + conflict detection
│   │   ├── price-override-policy.service.ts     # NEW: Multi-scope override policy resolver & validator
│   │   ├── minimum-selling-price.service.ts     # NEW: Min price resolver + promo/net-price validator
│   │   ├── price-change-audit.service.ts        # NEW: Append-only price audit writer, filter & export
│   │   └── price-override-authorizer.service.ts # Extended to delegate to unified policy + PIN/approval
│   ├── api/                             # Extended server functions
│   ├── schemas/                         # Zod schemas synced with DB constraints
│   └── components/                      # Extended Price Lists + Customer Pricing + Min Price warnings
├── sales-channels/
│   ├── services/
│   │   ├── sales-channel-resolution.service.ts  # NEW: Deterministic User > Role > Company resolver + auth guard
│   │   └── sales-channel-execution.service.ts   # Extended with user/role channel authorization
│   └── api/                             # Effective channel & user/role assignment endpoints
├── sales/
│   ├── services/
│   │   ├── sales-order.service.ts       # Mandatory centralized Pricing Engine + channel auth + approval binding
│   │   ├── sales-repricing.service.ts   # Pass salesChannelId + real UOM + write price audit
│   │   ├── sales-approval.service.ts    # Line/context hash binding + FOR UPDATE concurrency lock
│   │   └── sales-settings.service.ts    # NEW: Unified Sales Settings aggregation & policy preview
│   ├── api/sales-settings.api.ts        # NEW: Server functions for /sales/settings tabs
│   └── components/
│       ├── settings/                    # NEW: 9-tab Sales Settings UI components
│       └── orders/                      # Extended SalesOrderWizard + Order Price History tab
├── pos/
│   ├── services/
│   │   ├── pos-sales.service.ts         # Unified Pricing Engine + line-bound approval + min price + audit
│   │   ├── pos-pricing.service.ts       # Delegate to unified Pricing Engine
│   │   └── pos-approval.service.ts      # Line/context hash binding + MINIMUM_PRICE_EXCEPTION + FOR UPDATE
│   └── components/                      # Extended CartLineEditor, DiscountApprovalModal, POSCart
├── promotions/
│   ├── services/
│   │   ├── promotion-calculation.service.ts     # Fix chCtx.promotionChannel bug + pass salesChannelId
│   │   ├── condition-evaluator.service.ts       # Support SALES_CHANNEL UUID scope inclusion/exclusion
│   │   └── coupon-lifecycle.service.ts          # Enforce PromotionChannel & PromotionScope on coupons
│   └── components/ScopeChannelSelector.tsx      # Support specific SalesChannel allow/exclude + preview
├── customers/components/                # NEW: CustomerPricingTab on CustomerDetailsView
├── products/components/                 # Extended ProductMasterForm & VariantDetailDrawer (Min Price)
└── rbac/
    ├── registry/                        # Extended permissions.catalog.ts, screens.registry.ts, default-roles.ts
    └── components/                      # Extended RoleDetailsTabs & UserAuthorizationProfileView

src/routes/
├── sales/settings.tsx                   # NEW: Unified Sales Settings route (screenKey="sales.settings")
└── api/                                 # Extended REST endpoints for POS, Sales Channels & Promotions

src/test/
└── sales-pricing-channels/              # Unit, integration, concurrency, RBAC/RLS & Scenarios A-J tests
```

**Structure Decision**: Preserve the existing modular-monolith architecture (`src/modules/<domain>/{api,components,schemas,services,stores,types,utils}`) and TanStack Start file-based routing (`src/routes/`), extending existing domain modules strictly within their documented ownership boundaries.

---

## Phased Implementation Plan & Dependency Map

```mermaid
flowchart TD
    P1["Phase 1: DB Schema, RLS & RBAC Foundation"] --> P2["Phase 2: Default Sales Channel per User/Role"]
    P1 --> P3["Phase 3: Customer-Specific Pricing"]
    P1 --> P6["Phase 6: Immutable Price Change Audit"]
    P2 --> P4["Phase 4: Price Override Limits & Approvals"]
    P3 --> P4
    P6 --> P4
    P4 --> P5["Phase 5: Minimum Selling Price & Promo Floor"]
    P2 --> P7["Phase 7: Channel-Specific Promotions & Coupons"]
    P5 --> P7
    P4 --> P8["Phase 8: Unified Sales Settings UI (/sales/settings)"]
    P5 --> P8
    P6 --> P8
    P7 --> P8
    P8 --> P9["Phase 9: Comprehensive Testing, Regression & Docs"]
```

| Phase | Scope | Dependencies | Verification Gate |
|---|---|---|---|
| **Phase 1** | Additive Prisma schema + 3 SQL migrations (tables/columns/comments, RLS + immutability triggers, idempotent RBAC permission seed) | Phase 0 Audit | `pnpm prisma:generate`, migration dry-run, RLS & seed idempotency tests |
| **Phase 2** | `SalesChannelResolutionService`, channel auth guard, Users & Roles UI sections, Sales Order default channel & POS channel lock | Phase 1 | Unit tests (User > Role Priority > Company, conflict prompt, Scenario A & H) |
| **Phase 3** | `CustomerPricingRuleService`, unified specificity resolver in `PricingResolutionService` + UOM/FX/Tax + cascading fallback, Customer Pricing tab & Price Lists UI | Phase 1 | Unit & integration tests (Scenario B & G, historical stability) |
| **Phase 4** | `PriceOverridePolicyService`, remove client `unitPrice` bypass in `SalesOrderService`, unify `PosSalesService`, context-hash approval binding + `FOR UPDATE` locking | Phases 2, 3, 6 | Unit, integration & concurrency tests (Scenario C & I) |
| **Phase 5** | `MinimumSellingPriceService`, net pre-tax post-promo validation, exception approval flow, Product/Variant/Price List/Sales/POS UI | Phase 4 | Unit & integration tests (Scenario D, bundle/BOGO allocation) |
| **Phase 6** | `PriceChangeAuditService`, transactional audit writes from Pricing Engine & Approvals, Order Price History tab, POS authorized view, filter/export UI | Phase 1 | Immutability tests (`UPDATE`/`DELETE` rejected), RLS tests, Scenario F |
| **Phase 7** | Fix `PromotionCalculationService` `chCtx.promotionChannel` bug, `SALES_CHANNEL` scope, `CouponLifecycleService` channel check, `ScopeChannelSelector` UI | Phases 2, 5 | Integration tests (Scenario E, channel switch re-evaluation, coupon rejection) |
| **Phase 8** | Realize `/sales/settings` (9 tabs + policy previews) + sidebar/command-search links + permission gates | Phases 4–7 | UI & RBAC permission-gate verification, `pnpm typecheck` |
| **Phase 9** | Full Vitest suite (Scenarios A–J, POS/Sales parity, RBAC/RLS, concurrency, regressions), production-like migration check, documentation updates | Phase 8 | `pnpm test`, `pnpm typecheck`, `pnpm build`, regression report |

---

## Complexity Tracking

No constitution violations — all additions strictly extend existing domain modules, reuse existing RBAC/RLS/Approval/Pricing/Promotion infrastructure, and remain 100% additive and backward compatible.
