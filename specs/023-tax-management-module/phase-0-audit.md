# Phase 0 — Mandatory Existing Architecture Audit & Impact Report

**Feature**: `023-tax-management-module` — Centralized Tax Management Module – Inventory & POS  
**Audit Date**: 2026-12-07  
**Mode**: Read-Only Codebase, Schema, Migration, RBAC/RLS, Services & UI Audit (zero schema, migration, or application code changes performed)

---

## 1. Existing Project Architecture

### 1.1 Verified Technology Stack
- **Package Manager**: `pnpm@10.26.1` (`package.json`)
- **Framework & Routing**: TanStack Start (`@tanstack/react-start@^1.112.0`), TanStack Router (`^1.112.0`), React `^19.0.0`, Vite `^6.2.0`, TypeScript `^5.7.3`
- **Database & ORM**: Prisma 7 (`prisma@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.13.3`) on PostgreSQL / Supabase Local (`prisma/schema.prisma`, `src/lib/db/prisma.ts`)
- **Auth & RLS**: `@supabase/supabase-js@^2.49.1`, `@supabase/ssr@^0.5.2` with PostgreSQL Row-Level Security (`public.current_company_id()`, `public.current_employee_id()`, `public.has_permission()`, `public.has_branch_scope()`, `public.has_warehouse_scope()`)
- **State, Queries, Forms, Validation, Math**: `@tanstack/react-query@^5.66.9`, `zustand@^5.0.3`, `react-hook-form@^7.54.2`, `zod@^3.24.2`, `decimal.js@^10.6.0` (`src/lib/math/decimal.ts`), `framer-motion@^12.4.7`, `i18next@^26.5.12` (EN + AR)
- **UI**: shadcn/ui (Radix UI + Tailwind CSS `^4.0.9`), `lucide-react`, `@tanstack/react-table@^8.21.2`
- **Testing**: `vitest@^3.0.7` (`src/test/`, `src/tests/`)

### 1.2 Backend Entry & Module Boundaries
- **Server Entry Patterns**:
  - TanStack Start Server Functions (`createServerFn`) in `src/modules/<domain>/api/*.ts` (e.g., `src/modules/finance/api/tax.server.ts`, `src/modules/pricing/api/`, `src/modules/sales/api/`).
  - HTTP REST API routes (`createFileRoute('/api/...')`) in `src/routes/api/` (used by `pos`, `promotions`, `coupons`, `sales-channels`, `customers`, etc.).
- **Domain Modules (`src/modules/`)**:
  - `finance` (`TaxService` in `src/modules/finance/services/tax.service.ts`, `CurrencyService`)
  - `products` (`TaxStorageService` in `src/modules/products/services/tax-storage.service.ts`)
  - `pricing` (47+ files: `PricingResolutionService`, `PricingSettingsService`, `CustomerPricingRule`, `MinimumSellingPrice`, `PriceOverridePolicy`, `PriceChangeAuditLog`)
  - `promotions` (`PromotionCalculationService`, `DiscountAllocationService`, `PromotionReturnEvaluatorService`)
  - `sales` (`SalesOrderService`, `SalesInvoiceService`, `SalesRepricingService`, `SalesCreditService`, `SalesReturn`, `src/modules/sales/utils/sales-math.ts`)
  - `pos` (`PosCheckoutService`, `PosSalesService`, `PosPricingService`, `PosAuthorizationService`, `PosApprovalService`, `PosSetting`)
  - `refunds` (`RefundCalculationService`, `RefundRequest`, `RefundItem`)
  - `customers`, `sales-channels`, `rbac`, `events` (`EventOutbox`), `transactions` (`currency-math.ts`, `transactionPostingEngine`), `documents`.

---

## 2. Existing Database Schemas, Tax Tables & Migrations

