# Implementation Plan: Centralized Tax Management Module – Inventory & POS

**Branch**: `023-tax-management-module` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from [spec.md](./spec.md) and Phase 0 Audit from [phase-0-audit.md](./phase-0-audit.md)

---

## Summary

Design and deliver a production-grade, company-isolated **Centralized Tax Management Module** integrated cleanly across Products, Product Variants, Price Lists, Conditional Tax Rules, Customer Tax Exemptions, POS, Sales Orders, Sales Invoices, Refunds, Accounting Outbox Events, Reporting, Audit Logs, RBAC, and PostgreSQL RLS.

The architecture extends existing `taxes`, `tax_rates`, `tax_types`, `tax_categories`, `tax_jurisdictions`, `products`, `product_variants`, `sales_order_lines`, `sales_invoice_lines`, `sales_return_lines`, `refund_items`, `pos_action_approvals`, `sales_order_approvals`, `EventOutbox`, and the RBAC registry (`modules` id `17` / `taxes`) while adding 9 normalized UUID-keyed tables (`tax_groups`, `tax_group_items`, `tax_settings`, `tax_rules`, `tax_exemptions`, `product_taxes`, `variant_taxes`, `transaction_line_taxes`, `tax_audit_logs`) and a single authoritative backend Tax Calculation Engine (`TaxResolutionService`, `TaxRuleEvaluationService`, `TaxCalculationService`, `TaxRoundingService`, `TaxSnapshotService`, `TaxValidationService`) built on `decimal.js` and PostgreSQL `NUMERIC`.

---

## Technical Context

**Language/Version**: TypeScript `^5.7.3`, React `^19.0.0`, Node.js (ESM), PostgreSQL 17.x (Supabase Local)  
**Primary Dependencies**: TanStack Start `^1.112.0`, TanStack Router `^1.112.0`, TanStack Query `^5.66.9`, TanStack Table `^8.21.2`, Prisma 7 (`^7.10.1` + `@prisma/adapter-pg`), Zod `^3.24.2`, React Hook Form `^7.54.2`, Zustand `^5.0.3`, `decimal.js@^10.6.0`, Framer Motion `^12.4.7`, shadcn/ui + Tailwind CSS `^4.0.9`, `i18next@^26.5.12` (EN + AR), `lucide-react`, `exceljs@^4.4.0`  
**Storage**: PostgreSQL via Prisma 7 (`prisma/schema.prisma`, versioned additive SQL migrations in `prisma/migrations/`) with Supabase RLS (`public.current_company_id()`, `public.has_permission()`)  
**Testing**: Vitest `^3.0.7` (`pnpm vitest run`, `pnpm typecheck`)  
**Target Platform**: Web / PWA (Desktop & POS Terminal browsers, EN + AR RTL)  
**Project Type**: Full-stack modular monolith web application (TanStack Start SSR + server functions + REST routes)  
**Performance Goals**: Single-line tax resolution `< 50 ms`, 50-line POS/Sales cart recalculation `< 500 ms` via batched DB queries (zero N+1 lookups)  
**Constraints**: Zero JS floating-point arithmetic for final tax/money totals (`decimal.js` + `NUMERIC`); strict company isolation & cross-company FK triggers; immutable snapshots & append-only audit logs; zero mutation of finalized historical documents; zero duplication of RBAC, approval tables, or event outbox; zero regression on POS shifts, cash drawers, payments, or inventory stock deduction  
**Scale/Scope**: 9 new UUID-PK tables + 7 extended tables, 26 idempotent RBAC permissions, 11 UI screens (9 standalone routes + 2 embedded product/variant panels), 10 tax reports, 6 Tax Engine services

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Reuse & Single Source of Truth**: Extends existing `taxes`/`tax_rates` (module `id: 17`), `TaxService`/`TaxStorageService` (as backward-compatible delegates), `SalesOrderApproval`/`PosActionApproval`, `EventOutbox`, `decimal.js`, and existing RBAC helpers (`has_permission()`, `current_company_id()`). Zero duplicate tables, zero parallel RBAC, zero duplicate event infrastructure. **PASS**.
- **Financial & Data Integrity**: All calculations use `decimal.js` (`precision: 28`) and PostgreSQL `NUMERIC(18,4)` / `NUMERIC(9,6)`. Historical transactions persist locked `transaction_line_taxes` snapshots; refunds reverse strictly from original snapshots; `taxes`/`tax_rates` cannot be deleted once historically referenced. **PASS**.
- **Security & RBAC/RLS**: Backend remains strictly authoritative (ignores client-submitted tax rates/amounts); PostgreSQL RLS enabled on all 11 company-owned tax tables; cross-company triggers block invalid links; strict Zod `.strict()` JSONB condition validation blocks arbitrary script execution in tax rules; 26 granular permissions seeded idempotently. **PASS**.
- **Test-First & Incremental Gating**: 9-phase incremental implementation strategy where each phase must pass its verification/test gate before advancing. **PASS**.

