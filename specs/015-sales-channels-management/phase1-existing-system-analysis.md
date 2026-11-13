# Phase 1: Existing System Analysis & Architecture Plan — Sales Channels Management Module

**Feature Branch**: `015-sales-channels-management`  
**Specification**: [spec.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/015-sales-channels-management/spec.md)  
**Status**: Phase 1 Complete (Read-Only Analysis — Zero migrations or code modifications performed)

---

## 1. Existing Architecture Summary

The codebase implements a **single-company (`companies`) multi-branch, multi-warehouse Inventory & POS ERP** built on:

- **Application Stack** ([package.json](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/package.json)): React 19, Vite 6, TanStack Start + TanStack Router, TanStack Query v5, TanStack Table v8, Tailwind CSS 4 + shadcn/ui (Radix), Zustand 5, `react-hook-form` + Zod 3, Framer Motion 12, `lucide-react` / `react-icons`, `i18next` / `react-i18next`, `Decimal.js`, and Vitest 3.
- **Database & Security**: PostgreSQL via Supabase (`@supabase/ssr`, `@supabase/supabase-js`) with Row-Level Security (RLS) policies + `SECURITY DEFINER` scope helpers, and Prisma 7 (`@prisma/adapter-pg`) defined in [prisma/schema.prisma](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/prisma/schema.prisma).
- **Async Eventing & Compliance**: Transactional [EventOutbox](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/events/outbox.ts) (`domain-events.ts`), `SecurityAuditLog`, and independent `ApprovalPolicy` / `ApprovalAction` governance (decoupled from RBAC).

### Primary Key Type Heterogeneity (Critical for Foreign Keys)