### 2.1 Existing Foundation Tax Tables (`20261101000000_foundation_phases_a_to_e`)
From `prisma/schema.prisma` (lines 793–869) and `prisma/migrations/20261101000000_foundation_phases_a_to_e/migration.sql` (lines 435–505):

| Table | Prisma Model | PK Type | Existing Columns & Constraints | Critical Gaps vs Requirements |
|---|---|---|---|---|
| `tax_types` | `TaxType` | `SmallInt` | `code` (unique), `name`, `description`, `is_active` | Global lookup; lacks `CALCULATION_METHOD` (percentage vs fixed) if needed at type level, or needs tax-level method |
| `tax_categories` | `TaxCategory` | `SmallInt` | `code` (unique), `name`, `description`, `is_active` | Global lookup; reusable as-is |
| `tax_jurisdictions` | `TaxJurisdiction` | `BigInt` | `country_id`, `code`, `name`, `is_active`, `uq_tax_jurisdictions_country_code` | Global country-scoped lookup; reusable |
| `taxes` | `Tax` | `BigInt` | `jurisdiction_id`, `tax_type_id`, `tax_category_id`, `code`, `name`, `is_compound`, `is_active`, `created_at`, `updated_at`, `uq_taxes_jurisdiction_code` | **No `company_id`** (not tenant-isolated), **no RLS**, no `calculation_method` (`PERCENTAGE` / `FIXED`), no `calculation_sequence` / `priority`, no `description`, no `created_by`/`updated_by`, no `deleted_at`; `jurisdiction_id` is `NOT NULL` |
| `tax_rates` | `TaxRate` | `BigInt` | `tax_id`, `rate NUMERIC(9,6)`, `effective_from DATE`, `effective_to DATE?`, `chk_tax_rates_percentage` (`0..100`), `chk_tax_rates_dates` (`effective_to IS NULL OR effective_to > effective_from`), GiST exclusion `uq_tax_rate_period_exclude` (`daterange(effective_from, effective_to, '[)') WITH &&`) | **No `company_id`**, **no RLS**, **cannot store fixed-amount rates** (> 100 or fixed currency amount), no `rate_type`/`fixed_amount`/`currency_id`, no `is_active` / `notes` / `created_by` |

### 2.2 Missing Tax Entities (Not Present Anywhere in `prisma/schema.prisma`)
None of the following logical entities exist yet:
- `tax_groups`
- `tax_group_items`
- `tax_settings` (company-level tax configuration)
- `tax_rules`
- `tax_exemptions`
- `product_taxes` (multi-tax / tax-group assignment at product level)
- `variant_taxes` (explicit variant-level tax assignment)
- `transaction_line_taxes` (immutable per-tax snapshot table for Sales Order Lines, Sales Invoice Lines, and Refund/Return reversals)
- `tax_audit_logs` (immutable append-only audit trail for tax configuration, assignments, rules, exemptions, and overrides)

### 2.3 Existing Migrations & Seeds
- Migrations reside in `prisma/migrations/<timestamp>_<name>/migration.sql` (latest: `20261202110001_promotions_approval_bypass_sod`).
- Seeds reside in `prisma/seeds/*.ts` (`refund-management.seed.ts`, `sales-management.seed.ts`, `sales-pricing-channels.seed.ts`, `seed-pricing.ts`, `transfer-settings.seed.ts`), and RBAC seeds are also deployed as idempotent SQL migrations (e.g., `20261202000003_sales_pricing_channels_rbac_seed/migration.sql`).

---

## 3. Product, Variant, Price List, Customer & Sales Channel Inspection