*(Post-Design Re-Check: Confirmed in [data-model.md](./data-model.md) and [contracts/](./contracts/) — all schema extensions are additive, all contracts are strictly typed, and all backward-compatibility bridges are preserved.)*

---

## Project Structure

### Documentation (this feature)

```text
specs/023-tax-management-module/
├── phase-0-audit.md                     # Phase 1 deliverable: Architecture Inspection & Impact Report
├── spec.md                              # Feature specification (technology-agnostic)
├── research.md                          # Architecture, math, security & compatibility decisions
├── data-model.md                        # ERD, additive schema, triggers & RLS design
├── plan.md                              # This file (/speckit-plan output)
├── quickstart.md                        # Developer README, migration, deployment & rollback guide
├── checklists/
│   └── requirements.md                  # Specification quality checklist
├── contracts/
│   ├── tax-engine.contract.ts           # Tax Engine 6-service & outbox contracts
│   ├── tax-management.contract.ts       # CRUD, rules, exemptions, assignments, reports & audit API DTOs
│   └── permission-matrix.md             # 26-permission catalog, screen registry & role matrix
└── tasks.md                             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                      # Extended taxes/tax_rates/variants/lines + 9 new tax models
├── migrations/
│   ├── 20261208000001_tax_management_schema/migration.sql
│   ├── 20261208000002_tax_management_rls_and_triggers/migration.sql
│   └── 20261208000003_tax_management_rbac_seed/migration.sql
└── seeds/
    └── tax-management.seed.ts                         # Idempotent baseline tax settings & RBAC verification seed

src/modules/
├── taxes/                                             # NEW centralized Tax Management module
│   ├── services/
│   │   ├── tax-resolution.service.ts                  # TaxResolutionService (variant override/inherit, groups, dates)
│   │   ├── tax-rule-evaluation.service.ts             # TaxRuleEvaluationService (strict schema, priorities, conflicts)
│   │   ├── tax-calculation.service.ts                 # TaxCalculationService (inclusive/exclusive, compound, fixed, discounts)
│   │   ├── tax-rounding.service.ts                    # TaxRoundingService (HALF_UP/EVEN/UP/DOWN, line vs summary)
│   │   ├── tax-snapshot.service.ts                    # TaxSnapshotService (persist, lock, snapshot-based refund reversal)
│   │   ├── tax-validation.service.ts                  # TaxValidationService (company ownership, overlaps, ref deletion guard)
│   │   ├── tax-management.service.ts                  # Tax CRUD, Rates, Groups, Rules, Exemptions, Settings, Assignments
│   │   ├── tax-audit.service.ts                       # Immutable TaxAuditLog writer & query service
│   │   └── tax-report.service.ts                      # 10 Tax Reports + Excel/CSV export
│   ├── schemas/                                       # Zod schemas synchronized with DB constraints & rule conditions
│   ├── types/                                         # TypeScript types re-exporting/implementing contracts
│   ├── api/                                           # TanStack Start Server Functions (taxes.server.ts, etc.)
│   └── components/                                    # Atomic ui/blocks/pages components for all 11 screens
├── finance/
│   └── services/tax.service.ts                        # Thin backward-compatible delegate to TaxManagementService
├── products/
│   ├── services/tax-storage.service.ts                # Thin delegate to TaxResolutionService
│   └── components/                                    # Embedded Product Tax Assignment & Variant Tax Override panels
├── pos/
│   ├── services/pos-sales.service.ts                  # Server-authoritative TaxCalculationService + snapshots + idempotency
│   ├── services/pos-pricing.service.ts                # Live cart & catalog tax breakdown integration
│   ├── services/pos-approval.service.ts               # TAX_OVERRIDE approval handling
│   └── components/                                    # Live tax breakdown in POSCart & checkout summary
├── sales/
│   ├── services/sales-order.service.ts                # Centralized tax calculation & order line snapshots
│   ├── services/sales-invoice.service.ts              # Invoice line tax snapshots + locking + outbox event metadata
│   ├── services/sales-repricing.service.ts            # Re-evaluate taxes on repricing
│   └── components/                                    # Tax breakdown on Order & Invoice views
├── refunds/
│   ├── services/refund-calculation.service.ts         # Snapshot-based tax reversal (inclusive & exclusive safe)
│   └── services/refund-execution.service.ts           # Persist negative reversal snapshots + outbox events
└── rbac/
    └── registry/
        ├── modules.registry.ts                        # Enable taxes module nav & /taxes prefix
        ├── screens.registry.ts                        # Register 9 standalone tax screens
        └── permissions.catalog.ts                     # Register 26 tax permissions

src/routes/
├── taxes/                                             # 9 route files (list, new, $taxId, rates, groups, rules, exemptions, settings, reports, audit)
└── api/taxes/                                         # REST endpoints matching contracts/tax-management.contract.ts

src/test/taxes/                                        # Unit, DB constraint, RLS, RBAC, API, POS, Invoice, Refund & Regression tests
```

