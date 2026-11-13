# Implementation Plan: Sales Channels Management Module

**Branch**: `015-sales-channels-management` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from [spec.md](./spec.md) and Phase 1 System Analysis from [phase1-existing-system-analysis.md](./phase1-existing-system-analysis.md)

---

## Summary

Implement a centralized, production-ready **Sales Channels Management Module** functioning strictly as an **orchestration and configuration layer** inside the single-company Inventory & POS ERP system.

Rather than duplicating core ERP modules, this architecture cleanly bridges and reuses:
- **Organization & Stock Locations**: `Company`, `Branch`, `Warehouse` (`isCentral`), `WarehouseServiceBranch`, `Store`, `StoreWarehouse`.
- **Product Catalog & Pricing**: `Product`, `ProductVariant`, `ProductUnitConversion`, `ProductApprovalHistory`, `Currency`, `Tax`, `PriceList`, `PriceListAssignment` (`SALES_CHANNEL` rank `200`, extended cleanly under **Q1 Option A**).
- **Inventory & Reservations**: `InventoryItem`, `StockBalance`, `InventoryLedgerEntry`, `StockReservation`, `StoreAvailabilityService`, `StockReservationsService`, `StockPostingEngine` — always enforcing strict non-negative stock (`allow_negative_stock = FALSE`) and centralized `Available = On Hand - Reserved`.
- **Promotions, POS, Customers, Sales & Payments**: `Promotion*`, `Coupon*`, `PromotionChannel`, `Customer`, `CustomerGroup`, `Address`/`AddressType` (`customer_addresses` under **Q3 Option A**), `PosTerminal`, `PosPricingService`, `SalesOrder`, `SalesInvoice`, `SalesReturn`, `PaymentTransaction`, `RefundTransaction`, canonical `payment_methods` (**Q2 Option A**).
- **Governance, RLS & Async Eventing**: `Employee`, `Module`, `Screen`, `Permission`, `Role`, `EmployeeRoleAssignment`, `UserPermissionOverride`, `ApprovalPolicy`, `SecurityAuditLog`, `EventOutbox` (with Fleetbase/delivery readiness event hooks under **Q3 Option A**), and PostgreSQL RLS helpers (`current_company_id`, `has_branch_scope`, `has_warehouse_scope`, `has_permission`).

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js (ESM, `tsx` runtime)  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0, `vite` v6.2.0
- `react` v19.0.0, `tailwindcss` v4.0.9, `shadcn/ui` (Radix primitives), `lucide-react` v1.16.0, `react-icons`, `framer-motion` v12.4.7
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg`)
- `zod` v3.24.2, `react-hook-form` v7.54.2, `@hookform/resolvers` v3.10.0
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2
- `decimal.js` v10.6.0, `react-i18next` v17.1.9

**Storage**: Local Supabase PostgreSQL 15+ (`btree_gist` enabled) with Row-Level Security (RLS) + Prisma 7; `DECIMAL(18, 4)` for all monetary thresholds and inventory/allocation quantities; encrypted secret isolation table (`sales_channel_integration_secrets`) using built-in Node `crypto` AES-256-GCM (random 96-bit CSPRNG IV per write, 128-bit auth tag, fail-closed 256-bit `INTEGRATION_ENCRYPTION_KEY` + versioned `INTEGRATION_ENCRYPTION_KEY_V<n>` key rotation).  
**Testing**: Vitest v3.0.7 (unit, module integration, RBAC/ABAC/RLS isolation, concurrent last-unit reservation races, bulk publishing performance).  
**Target Platform**: Web (Admin ERP desktop/tablet responsive workspace via TanStack Start SSR + Vite + REST/Webhook HTTP endpoints).  
**Project Type**: Full-stack enterprise ERP web module embedded into the existing TanStack Start + Supabase/PostgreSQL application.  
**Framework & Infrastructure Alignment Note**: All routes, server functions, i18n, and eventing follow the verified repository stack (`TanStack Start + Vite + Prisma 7 + Supabase + EventOutbox + react-i18next` — no Next.js or Redis sidecars introduced).  
**Performance Goals**:
- Dashboard overview & comparative reports load $\le 2\text{s}$ (`SC-007`) via indexed aggregates without N+1 queries.
- Bulk product/variant listing publish for 500 items completes $\le 5\text{s}$ (`SC-004`).
- External order webhook ingestion deduplicates in $O(1)$ indexed lookup on `(sales_channel_id, entity_type, external_entity_id)` and locks `StockBalance` in deterministic order (`inventory_item_id ASC, warehouse_id ASC`).

**Constraints**:
- Single-company schema (`company_id` everywhere, zero `tenant_id`).
- Negative stock is ALWAYS unconditionally forbidden across all channels (`CHECK (allow_negative_stock = FALSE)` + service-level enforcement).
- Zero parallel Product Catalog, StockBalance, Pricing Engine, Promotions Engine, Customer Master, or Order Management system.
- Exact FK type fidelity across `BIGINT`, `SMALLINT`, `TEXT` (`stores`, `pos_terminals`), and `UUID` primary keys.

**Scale/Scope**: 17 new database tables (12 new PostgreSQL enums; including `sales_channel_approval_requests`, isolated secrets, sync logs, audit logs, `payment_methods`, `customer_addresses`) + 6 extended existing tables, 40 granular RBAC permissions mapped across 13 business roles, 12 UI screens (including 10-tab Channel Details view), complete REST/RPC + HMAC-authenticated webhook endpoints, and automated multi-layer test coverage.

---

## Constitution Check

*GATE: Evaluated pre-design and re-checked post-design.*

`.specify/memory/constitution.md` uses the default placeholder template; gates are evaluated against **User Global Rules v2.0** and **Repository Architecture Standards**:

| Principle / Rule | Compliance Verification | Status |
|---|---|---|
| **Package Manager (`pnpm`)** | All package scripts, Prisma CLI, TypeScript checks, and tests run via `pnpm`. | **PASS** |
| **Testing (`Vitest`)** | Automated unit, integration, security/RLS, concurrency, and performance suites under `src/test/sales-channels/`. | **PASS** |
| **UI (`shadcn/ui` + Tailwind 4 + Motion + Lucide)** | Reuses `src/components/ui/*`, Tailwind CSS 4, `framer-motion`, `lucide-react`, `react-icons`, Global Error Boundaries. | **PASS** |
| **State & Data (`Zustand` + TanStack Query/Table + RHF + Zod)** | Server state via TanStack Query + `createServerFn`; grids via TanStack Table; filters/wizard draft state in Zustand; Zod synchronized with DB constraints. | **PASS** |
| **Database (`Prisma 7` + Supabase RLS)** | Versioned SQL migrations + `prisma/schema.prisma`, DB table/column comments, PostgreSQL triggers, `btree_gist` exclusion constraints, and non-recursive RLS. | **PASS** |
| **Stack Reconciliation (`TanStack Start` vs `Next.js`)** | Preserves established TanStack Start (`@tanstack/react-start`), TanStack Router, and `react-i18next` (`en`/`ar`) architecture instead of introducing a conflicting Next.js app. | **PASS (Justified)** |
| **Domain Boundaries (Zero Duplication)** | Reuses `Product`/`ProductVariant`, `StockBalance`/`StockReservation`, `PriceList`/`PriceListAssignment`, `Promotion*`, `Customer`, `PosTerminal`, `SalesOrder`/`SalesInvoice`/`SalesReturn`, `PaymentTransaction`, `Address`, `EventOutbox`. | **PASS** |
| **Strict Security & Secrets Isolation** | Fail-closed server RBAC (`ACTIVE` employee, override precedence, branch/warehouse scope) + read-only `authenticated` RLS (`FOR SELECT` only; 0 write policies); AES-256-GCM integration secrets with `USING (FALSE)` client policy & key rotation; HMAC-SHA256 webhooks; dual-control `ApprovalPolicy`; trigger-immutable audit logs. | **PASS** |
| **Exact Decimal Math & Atomicity** | `Decimal.js` + `DECIMAL(18, 4)` + deterministic `SELECT ... FOR UPDATE` + idempotent webhook keys + post-commit non-PII `EventOutbox`. | **PASS** |

*Post-Design Re-Check*: `research.md`, `data-model.md`, `contracts/*.contract.ts`, and `quickstart.md` satisfy every Constitution Check and `checklists/security.md` gate cleanly with Q1, Q2, and Q3 resolved via Option A.

---

## Project Structure

### Documentation (this feature)

```text
specs/015-sales-channels-management/
├── spec.md                                     # Stakeholder business specification
├── phase1-existing-system-analysis.md          # Phase 1 read-only system audit & conflict analysis
├── plan.md                                     # This implementation plan
├── research.md                                 # Phase 0 decisions & Q1-Q3 resolutions
├── data-model.md                               # ERD, DDL schema, triggers, RLS & constraints
├── quickstart.md                               # Developer migration & verification walkthrough
├── contracts/
│   ├── sales-channels-core.contract.ts
│   ├── sales-channels-catalog-pricing.contract.ts
│   ├── sales-channels-fulfillment-inventory.contract.ts
│   └── sales-channels-integrations-orders.contract.ts
├── quickstart.md                               # Developer migration & verification walkthrough
├── tasks.md                                    # Phase-ordered implementation task breakdown
└── checklists/
    ├── requirements.md                         # Specification quality checklist
    └── security.md                             # Security, RBAC/RLS & secrets pre-implementation gate
```

### Source Code Architecture (repository root)

```text
prisma/
├── schema.prisma                               # 17 new models + 12 enums + FKs on PosTerminal/SalesOrder/SalesInvoice/SalesReturn/PaymentTransaction/PriceListAssignment
└── migrations/
    ├── 20261113200001_sales_channels_core_types_settings/migration.sql
    ├── 20261113200002_sales_channels_listings_fulfillment_inventory/migration.sql
    ├── 20261113200003_sales_channels_payments_integrations_cross_links/migration.sql
    └── 20261113200004_sales_channels_rls_comments_rbac_seed/migration.sql

src/
├── lib/
│   ├── events/domain-events.ts                 # Add sales_channel.* & non-PII shipment_ready event contracts
│   ├── i18n/locales/                           # Wire bilingual salesChannels.* bundles alongside src/locales/
│   └── security/integration-crypto.ts          # AES-256-GCM envelope, key rotation & log redaction helper
├── locales/
│   ├── en/sales-channels.json                  # English i18n keys for all 12 screens & errors
│   └── ar/sales-channels.json                  # Arabic i18n keys for RTL parity
├── modules/
│   ├── rbac/registry/
│   │   ├── permissions.catalog.ts              # Add all sales_channels.* permissions (no duplicates)
│   │   ├── screens.registry.ts                 # Register 12 Sales Channels screens & route guards
│   │   └── default-roles.ts                    # Add/update 13 business role templates cleanly
│   ├── pos/services/
│   │   ├── pos-pricing.service.ts              # Resolve canonical PosTerminal.salesChannelId
│   │   └── pos-terminal.service.ts             # Validate/attach PosTerminal.salesChannelId
│   ├── pricing/services/
│   │   └── price-list-assignment.service.ts    # Enforce default uniqueness & currency compatibility
│   ├── promotions/services/
│   │   └── condition-evaluator.service.ts      # Bridge channel types via promotion_channel_map
│   ├── sales/services/
│   │   ├── customer.service.ts                 # Support customer_addresses book cleanly
│   │   ├── sales-order.service.ts              # Enforce channel settings, channel FKs & outbox hook
│   │   └── sales-invoice.service.ts            # Retain canonical salesChannelId attribution
│   └── sales-channels/
│       ├── api/                                # TanStack createServerFn RPCs (auth + RBAC + scope)
│       │   ├── sales-channels-core.api.ts
│       │   ├── sales-channels-listings.api.ts
│       │   ├── sales-channels-pricing.api.ts
│       │   ├── sales-channels-fulfillment.api.ts
│       │   ├── sales-channels-inventory.api.ts
│       │   ├── sales-channels-payments.api.ts
│       │   ├── sales-channels-integrations.api.ts
│       │   └── sales-channels-reports.api.ts
│       ├── schemas/                            # Zod schemas synced 1:1 with contracts/
│       ├── services/
│       │   ├── sales-channel-auth.service.ts               # Fail-closed RBAC + override precedence + branch/warehouse scope + denial logs
│       │   ├── sales-channel-approval.service.ts           # Decoupled ApprovalPolicy + ApprovalAction + dual-control pending holds
│       │   ├── sales-channel.service.ts                    # Channel types, CRUD, activate/deactivate, delete protection
│       │   ├── sales-channel-settings.service.ts           # General settings & order rules validation
│       │   ├── sales-channel-listing.service.ts            # Single/variant publish, catalog approval check, bulk jobs
│       │   ├── sales-channel-pricing.service.ts            # Consolidated PriceListAssignment bridge + currency guard
│       │   ├── sales-channel-fulfillment.service.ts        # Branch/warehouse validation, priority & default routing
│       │   ├── sales-channel-inventory.service.ts          # SHARED/ALLOCATED/PRIORITY_BASED calculator + caps
│       │   ├── sales-channel-payment.service.ts            # Canonical payment_methods & channel tender checks
│       │   ├── sales-channel-integration.service.ts        # Credential vaulting, rotation, test, manual sync, log retries
│       │   ├── sales-channel-external-mapping.service.ts   # Product/variant/order mappings & queue resolution
│       │   ├── sales-channel-order-import.service.ts       # Idempotent order ingestion via SalesOrderService & StockReservations
│       │   ├── sales-channel-reports.service.ts            # Scoped KPIs, analytics & CSV/XLSX/PDF export formatters
│       │   └── sales-channel-audit.service.ts              # Redacted immutable audit writer + SecurityAuditLog bridge
│       ├── adapters/                           # Pluggable provider adapters (Webhook/Noon/Amazon/Shopify stubs)
│       ├── stores/                             # Zustand filter, wizard & bulk selection state
│       └── components/                         # Atomic UI/Blocks/Pages for 12 screens + 10 detail tabs
├── routes/
│   ├── api/sales-channels/                     # REST & external marketplace webhook handlers
│   │   ├── index.ts                            # GET / POST /api/sales-channels
│   │   ├── types.ts                            # GET / POST / PATCH /api/sales-channels/types
│   │   ├── approvals.ts                        # GET pending/history approval requests
│   │   ├── approvals/$approvalId/decide.ts     # POST dual-control approval decision
│   │   ├── reports.ts                          # GET /reports & CSV/XLSX/PDF exports
│   │   ├── audit-logs.ts                       # GET immutable sales_channel_audit_logs
│   │   ├── $channelId.ts                       # GET / PATCH / DELETE /api/sales-channels/:id
│   │   ├── $channelId/
│   │   │   ├── settings.ts                     # GET / PUT / PATCH general & order settings
│   │   │   ├── activate.ts                     # POST /api/sales-channels/:id/activate
│   │   │   ├── deactivate.ts                   # POST /api/sales-channels/:id/deactivate
│   │   │   ├── listings.ts                     # GET / POST listings
│   │   │   ├── listings/$listingId.ts          # PATCH listing
│   │   │   ├── listings/$listingId/publish.ts  # POST publish
│   │   │   ├── listings/$listingId/unpublish.ts
│   │   │   ├── listings/bulk-publish.ts
│   │   │   ├── price-lists.ts                  # GET / POST price lists
│   │   │   ├── price-lists/$assignmentId.ts    # PATCH price list assignment
│   │   │   ├── inventory-policy.ts             # GET / PATCH inventory policy
│   │   │   ├── inventory-availability.ts       # GET live sellable availability
│   │   │   ├── inventory-allocations.ts        # POST/GET soft allocations
│   │   │   ├── fulfillment-locations.ts        # GET / POST fulfillment locations
│   │   │   ├── fulfillment-locations/$locationId.ts
│   │   │   ├── payment-methods.ts              # GET / PUT channel payment methods
│   │   │   ├── integrations.ts                 # GET / POST integrations
│   │   │   ├── integrations/$integrationId.ts  # PATCH partial update / DELETE / secret clear
│   │   │   ├── integrations/$integrationId/test.ts
│   │   │   ├── integrations/$integrationId/sync.ts
│   │   │   ├── integrations/$integrationId/logs.ts
│   │   │   ├── external-mappings.ts            # GET / POST external PRODUCT/VARIANT/ORDER mappings
│   │   │   ├── orders.ts                       # GET orders summary / POST manual import retry
│   │   │   └── webhooks/orders.ts              # HMAC-SHA256 idempotent external order webhook ingress
│   └── sales-channels/                         # All 12 Frontend Screens (RBACRouteGuard protected)
│       ├── index.tsx                           # Screen 1 & 2: Dashboard + Channels List
│       ├── create.tsx                          # Screen 3: Create Sales Channel
│       ├── reports.tsx                         # Screen 11: Cross-Channel Reports & Profitability
│       ├── audit-logs.tsx                      # Screen 12: Cross-Channel Audit Logs
│       └── $channelId/
│           ├── edit.tsx                        # Screen 3: Edit Sales Channel
│           ├── index.tsx                       # Screen 4: Channel Details (10-tab workspace)
│           ├── listings.tsx                    # Screen 5: Product & Variant Listings + Bulk Ops
│           ├── pricing.tsx                     # Screen 6: Channel Price Lists Assignment
│           ├── inventory.tsx                   # Screen 7: Channel Inventory Policy & Allocations
│           ├── fulfillment.tsx                 # Screen 8: Branch & Warehouse Fulfillment Config
│           ├── payments.tsx                    # Screen 9: Channel Payment Methods
│           └── integrations.tsx                # Screen 10: Marketplace Integrations, Mappings & Logs
└── test/sales-channels/                        # Comprehensive Vitest suites (Unit/Integration/Security/Concurrency/Perf)
```

---

## RBAC Permission Catalog, Role Matrix & Security Architecture

### 1. Canonical Permission Catalog (40 Keys, `moduleKey = 'sales_channels'`)
All **40 canonical keys** match [spec.md](./spec.md) (`FR-033`) 1:1 and register inside `src/modules/rbac/registry/permissions.catalog.ts` with `moduleKey: 'sales_channels'` and normalized `{ resource, action }` attributes matching existing Feature 013/014 multi-segment catalog conventions (`pos.admin.dashboard.view` $\to$ `resource: 'admin_dashboard', action: 'view'`):

- **General (6)**: `sales_channels.view` (`channel.view`), `sales_channels.create` (`channel.create`), `sales_channels.update` (`channel.update`), `sales_channels.activate` (`channel.activate`), `sales_channels.deactivate` (`channel.deactivate`), `sales_channels.delete` (`channel.delete`)
- **Settings & Channel Types (3)**: `sales_channels.settings.view` (`settings.view`), `sales_channels.settings.create` (`settings.create`), `sales_channels.settings.update` (`settings.update`)
- **Listings (6)**: `sales_channels.listings.view` (`listings.view`), `sales_channels.listings.create` (`listings.create`), `sales_channels.listings.update` (`listings.update`), `sales_channels.listings.publish` (`listings.publish`), `sales_channels.listings.unpublish` (`listings.unpublish`), `sales_channels.listings.bulk_publish` (`listings.bulk_publish`)
- **Pricing (4)**: `sales_channels.pricing.view` (`pricing.view`), `sales_channels.pricing.manage` (`pricing.manage`), `sales_channels.pricing.assign` (`pricing.assign`), `sales_channels.pricing.remove` (`pricing.remove`)
- **Inventory (4)**: `sales_channels.inventory.view` (`inventory.view`), `sales_channels.inventory.manage` (`inventory.manage`), `sales_channels.inventory.allocations.view` (`inventory_allocations.view`), `sales_channels.inventory.allocations.manage` (`inventory_allocations.manage`)
- **Fulfillment (3)**: `sales_channels.fulfillment.view` (`fulfillment.view`), `sales_channels.fulfillment.manage` (`fulfillment.manage`), `sales_channels.fulfillment.assign_warehouse` (`fulfillment.assign_warehouse`)
- **Payments (2)**: `sales_channels.payments.view` (`payments.view`), `sales_channels.payments.manage` (`payments.manage`)
- **Integrations & Order Import (9)**: `sales_channels.integrations.view` (`integrations.view`), `sales_channels.integrations.create` (`integrations.create`), `sales_channels.integrations.update` (`integrations.update`), `sales_channels.integrations.delete` (`integrations.delete`), `sales_channels.integrations.test` (`integrations.test`), `sales_channels.integrations.sync` (`integrations.sync`), `sales_channels.integrations.logs.view` (`integrations_logs.view`), `sales_channels.orders.view` (`orders.view`), `sales_channels.orders.import` (`orders.import`)
- **Reports & Audit (3)**: `sales_channels.reports.view` (`reports.view`), `sales_channels.reports.export` (`reports.export`), `sales_channels.audit_logs.view` (`audit_logs.view`)

### 2. Endpoint, Lookup, Approval & UI Screen Permission Matrix

| Surface / Route / RPC | Action / Operation | Required Permission(s) & Scope Check |
|---|---|---|
| `GET /api/sales-channels`, Screen 1/2/4 | List channels, view overview KPIs & channel details | `sales_channels.view` (plus `sales_channels.reports.view` for dashboard KPI charts) |
| `POST /api/sales-channels`, Screen 3 | Create channel | `sales_channels.create` |
| `PATCH /api/sales-channels/:id`, Screen 3 | Update channel identity/currency | `sales_channels.update` |
| `POST /api/sales-channels/:id/activate` | Activate channel (or enqueue approval request) | `sales_channels.activate` + `ApprovalPolicy('SALES_CHANNEL_ACTIVATE')` check |
| `POST /api/sales-channels/:id/deactivate` | Deactivate/Suspend channel (or enqueue approval request) | `sales_channels.deactivate` + `ApprovalPolicy('SALES_CHANNEL_SUSPEND')` check |
| `DELETE /api/sales-channels/:id` | Delete unused draft channel | `sales_channels.delete` + zero historical transactions check |
| `GET /api/sales-channels/types` | List channel types (`sales_channel_types`) | `sales_channels.view` OR `sales_channels.settings.view` |
| `POST / PATCH /api/sales-channels/types` | Create/update custom channel types (`is_system = FALSE`) | `sales_channels.settings.update` |
| `GET / POST / PATCH .../settings` | View/create/update general & order settings | `sales_channels.settings.view`, `sales_channels.settings.create`, `sales_channels.settings.update` |
| `GET .../listings`, Screen 5 & picker lookup | List channel listings + scoped active product picker | `sales_channels.listings.view` (full catalog detail navigation checks `products.product.view`; picker projects `id, sku, name, status` for active products only) |
| `POST / PATCH /publish /unpublish .../listings` | Manage & publish individual listings | `sales_channels.listings.create`, `.update`, `.publish`, `.unpublish` |
| `POST .../listings/bulk-publish` | Bulk publish up to 500 items (or approval hold) | `sales_channels.listings.bulk_publish` + `ApprovalPolicy('SALES_CHANNEL_BULK_PUBLISH')` check |
| `GET .../price-lists`, Screen 6 & picker | View assigned & compatible company price lists | `sales_channels.pricing.view` (deep price-list detail honors `products.price_list.view` / `products.price_list.assignment.view`) |
| `POST / PATCH / DELETE .../price-lists` | Assign/manage/remove channel price lists | `sales_channels.pricing.assign`, `sales_channels.pricing.manage`, `sales_channels.pricing.remove` |
| `GET / PATCH .../inventory-policy`, `GET availability`, Screen 7 | View/update inventory policy & sellable preview | `sales_channels.inventory.view`, `sales_channels.inventory.manage` |
| `GET / POST / PATCH .../inventory-allocations` | View/upsert warehouse allocations (approval hold on override) | `sales_channels.inventory.allocations.view`, `.manage` + `has_warehouse_scope` + `ApprovalPolicy('SALES_CHANNEL_ALLOCATION_OVERRIDE')` |
| `GET .../fulfillment-locations`, Screen 8 & picker | View locations & authorized branches/warehouses picker | `sales_channels.fulfillment.view` + `has_branch_scope` + `has_warehouse_scope` (also honors `organization.branch.view` / `warehouses.warehouse.view`) |
| `POST / PATCH .../fulfillment-locations` | Assign warehouse / update default & priority | `sales_channels.fulfillment.assign_warehouse`, `sales_channels.fulfillment.manage` + central/service-branch guard |
| `GET / PUT .../payment-methods`, Screen 9 | View canonical `payment_methods` & manage channel tenders | `sales_channels.payments.view`, `sales_channels.payments.manage` (`payment_methods` master metadata requires `sales_channels.settings.update`) |
| `GET/POST/PATCH/DELETE/test/sync .../integrations`, `logs`, Screen 10 | Integration vault, connectivity test, sync, error log retry, external mappings | `sales_channels.integrations.view`, `.create`, `.update`, `.delete`, `.test`, `.sync`, `.logs.view` (`retry` / mapping order link requires `sales_channels.orders.import`) |
| `GET /api/sales-channels/:id/orders` / retry import | View channel order summary & manual import queue | `sales_channels.orders.view` (+ `sales.order.view` for full invoice/order drilldown), `sales_channels.orders.import` |
| `POST /api/sales-channels/:id/webhooks/orders` | External marketplace order ingress webhook | HMAC-SHA256 `X-Webhook-Signature` + `X-Webhook-Timestamp` replay check + `ACTIVE` channel + `CONNECTED` integration (zero cookie/session) |
| `GET /api/sales-channels/approvals`, `POST .../decide` | View pending approvals / approve or reject dual-control request | Queue view: `sales_channels.view` (own requests or policy approver); Decide: active `ApprovalPolicy.requiredPermissionKey` + SoD (`requester !== approver`) |
| `GET /api/sales-channels/reports`, Screen 11 | Cross-channel analytics & profitability exports | `sales_channels.reports.view`, exports CSV/XLSX/PDF require `sales_channels.reports.export` (all metrics filtered by user's active branch/warehouse scopes!) |
| `GET /api/sales-channels/audit-logs`, Screen 12 | Immutable channel audit explorer | `sales_channels.audit_logs.view` (scoped by non-null `branch_id`/`warehouse_id` where applicable) |

### 3. Fail-Closed RBAC, Override Precedence & Denial Logging
`SalesChannelAuthService` executes the mandatory evaluation pipeline before any service mutation or sensitive read:
1. **Active Employee Gate**: Loads `Employee` for `(authUserId, companyId)`; denies fail-closed if missing, cross-company, or `Employee.status !== 'ACTIVE'`.
2. **Active Role Assignment & Temporal Gate**: Considers only `EmployeeRoleAssignment` rows where `isActive = TRUE` and `validFrom <= NOW() <= validTo` (`validTo IS NULL` allowed).
3. **Scope Gate (`COMPANY` / `BRANCH` / `WAREHOUSE`)**: Company-wide (`COMPANY`) covers all company branches/warehouses; `BRANCH` scope restricts to `AssignmentScope.branchId`; `WAREHOUSE` scope restricts to `AssignmentScope.warehouseId`. Actors lacking assignment to the target branch/warehouse (or holding zero scopes on a branch/warehouse operation) are denied fail-closed. Assigning a central shared warehouse (`Warehouse.isCentral = TRUE`) requires either `COMPANY` scope or explicit `WAREHOUSE` scope covering that warehouse.
4. **Override Precedence**: Evaluates active `UserPermissionOverride` rows (`status = 'ACTIVE'`, `effectiveFrom <= NOW() <= effectiveTo`) matching overlapping `COMPANY` / `BRANCH` / `WAREHOUSE` scope. Explicit **`DENY` overrides ALWAYS supersede granted role permissions and `GRANT` overrides** (aligned across PostgreSQL `has_permission()` and `SalesChannelAuthService`, reserving `super_admin` immunity strictly for active company-owner `super_admin` break-glass administration).
5. **Dual Denial Audit Logging**: Every authorization denial (missing permission, explicit `DENY` override, inactive employee, expired assignment, scope violation, SoD violation, or webhook auth failure) writes atomically via `logSecurityEvent(...)` into `SecurityAuditLog` (`targetEntityType: 'DOCUMENT' | 'AUTH'`, `eventType: 'RBAC_DENIED' | 'SOD_VIOLATION' | 'WEBHOOK_AUTH_FAILED'`) AND appends a redacted entry to `sales_channel_audit_logs` (`action: 'AUTHORIZATION_DENIED'`, logging actor, target entity, permission key, scope, zero credentials).

### 4. Business Role Templates Mapping (All 13 Roles)
Reuses 7 existing role keys in `src/modules/rbac/registry/default-roles.ts` (`super_admin`, `sales_manager`, `branch_manager`, `inventory_manager`, `pos_supervisor`, `cashier`, `auditor`) and registers 6 new channel role templates (`company_admin`, `channel_manager`, `product_manager`, `pricing_manager`, `warehouse_manager`, `integration_manager`) dynamically in `roles` + `role_permissions`:

| Role Key | Scope / Role Summary | Granted Channel Permission Scope & Explicit Zero-Access Boundaries |
|---|---|---|
| `super_admin` | Platform / Company owner break-glass | All 40 `sales_channels.*` permissions (excluding direct plaintext read of secrets, which never leaves server). |
| `company_admin` *(new)* | Company ERP Administrator | All 40 `sales_channels.*` permissions across `COMPANY` scope. |
| `channel_manager` *(new)* | Head of Omnichannel Operations | All operational/commercial channel permissions (`view`, `create`, `update`, `activate`, `deactivate`, `settings.*`, `listings.*`, `pricing.*`, `inventory.*`, `fulfillment.*`, `payments.*`, `integrations.view`/`.test`/`.sync`/`.logs.view`, `orders.*`, `reports.*`, `audit_logs.view`); cannot hard-delete active integrations/keys reserved to `company_admin`/`integration_manager`. |
| `product_manager` *(new)* | Merchandising & Catalog Manager | `sales_channels.view`, `sales_channels.listings.*` (`view`, `create`, `update`, `publish`, `unpublish`, `bulk_publish`). **Zero access** to inventory allocations, pricing management, fulfillment wiring, integration credentials, or payment methods. |
| `pricing_manager` *(new)* | Commercial Pricing Lead | `sales_channels.view`, `sales_channels.pricing.*`, `sales_channels.reports.view`. **Zero access** to listings publish, inventory allocations, fulfillment, or integration credentials. |
| `warehouse_manager` *(new)* | Scoped Fulfillment Lead | `sales_channels.view`, `sales_channels.fulfillment.*`, `sales_channels.inventory.view`, `sales_channels.inventory.allocations.*`, `sales_channels.orders.view`, `sales_channels.reports.view` strictly bounded to assigned `BRANCH`/`WAREHOUSE` scope. **Zero access** to pricing, integration secrets, or channel deletion. |
| `integration_manager` *(new)* | Marketplace Integrations Engineer | `sales_channels.view`, `sales_channels.integrations.*`, `sales_channels.orders.*`, `sales_channels.listings.view`, `sales_channels.audit_logs.view`. **Zero access** to pricing mutations, inventory allocation edits, or payment tender changes. |
| `sales_manager` *(existing)* | Commercial Sales Lead | `sales_channels.view`, `sales_channels.settings.view`, `sales_channels.listings.*` (view/publish), `sales_channels.pricing.view`, `sales_channels.orders.*`, `sales_channels.reports.*`. **Zero access** to integration secrets or inventory allocations. |
| `branch_manager` *(existing)* | Branch-Scoped Operations Manager | `sales_channels.view`, `sales_channels.fulfillment.view`/`.assign_warehouse`, `sales_channels.inventory.view`, `sales_channels.inventory.allocations.view`, `sales_channels.orders.view`, `sales_channels.reports.view` scoped strictly to assigned `BRANCH` (`has_branch_scope`). **Zero access** to company settings, pricing defaults, or marketplace credentials. |
| `inventory_manager` *(existing)* | Scoped Stock Control Lead | `sales_channels.view`, `sales_channels.inventory.*` (scoped to assigned warehouses), `sales_channels.fulfillment.view`. **Zero access** to integration secrets, pricing, or payments. |
| `pos_supervisor` *(existing)* | POS Terminal Supervisor | Read-only `sales_channels.view` and `sales_channels.orders.view` for assigned POS terminals/branches. **Zero admin/mutation access** to channel settings, pricing, listings, allocations, or integrations. |
| `cashier` *(existing)* | Frontline POS Operator | **Explicit ZERO channel permissions (0 of 40)**. All admin routes, settings tabs, reports, audit logs, and APIs return `403`. |
| `auditor` *(existing)* | Compliance & Audit Observer | Strictly read-only `sales_channels.view`, `sales_channels.settings.view`, `sales_channels.reports.view`, `sales_channels.audit_logs.view`, `sales_channels.integrations.logs.view`. **Zero mutation, zero export, and zero credential access**. |

### 5. Security Architecture: RLS, Crypto Vault, Webhooks & Dual-Control Approvals
- **RLS Read-Only Client Write Posture (`CHK008`–`CHK010`)**: Matching Feature 014 (`pos`), `authenticated` and `anon` roles receive **zero `INSERT / UPDATE / DELETE` policies** on all 17 tables; writes occur exclusively in server APIs via `service_role`/Prisma after `SalesChannelAuthService`. Multi-warehouse reports and exports (`FR-036`) apply `has_branch_scope` / `has_warehouse_scope` directly to order-line and fulfillment aggregates so scoped users never see metrics from unauthorized warehouses.
- **Crypto Vault, Key Rotation & Redaction (`CHK014`–`CHK019`)**: Node `crypto` AES-256-GCM uses unique random 12-byte CSPRNG IVs and 16-byte AEAD tags under 32-byte `INTEGRATION_ENCRYPTION_KEY` (validated fail-closed at startup). Supports `INTEGRATION_ENCRYPTION_KEY_V<n>` versioned decryption fallback and re-encryption rotation (`rotateIntegrationSecrets`), preserves omitted credential fields during partial `UpsertIntegrationContractSchema` updates (clearing only fields listed in `clearCredentialFields`), computes `keyHint` strictly as `'••••' + last 4` for strings $\ge 8$ chars (`null` otherwise — zero prefix or length leakage), and runs recursive `redactSensitiveFields` across `sales_channel_audit_logs`, `sales_channel_integration_logs`, HTTP errors, and `EventOutbox`.
- **Webhook Security & Bounds (`CHK020`–`CHK023`)**: Inbound `/api/sales-channels/:id/webhooks/orders` requires valid `X-Webhook-Signature` (HMAC-SHA256 over raw body vs decrypted `webhookSecret` using `crypto.timingSafeEqual`) + `X-Webhook-Timestamp` within $\pm 300\text{s}$ before parsing payload; verifies channel `ACTIVE` and integration `CONNECTED`; enforces `1 MB` max body size (`413`), max `500` lines, and per-channel rate limiting (`429`); wraps order + reservation creation inside an atomic transaction (`0` partial rows on failure); returns sanitized generic errors without internal schema/stock details.
- **Decoupled `ApprovalPolicy` Dual-Control (`CHK024`–`CHK025`)**: `ACTIVATE_CHANNEL`, `SUSPEND_CHANNEL`, `BULK_PUBLISH_LISTINGS`, and `ALLOCATION_OVERRIDE` check active `ApprovalPolicy` rows matching company scope; when active, operations persist into `sales_channel_approval_requests` (`PENDING`) without modifying live state until an independent approver (`requestedByEmployeeId !== approverEmployeeId`, `allowSelfApproval = FALSE`, holding policy `requiredPermissionKey`) approves and logs `ApprovalAction`.

### 6. 12 Required UI Screens
Every screen maps to `screens.registry.ts`, enforces `RBACRouteGuard` + `PermissionGate`, implements loading/empty/error/permission-denied states, and uses atomic components (`ui/blocks/pages`) + bilingual `en`/`ar` translations:
1. Sales Channels Dashboard (`/sales-channels` overview header + KPI cards & revenue/sync charts)
2. Sales Channels List (`/sales-channels` filterable paginated TanStack Table + status transitions)
3. Create / Edit Channel (`/sales-channels/create`, `/sales-channels/$channelId/edit`)
4. Channel Details (`/sales-channels/$channelId` — 10-tab hub: Overview, General Settings, Products, Pricing, Inventory, Fulfillment, Payments, Integrations, Orders, Audit Logs)
5. Product Listings (`/sales-channels/$channelId/listings` — category/brand filters, variant drawer, bulk publish/unpublish, external SKU edit)
6. Channel Pricing (`/sales-channels/$channelId/pricing` — Price List priority, default guard, effective window, currency check)
7. Channel Inventory (`/sales-channels/$channelId/inventory` — `SHARED`/`ALLOCATED`/`PRIORITY_BASED`, safety/buffer, optional allocation caps, live `On Hand`/`Reserved`/`Sellable`)
8. Fulfillment Configuration (`/sales-channels/$channelId/fulfillment` — Branch/Warehouse eligibility checks, priority, default warehouse)
9. Payment Methods (`/sales-channels/$channelId/payments` — Toggle active tender methods & priority order)
10. Integrations Management (`/sales-channels/$channelId/integrations` — Masked secrets form, connection test, manual sync, error logs, retry button, mapping exception queue)
11. Channel Reports (`/sales-channels/reports` — Channel sales, AOV, return rates, product performance, profitability/fees, CSV/Excel/PDF exports)
12. Audit Logs (`/sales-channels/audit-logs` — Immutable actor/entity/diff/scope explorer)

---

## Phased Implementation Roadmap (Phases 2–6)

1. **Phase 2: Database Design & Migrations**
   - Update `prisma/schema.prisma` (17 new models, 12 new enums, 6 extended existing tables), author migrations `20261113200001`–`20261113200004` (core/types/settings, listings/fulfillment/inventory, payments/integrations/approval requests/cross-table FKs + `PriceListAssignment` dual-column backfill, read-only `authenticated` RLS policies + audit immutability trigger + DB comments + RBAC seeding), run `pnpm prisma migrate deploy && pnpm prisma generate`.
2. **Phase 3: Backend Services, Validation & APIs**
   - Build `sales-channels` schemas, `integration-crypto.ts` (AES-256-GCM + rotation + redaction), all 14 modular domain services (including `SalesChannelAuthService` and `SalesChannelApprovalService`), `createServerFn` RPCs, and REST/webhook routes under `src/routes/api/sales-channels/` with fail-closed RBAC, branch/warehouse scope, HMAC-SHA256 webhook auth, transactions, and redacted immutable `sales_channel_audit_logs`.
3. **Phase 4: Frontend UI & Navigation**
   - Register sidebar/navigation + 12 screens (`en`/`ar` i18n, Zod + `react-hook-form`, TanStack Query/Table, Zustand, shadcn/ui + Tailwind 4, Framer Motion, Global Error Boundary) plus pending-approval drawer/actions on sensitive controls.
4. **Phase 5: Cross-Module Integrations & Sync**
   - Wire `PosPricingService` (eliminating hardcoded `'POS'` lookup) + `PosTerminal`, `PriceListAssignmentService`, `ConditionEvaluatorService` (Promotions), `SalesOrderService` (`allow_backorders`, min/max total, guest/customer rules, reservation policy + expiry, non-PII `shipment_trigger_stage` outbox emit), `SalesInvoiceService`, `CustomerService` (`customer_addresses`), and external webhook HMAC/replay/idempotency/retry handlers.
5. **Phase 6: Automated Verification & Documentation**
   - Execute full Vitest suites (`unit`, `integration`, `security/RLS`, `concurrency` zero negative stock & idempotent webhook replays, `performance` bulk 500+ listings & availability) plus regression across POS/Pricing/Promotions/Sales, and sync module documentation.

---

## Complexity Tracking

| Design Choice / Reconciliation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Consolidate onto `price_list_assignments` (**Q1 Option A**) | Pricing engine (`012`) already queries `PriceListAssignment` at rank `200` (`SALES_CHANNEL`). | Creating a second independent `sales_channel_price_lists` table risks sync drift between channel admin and checkout resolution. |
| Seeded `payment_methods` catalog (**Q2 Option A**) | Satisfies `sales_channel_payment_methods.payment_method_id` FK cleanly without modifying `PaymentTransaction` enum storage. | Keeping raw enums alone blocks channel tender labels, online gateway flags, and extensible tender attributes. |
| `customer_addresses` + `EventOutbox` hooks (**Q3 Option A**) | Reuses existing `addresses` table for omnichannel shipping without premature Fleetbase/Delivery module duplication. | Deferring completely leaves B2B/E-Commerce/Marketplace orders unable to capture customer shipping addresses. |
| Split `sales_channel_integrations` & `sales_channel_integration_secrets` | Enforces Supabase RLS `USING (FALSE)` on encrypted credentials at rest without blocking UI reads of provider/sync status. | Storing encrypted secrets on the same config row risks accidental API serialization or client RLS projection exposure. |