### 3.1 Products & Product Variants (`prisma/schema.prisma` lines 1673–1825)
- `products` (`BigInt` PK, `company_id BigInt`): has single nullable `default_tax_id BigInt?` with `onDelete: SetNull`.
- `product_variants` (`BigInt` PK, `company_id BigInt`, `product_id BigInt`): has single nullable `tax_id BigInt?` with `onDelete: SetNull`.
- **Critical Gaps**:
  1. Neither `products` nor `product_variants` supports multiple taxes or tax groups.
  2. `product_variants` has **no `tax_assignment_mode` (`inherit` | `override`)**. Today, `tax_id = NULL` is interpreted by `TaxStorageService.resolveEffectiveTax` as "inherit from product" — making an explicit zero-tax variant override impossible.
  3. `onDelete: SetNull` on `products.default_tax_id` and `product_variants.tax_id` does not protect taxes referenced by historical transactions from deletion/mutation.
  4. `src/modules/products/services/tax-storage.service.ts` (`TaxStorageService.resolveEffectiveTax`) only fetches 1 tax, uses `new Date()` instead of transaction date, omits `effectiveTo` filtering (`OR: [{ effectiveTo: null }, { effectiveTo: { gte/gt: docDate } }]`), and ignores `tax.isActive`.

### 3.2 Price Lists & Pricing Logic
- `price_list_versions` (`prisma/schema.prisma` line 5153) already has `tax_inclusive Boolean @default(false)`.
- `src/modules/pricing/services/pricing-resolution.service.ts` (`PricingResolutionService`) resolves unit prices, quantity tiers, customer-specific pricing (`CustomerPricingRule`), override policies (`PriceOverridePolicy`), and minimum selling prices (`MinimumSellingPrice`), and returns `taxInclusive` on the resolution DTO — **but does not invoke any tax resolution or tax calculation service**.
- `CustomerPricingRule`, `MinimumSellingPrice`, and `PricingSetting` (Feature 022) exist in `prisma/schema.prisma` and can supply net/gross pricing inputs cleanly to the Tax Calculation Engine.

### 3.3 Customers & Customer Groups (`prisma/schema.prisma` lines 3883–3960)
- `customer_groups` (`BigInt` PK): `company_id`, `code`, `name`, `discount_percent`, `priority`, `is_active`.
- `customers` (`BigInt` PK): `company_id`, `customer_group_id`, `customer_type`, `tax_id VARCHAR(50)` (customer tax registration/VAT number, **not** an exemption), `is_walkin`, `status`.
- Neither `customers` nor `customer_groups` has exemption certificate records, exemption validity dates, or approval state.

### 3.4 Sales Channels (`prisma/schema.prisma` line 6656)
- `sales_channels` (`UUID` PK) and `sales_channel_types` (`UUID` PK) have company-scoped settings, fulfillment locations, channel resolution (`SalesChannelResolutionService`), and execution guards (`SalesChannelExecutionService`).
- Tax Rules and Tax Reports can reference `sales_channel_id UUID` directly with company validation.

---

## 4. POS, Sales Orders, Invoices & Refunds Inspection

### 4.1 POS Cart & Checkout (`src/modules/pos/services/pos-sales.service.ts`)
- **Catalog / Scan (`lines 3573, 3652, 3684, 3760, 3773`)**: Reads `matchedCtx.version.taxInclusive` from `PriceListVersion` and returns `taxInclusive` / `activePriceListTaxInclusive` in catalog responses.
- **Checkout (`lines 1326–1339`)**:
  - Uses `calculateTransactionLine(...)` from `src/modules/transactions/utils/currency-math.ts`.
  - **Critical Security & Accuracy Gap**: Accepts client-submitted `itemInput.taxRatePercent` and `itemInput.taxAmount` directly (`const hasTaxRate = toDecimal(itemInput.taxRatePercent ?? '0').gt(0)`), does **not** resolve product/variant taxes or tax rules/exemptions on the backend, does **not** handle tax-inclusive pricing extraction during checkout, and does **not** support multiple, compound, or fixed taxes.
  - Also infers a single summary percentage on receipts (`l.taxAmount.div(taxableBase).times(100)`, line 2245).
  - Existing `PosTerminal`, `PosSession`, `PosRegisterSession`, `PosEmployeeShift`, `PosSetting`, `PosOfflineOperation`, `PosActionApproval`, stock deduction (`transactionPostingEngine`), multi-tender payments, and ZATCA TLV QR (`encodeZatcaTlvBase64`) must remain fully compatible.