---

## Phased Incremental Implementation Strategy

*(Aligned with Specification Section 16 — each phase must pass its test gate before advancing)*

1. **Phase 1 — Architecture Inspection & Impact Report** *(Completed)*: Verified codebase audit in [phase-0-audit.md](./phase-0-audit.md).
2. **Phase 2 — Database Design, Migrations, Constraints, Triggers, RLS & RBAC Seed**:
   - Update `prisma/schema.prisma`, create 3 additive SQL migrations (`schema`, `rls_and_triggers`, `rbac_seed`), run `prisma migrate` & `prisma generate`, and run idempotent `tax-management.seed.ts`.
   - *Gate*: DB constraint tests (overlapping dates, check constraints, historical deletion block, cross-company trigger block) + multi-company RLS isolation tests + RBAC seed idempotency tests pass.
3. **Phase 3 — Tax Configuration & Management UI**:
   - Build `TaxManagementService`, `TaxAuditService`, `TaxValidationService`, Zod schemas, server functions + REST routes, RBAC navigation (`modules`/`screens` registry), and UI screens for Tax List, Tax Create/Edit, Tax Rate History, Tax Groups, and Tax Settings (with loading/empty/error/validation/unauthorized states).
   - *Gate*: CRUD API integration tests + RBAC permission tests pass.
4. **Phase 4 — Tax Calculation Engine & Unit Tests**:
   - Implement `TaxResolutionService`, `TaxRuleEvaluationService`, `TaxCalculationService`, `TaxRoundingService`, and `TaxSnapshotService` using `decimal.js`.
   - *Gate*: Exhaustive unit & financial precision tests covering inclusive, exclusive, multiple, compound, fixed, line/order proportional discounts, rounding methods/levels, effective-dated rates, and deterministic execution pass.
