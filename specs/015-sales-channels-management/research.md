# Phase 0 Research & Gap Analysis: Sales Channels Management Module

**Feature**: `015-sales-channels-management` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)  
**Prerequisites**: Completed [phase1-existing-system-analysis.md](./phase1-existing-system-analysis.md)

---

## 1. Existing System Reconciliation Matrix

Every domain touched by the Sales Channels Management Module was verified against [prisma/schema.prisma](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/prisma/schema.prisma), existing `prisma/migrations/`, and module services under `src/modules/`:

| Domain Area | Authoritative Existing Entities / Services | Current Limitations / Gaps | Sales Channels Integration Decision |
|---|---|---|---|
| **Organization & Stock Locations** | `Company`, `Branch`, `Warehouse` (`isCentral`, `allowNegativeStock`), `WarehouseServiceBranch`, `Store`, `StoreWarehouse` | No entity linking external/internal channels to multi-warehouse fulfillment priorities outside physical `StoreWarehouse`. | Add `sales_channel_fulfillment_locations` (`branch_id`, `warehouse_id`, `priority`, `is_default`, `is_active`); validate every `(branch_id, warehouse_id)` against `Warehouse.isCentral`, `Warehouse.branchId`, or `WarehouseServiceBranch`. |
| **Product Catalog** | `Product` (`status`, `productType`, `hasVariants`, `baseUomId`, `defaultTaxId`), `ProductVariant` (`sku`, `baseUomId`, `taxId`), `ProductUnitConversion`, `ProductApprovalHistory` | No channel-specific visibility, publishing lifecycle, content overrides, or external SKU mapping. | Add `sales_channel_listings` referencing `products.id` (`BIGINT`) and optional `product_variants.id` (`BIGINT`). Enforce `ProductStatus = ACTIVE` before publishing; preserve SKU & UOM ownership inside Catalog. |
| **Inventory & Reservations** | `InventoryItem` (1:1 `companyId + productVariantId`), `InventoryReorderPolicy` (`safetyStock`), `StockBalance` (`quantityOnHand`, `quantityReserved`, `isNegativeOverride`), `StockReservation`, `StockPostingEngine`, `StoreAvailabilityService` | `Warehouse.allowNegativeStock`, `Store.allowNegativeStock`, and `StockBalance.isNegativeOverride` permit negative stock overrides in POS contexts; no channel-level allocation ceiling or `buffer_quantity` guard. | Add `sales_channel_inventory_policies` (`SHARED` default, `ALLOCATED`, `PRIORITY_BASED`) + `sales_channel_inventory_allocations` soft caps. Enforce `CHECK (allow_negative_stock = FALSE)` at DB & service layers; zero duplicate `StockBalance` records. |
| **Pricing Engine** | `PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment` (`scopeType`, `targetId`, `specificityRank`, `priority`, `validFrom`, `validTo`, `isActive`), `PricingResolutionService` | `PriceListAssignment` already supports `SALES_CHANNEL` (`specificityRank = 200`), but has no active default uniqueness guard or channel currency check; `PosPricingService` hardcodes `'POS'`. | **Resolved via Q1 Option A**: Consolidate onto `price_list_assignments` (`sales_channel_id` FK + `is_default` + partial default uniqueness + currency validation), and refactor `PosPricingService` to pass canonical terminal channel IDs. |
| **Promotions & Coupons** | `Promotion*`, `Coupon*`, `PromotionChannelType` enum (`POS \| ONLINE_STORE \| MOBILE_APP \| DIRECT_SALES \| B2B_WHOLESALE \| ALL`), `PromotionChannel`, `PromotionCalculationService`, `ConditionEvaluatorService` | `PromotionChannelType` enum is fixed (missing `E_COMMERCE`, `MARKETPLACE`, `SOCIAL_COMMERCE`, `CALL_CENTER`, and custom types); uses `ONLINE_STORE` / `B2B_WHOLESALE` naming. | Retain `PromotionChannel` & extend channel matching cleanly via `sales_channel_types.promotion_channel_map` plus optional channel-ID override rules on promotions so existing promos work without breaking enum constraints. |
| **Customers & Addresses** | `Customer`, `CustomerGroup`, `CustomerCredit`, `Address` (used by `BranchAddress`, `WarehouseAddress`, `Store`), `AddressType` | `Customer` has no linked address book (`CustomerAddress` missing); `SalesOrder` has only `deliveryDate` scalar. | **Resolved via Q3 Option A**: Add lightweight `customer_addresses` bridging `customers.id` to existing `addresses.id` & `address_types.id` without duplicating geographic address tables. |
| **POS Module** | `PosTerminal` (`salesChannel VARCHAR(30) @default("POS")`, `defaultPriceListId`, `warehouseSelectionPolicy`, `inventoryAvailabilityPolicy`), `PosTerminalPaymentMethod`, `PosSalesService`, `PosPricingService` | `PosTerminal.salesChannel`, `SalesOrder.salesChannel`, and `SalesInvoice.salesChannel` store unvalidated `VARCHAR(30)` strings; `sales.schema.ts` uses hardcoded Zod enum. | Add nullable `sales_channel_id UUID REFERENCES sales_channels(id)` to `pos_terminals`, `sales_orders`, `sales_invoices`, `sales_returns`, `payment_transactions`, backfilling cleanly while keeping string columns synced for backward compatibility. |
| **Payments & Methods** | `PaymentMethod` enum (`CASH \| CARD \| BANK_TRANSFER \| MOBILE_WALLET \| STORE_CREDIT \| GIFT_CARD \| OTHER`), `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`, `PosTerminalPaymentMethod` | No centralized `payment_methods` catalog table exists yet to populate `sales_channel_payment_methods.payment_method_id`. | **Resolved via Q2 Option A**: Introduce canonical `payment_methods` table seeded 1:1 per company from `PaymentMethod` enum and link `sales_channel_payment_methods.payment_method_id` to it without altering existing `PaymentTransaction` enum storage. |
| **Delivery & Fleetbase** | No Delivery or Fleetbase module exists (`Address` + `EventOutbox` exist). | No `shipment_trigger_stage` configuration or Fleetbase dispatch adapter exists. | **Resolved via Q3 Option A**: Store `shipment_trigger_stage` on `sales_channel_order_settings`, add `shipping_address_id` + `delivery_method_code` to `sales_orders`, and emit `EventOutbox` domain events (`sales_channel.order.ready_for_shipment`) when triggered. |
| **Security, RBAC & Eventing** | `Employee`, `Module`, `Screen`, `Permission`, `Role`, `EmployeeRoleAssignment` (`COMPANY \| BRANCH \| WAREHOUSE`), `UserPermissionOverride`, `ApprovalPolicy`, `SecurityAuditLog`, `EventOutbox`, RLS helpers (`current_company_id`, `has_branch_scope`, `has_warehouse_scope`, `has_permission`) | Need modular permissions (`sales_channels.*`), encrypted credential isolation for external marketplaces, and immutable channel audit logging. | Register all granular `sales_channels.*` permissions + missing business roles; isolate secrets in `sales_channel_integration_secrets` with `USING (FALSE)` RLS + AES-256-GCM; record `sales_channel_audit_logs` + `SecurityAuditLog`. |