Inspection of [prisma/schema.prisma](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/prisma/schema.prisma) and [20261109000006_enterprise_transactions_foundation/migration.sql](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/prisma/migrations/20261109000006_enterprise_transactions_foundation/migration.sql#L243-L258) reveals three distinct PK column types across existing tables that all new Sales Channels FKs MUST match accurately:

| Table Group | Observed Postgres / Prisma PK Type | Examples |
|---|---|---|
| Core ERP & Commercial Masters | `BIGINT` (`BigInt @id @default(autoincrement())`) | `companies`, `branches`, `warehouses`, `products`, `product_variants`, `inventory_items`, `customers`, `customer_groups`, `price_lists`, `price_list_assignments`, `employees`, `sales_orders`, `sales_invoices`, `promotions` |
| Currency Lookup | `SMALLINT` (`Int @db.SmallInt`) | `currencies` |
| Enterprise Tx String-UUIDs | `TEXT` (`String @id @default(uuid())` without `@db.Uuid`) | `stores`, `pos_terminals` |
| Feature 014 POS Extensions | `UUID` (`String @id @default(uuid()) @db.Uuid`) | `pos_terminal_payment_methods`, `pos_settings`, etc. |

All new `sales_channels*` tables will use `UUID` PKs (`@id @default(uuid()) @db.Uuid`), while foreign keys referencing `companies`, `branches`, `warehouses`, `products`, `product_variants`, `price_lists`, `sales_orders`, etc. MUST use `BIGINT`, `default_currency_id` MUST use `SMALLINT`, and any direct FK referencing `pos_terminals.id` or `stores.id` MUST match `TEXT` (or vice versa, `pos_terminals.sales_channel_id UUID` references `sales_channels(id)`).

---

## 2. Reusable Tables & Existing Services Inventory

The Sales Channels module acts strictly as an **orchestration & configuration layer** and MUST reuse the following existing entities and services without duplication:

| Domain | Reusable Tables (`prisma/schema.prisma`) | Existing Services & Rules | Integration Usage by Sales Channels |
|---|---|---|---|
| **Organization & Stock Locations** | `Company`, `Branch`, `Warehouse` (`isCentral`, `allowNegativeStock`), `WarehouseServiceBranch`, `Store`, `StoreWarehouse` (`canSell`, `canFulfill`, `canReplenish`, `canReceiveReturns`, `approvalStatus`) | `geography.service.ts`, branch/warehouse scope checks | Validates branch/warehouse ownership and shared/central warehouse routing per channel without duplicating locations |
| **Product Catalog** | `Product` (`status`: `ProductStatus`, `productType`: `ProductType`, `hasVariants`, `baseUomId`, `defaultTaxId`), `ProductVariant` (`productId`, `sku`, `taxId`, `baseUomId`), `ProductUnitConversion`, `ProductApprovalHistory`, `ProductSkuHistory` | `products.service.ts` (`ProductLockedError`), `variants.service.ts`, `lifecycle.service.ts` | Referenced by `sales_channel_listings` (`product_id`, optional `product_variant_id`). Only `ACTIVE` / approved products publish cleanly; SKU & UOM remain catalog-owned |
| **Inventory & Reservations** | `InventoryItem` (1:1 `companyId + productVariantId`), `InventoryReorderPolicy` (`safetyStock`), `StockBalance` (`quantityOnHand`, `quantityReserved`, `isNegativeOverride`), `InventoryLedgerEntry`, `StockReservation` (`referenceType`: `SALES_ORDER \| POS_ORDER \| TRANSFER_ORDER \| MANUAL`), `StockReservationLine` | `store-availability.service.ts`, `stock-reservations.service.ts`, `stock-posting-engine.service.ts` | Single source of truth for `Available = On Hand - Reserved`. Channel policies layer soft caps/priorities on top without duplicating `StockBalance`; negative overrides strictly forbidden |
| **Pricing** | `PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment` (`scopeType`, `targetId`, `specificityRank`, `priority`, `validFrom`, `validTo`, `isActive`), `PricingSetting` | `price-list-assignment.service.ts`, `scope-specificity-resolver.service.ts`, `pricing-resolution.service.ts` | Existing hierarchy ALREADY ranks `SALES_CHANNEL` (`200`) between `COMPANY` (`100`) and `BRANCH` (`300`). Resolve channel pricing cleanly through the unified Pricing engine |
| **Tax & Currency** | `Currency`, `TaxType`, `TaxCategory`, `TaxJurisdiction`, `Tax`, `TaxRate` | Pricing / tax resolution on sales lines | `sales_channels.default_currency_id` validates price lists and channel order currencies |
| **Customers** | `CustomerGroup`, `Customer` (`creditLimit`, `currentBalance`, `allowCreditSales`), `CustomerCredit` | `customer.service.ts` | Reuses unified customer master across all channels; B2B credit checks stay anchored in Sales/Customer services |
| **Promotions & Coupons** | `Promotion*`, `Coupon*`, `PromotionChannelType` enum (`POS \| ONLINE_STORE \| MOBILE_APP \| DIRECT_SALES \| B2B_WHOLESALE \| ALL`), `PromotionChannel` | `promotion-calculation.service.ts`, `condition-evaluator.service.ts` | Promotions remain owner of campaigns/coupons; Sales Channels bridges channel identity cleanly to promotion channel constraints |
| **POS** | `PosTerminal` (`salesChannel @default("POS")`, `defaultPriceListId`, `warehouseSelectionPolicy`, `inventoryAvailabilityPolicy`), `PosTerminalWarehouse`, `PosTerminalEmployee`, `EmployeePosCredential`, `PosTerminalPaymentMethod`, `PosSetting`, `PosSession`, `PosRegisterSession` | `pos-terminal.service.ts`, `pos-pricing.service.ts`, `pos-sales.service.ts`, `pos-pin.service.ts` | Terminals link directly to canonical `sales_channel_id` (`PosPricingService` currently hardcodes `salesChannelId: 'POS'`—will resolve configured channel ID) |
| **Sales & Payments** | `SalesOrder` (`salesChannel @default("DIRECT_SALES")`), `SalesOrderLine`, `SalesInvoice` (`salesChannel @default("POS")`, `idempotencyKey`), `SalesInvoiceLine`, `SalesReturn`, `SalesReturnLine`, `SalesExchange`, `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`, `PaymentMethod` enum | `sales-order.service.ts`, `sales-fulfillment.service.ts`, `sales-invoice.service.ts`, `payment.service.ts` | Retain immutable `sales_channel_id` attribution on orders, invoices, returns, payments, and refunds |
| **Security, RBAC & Eventing** | `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `UserPermissionOverride`, `ApprovalPolicy`, `ApprovalAction`, `SecurityAuditLog`, `EventOutbox` | `authorization.server.ts`, `permissions.catalog.ts`, `screens.registry.ts`, `outbox.ts`, RLS helpers (`current_company_id`, `has_branch_scope`, `has_warehouse_scope`, `has_permission`) | Standard permission enforcement, branch/warehouse data scope filtering, approval decoupling, encrypted server-only secrets (`USING (FALSE)`), and outbox async hooks |

---

## 3. Missing Entities & Proposed Schema Additions

None of the following entities exist yet and are required (subject to Q1–Q3 resolution before authoring Phase 2 SQL migrations):

1. **`sales_channel_types`**: Extensible lookup registry (`id UUID`, `company_id BIGINT NULL` or company-scoped, `code VARCHAR(40)`, `name`, `description`, `is_system`, `default_is_internal`, `promotion_channel_map PromotionChannelType NULL`, `capabilities JSONB`, `is_active`) pre-seeded with `POS`, `E_COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, `DIRECT_SALES`.
2. **`sales_channels`**: Core registry (`id UUID`, `company_id BIGINT`, `code VARCHAR(50)`, `name VARCHAR(150)`, `channel_type_id UUID`, `channel_type_code VARCHAR(40)`, `description`, `status`, `is_internal`, `default_currency_id SMALLINT`, `has_transactions_guard` triggers/checks, `created_at`, `updated_at`, `created_by`, `updated_by`, `deleted_at`).
3. **`sales_channel_settings`**: Strictly 1:1 with `sales_channel_id` (`allow_guest_checkout`, `require_customer`, `allow_discount`, `allow_returns`, `allow_backorders`, `minimum_order_amount`, `maximum_order_amount`, `created_at`, `updated_at`). Enforces `CHECK (NOT (allow_guest_checkout AND require_customer))` and `CHECK (minimum_order_amount IS NULL OR maximum_order_amount IS NULL OR minimum_order_amount <= maximum_order_amount)`.
4. **`sales_channel_order_settings`**: Strictly 1:1 with `sales_channel_id` (`require_payment_before_confirmation`, `reservation_policy`, `reservation_expiry_minutes`, `allow_partial_fulfillment`, `allow_order_cancellation`, optional `auto_confirm_orders`, optional `shipment_trigger_stage`, `created_at`, `updated_at`)—NO duplicate `require_customer` / `allow_guest_checkout` columns.
5. **`sales_channel_listings`**: `id UUID`, `company_id BIGINT`, `sales_channel_id UUID`, `product_id BIGINT`, `product_variant_id BIGINT NULL`, `external_product_id VARCHAR(120)`, `external_sku VARCHAR(120)`, `display_name`, `description_override`, `listing_status` (`DRAFT | PUBLISHED | UNPUBLISHED | SUSPENDED`), `published_at`, `unpublished_at`, `created_at`, `updated_at`, `created_by`, `updated_by`. Uses dual partial unique indexes to avoid PostgreSQL `NULL` uniqueness bypass on optional variants.
6. **`sales_channel_price_lists`** *(Q1 decision boundary)*: Either consolidate into extended `price_list_assignments` (`scope_type = 'SALES_CHANNEL'`, `is_default` partial unique constraint + currency check) OR add `sales_channel_price_lists` synced atomically with `price_list_assignments`.
7. **`sales_channel_fulfillment_locations`**: `id UUID`, `company_id BIGINT`, `sales_channel_id UUID`, `branch_id BIGINT`, `warehouse_id BIGINT`, `priority SMALLINT`, `is_default BOOLEAN`, `is_active BOOLEAN`, `created_at`, `updated_at` (with partial unique index allowing max 1 `is_default = TRUE` active per channel).
8. **`sales_channel_inventory_policies`**: 1:1 with `sales_channel_id` (`inventory_policy` `SHARED | ALLOCATED | PRIORITY_BASED`, `safety_stock`, `buffer_quantity`, `max_sellable_quantity`, `allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE CHECK (allow_negative_stock = FALSE)`, `updated_at`). Paired with optional **`sales_channel_inventory_allocations`** (`id UUID`, `company_id`, `sales_channel_id`, `product_variant_id`, `warehouse_id`, `allocated_quantity`, `priority`) holding soft allocation ceilings checked atomically against central `Available = On Hand - Reserved`—NEVER duplicating `StockBalance`.
9. **`payment_methods` & `sales_channel_payment_methods`** *(Q2 decision boundary)*: Option A adds a normalized `payment_methods` master catalog seeded from the `PaymentMethod` enum (`CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`, `GIFT_CARD`, `OTHER`) linked by `sales_channel_payment_methods(id UUID, company_id, sales_channel_id, payment_method_id, is_active, priority, created_at, updated_at)`. Option B references `payment_method PaymentMethod` directly on `sales_channel_payment_methods`.
10. **`sales_channel_integrations` + `sales_channel_integration_secrets` + `sales_channel_integration_logs`**: Integration metadata (`provider`, `external_account_id`, `external_store_id`, `connection_status`, `last_sync_at`, `last_sync_status`) stored separately from encrypted credentials (`sales_channel_integration_secrets` protected by zero-client-access RLS `USING (FALSE)` like `employee_pos_credentials`), plus structured sync execution/failure/retry logs (`sales_channel_integration_logs`).
11. **`sales_channel_external_mappings`**: `id UUID`, `company_id BIGINT`, `sales_channel_id UUID`, `entity_type` (`PRODUCT | VARIANT | ORDER`), `internal_entity_id BIGINT`, `external_entity_id VARCHAR(150)`, `external_reference VARCHAR(150)`, `created_at`, `updated_at` with unique constraints preventing duplicate mappings per `(sales_channel_id, entity_type, external_entity_id)`.
12. **`sales_channel_audit_logs`**: Immutable module audit table capturing actor, entity type/ID, action, and redacted metadata diffs (alongside security events in `SecurityAuditLog`).
13. **Additive Non-Breaking FKs on Existing Commercial Tables**:
    - `pos_terminals.sales_channel_id UUID REFERENCES sales_channels(id)`
    - `sales_orders.sales_channel_id UUID REFERENCES sales_channels(id)`
    - `sales_invoices.sales_channel_id UUID REFERENCES sales_channels(id)`
    - Plus `sales_returns.sales_channel_id UUID` / `payment_transactions.sales_channel_id UUID` for fast analytics & strict historical channel immutability.
    - Conditional on **Q3**: `customer_addresses` (linked to `Customer`) if delivery address capture is included in this module scope.

---

## 4. Relationship & Architecture Diagrams

### 4.1 System Orchestration Boundary

```mermaid
flowchart LR
  SC["Sales Channels Core<br/>(Types, Channel, Settings, Order Rules)"]
  LIST["Channel Listings<br/>(Product/Variant Overrides & Status)"]
  PLINK["Channel Pricing Link<br/>(Default, Priority, Effective Window)"]
  FLOC["Fulfillment Locations<br/>(Branch + Warehouse Priority)"]
  IPOL["Inventory Policy & Soft Allocations<br/>(SHARED / ALLOCATED / PRIORITY_BASED)"]
  PM["Channel Payment Methods"]
  EXT["External Integrations & Mappings<br/>(Encrypted Secrets + Sync Logs)"]

  CAT["Product Catalog<br/>(Product, Variant, SKU, UOM, Approval)"]
  PRC["Pricing Module<br/>(PriceList, PriceListAssignment)"]
  ORG["Organization<br/>(Branch, Warehouse, Store)"]
  INV["Inventory Engine<br/>(StockBalance, StockReservation, Ledger)"]
  PROMO["Promotions & Coupons"]
  POS["POS Module<br/>(PosTerminal, Shifts, Sessions)"]
  SALES["Sales & Customers<br/>(Customer, SalesOrder, Invoice, Return)"]
  PAY["Payments Module<br/>(PaymentTransaction, Refund)"]
  OUT["EventOutbox / Audit / RBAC"]

  SC --> LIST --> CAT
  SC --> PLINK --> PRC
  SC --> FLOC --> ORG
  SC --> IPOL --> INV
  SC --> PM --> PAY
  SC --> EXT --> SALES
  POS -->|"references sales_channel_id"| SC
  SALES -->|"executes orders & validates rules"| SC
  PROMO -->|"evaluates channel eligibility"| SC
  SC -->|"publishes events & compliance trails"| OUT
```

### 4.2 Entity Relationship Diagram (Proposed New & Bridged Entities)

```mermaid
erDiagram
  COMPANIES ||--o{ SALES_CHANNELS : owns
  CURRENCIES ||--o{ SALES_CHANNELS : default_currency
  SALES_CHANNEL_TYPES ||--o{ SALES_CHANNELS : classifies
  SALES_CHANNELS ||--|| SALES_CHANNEL_SETTINGS : configures
  SALES_CHANNELS ||--|| SALES_CHANNEL_ORDER_SETTINGS : order_rules
  SALES_CHANNELS ||--|| SALES_CHANNEL_INVENTORY_POLICIES : inventory_policy
  SALES_CHANNELS ||--o{ SALES_CHANNEL_INVENTORY_ALLOCATIONS : soft_caps
  SALES_CHANNELS ||--o{ SALES_CHANNEL_LISTINGS : publishes
  SALES_CHANNELS ||--o{ SALES_CHANNEL_FULFILLMENT_LOCATIONS : fulfills_via
  SALES_CHANNELS ||--o{ SALES_CHANNEL_PAYMENT_METHODS : accepts
  SALES_CHANNELS ||--o{ SALES_CHANNEL_INTEGRATIONS : connects
  SALES_CHANNELS ||--o{ SALES_CHANNEL_EXTERNAL_MAPPINGS : maps
  SALES_CHANNELS ||--o{ SALES_CHANNEL_AUDIT_LOGS : logs
  PRODUCTS ||--o{ SALES_CHANNEL_LISTINGS : product_ref
  PRODUCT_VARIANTS ||--o{ SALES_CHANNEL_LISTINGS : variant_ref
  BRANCHES ||--o{ SALES_CHANNEL_FULFILLMENT_LOCATIONS : branch_ref
  WAREHOUSES ||--o{ SALES_CHANNEL_FULFILLMENT_LOCATIONS : warehouse_ref
  SALES_CHANNEL_INTEGRATIONS ||--|| SALES_CHANNEL_INTEGRATION_SECRETS : isolated_creds
  SALES_CHANNEL_INTEGRATIONS ||--o{ SALES_CHANNEL_INTEGRATION_LOGS : sync_history
  SALES_CHANNELS ||--o{ POS_TERMINALS : terminal_channel
  SALES_CHANNELS ||--o{ SALES_ORDERS : order_channel
  SALES_CHANNELS ||--o{ SALES_INVOICES : invoice_channel
```

---

## 5. Potential Conflicts & Architectural Resolutions

| # | Discovered Conflict / Gap | Evidence in Current Codebase | Recommended Architectural Resolution |
|---|---|---|---|
| **C1** | **Fragmented Channel Representations** (`VARCHAR(30)` vs. rigid enum) | `pos_terminals.sales_channel`, `sales_orders.sales_channel`, `sales_invoices.sales_channel` store raw strings; `sales.schema.ts` uses `z.enum(['POS','ONLINE_STORE','MOBILE_APP','DIRECT_SALES','B2B_WHOLESALE'])`; `PromotionChannel` uses PostgreSQL enum `PromotionChannelType` (`ONLINE_STORE`, `B2B_WHOLESALE` vs. prompt's `E-COMMERCE`, `B2B`, `MARKETPLACE`, `SOCIAL_COMMERCE`, `CALL_CENTER`). | Keep extensible `sales_channel_types` + `sales_channels(id UUID)` as canonical; add nullable `sales_channel_id` FK columns on `pos_terminals`, `sales_orders`, `sales_invoices` (with clean backfill mapping `ONLINE_STORE -> E_COMMERCE`, `B2B_WHOLESALE -> B2B`) and a `promotion_channel_map` bridge on `sales_channel_types` + optional channel scope extension for Promotions without breaking existing promo evaluations. |
| **C2** | **Duplicate Price List Assignment Risk** *(Pending Q1)* | `PriceListAssignment` (`prisma/schema.prisma`) + `SPECIFICITY_RANKS.SALES_CHANNEL = 200` (`pricing.types.ts`) already assign Price Lists to Sales Channels, and `PosPricingService` hardcodes `salesChannelId: 'POS'`. Prompt 4.1.D specifies `sales_channel_price_lists`. | Either (A) consolidate onto `PriceListAssignment` extended with channel default uniqueness + currency guard + UUID string/ID normalization, or (B) add `sales_channel_price_lists` as the canonical channel view synced transactionally into `PriceListAssignment`. **Option A** best prevents dual source-of-truth drift; confirmed via Q1. |
| **C3** | **Missing `payment_methods` Master Table** *(Pending Q2)* | `PaymentMethod` is a PostgreSQL enum (`CASH, CARD, BANK_TRANSFER, MOBILE_WALLET, STORE_CREDIT, GIFT_CARD, OTHER`); `PosTerminalPaymentMethod` references the enum directly. Prompt 4.1.G specifies `payment_method_id` reusing the Payment Methods module. | Either (A) add a centralized `payment_methods` master table seeded from the `PaymentMethod` enum so `sales_channel_payment_methods` holds `payment_method_id` FKs cleanly, or (B) reference `PaymentMethod` enum directly without creating a new table. Confirmed via Q2. |
| **C4** | **Settings Overlap (`4.1.B` vs `4.1.H`)** | Both sections list `allow_guest_checkout` and `require_customer`, yet `4.1.H` explicitly instructs *"Avoid duplicating fields already implemented in sales_channel_settings."* | Store `allow_guest_checkout` and `require_customer` strictly on `sales_channel_settings`; reserve `sales_channel_order_settings` strictly for `require_payment_before_confirmation`, `reservation_policy`, `reservation_expiry_minutes`, `allow_partial_fulfillment`, and `allow_order_cancellation`. |
| **C5** | **Negative Stock Override Paths** | `Warehouse.allowNegativeStock`, `Store.allowNegativeStock`, `PosAvailabilityPolicy.ALLOW_NEGATIVE`, and `StockBalance.isNegativeOverride` exist in schema, whereas Architecture Decision #7 & Prompt `4.1.F` mandate **negative stock is always forbidden**. | Enforce `allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE CHECK (allow_negative_stock = FALSE)` at the DB level on `sales_channel_inventory_policies`, reject any payload enabling negative stock, and ensure Sales Channel reservation/checkout services strictly call `StockReservation` / `StockPostingEngine` with `allowNegativeOverride = false`. |
| **C6** | **Fulfillment Routing Overlap (`StoreWarehouse` vs Channel Locations vs `PosTerminalWarehouse`)** | Physical stores already use `StoreWarehouse`; POS terminals use `PosTerminalWarehouse`; warehouses use `WarehouseServiceBranch`. | Enforce layered precedence: channel defines eligible `(branch_id, warehouse_id)` fulfillment locations via `sales_channel_fulfillment_locations`; physical POS terminals keep store/terminal warehouse constraints validated within company/branch authorization rules. Validate `Warehouse.isCentral = true`, `Warehouse.branchId = branchId`, or an active `WarehouseServiceBranch` match. |
| **C7** | **Double-Subtracting Safety Stock** | `InventoryReorderPolicy.safetyStock` exists on `inventory_items` / warehouse level alongside prompt `sales_channel_inventory_policies.safety_stock` & `buffer_quantity`. | Keep `InventoryReorderPolicy.safetyStock` dedicated to replenishment alerts while channel `safety_stock + buffer_quantity` deducts virtually inside channel sellable availability calculation (`max(0, min(central_available - policy.safety_stock - policy.buffer_quantity, policy.max_sellable_quantity, allocated_remaining))`) without altering central `StockBalance`. |
| **C8** | **Nullable Variant Uniqueness in PostgreSQL** | `sales_channel_listings` allows `product_variant_id NULL` (product-level) or non-null (variant-level). Standard PG `UNIQUE (sales_channel_id, product_id, product_variant_id)` permits duplicate NULL rows! | Create two explicit partial unique indexes: `(sales_channel_id, product_id) WHERE product_variant_id IS NULL` and `(sales_channel_id, product_variant_id) WHERE product_variant_id IS NOT NULL`, plus DB/service checks ensuring variant belongs to `product_id`. |
| **C9** | **Customer Delivery Addresses & Missing Fleetbase Module** *(Pending Q3)* | `Address` currently joins only `BranchAddress` and `WarehouseAddress`; `Customer` has no address table, and no Delivery Management / Fleetbase module exists in `src/modules/` or `prisma/schema.prisma`. | Clarify via Q3 whether to add `customer_addresses` + `shipment_trigger_stage` + `EventOutbox` Fleetbase integration hooks now vs. defer Fleetbase hooks entirely to a future Delivery module. |
| **C10** | **RBAC Key Naming Pattern** | `permissions.catalog.ts` uses 3 segments (`module.resource.action`), while Prompt `8.1` includes 2-segment (`sales_channels.view`) and 4-segment (`sales_channels.inventory.allocations.view`) strings. | Support exact `Permission.key` strings requested in Prompt 8.1 (`module = sales_channels`, normalized `resource` like `core`, `settings`, `listings`, `pricing`, `inventory_allocations`, `integrations`, `orders`, `reports`, preserving exact `key` values) verified against `src/modules/rbac` validators during Phase 2. |

---

## 6. Phased Implementation Plan (Awaiting Approval Before Phase 2)

> **Gate**: Per project instructions, NO `.sql` migration, `prisma/schema.prisma` change, or `src/` edit begins until Q1–Q3 and this architecture plan are approved.

### Phase 2 — Database Schema, Constraints & RLS Migrations
- Author incremental SQL migrations + synchronized Prisma 7 models covering:
  - `sales_channel_types` + idempotent default seeds (8 core channel types)
  - `sales_channels`, `sales_channel_settings`, `sales_channel_order_settings`
  - `sales_channel_listings` (with partial unique indexes & publish timestamps)
  - `sales_channel_price_lists` / extended `price_list_assignments` (per Q1)
  - `sales_channel_fulfillment_locations`, `sales_channel_inventory_policies`, `sales_channel_inventory_allocations`
  - `payment_methods` (per Q2) + `sales_channel_payment_methods`
  - `sales_channel_integrations`, `sales_channel_integration_secrets`, `sales_channel_integration_logs`, `sales_channel_external_mappings`, `sales_channel_audit_logs`
  - Additive `sales_channel_id` FKs + backfill on `pos_terminals`, `sales_orders`, `sales_invoices`, `sales_returns`, `payment_transactions`
  - RLS policies using existing `current_company_id()`, `has_branch_scope()`, `has_warehouse_scope()`, `has_permission()`, zero-client-access `USING (FALSE)` on `sales_channel_integration_secrets`, and RBAC seeding (`modules`, `screens`, `permissions`, default role grants)

### Phase 3 — Backend Services, Zod Schemas & Server API (`src/modules/sales-channels/`)
- Create Zod schemas synchronized with DB constraints + pure domain calculators/validators (`inventory-policy-calculator.service.ts`, `listing-eligibility.service.ts`, `channel-encryption.service.ts`)
- Implement modular services:
  - `SalesChannelService` (CRUD, lifecycle deactivation guard, history check)
  - `SalesChannelSettingsService` (settings & order rules validation)
  - `SalesChannelListingService` (product/variant resolution, approval gate, bulk publish/unpublish/suspend)
  - `SalesChannelPricingService` (price list validation, currency check, resolver bridge)
  - `SalesChannelFulfillmentService` (branch/warehouse validation, default & priority resolution)
  - `SalesChannelInventoryService` (`SHARED` / `ALLOCATED` / `PRIORITY_BASED` sellable calculation, soft allocation caps, zero negative stock invariant)
  - `SalesChannelPaymentMethodService` (method configuration & checkout guard)
  - `SalesChannelIntegrationService` & `SalesChannelExternalMappingService` (encrypted credential rotation, idempotent order import, retry queue, SKU/order mapping)
  - `SalesChannelReportsService` (revenue, AOV, returns, promo/price list impact, sync health metrics, CSV/Excel/PDF export payloads)
- Wire additive integrations into existing modules (`PosPricingService`, `SalesOrderService`, `SalesInvoiceService`, `PromotionCalculationService` / `ConditionEvaluatorService`, `EventOutbox`)

### Phase 4 — Frontend UI Screens (`src/modules/sales-channels/components/` + Routes)
- Deliver all 12 screens using TanStack Start/Router, TanStack Query, TanStack Table + shadcn/ui + Tailwind 4, Zustand, `react-hook-form` + Zod, Framer Motion, `lucide-react`, `i18next`, and Error Boundaries:
  1. Sales Channels List (`status`, `channel_type`, search, metrics summary, activate/deactivate)
  2. Create / Edit Sales Channel Wizard
  3. Sales Channel Overview Dashboard
  4. Channel Settings & Order Rules Form
  5. Channel Products & Variants Listings (single + bulk publish/unpublish/suspend, overrides)
  6. Channel Price Lists Assignment (priority, default, effective windows, currency validation)
  7. Channel Fulfillment Locations (Branches & Warehouses matrix with priority & defaults)
  8. Channel Inventory Policy & Allocations Console
  9. Channel Payment Methods Configuration
  10. External Integrations Console (connection status, masked credentials, manual sync, error logs)
  11. External Product & Order Mappings Queue
  12. Channel Performance Reports & Analytics (interactive charts, comparison matrix, export)

### Phase 5 — External Adapters, Security Hardening & Event Hooks
- Implement AES-256-GCM authenticated encryption utility for integration secrets, webhook signature verification scaffolding, retry backoff mechanics, and outbox shipment-stage events (per Q3).

### Phase 6 — Automated Testing & Final Verification
- Build comprehensive Vitest test suites:
  - Inventory availability unit & concurrency stress tests (`SHARED`, `ALLOCATED`, `PRIORITY_BASED`, strict `available >= 0` across simultaneous checkouts)
  - Listing approval enforcement & bulk publish/unpublish tests
  - Price list default conflict & currency mismatch tests
  - Idempotent webhook/order import & unmapped SKU exception tests
  - Payment method & channel status (`INACTIVE`) checkout rejection tests
  - RBAC permission + branch/warehouse data scope + RLS credential isolation checks