5. **Phase 5 — Product & Variant Integration**:
   - Wire `product_taxes`, `variant_taxes`, and `product_variants.tax_assignment_mode` (`INHERIT`/`OVERRIDE` including empty override) into Product & Variant APIs and UI panels (showing inherited vs. override vs. effective taxes, rates, and dates), plus backward-compatible `TaxStorageService` delegation.
   - *Gate*: Product/variant assignment integration & zero-tax override tests pass.
6. **Phase 6 — POS Integration & Snapshots**:
   - Integrate `TaxCalculationService` & `TaxSnapshotService` into `PosPricingService` and `PosSalesService.executeCheckout` (recalculating on every cart change, ignoring client tax inputs, revalidating exemptions/pricing at finalization, enforcing idempotency, locking `transaction_line_taxes`, preserving sessions/shifts/cash drawers/payments/stock deduction/ZATCA TLV).
   - *Gate*: POS integration tests & existing POS regression suite pass.
7. **Phase 7 — Sales, Invoices, Refunds & Accounting Integration**:
   - Integrate centralized Tax Engine into `SalesOrderService`, `SalesInvoiceService`, `SalesRepricingService`, `RefundCalculationService`, and `SalesReturnService`; fix inclusive refund double-counting; persist immutable snapshots & reversal rows; enrich `EventOutbox` accounting events.
   - *Gate*: Sales Order, Invoice immutability, Refund reversal (full & partial, inclusive & exclusive), and existing Sales/Refund regression tests pass.
8. **Phase 8 — Reports, Audit & Advanced Rules**:
   - Implement conditional `TaxRule` UI/approvals, `TaxExemption` UI/approvals, `TAX_OVERRIDE` request/approval flow, `TaxReportService` (all 10 reports + gated export), and Tax Audit History screen.
   - *Gate*: Reports reconciliation, exemption/rule approval, dual-control, and audit immutability tests pass.
9. **Phase 9 — Full Regression, Security & Performance Testing**:
   - Run full `pnpm typecheck`, full Vitest suite across all modules, 50-line bulk cart performance benchmark (`< 500 ms`), cross-company RLS penetration checks, and final documentation sign-off.

---

## Deliverables Traceability Matrix (Section 17)

| Deliverable | Target Artifact Path |
|---|---|
| Architecture Impact Report | `specs/023-tax-management-module/phase-0-audit.md` |
| ERD & Database Schema Documentation | `specs/023-tax-management-module/data-model.md` |
| Migration Files | `prisma/migrations/20261208000001..000003_tax_management_*/migration.sql` |
| RBAC Permission Seed & Matrix | `specs/023-tax-management-module/contracts/permission-matrix.md`, `20261208000003_tax_management_rbac_seed`, `prisma/seeds/tax-management.seed.ts` |
| RLS Policies | `specs/023-tax-management-module/data-model.md`, `20261208000002_tax_management_rls_and_triggers` |
| API Documentation | `specs/023-tax-management-module/contracts/tax-management.contract.ts` |
| Tax Engine Documentation | `specs/023-tax-management-module/contracts/tax-engine.contract.ts`, `specs/023-tax-management-module/research.md` |
| Business Rules Documentation | `specs/023-tax-management-module/spec.md`, `specs/023-tax-management-module/research.md` |
| UI Implementation | `src/modules/taxes/components/*`, `src/routes/taxes/*`, Product/Variant/POS/Sales extensions |
| Automated Test Suite | `src/test/taxes/*` |
| Deployment & Rollback Guide + Developer README | `specs/023-tax-management-module/quickstart.md` |

---

## Complexity Tracking

| Architectural Choice | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Extending `taxes` & `tax_rates` with `BigInt` PK + `public_id UUID` while using `UUID` PKs on all 9 new tables | Existing `products.default_tax_id`, `product_variants.tax_id`, and `finance` lookup endpoints reference `taxes(id)` (`BigInt`). Extending in place avoids breaking existing FKs while fulfilling UUID primary keys on all new tax entities and UUID external identifiers on extended tables. | Dropping and recreating `taxes` with `UUID` PK would break existing catalog/migration history; creating parallel `company_taxes` tables would violate the strict no-duplicate-tables rule. |