---

## 2. Resolution of `[NEEDS CLARIFICATION]` Decisions

Following `/speckit-plan` Phase 0 protocol and user invocation of `/speckit-plan`, the three architectural clarifications raised in `spec.md` (`FR-016`, `FR-023`, `FR-028`) are resolved below with documented rationales and reversible boundaries:

### Decision Q1 (`FR-016`): Consolidate Channel Price List Assignments onto `price_list_assignments`
- **Decision**: **Option A — Extend and consolidate onto existing `price_list_assignments`** rather than maintaining a second redundant `sales_channel_price_lists` table.
- **Rationale**:
  1. `price_list_assignments` already implements `scope_type = 'SALES_CHANNEL'`, `specificity_rank = 200`, `priority`, `valid_from`, `valid_to`, and `is_active`, and `PricingResolutionService` + `ScopeSpecificityResolver` already query it live on every transaction.
  2. Creating an independent `sales_channel_price_lists` table risks split-brain defaults/priorities between admin configuration and checkout price resolution.
  3. Extending `price_list_assignments` with `sales_channel_id UUID NULL` (FK to `sales_channels`), `is_default BOOLEAN NOT NULL DEFAULT FALSE`, plus a PostgreSQL `btree_gist` exclusion constraint guaranteeing at most ONE active default per channel within overlapping date ranges gives us full referential integrity, Section 4.1.D semantics, and zero pricing engine duplication.
  4. Migration backfill matches legacy `scope_type = 'SALES_CHANNEL'` string targets (`POS`, etc.) to seeded company `sales_channels` rows and updates **both** `sales_channel_id = sc.id` and `target_id = sc.id::text` so existing `PriceListAssignmentService.getCandidateAssignmentsForContext` (`targetId: context.salesChannelId`) resolves canonical UUIDs cleanly, while `PosPricingService` switches from hardcoded `'POS'` to `PosTerminal.salesChannelId`.
