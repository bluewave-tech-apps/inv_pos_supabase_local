# Quickstart, Deployment & Rollback Guide: Centralized Tax Management Module

**Feature**: `023-tax-management-module` — Centralized Tax Management Module – Inventory & POS

## 1. Prerequisites
- Local Supabase PostgreSQL running (`.env` configured with `DATABASE_URL`)
- `pnpm@10.26.1` (`pnpm install` completed)
- Branch checked out: `git checkout 023-tax-management-module`

## 2. Database Migration & Idempotent Seeding (Starting Phase 2)
```powershell
# 1. Apply additive migrations (schema, RLS/immutability/triggers, RBAC permissions)
pnpm prisma:migrate

# 2. Regenerate Prisma 7 client
pnpm prisma:generate

# 3. Run idempotent Tax Management seed (default tax settings, baseline tax types/categories, RBAC check)
pnpm tsx prisma/seeds/tax-management.seed.ts
```

## 3. Verification Commands
```powershell
# TypeScript strict check
pnpm typecheck

# Run Tax Management test suites (Engine math, DB constraints, RLS, RBAC, API, POS, Sales, Invoices, Refunds)
pnpm vitest run src/test/taxes

# Run full regression suites across impacted modules
pnpm vitest run src/test/pricing src/test/pos src/test/sales src/test/refunds src/test/products src/test/auth-rbac
```

## 4. Manual Smoke Checks (Mapping to Acceptance Criteria)
1. **Tax Master, Rates & Groups (`/taxes`, `/taxes/rates`, `/taxes/groups`)**:
   - Create a percentage VAT (14%, seq 100) and a compound/fixed excise tax (seq 200), add scheduled effective-dated rates, and verify overlapping rate periods fail validation.
   - Group both taxes into a Tax Group and verify deletion of any tax used on a finalized order/invoice is blocked.
2. **Product & Variant Tax Config (`/products/*`)**:
   - Assign multiple taxes/groups to a Product; verify Variant A (`INHERIT`) shows inherited taxes, Variant B (`OVERRIDE`) uses its own taxes, and Variant C (`OVERRIDE` with empty list) resolves to zero tax.
3. **POS Live Recalculation & Checkout (`/pos`)**:
   - Add taxed and tax-free items, change customer to one with an approved `tax_exemption`, apply line & order discounts, suspend/resume cart, and complete checkout.
   - Verify live Subtotal, Discount, Taxable Amount, Individual Tax Breakdown, Total Tax, and Grand Total reconcile to 4 decimal places, duplicate checkout with same `idempotencyKey` replays safely, and updated tax rates do not alter the posted receipt.
4. **Sales Orders, Invoices & Snapshot Refunds (`/sales/orders`, `/sales/invoices`, `/refunds`)**:
   - Finalize an invoice under a 14% rate, update the tax rate to 15%, then process a partial 50% refund; verify the refund reverses exactly 50% of the historical 14% tax snapshot (without double-counting on tax-inclusive invoices).
5. **Reports, Audit & RBAC (`/taxes/reports`, `/taxes/audit`, `/taxes/settings`)**:
   - Verify all 10 Tax Reports, permission-gated export (`tax_reports.export`), immutable `tax_audit_logs`, and strict multi-company RLS isolation.

## 5. Deployment & Rollback Runbook
1. **Deployment Order**:
   - Backup database (`pg_dump`) prior to migration.
   - Run additive migrations (`20261208000001` → `000002` → `000003`). Because `products.default_tax_id`, `product_variants.tax_id`, and `taxes`/`tax_rates` PKs are preserved, zero existing queries break during deployment.
   - Deploy application bundle (`pnpm build`).
   - Run `pnpm tsx prisma/seeds/tax-management.seed.ts`.
2. **Safe Rollback Strategy**:
   - **Code Rollback**: Redeploy the previous application release; existing `products.default_tax_id`, `product_variants.tax_id`, `sales_orders.tax_total`, and `sales_invoices.tax_amount` columns remain populated and readable.
   - **Data Safety**: Never drop `transaction_line_taxes` or `tax_audit_logs` in production without archiving historical tax snapshots first. In non-production / pre-cutover rollback, execute the reversible down-migration script (dropping the 9 new tables/triggers/policies and newly added columns in reverse order) only if zero finalized transactions depend on the new snapshot tables.
