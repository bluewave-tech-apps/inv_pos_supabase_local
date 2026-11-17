# Implementation Plan: Customer Management Module

**Branch**: `018-customer-management` | **Date**: 2026-11-17 | **Spec**: [spec.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/spec.md)  
**Input**: Feature specification from `/specs/018-customer-management/spec.md`

## Summary

Implement a centralized, company-wide **Customer Management Module** (`src/modules/customers/`, `src/routes/customers/`, `src/routes/api/customers/`, `prisma/`) integrated into the existing single-company Inventory & POS system. Rather than recreating existing customer, address, or credit tables, the plan non-destructively extends existing `BigInt` tables (`customers`, `customer_groups`, `customer_addresses`, `customer_credit_profiles`, `customer_credit_holds`) and adds dedicated subtype/governance tables (`customer_individual_details`, `customer_business_details`, `customer_contacts`, `customer_tags`, `customer_tag_assignments`, `customer_group_history`, `customer_notes`, `customer_documents`, `customer_credit_limit_history`, `customer_merge_history`, `customer_audit_logs`, `customer_external_references`, `customer_settings`) while strictly reusing existing Geography (`countries`, `regions`, `addresses`, `address_types`), Pricing (`ScopeSpecificityResolver` / `PriceListAssignment`), Finance/AR (`SalesCreditService.calculateCreditExposure` + `sales_invoices`), RBAC/RLS (`modules`, `screens`, `permissions`, `roles`, `public.has_permission()`), Delivery (`sales_fulfillments` + `@fleetbase/sdk`), and `EventOutbox`.

## Technical Context

**Language/Version**: TypeScript 5.7.3 (strict mode), React 19.0.0, Node.js 22  
**Primary Dependencies**: TanStack Start (`@tanstack/react-start` ^1.112.0), TanStack Router (`@tanstack/react-router`), TanStack Query (`@tanstack/react-query` v5), TanStack Table v8, Prisma 7 (`@prisma/client` ^7.10.1 + `@prisma/adapter-pg`), Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod (`^3.24.2`), `decimal.js` (`^10.6.0`), Zustand v5, React Hook Form, Framer Motion, shadcn/ui + Radix + Tailwind CSS 4, `lucide-react` / `react-icons`, `i18next` / `react-i18next` (EN/AR, LTR/RTL)  
**Storage**: PostgreSQL (Supabase Local) with Prisma 7 ORM, Supabase Row-Level Security (RLS), and private Supabase Storage bucket (`customer-documents`)  
**Testing**: Vitest (`^3.0.7`) via `pnpm test` (`vitest run`)  
**Target Platform**: Web Application (SSR/Client via TanStack Start + Vite 6) with Back-Office Management & POS Terminal integration  
**Project Type**: Full-stack modular web application (`src/modules/<domain>/*` + `src/routes/*` + `prisma/*`)  
**Performance Goals**: POS lightweight customer search (`GET /api/customers/search`) < 1s; server-side paginated listings (default 25, max 100); indexed normalized phone/email/code/tax lookups; zero N+1 queries  
**Constraints**: Single-company architecture (`company_id` preserved for FK consistency); `BigInt` PK compatibility with existing `customers` references; `NUMERIC(18,4)` / `decimal.js` for credit limits; zero physical deletion of historical customers/groups/addresses; no service-role key exposure to browser; non-blocking POS checkout on analytics/events  
**Scale/Scope**: 5 extended tables + 13 new tables; 35+ granular `customers.*` permissions mapped across business roles; 15+ registered screens; full integration with POS, Pricing, Sales Orders/Invoices, Sales Channels, Promotions/Coupons, Refunds, Delivery/Fleetbase, and EventOutbox

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Note: `.specify/memory/constitution.md` currently holds the uncustomized template; gates below evaluate against the project's binding architectural & user-rule invariants:

1. **Non-Duplication & Existing System Reuse**: PASS — Extends existing `customers`, `customer_groups`, `customer_addresses`, `customer_credit_profiles`, `customer_credit_holds`; reuses `countries`/`regions`/`addresses`/`address_types`, `PriceListAssignment`, `SalesCreditService`, `DocumentSequence`, `EventOutbox`, `AppSidebar`, and RBAC tables.
2. **Single-Company Company-Wide Customer Master**: PASS — Customers are shared company-wide; `branch_warehouse` scope restricts employee operations/transactions rather than customer master ownership.
3. **Authoritative Financial Balances**: PASS — No duplicate AR ledger; outstanding/overdue/available credit comes from `SalesCreditService.calculateCreditExposure` over `sales_invoices` and `sales_orders`.
4. **Subtype & Address Integrity**: PASS — Database constraints + deferred constraint trigger guarantee `INDIVIDUAL` vs `BUSINESS` mutual exclusion and completeness; partial unique indexes enforce single active default billing/shipping addresses; geography trigger validates `region_id` within `country_id`.
5. **Security & Defense-in-Depth**: PASS — Server functions & REST routes enforce granular `customers.*` permissions + maker-checker credit approval separation; PostgreSQL RLS enforced on every customer table via `public.current_employee_id()` and `public.has_permission(text)`; private storage bucket for documents.
6. **Transaction Safety & Concurrency**: PASS — Multi-table writes use `prisma.$transaction`; duplicate detection under `BLOCK`/`WARNING` uses transaction-scoped `pg_advisory_xact_lock`; `CUS-*` codes use `DocumentSequence`.
7. **Post-Design Re-Check**: PASS — All Phase 1 contracts (`contracts/*.ts`) and `data-model.md` preserve backward compatibility with `SalesOrderService`, `PosSalesService`, `CustomerSelectorDrawer`, and `RefundService`.