- **Alternatives Considered**: Option B (`sales_channel_price_lists` synchronized via trigger/service writes to `price_list_assignments`) — rejected due to unnecessary dual-write synchronization overhead; can still be exposed cleanly via a Prisma DTO/view `ChannelPriceListAssignmentDto`.
  - *Currency validation note*: Because currency in Pricing (`012`) resides on `PriceListVersion.currencyId` (`SMALLINT`), currency compatibility validation verifies that the target `PriceList` has an active/effective `PriceListVersion` matching `SalesChannel.defaultCurrencyId`.

### Decision Q2 (`FR-023`): Introduce Normalized `payment_methods` Master Table Seeded from `PaymentMethod` Enum
- **Decision**: **Option A — Add canonical `payment_methods` table seeded per company from `PaymentMethod` enum values**, linked by `sales_channel_payment_methods.payment_method_id`.
- **Rationale**:
  1. Directly satisfies Section 4.1.G (`sales_channel_payment_methods.payment_method_id`) without duplicating or breaking `PaymentTransaction.paymentMethod` or `PosTerminalPaymentMethod.paymentMethod` (which continue storing the fast enum code).
  2. Enables per-company tender activation, display naming (`name`, `name_ar`), refund capability defaults, and future extensibility (e.g., Cash on Delivery / gateway subtypes) while maintaining strict 1:1 `code` linkage to `PaymentMethod`.
- **Alternatives Considered**: Option B (keying `sales_channel_payment_methods` solely by enum value) — works cleanly internally, but prevents adding tender metadata/activation toggles cleanly across E-Commerce/Marketplace channels and diverges from the explicit `payment_method_id` contract.

### Decision Q3 (`FR-028`): Customer Delivery Addresses + Configurable Shipment Trigger Stage + `EventOutbox` Hooks
- **Decision**: **Option A — Deliver `customer_addresses` (reusing existing `addresses`), `sales_channel_order_settings.shipment_trigger_stage`, `sales_orders.shipping_address_id` / `delivery_method_code`, and `EventOutbox` readiness events**, while deferring actual Fleetbase API transport adapters to the future Delivery Management module.
- **Rationale**:
  1. Avoids creating premature Delivery/Shipment domain tables inside Sales Channels (respecting Section 5.10 *"Do not create shipment records directly inside Sales Channels"* and *"Do not redesign existing modules"*).
  2. Reuses `Address` and `AddressType` already defined in `prisma/schema.prisma`, unblocking omnichannel B2B/E-Commerce/Marketplace delivery address capture cleanly.
  3. Provides a verified transactional handoff contract (`sales_channel.order.ready_for_shipment` in `EventOutbox`) ready for Fleetbase consumers.