### 4.2 Sales Orders & Sales Invoices (`prisma/schema.prisma` lines 4167–4428, `src/modules/sales/`)
- `sales_orders`: stores `tax_total DECIMAL(18,4)`.
- `sales_order_lines`: stores only a single `tax_rate DECIMAL(5,2)`. Missing `taxable_amount`, `tax_amount`, `tax_inclusive`, and multi-tax snapshot breakdown.
- `sales_invoices`: stores `tax_amount DECIMAL(18,4)` and `idempotency_key` (`@unique`).
- `sales_invoice_lines`: stores single `tax_amount DECIMAL(18,4)`. Missing `taxable_amount`, `tax_inclusive`, effective `tax_rate`, and per-tax breakdown.
- `SalesOrderService` (`sales-order.service.ts`) and `SalesInvoiceService` (`sales-invoice.service.ts`) call `calculateSalesLineTotals` (`src/modules/sales/utils/sales-math.ts`), which assumes single exclusive percentage tax (`taxable.times(taxRate).div(100)`), trusting caller-provided `taxRate`.

### 4.3 Sales Returns & Refunds (`prisma/schema.prisma` lines 4430–4540, 7560–7684; `src/modules/refunds/`)
- `sales_returns` / `sales_return_lines` store `refund_tax_amount DECIMAL(18,4)`.
- `refund_requests` / `refund_items` store `tax_amount DECIMAL(18,4)`.
- `RefundCalculationService` (`src/modules/refunds/services/refund-calculation.service.ts`, lines 141–165) calls `calculateHistoricalReturnLineRefund` (`src/modules/transactions/utils/currency-math.ts`, lines 234–268), which computes `grossRefund.minus(proRatedDiscount).plus(proRatedTax)`.
- **Critical Bug/Gap**:
  1. Adding `proRatedTax` on top of `grossRefund - proRatedDiscount` works only when `unitPrice` is tax-exclusive; on a tax-inclusive invoice line where `unitPrice` already contains tax, this double-counts tax unless net/taxable amounts and tax-inclusive mode are tracked.
  2. There is no per-tax snapshot table (`transaction_line_taxes`) linking refund lines back to each original invoice line tax component (percentage, fixed, compound) for exact component-level reversal and tax adjustment reporting.

---

## 5. Existing RBAC, Permissions & RLS Inspection

### 5.1 RBAC Tables & Registries
- Tables in `prisma/schema.prisma`: `modules`, `screens`, `permissions`, `roles`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `approval_actions`, `security_audit_logs`.
- In `src/modules/rbac/registry/modules.registry.ts` (lines 181–189), module `id: 17`, `key: 'taxes'`, `name: 'Taxes & Jurisdictions'`, `routePrefix: '/lookups'`, `isNavVisible: false` **already exists**!
- In `src/modules/finance/api/tax.server.ts`, existing tax endpoints currently check only `'system.settings.view'` or mere authentication (`requireAuthenticatedContext()`), with **no granular tax permissions** and **no company isolation**.
- `src/modules/rbac/registry/screens.registry.ts` has no dedicated screens yet for the centralized Tax Management Module (`Tax List`, `Tax Rate History`, `Tax Groups`, `Tax Rules`, `Tax Exemptions`, `Tax Settings`, `Tax Reports`, `Tax Audit History`).
- `20261202000003_sales_pricing_channels_rbac_seed/migration.sql` establishes the project's canonical idempotent permission seeding pattern (`INSERT INTO public.permissions ... ON CONFLICT (key) DO UPDATE` + conservative `INSERT INTO public.role_permissions ... ON CONFLICT DO NOTHING`).

