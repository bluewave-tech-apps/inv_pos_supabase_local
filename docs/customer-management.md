# Customer Management Module (`018-customer-management`)

Centralized company-wide Customer Management module (`src/modules/customers/`) integrating Individual & Business customers, duplicate detection, Maker-Checker governance, groups, tags, immutable address snapshots, B2B contacts, credit exposure & holds, notes, Supabase Storage documents, timeline/merge, CSV import/export, POS Walk-in checkout, Pricing resolution, Promotion targeting, Sales Orders/Fulfillments, and Sales Channels.

## Architecture & Module Map

- **Types & Schemas**: `src/modules/customers/types/customer.types.ts`, `src/modules/customers/schemas/customer.schema.ts`
- **Normalizers & Utilities**: `src/modules/customers/utils/customer-normalizers.ts`, `customer-api-response.ts`, `customer-request-guard.server.ts`
- **Services** (`src/modules/customers/services/`):
  - `customer.service.ts` — CRUD, subtype details, auto-coding (`CUS-XXXXXX`), lifecycle status changes (`ACTIVATE`, `DEACTIVATE`, `BLOCK`, `UNBLOCK`, `ARCHIVE`), Maker-Checker customer approval, POS fast search.
  - `customer-duplicate.service.ts` — Phone (`normalized_phone`), email (`normalized_email`), and tax number matching governed by `customer_settings` (`DISABLED` / `WARNING` / `BLOCK`) with `customers.duplicate.override` audit logging.
  - `customer-group.service.ts` & `customer-tag.service.ts` — Segmentation, default Price List & credit defaults, campaign/promotion tags.
  - `customer-address.service.ts` & `customer-contact.service.ts` — Multi-address book backed by core `addresses` (inserts new immutable `Address` rows on update so existing Sales Orders and Fulfillments preserve historical delivery snapshots) and B2B contacts.
  - `customer-credit.service.ts` — Credit profile, live exposure calculation via `salesCreditService.calculateCreditExposure`, credit limit Maker-Checker approval queue, credit holds & releases (`ACTIVE` / `RESOLVED`), credit limit history.
  - `customer-notes-docs.service.ts` — Internal pinned notes & Supabase Storage `customer-documents` attachments with signed download URLs.
  - `customer-history.service.ts` — Unified timeline across audit logs, sales orders, sales invoices, refunds, and POS transactions.
  - `customer-merge.service.ts` — Transactional duplicate merge that re-links transactional FKs to the master record while marking the source customer `MERGED` and logging `customer_merge_history`.
  - `customer-import-export.service.ts` — CSV bulk import (duplicate policy & auto-code aware) and formula-injection-safe CSV export.
  - `customer-reports.service.ts` — Summary KPIs by status, type, group, acquisition source, recent signups, and credit exposure.
  - `customer-settings.service.ts` & `customer-auth.service.ts` — Governance settings, permanent `CUS-WALKIN` customer provisioning, and deny-wins RBAC/Maker-Checker checks.
- **TanStack Start Server Functions**: `src/modules/customers/api/*.api.ts`
- **REST API Endpoints**: `src/routes/api/customers/**`, `src/routes/api/customer-groups/**`, `src/routes/api/customer-tags/**`
- **Frontend UI Routes**: `src/routes/customers/**` (`ScreenGuard` + `PermissionGate` protected, EN/AR LTR/RTL)

## Downstream Integrations

- **POS**: `pos-checkout.service.ts` resolves or auto-provisions `CUS-WALKIN`; `pos-sales.service.ts` rejects `INACTIVE`/`BLOCKED`/`MERGED` or unapproved customers and restricts `CUS-WALKIN` and Credit Hold accounts to cash-settled checkout only.
- **Pricing**: `price-list-assignment.service.ts` auto-resolves `customerGroupId` and uses `customer_groups.default_price_list_id` as a group fallback at priority rank `600`.
- **Promotions**: `condition-evaluator.service.ts` and `promotion-calculation.service.ts` support `CUSTOMER_TAG` eligibility conditions alongside `CUSTOMER` and `CUSTOMER_GROUP`.
- **Sales Orders & Fulfillments**: `sales-order.service.ts` resolves `customer_addresses.addressId`; `sales-fulfillment.service.ts` captures shipping/recipient snapshots and offers `getDeliveryDriverFulfillmentProjection` for driver-scoped read access.
- **Sales Channels**: `sales-channel-order-import.service.ts` maps external channel customer IDs via `customer_external_references` and ensures subtype detail rows on imported customers.

## Verification Commands

```bash
pnpm exec prisma validate
pnpm exec prisma migrate deploy
pnpm exec vitest run src/test/customers/
pnpm exec vitest run src/test/pos/ src/test/sales/ src/test/pricing/ src/test/promotions/
pnpm typecheck
```