- **Alternatives Considered**: Option B (omit delivery address & shipment triggers completely) — leaves B2B, E-Commerce, and Marketplace order import unable to store customer shipping addresses cleanly.

---

## 3. Core Technical Decisions & Design Patterns

### Decision 4: Extensible Channel Types with Promotion & Legacy String Bridging
- **Pattern**: Create `sales_channel_types` seeded with 8 system types:
  - `POS` (`is_internal = true`, `promo_map = 'POS'`)
  - `E_COMMERCE` (`is_internal = true`, `promo_map = 'ONLINE_STORE'`)
  - `MOBILE_APP` (`is_internal = true`, `promo_map = 'MOBILE_APP'`)
  - `MARKETPLACE` (`is_internal = false`, `promo_map = NULL`)
  - `B2B` (`is_internal = true`, `promo_map = 'B2B_WHOLESALE'`)
  - `SOCIAL_COMMERCE` (`is_internal = false`, `promo_map = NULL`)
  - `CALL_CENTER` (`is_internal = true`, `promo_map = NULL`)
  - `DIRECT_SALES` (`is_internal = true`, `promo_map = 'DIRECT_SALES'`)
- **Why**: Companies can add custom `sales_channel_types` at runtime without DDL migrations, marketplace names (`AMAZON`, `NOON`, `SHOPIFY`, `SALLA`, `ZID`, etc.) remain `sales_channel_integrations.provider`, and legacy consumers checking `PromotionChannelType` resolve deterministically via `promotion_channel_map` plus optional channel-ID conditions.

### Decision 5: Null-Safe Listing Uniqueness & Product Approval Enforcement
- **Observation**: In PostgreSQL `< 15` (and standard SQL unique constraints without `NULLS NOT DISTINCT`), `UNIQUE (sales_channel_id, product_id, product_variant_id)` permits multiple duplicate rows when `product_variant_id IS NULL`. Note `001-foundation-database` specifies PostgreSQL 15+ (`btree_gist` active).
- **Decision**: Create two explicit partial unique indexes regardless of PG version quirks:
  1. `uq_channel_listing_product_level ON sales_channel_listings (sales_channel_id, product_id) WHERE product_variant_id IS NULL`
  2. `uq_channel_listing_variant_level ON sales_channel_listings (sales_channel_id, product_variant_id) WHERE product_variant_id IS NOT NULL`