### 5.2 PostgreSQL RLS Helper Functions
Verified in `phase-0-audit.md` (022) and migrations:
- `public.current_company_id()`
- `public.current_employee_id()`
- `public.has_permission(permission_key, branch_id, warehouse_id)`
- `public.has_branch_scope(...)`, `public.has_warehouse_scope(...)`
- Immutability pattern on `security_audit_logs` and `price_change_audit_logs`: `REVOKE UPDATE, DELETE` + append-only trigger.

---

## 6. Existing Shared Calculation Services, Events & UI

- **Precision Math**: `src/lib/math/decimal.ts` configures `Decimal` (`precision: 28, rounding: Decimal.ROUND_HALF_UP`) and already contains a simple `calculateTaxAmount(taxableAmount, ratePercentage)` helper; `src/modules/transactions/utils/currency-math.ts` and `src/modules/sales/utils/sales-math.ts` also use `decimal.js`.
- **Events**: `EventOutbox` (`event_outbox` table) and `stageEventInOutbox` (`src/modules/admin/api/admin.server.ts`, `src/modules/pos/`, `src/modules/customers/`, `src/modules/inventory/`) handle transactional domain and accounting event staging.
- **Existing Tax UI**: `src/routes/lookups/financial/` contains `taxes`, `tax-rates`, `tax-types`, `tax-categories`, and `tax-jurisdictions` lookup routes backed by `src/modules/finance/api/tax.server.ts` and `TaxService`.

---

## 7. Architecture Impact Matrix (Reuse / Extend / Create)

| Area | Action | Existing Asset | Impact & Design Strategy |
|---|---|---|---|
| **Tax Master & Rates** | **Extend** | `taxes`, `tax_rates`, `tax_types`, `tax_categories`, `tax_jurisdictions`, `TaxService` | Extend `taxes` (nullable->backfilled `company_id`, `calculation_method` `PERCENTAGE`/`FIXED`, `calculation_sequence`, `description`, audit columns, `RESTRICT` on historical refs) and `tax_rates` (`company_id`, `fixed_amount`, `currency_id`, `is_active`, keep GiST overlap exclusion constraint) instead of creating duplicate `taxes`/`tax_rates` tables. Keep `BigInt` PKs on `taxes`/`tax_rates` to preserve compatibility with existing FKs, or add `UUID` public/external identifiers where required while keeping FK integrity. |
| **New Tax Config & Snapshots** | **Create** | None | Create `tax_groups`, `tax_group_items`, `tax_settings`, `tax_rules`, `tax_exemptions`, `product_taxes`, `variant_taxes`, `transaction_line_taxes`, `tax_audit_logs` with UUID PKs, `company_id` isolation, strict FK/CHECK/UNIQUE constraints, indexes, and RLS. |
| **Product & Variant** | **Extend** | `products`, `product_variants`, `TaxStorageService`, Product/Variant forms | Add `tax_assignment_mode` (`inherit` / `override`) on `product_variants`, migrate/sync `products.default_tax_id` & `product_variants.tax_id` into `product_taxes` / `variant_taxes` (keeping backward compatibility for legacy readers via `TaxResolutionService`), and replace `TaxStorageService.resolveEffectiveTax` with centralized `TaxResolutionService`. |
| **Centralized Tax Engine** | **Create & Integrate** | `src/lib/math/decimal.ts`, `sales-math.ts`, `currency-math.ts` | Implement `TaxResolutionService`, `TaxRuleEvaluationService`, `TaxCalculationService`, `TaxRoundingService`, `TaxSnapshotService`, and `TaxValidationService` using `decimal.js` and PostgreSQL `NUMERIC`. Wire into POS, Sales Orders, Sales Invoices, and Refunds. |
| **Sales, POS & Refunds** | **Extend** | `PosSalesService`, `PosPricingService`, `SalesOrderService`, `SalesInvoiceService`, `SalesRepricingService`, `RefundCalculationService` | Add `taxable_amount`, `tax_amount`, `tax_inclusive`, `tax_calculation_version`, `tax_snapshot` columns on order/invoice lines where missing; persist `transaction_line_taxes` snapshots; fix `PosSalesService` to ignore client tax amounts; fix `RefundCalculationService` to reverse from `transaction_line_taxes` snapshots (supporting both inclusive & exclusive). |
| **RBAC & RLS** | **Extend** | `modules` (`key: 'taxes'`), `screens`, `permissions`, `role_permissions`, `has_permission()`, `approval_policies` | Update `taxes` module nav visibility & route prefix; register new tax screens; idempotently seed all 26 required `taxes.*` / `tax_*` permissions; enable RLS on all tax tables using existing `current_company_id()` and `has_permission()`. |
| **Events & Accounting** | **Reuse** | `EventOutbox` (`event_outbox`), `stageEventInOutbox` | Emit tax calculation/adjustment/refund reversal metadata inside existing sales, invoice, POS, and refund outbox events without creating a new event infrastructure. |
| **UI Routes** | **Extend & Create** | `src/routes/lookups/financial/*`, Product/Variant forms, POS Cart/Checkout, Sales Order/Invoice views | Add dedicated Tax Management routes (List, Create/Edit, Rate History, Groups, Rules, Exemptions, Settings, Reports, Audit History) and embed Product Tax Assignment, Variant Tax Override, and live POS/Sales tax breakdown panels using existing shadcn/ui + TanStack Table + RHF/Zod patterns. |

