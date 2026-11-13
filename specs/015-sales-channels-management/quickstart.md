# Quickstart & Developer Guide: Sales Channels Management Module

**Feature**: `015-sales-channels-management` | **Date**: 2026-11-13 | **Plan**: [plan.md](./plan.md)

---

## 1. Prerequisites & Environment

- **Package Manager**: `pnpm`
- **Database**: Local Supabase PostgreSQL (`15+` with `btree_gist` enabled) configured in `.env` (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Encryption Secret & Key Rotation**: Configure `INTEGRATION_ENCRYPTION_KEY` (256-bit / 32-byte base64 or 64-char hex secret) in `.env` for AES-256-GCM encryption of `sales_channel_integration_secrets` (fail-closed if missing/invalid). When rotating keys, configure versioned keys (`INTEGRATION_ENCRYPTION_KEY_V1`, `INTEGRATION_ENCRYPTION_KEY_V2`, ...) so older `encryption_key_version` records decrypt smoothly during rotation.
- **Upstream ERP Modules**: Foundation & Branches/Warehouses (`001`–`002`), Dynamic RBAC (`003`), Product Catalog (`004`), Stock Balance Engine (`007`), Sales Orders/Invoices/Payments (`010`), Price List Engine (`012`), Promotions & Coupons (`013`), POS Management (`014`).

---

## 2. Database Migration & Codegen Workflow (Phase 2)

```powershell
# 1. Apply Sales Channels schema, constraints, triggers, backfills, RLS & RBAC seeds
pnpm prisma migrate deploy

# 2. Regenerate Prisma Client TypeScript definitions
pnpm prisma generate

# 3. Verify TypeScript compilation
pnpm typecheck
```

---

## 3. End-to-End Verification Flows

1. **Create & Configure a Sales Channel (`/sales-channels`, `/sales-channels/create`)**:
   - Create an internal `E_COMMERCE` channel (e.g., `WEB-MAIN`) with a default currency.
   - Verify seeded `sales_channel_types` contains all 8 standard types (`POS`, `E_COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, `DIRECT_SALES`) plus support for adding custom types without migrations.
   - Configure general settings (`allow_guest_checkout`, `require_customer`, min/max order amounts) and order settings (`reservation_policy`, `reservation_expiry_minutes`, `shipment_trigger_stage`).
2. **Product & Variant Publishing (`/sales-channels/$channelId/listings`)**:
   - Attempt publishing a `DRAFT` or `PENDING_APPROVAL` product $\to$ verify rejection.
   - Publish an `ACTIVE` product and individual variants, override display name/description, execute bulk unpublish & republish, and verify `external_product_id` / `external_sku` preservation.
3. **Price Lists, Fulfillment Warehouses, Inventory Policy & Payment Methods**:
   - Assign a currency-compatible `PriceList` (`isDefault = true`, effective window) and verify conflicting default rejection.
   - Assign authorized Branches + Warehouses (central or branch-local) with priorities; validate that central/shared `Available = On Hand - Reserved` obeys `SHARED` / `ALLOCATED` / `PRIORITY_BASED` rules and rejects any attempt to enable `allowNegativeStock = true`.
   - Enable channel payment methods (`CARD`, `MOBILE_WALLET`) from canonical `payment_methods`.
4. **POS, Promotions, Orders & External Marketplace Idempotency**:
   - Confirm linked POS terminals automatically resolve their `sales_channel_id` for pricing, promotions, and invoice attribution.
   - Save encrypted credentials for a `MARKETPLACE` channel (Noon/Amazon), verify read APIs return masked `keyHint` (`••••` + last 4 chars only, zero length leak) and preserve existing secrets on partial updates, and confirm `authenticated` RLS blocks direct `SELECT` and all PostgREST writes on `sales_channel_integration_secrets`.
   - Sign an external order webhook request with `X-Webhook-Signature` (`sha256=<HMAC>`) and `X-Webhook-Timestamp` ($\le 300\text{s}$), POST twice with identical `externalOrderId` $\to$ verify 1 `SalesOrder`, 1 `StockReservation`, zero duplicate stock deductions, and clean mapping-queue routing when an external SKU is unmapped; verify missing/tampered signatures or stale timestamps fail `401`.
   - When an active `ApprovalPolicy` exists (`SALES_CHANNEL_ACTIVATE` / `SALES_CHANNEL_BULK_PUBLISH`), confirm requester receives a `PENDING` approval request without mutating live channel state, self-approval is rejected (`SELF_APPROVAL_FORBIDDEN`), and an independent approver completes execution cleanly.

---

## 4. Automated Test Execution & Verification

```powershell
# 1. Run full Sales Channels test suite (Core, Commercial, Listings, Execution, Integrations, Security/RLS, Reports/Audit, Performance)
pnpm test src/test/sales-channels

# 2. Run specific performance benchmarks (SC-004 bulk publishing & SC-007 scoped analytics)
pnpm vitest run src/test/sales-channels/sales-channels-performance.spec.ts

# 3. Run regression suites across impacted modules (POS, Pricing, Promotions, Sales)
pnpm test src/test/pos src/test/pricing src/test/promotions src/test/sales
```

### Verified Performance Benchmarks
- **`SC-004` (500-item bulk publish)**: Completed in **`688ms`** (requirement $\le 5\text{s}$).
- **`SC-007` (30-day analytics queries)**: Completed in **`183ms`** (requirement $\le 2\text{s}$).
- **`SC-007` (CSV/JSON export generation)**: Completed in **`11ms`** (requirement $\le 1\text{s}$).

---

## 5. Technical Documentation Links
- Architectural Guide & Schema: [docs/sales-channels-management.md](../../docs/sales-channels-management.md)
- Feature Specification: [spec.md](./spec.md)
- Implementation Plan: [plan.md](./plan.md)
- Completed Tasks Checklist: [tasks.md](./tasks.md)