## Project Structure

### Documentation (this feature)

```text
specs/018-customer-management/
├── spec.md                                        # Business specification (validated)
├── checklists/
│   └── requirements.md                            # Spec quality checklist (16/16 passed)
├── research.md                                    # Phase 0: 16-point Existing System Analysis & Decisions
├── data-model.md                                  # Phase 1: Extended + new tables, constraints, triggers, state machines
├── quickstart.md                                  # Phase 1: Phased rollout (Phase 0..6) & verification guide
├── contracts/
│   ├── customers-core.contract.ts                 # Core CRUD, search, POS lookup, status, approval, merge, notes, docs, import/export, settings
│   ├── customers-groups-tags-addresses.contract.ts # Groups, tags, addresses, default billing/shipping, contacts
│   └── customers-credit-events.contract.ts        # Credit profiles, approvals, holds/releases, Finance exposure, customer.* events
└── plan.md                                        # This implementation plan
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                  # Extend CustomerGroup, Customer, CustomerAddress, CustomerCreditProfile + add 13 models & enums
└── migrations/
    ├── 20261117100001_customers_schema_extension/ # Phase 0: Enums, ALTER existing tables, new tables, indexes, constraints, triggers
    ├── 20261117100002_customers_rls_and_storage/  # Phase 0: RLS policies on all customer tables + private customer-documents bucket
    └── 20261117100003_customers_rbac_settings_walkin/ # Phase 0: Module/screens/permissions/roles sync, customer_settings, CUS-WALKIN seed

src/
├── locales/
│   ├── en/customers.json                          # English customer management labels & messages
│   └── ar/customers.json                          # Arabic RTL customer management labels & messages
├── modules/
│   ├── customers/
│   │   ├── api/                                   # TanStack Start server functions & TanStack Query hooks
│   │   ├── components/                            # Atomic UI (ui/blocks/pages): List, Form (Individual/Business), Details, Timeline, Groups, Tags, Addresses, Contacts, Credit, Merge, ImportExport, Settings
│   │   ├── schemas/                               # Zod schemas synced with contracts & DB constraints
│   │   ├── services/
│   │   │   ├── customer-auth.service.ts           # Granular RBAC & override checks + maker-checker validation
│   │   │   ├── customer-audit.service.ts          # Immutable customer_audit_logs + security_audit_logs + EventOutbox emitter
│   │   │   ├── customer-settings.service.ts       # customer_settings read/update & validation
│   │   │   ├── customer-group.service.ts          # Groups CRUD, price list/credit defaults, group history, delete protection
│   │   │   ├── customer-tag.service.ts            # Tags CRUD & assignments
│   │   │   ├── customer-duplicate.service.ts      # Phone/email normalization, advisory locking, duplicate detection & override logging
│   │   │   ├── customer.service.ts                # Core Individual/Business CRUD, search, POS lightweight lookup, status, approval, Walk-in guard
│   │   │   ├── customer-address.service.ts        # Multi-address CRUD, geography hierarchy check, default billing/shipping enforcement
│   │   │   ├── customer-contact.service.ts        # Multi-contact CRUD & single primary active contact enforcement
│   │   │   ├── customer-credit.service.ts         # Credit profile management, approval queue, hold/release, delegated Finance exposure
│   │   │   ├── customer-notes-docs.service.ts     # Notes & private Supabase Storage signed document workflows
│   │   │   ├── customer-history.service.ts        # Cross-module timeline aggregator (POS, Sales, Invoices, Payments, Refunds, Deliveries, Promotions)
│   │   │   ├── customer-merge.service.ts          # Transactional non-cyclic customer merge + immutable merge history
│   │   │   ├── customer-import-export.service.ts  # Bulk CSV import with duplicate/validation rules & filtered export
│   │   │   └── customer-reports.service.ts        # Customer KPIs, group/status/credit/acquisition reports
│   │   ├── stores/                                # Zustand UI filter/wizard state
│   │   ├── types/                                 # Strict TypeScript DTOs
│   │   └── utils/                                 # Normalizers (phone/email) & CSV helpers
│   ├── sales/services/customer.service.ts         # Bridge/re-export to unified CustomerService for backward compatibility
│   ├── pos/                                       # Upgrade CustomerSelectorDrawer & POS validation to use lightweight customer lookup & credit/status rules
│   ├── pricing/                                   # Verify & integrate CustomerGroup default price list fallback
│   ├── promotions/                                # Verify CustomerGroup & CustomerTag eligibility evaluation
│   ├── sales-channels/                            # Use customer_external_references to prevent duplicate online customer creation
│   └── rbac/registry/                             # Update modules.registry.ts, screens.registry.ts, permissions.catalog.ts, default-roles.ts
├── routes/
│   ├── customers/                                 # List, Create, Details/Edit, Groups, Tags, Credit, Credit Approval, Merge, Import, Settings
│   └── api/customers/                             # REST API endpoints matching contracts/
├── components/layout/AppSidebar.tsx               # Add dynamic permission-gated Customer Management sidebar tree
└── test/                                          # Vitest suites: DB constraints, RBAC/RLS security, services, POS/Sales/Delivery integration, UI
```

**Structure Decision**: Follows the established full-stack TanStack Start + Prisma 7 + Supabase modular pattern used by `009-supplier-management`, `014-pos-management-module`, `016-sales-management`, and `017-refund-management`.

## Complexity Tracking

No unjustified architectural deviations. Preserving `BigInt` PKs and extending existing `customers`, `customer_groups`, `customer_addresses`, and `customer_credit_profiles` tables avoids destructive migrations across 15+ dependent foreign-key tables while delivering 100% of requested capabilities.