---

## 8. Key Risks & Backward Compatibility Mitigations

| Risk / Conflict | Severity | Mitigation Strategy |
|---|---|---|
| **Existing `taxes` / `tax_rates` lack `company_id` and use `BigInt` PKs** | Critical | Extend existing `taxes` and `tax_rates` in place (avoiding duplicate tables), backfill `company_id` safely during migration (or support company-scoped cloning from global system templates), enforce `NOT NULL` + RLS once backfilled, and ensure all new junction/snapshot tables reference the exact PK types without cross-company joins. |
| **POS Checkout currently trusts client-submitted `taxRatePercent` / `taxAmount`** | Critical | Override client-submitted tax fields in `PosSalesService.executeCheckout` with authoritative backend `TaxCalculationService` results; revalidate pricing, tax assignments, rules, and exemptions inside the checkout transaction while preserving existing offline queue / shift / payment / stock deduction contracts. |
| **Tax-Inclusive Refund Double-Counting (`calculateHistoricalReturnLineRefund`)** | Critical | Store `pricing_mode` (`INCLUSIVE`/`EXCLUSIVE`), `taxable_amount`, and per-tax `transaction_line_taxes` snapshots on every finalized invoice line; update `RefundCalculationService` to compute reversals strictly from original `transaction_line_taxes` snapshots rather than blindly adding `proRatedTax` onto a tax-inclusive `unitPrice`. |
| **Variant Zero-Tax Override vs Inheritance Ambiguity** | High | Add explicit `tax_assignment_mode` (`inherit` / `override`) on `product_variants` (default `inherit` for existing rows; rows with legacy `variant.tax_id IS NOT NULL` migrated to `override` + `variant_taxes`). When `override` has 0 rows in `variant_taxes`, resolve to 0 taxes cleanly. |
| **Historical Tax Deletion / Rate Mutation** | High | Replace/supplement `ON DELETE SET NULL` behavior with database `ON DELETE RESTRICT` + service-level `TaxValidationService` guard blocking deletion of any tax/rate referenced in `transaction_line_taxes`, `sales_order_lines`, or `sales_invoice_lines`; enforce deactivation (`is_active = false`) instead. |
| **Existing `finance` & `lookups/financial/*` Routes** | Medium | Preserve existing lookup APIs/routes as thin compatibility delegates or upgrade them cleanly behind the new `taxes.*` RBAC permissions without breaking existing product/purchase/financial consumers. |