- **Integrity Trigger**: Enforce via `BEFORE INSERT OR UPDATE` trigger that whenever `product_variant_id IS NOT NULL`, `product_variants.product_id = NEW.product_id` and both match `NEW.company_id`. Enforce inside `SalesChannelListingService` (and trigger guard) that transitioning `listing_status` to `'PUBLISHED'` requires `products.status = 'ACTIVE'` (and `deleted_at IS NULL`, `variant.is_active = TRUE`), rejecting `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `INACTIVE`, or `ARCHIVED` items cleanly.

### Decision 6: Authoritative Inventory Policy Arithmetic & Concurrency Safety
- **Formula Specification** (`SHARED` default, `ALLOCATED`, `PRIORITY_BASED`):
  1. Always start from central `StockBalance` sums across **active**, **channel-authorized** fulfillment warehouses (`sales_channel_fulfillment_locations WHERE is_active = TRUE`):
     $$\text{CentralAvailable}_w = \max(0, \text{quantityOnHand}_w - \text{quantityReserved}_w)$$
     Never use `InventoryReorderPolicy.safetyStock` to double-deduct unless configured explicitly; never read negative overrides (`allow_negative_stock = FALSE` enforced unconditionally at DB + service layer).
  2. If the variant tracks inventory (`InventoryItem` exists and is tracked) and has variant/sale UOM conversion (`ProductUnitConversion`), convert base stock units cleanly via `Decimal.js`. Non-tracked service/digital items return unlimited eligibility if listed/published.
  3. Apply channel policy (`sales_channel_inventory_policies`):
     - **`SHARED` (Default)**: $\text{Sellable} = \max\Big(0, \big(\sum_{w \in W_c} \text{CentralAvailable}_w\big) - \text{safety\_stock} - \text{buffer\_quantity}\Big)$
     - **`ALLOCATED`**: Optional per-(channel, warehouse, variant) soft ceiling in `sales_channel_inventory_allocations`:
       $\text{WarehouseCap}_{c,w} = \max(0, \text{allocated\_quantity}_{c,w} - \text{consumed\_active\_channel\_reservations}_{c,w})$, dynamically bounded by $\text{CentralAvailable}_w$ and higher-priority commitments so total active channel allocations NEVER exceed $\text{CentralAvailable}_w$! Then apply `safety_stock`, `buffer_quantity`, and `max_sellable_quantity`.
     - **`PRIORITY_BASED`**: Warehouses ordered strictly by `sales_channel_fulfillment_locations.priority ASC` (and competing channels resolved deterministically via channel allocation priority).
  4. Apply `max_sellable_quantity` cap if configured: $\text{FinalSellable} = \min(\text{PolicySellable}, \text{max\_sellable\_quantity})$.
  5. Every order reservation locks `StockBalance` rows deterministically ordered by `inventory_item_id ASC, warehouse_id ASC` (`SELECT ... FOR UPDATE`) and delegates stock reservation creation strictly to `StockReservationsService`.

### Decision 7: Marketplace Secret Isolation, AES-256-GCM Encryption, Key Rotation & Redaction
- **Pattern**: Follow the exact security boundary used by `employee_pos_credentials` (zero client visibility) with explicit crypto lifecycle controls:
  - `sales_channel_integrations` stores only client-safe operational metadata (`provider`, `external_account_id`, `external_store_id`, `connection_status`, `last_sync_at`, `last_sync_status`, non-secret `sync_config` JSONB).
  - `sales_channel_integration_secrets` (`1:1` with `sales_channel_integrations`) stores `encrypted_payload` (`v<keyVersion>:<12B random CSPRNG IV base64>:<16B authTag base64>:<ciphertext base64>` encrypted via Node `crypto` AES-256-GCM), `encryption_key_version`, and masked fingerprint `key_hint VARCHAR(16)` (format `'••••' + last 4 chars` only when primary secret trimmed length $\ge 8$, otherwise `NULL` so secret length and prefixes never leak).
  - **Fail-Closed Key Validation & Rotation**: Master key `INTEGRATION_ENCRYPTION_KEY` (and optional versioned env keys `INTEGRATION_ENCRYPTION_KEY_V1`, `INTEGRATION_ENCRYPTION_KEY_V2`, ...) MUST decode to exactly 32 bytes (256 bits). Missing or malformed keys fail closed on startup / credential read-write (no fallback keys). Rotation helper re-encrypts stored rows under the latest key version while recording `rotated_at` and `rotated_by`.
  - **Partial Update Preservation**: Omitted `credentials` or omitted individual credential keys preserve existing decrypted fields rather than overwriting with null; clearing fields requires explicit `clearCredentialFields` enumeration.
  - **Strict Redaction & Client Denial**: Shared `redactSensitiveFields` sanitizer strips keys matching `/secret|token|password|api.?key|authorization|signature|encrypted/i` before writing `sales_channel_audit_logs`, `sales_channel_integration_logs`, HTTP errors, or `EventOutbox` payloads. RLS denies ALL direct client reads/writes (`FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE)`).

### Decision 8: Stack & Testing Alignment
- **Verified Repo Stack**: TanStack Start (`@tanstack/react-start`), TanStack Router (`$channelId` route params under `src/routes/sales-channels/` and `src/routes/api/sales-channels/`), Tailwind CSS 4 + shadcn/ui + Framer Motion + `lucide-react`, TanStack Query + Table, Zustand, React Hook Form + Zod, `react-i18next` (`en`/`ar` under `src/locales/en/sales-channels.json`, `src/locales/ar/sales-channels.json`), Prisma 7 (`@prisma/adapter-pg`), Supabase RLS, `EventOutbox`, `Decimal.js`, and Vitest 3 (`src/test/sales-channels/`). No unprovisioned sidecars (no Redis, no Next.js).

### Decision 9: Backward Compatibility on Historical Entities
- Keep existing `sales_channel VARCHAR(30)` columns on `pos_terminals`, `sales_orders`, and `sales_invoices` synchronized automatically via service writes & migration backfill to canonical `sales_channel_id UUID` references.
- Prevent `DELETE` on any `sales_channels` row having linked orders, invoices, returns, POS terminals, price list assignments, payments, listings, fulfillment locations, allocations, integrations, mappings, approval requests, or audit logs via FK `ON DELETE RESTRICT` + explicit service check returning a domain conflict (`CHANNEL_HAS_HISTORICAL_TRANSACTIONS`).

### Decision 10: RBAC Precedence, RLS Posture, Webhook Hardening & `ApprovalPolicy` Governance
- **RBAC Precedence & Fail-Closed Evaluator**: `SalesChannelAuthService` checks `Employee.status === 'ACTIVE'` and `companyId` match before calling `authorizeOperation`, enforces active `EmployeeRoleAssignment` date windows and `COMPANY` / `BRANCH` / `WAREHOUSE` scopes, ensures explicit active `DENY` overrides supersede grants/roles deterministically across overlapping scopes (matching SQL `has_permission()` semantics while reserving `super_admin` immunity strictly for active company owners), and logs every denial to both `SecurityAuditLog` (`DOCUMENT` / `AUTH`) and `sales_channel_audit_logs`.
- **RBAC Catalog Key Convention**: All 40 keys register under `moduleKey: 'sales_channels'` with explicit `{ resource, action }` fields in `permissions.catalog.ts` (e.g. `sales_channels.view` $\to$ `resource: 'channel', action: 'view'`; `sales_channels.inventory.allocations.view` $\to$ `resource: 'inventory_allocations', action: 'view'`), matching existing Feature 013/014 multi-segment keys.
- **RLS Read-Only Client Write Posture**: Matching Feature 014 (`pos`), `authenticated` and `anon` have ZERO direct `INSERT / UPDATE / DELETE` policies across all 17 channel tables (all writes execute server-side via `service_role`/Prisma transactions after `SalesChannelAuthService` verification). Multi-warehouse report queries and exports (`FR-036`) scope underlying order/inventory metrics to authorized user branches/warehouses.
- **Webhook Security**: External webhook endpoint verifies `X-Webhook-Signature` HMAC-SHA256 over raw body using decrypted `webhookSecret` (`crypto.timingSafeEqual`), enforces `X-Webhook-Timestamp` within $\pm 300\text{s}$, checks `SalesChannel.status === 'ACTIVE'` and `connectionStatus === 'CONNECTED'`, caps request size at `1 MB` and `500` lines, enforces per-channel rate limiting hook, rolls back transactionally on error, and returns sanitized non-leaking errors.
- **Decoupled `ApprovalPolicy` Dual-Control**: Sensitive operations (`ACTIVATE_CHANNEL`, `SUSPEND_CHANNEL`, `BULK_PUBLISH_LISTINGS`, `ALLOCATION_OVERRIDE`) check active company/branch/warehouse `ApprovalPolicy` records (`documentType` matched to `SALES_CHANNEL_*`). When required, requests persist into `sales_channel_approval_requests` (`PENDING`) without mutating live channel state until an independent approver (`requestedByEmployeeId !== approverEmployeeId`, holding policy `requiredPermissionKey`, `allowSelfApproval = false`) approves and records an `ApprovalAction`.

