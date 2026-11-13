# Database Design & Data Model: Sales Channels Management Module

**Feature**: `015-sales-channels-management` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)  
**Resolved Clarifications**: Consolidates channel pricing onto extended `price_list_assignments` (`Q1: Option A`), adds canonical `payment_methods` table (`Q2: Option A`), and adds `customer_addresses` + `shipment_trigger_stage` + `EventOutbox` hooks (`Q3: Option A`).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    Company ||--o{ SalesChannelType : configures_types
    Company ||--o{ SalesChannel : owns_channels
    Currency ||--o{ SalesChannel : default_currency
    SalesChannelType ||--o{ SalesChannel : classifies
    Employee ||--o{ SalesChannel : created_updated_by

    SalesChannel ||--|| SalesChannelSettings : general_settings
    SalesChannel ||--|| SalesChannelOrderSettings : order_settings
    SalesChannel ||--|| SalesChannelInventoryPolicy : inventory_policy
    SalesChannel ||--o{ SalesChannelInventoryAllocation : optional_allocations
    Warehouse ||--o{ SalesChannelInventoryAllocation : allocated_from
    ProductVariant ||--o{ SalesChannelInventoryAllocation : allocated_sku

    SalesChannel ||--o{ SalesChannelListing : publishes
    Product ||--o{ SalesChannelListing : catalog_product
    ProductVariant ||--o{ SalesChannelListing : catalog_variant

    SalesChannel ||--o{ PriceListAssignment : assigned_price_lists
    PriceList ||--o{ PriceListAssignment : assigns_pricing

    SalesChannel ||--o{ SalesChannelFulfillmentLocation : routes_fulfillment
    Branch ||--o{ SalesChannelFulfillmentLocation : fulfillment_branch
    Warehouse ||--o{ SalesChannelFulfillmentLocation : fulfillment_warehouse

    Company ||--o{ PaymentMethodCatalog : owns_tenders
    SalesChannel ||--o{ SalesChannelPaymentMethod : permits_tenders
    PaymentMethodCatalog ||--o{ SalesChannelPaymentMethod : channel_tender

    SalesChannel ||--o{ SalesChannelIntegration : integrates_external
    SalesChannelIntegration ||--|| SalesChannelIntegrationSecret : isolated_secrets
    SalesChannelIntegration ||--o{ SalesChannelIntegrationLog : sync_logs
    SalesChannel ||--o{ SalesChannelExternalMapping : maps_entities
    SalesChannel ||--o{ SalesChannelApprovalRequest : holds_approvals
    SalesChannel ||--o{ SalesChannelAuditLog : records_audit

    Customer ||--o{ CustomerAddress : has_addresses
    Address ||--o{ CustomerAddress : references_address
    AddressType ||--o{ CustomerAddress : address_kind

    SalesChannel ||--o{ PosTerminal : terminal_channel
    SalesChannel ||--o{ SalesOrder : order_channel
    SalesChannel ||--o{ SalesInvoice : invoice_channel
    SalesChannel ||--o{ SalesReturn : return_channel
    SalesChannel ||--o{ PaymentTransaction : payment_channel
```

---

## 2. New PostgreSQL Enums (12 Total)

- **`SalesChannelStatus`**: `'DRAFT'`, `'ACTIVE'`, `'INACTIVE'`, `'SUSPENDED'`, `'ARCHIVED'`
- **`SalesChannelListingStatus`**: `'DRAFT'`, `'PUBLISHED'`, `'UNPUBLISHED'`, `'SUSPENDED'`
- **`SalesChannelInventoryPolicyType`**: `'SHARED'`, `'ALLOCATED'`, `'PRIORITY_BASED'`
- **`SalesChannelReservationPolicy`**: `'RESERVE_ON_CHECKOUT'`, `'RESERVE_ON_CONFIRMATION'`, `'MANUAL_RESERVATION'`, `'NONE'`
- **`SalesChannelShipmentTriggerStage`**: `'MANUAL'`, `'ON_ORDER_CONFIRMATION'`, `'ON_PAYMENT_CAPTURED'`, `'ON_PACKING_COMPLETED'`, `'ON_INVOICE_POSTED'`
- **`SalesChannelConnectionStatus`**: `'DISCONNECTED'`, `'CONNECTED'`, `'ERROR'`, `'EXPIRED'`, `'DISABLED'`
- **`SalesChannelSyncStatus`**: `'IDLE'`, `'RUNNING'`, `'SUCCESS'`, `'PARTIAL_FAILURE'`, `'FAILED'`
- **`SalesChannelSyncDirection`**: `'INBOUND'`, `'OUTBOUND'`, `'BIDIRECTIONAL'`
- **`SalesChannelSyncJobType`**: `'CATALOG_PUSH'`, `'PRICE_PUSH'`, `'INVENTORY_PUSH'`, `'ORDER_IMPORT'`, `'WEBHOOK_ORDER'`, `'CONNECTION_TEST'`
- **`SalesChannelMappingEntityType`**: `'PRODUCT'`, `'VARIANT'`, `'ORDER'`
- **`SalesChannelApprovalOperationType`**: `'ACTIVATE_CHANNEL'`, `'SUSPEND_CHANNEL'`, `'BULK_PUBLISH_LISTINGS'`, `'ALLOCATION_OVERRIDE'`
- **`SalesChannelApprovalStatus`**: `'PENDING'`, `'APPROVED'`, `'REJECTED'`, `'EXPIRED'`, `'CANCELLED'`

*(Existing enums `PaymentMethod`, `PriceListScopeType`, `PromotionChannelType`, `ProductStatus`, and `StockReservationReferenceType` remain unchanged and reused in full.)*

---

## 3. New Normalized Tables (17 Total)

All new tables include complete PostgreSQL `COMMENT ON TABLE` and `COMMENT ON COLUMN` metadata, UUID PKs (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`), `company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT`, audit attribution, and `updated_at` maintenance triggers.

### 3.1 `sales_channel_types`
Allows defining additional channel types without schema migrations; keeps marketplace providers (`Amazon`, `Noon`, `Shopify`, etc.) outside channel types.
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`, FK $\to$ `companies.id`)
- `code` (`VARCHAR(40) NOT NULL`) — unique `(company_id, code)`: pre-seeded with `POS`, `E_COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, `DIRECT_SALES`
- `name` (`VARCHAR(100) NOT NULL`), `name_ar` (`VARCHAR(100)`)
- `description` (`TEXT`)
- `is_system` (`BOOLEAN NOT NULL DEFAULT FALSE`)
- `default_is_internal` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `promotion_channel_map` (`PromotionChannelType NULL`) — maps cleanly to existing `promotions` engine (`POS`, `ONLINE_STORE`, `MOBILE_APP`, `B2B_WHOLESALE`, `DIRECT_SALES`, `ALL`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)

### 3.2 `sales_channels`
Authoritative Sales Channel master record.
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`, FK $\to$ `companies.id`)
- `channel_type_id` (`UUID NOT NULL`, FK $\to$ `sales_channel_types.id ON DELETE RESTRICT`)
- `code` (`VARCHAR(50) NOT NULL`) — normalized uppercase unique per `(company_id, code)`
- `name` (`VARCHAR(150) NOT NULL`), `name_ar` (`VARCHAR(150)`)
- `description` (`TEXT`)
- `status` (`SalesChannelStatus NOT NULL DEFAULT 'DRAFT'`)
- `is_internal` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `default_currency_id` (`SMALLINT NOT NULL`, FK $\to$ `currencies.id ON DELETE RESTRICT`)
- `created_by` (`BIGINT NULL`, FK $\to$ `employees.id ON DELETE SET NULL`)
- `updated_by` (`BIGINT NULL`, FK $\to$ `employees.id ON DELETE SET NULL`)
- `deactivated_at` (`TIMESTAMPTZ(6) NULL`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
- **Indexes & Constraints**: `UNIQUE (company_id, code)`, `UNIQUE (id, company_id)` (composite FK target for child tables), `INDEX (company_id, status, channel_type_id)`.
- **Deletion Protection**: `BEFORE DELETE` trigger + FK `ON DELETE RESTRICT` on transactional tables block deleting any channel referenced by orders, invoices, returns, POS terminals, payments, or external mappings.

### 3.3 `sales_channel_settings`
Canonical 1:1 commercial configuration per channel (`UNIQUE (sales_channel_id)`).
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`)
- `sales_channel_id` (`UUID NOT NULL`, unique composite FK `(sales_channel_id, company_id)`)
- `allow_guest_checkout` (`BOOLEAN NOT NULL DEFAULT FALSE`)
- `require_customer` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `allow_discount` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `allow_returns` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `allow_backorders` (`BOOLEAN NOT NULL DEFAULT FALSE`) — only applies to authorized channels without creating negative physical stock
- `minimum_order_amount` (`DECIMAL(18, 4) NULL`)
- `maximum_order_amount` (`DECIMAL(18, 4) NULL`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
- **Constraints**:
  - `CHECK (NOT (allow_guest_checkout AND require_customer))`
  - `CHECK (minimum_order_amount IS NULL OR minimum_order_amount >= 0)`
  - `CHECK (maximum_order_amount IS NULL OR maximum_order_amount >= 0)`
  - `CHECK (minimum_order_amount IS NULL OR maximum_order_amount IS NULL OR minimum_order_amount <= maximum_order_amount)`

### 3.4 `sales_channel_order_settings`
Canonical 1:1 order workflow & fulfillment settings per channel (`UNIQUE (sales_channel_id)`); **zero duplication** of `require_customer` or `allow_guest_checkout`.
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`)
- `sales_channel_id` (`UUID NOT NULL`, unique composite FK `(sales_channel_id, company_id)`)
- `require_payment_before_confirmation` (`BOOLEAN NOT NULL DEFAULT FALSE`)
- `reservation_policy` (`SalesChannelReservationPolicy NOT NULL DEFAULT 'RESERVE_ON_CONFIRMATION'`)
- `reservation_expiry_minutes` (`INT NOT NULL DEFAULT 30`) — `CHECK (reservation_expiry_minutes >= 1 AND reservation_expiry_minutes <= 43200)`
- `allow_partial_fulfillment` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `allow_order_cancellation` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `auto_confirm_orders` (`BOOLEAN NOT NULL DEFAULT FALSE`)
- `shipment_trigger_stage` (`SalesChannelShipmentTriggerStage NOT NULL DEFAULT 'ON_ORDER_CONFIRMATION'`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)

### 3.5 `sales_channel_listings`
Controls which products and individual variants are available per channel without duplicating Product Catalog entities.
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`)
- `sales_channel_id` (`UUID NOT NULL`, composite FK `(sales_channel_id, company_id)`)
- `product_id` (`BIGINT NOT NULL`, FK $\to$ `products.id ON DELETE RESTRICT`)
- `product_variant_id` (`BIGINT NULL`, FK $\to$ `product_variants.id ON DELETE RESTRICT`)
- `external_product_id` (`VARCHAR(150) NULL`)
- `external_sku` (`VARCHAR(150) NULL`)
- `display_name` (`VARCHAR(255) NULL`)
- `description_override` (`TEXT NULL`)
- `listing_status` (`SalesChannelListingStatus NOT NULL DEFAULT 'DRAFT'`)
- `published_at` (`TIMESTAMPTZ(6) NULL`)
- `unpublished_at` (`TIMESTAMPTZ(6) NULL`)
- `created_by` (`BIGINT NULL`), `updated_by` (`BIGINT NULL`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
- **Indexes & Integrity**:
  - `CREATE UNIQUE INDEX uq_channel_listings_product_level ON sales_channel_listings (sales_channel_id, product_id) WHERE product_variant_id IS NULL;`
  - `CREATE UNIQUE INDEX uq_channel_listings_variant_level ON sales_channel_listings (sales_channel_id, product_variant_id) WHERE product_variant_id IS NOT NULL;`
  - `INDEX idx_channel_listings_lookup ON sales_channel_listings (company_id, sales_channel_id, listing_status);`
  - `BEFORE INSERT OR UPDATE` trigger verifying: (a) `product.company_id = NEW.company_id`; (b) if `product_variant_id IS NOT NULL`, `variant.product_id = NEW.product_id` and `variant.company_id = NEW.company_id`; (c) when transitioning to `PUBLISHED`, `product.status = 'ACTIVE'` and `product.deleted_at IS NULL` (and `variant.is_active = TRUE` when set).

### 3.6 `sales_channel_fulfillment_locations`
Connects channels N:M to authorized Branches & Warehouses.
- `id` (`UUID`, PK)
- `company_id` (`BIGINT NOT NULL`)
- `sales_channel_id` (`UUID NOT NULL`, composite FK `(sales_channel_id, company_id)`)
- `branch_id` (`BIGINT NOT NULL`, FK $\to$ `branches.id ON DELETE RESTRICT`)
- `warehouse_id` (`BIGINT NOT NULL`, FK $\to$ `warehouses.id ON DELETE RESTRICT`)
- `priority` (`SMALLINT NOT NULL DEFAULT 100 CHECK (priority >= 1)`)
- `is_default` (`BOOLEAN NOT NULL DEFAULT FALSE`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`)
- `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
- **Indexes & Constraints**:
  - `UNIQUE (sales_channel_id, branch_id, warehouse_id)`
  - `CREATE UNIQUE INDEX uq_channel_default_fulfillment ON sales_channel_fulfillment_locations (sales_channel_id) WHERE is_default = TRUE AND is_active = TRUE;`
  - `BEFORE INSERT OR UPDATE` trigger validating that the referenced `branch` and `warehouse` belong to `company_id`, `warehouse.status = 'ACTIVE'`, and either `warehouse.is_central = TRUE` (requiring explicit company or warehouse scope authorization at the API layer), `warehouse.branch_id = NEW.branch_id`, or a valid approved active entry exists in `warehouse_service_branches` (`approval_status = 'APPROVED' AND is_active = TRUE`).

### 3.7 `sales_channel_inventory_policies` & `sales_channel_inventory_allocations`
Controls channel sellable calculation over centralized `StockBalance` (zero duplicate balance tables).
- **`sales_channel_inventory_policies`** (`UNIQUE (sales_channel_id)`):
  - `id` (`UUID`, PK)
  - `company_id` (`BIGINT NOT NULL`)
  - `sales_channel_id` (`UUID NOT NULL`, composite FK `(sales_channel_id, company_id)`)
  - `inventory_policy` (`SalesChannelInventoryPolicyType NOT NULL DEFAULT 'SHARED'`)
  - `safety_stock` (`DECIMAL(18, 4) NOT NULL DEFAULT 0 CHECK (safety_stock >= 0)`)
  - `buffer_quantity` (`DECIMAL(18, 4) NOT NULL DEFAULT 0 CHECK (buffer_quantity >= 0)`)
  - `max_sellable_quantity` (`DECIMAL(18, 4) NULL CHECK (max_sellable_quantity IS NULL OR max_sellable_quantity >= 0)`)
  - `allow_negative_stock` (`BOOLEAN NOT NULL DEFAULT FALSE CHECK (allow_negative_stock = FALSE)`)
  - `updated_by` (`BIGINT NULL`), `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
- **`sales_channel_inventory_allocations`** *(Optional per-channel/warehouse/variant soft ceiling for `ALLOCATED` or `PRIORITY_BASED` policies)*:
  - `id` (`UUID`, PK)
  - `company_id` (`BIGINT NOT NULL`)
  - `sales_channel_id` (`UUID NOT NULL`, composite FK `(sales_channel_id, company_id)`)
  - `warehouse_id` (`BIGINT NOT NULL`, FK $\to$ `warehouses.id`)
  - `product_variant_id` (`BIGINT NOT NULL`, FK $\to$ `product_variants.id`)
  - `allocated_quantity` (`DECIMAL(18, 4) NOT NULL CHECK (allocated_quantity >= 0)`)
  - `priority` (`SMALLINT NOT NULL DEFAULT 100 CHECK (priority >= 1)`)
  - `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`)
  - `created_by` (`BIGINT NULL`), `updated_by` (`BIGINT NULL`), `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
  - `UNIQUE (sales_channel_id, warehouse_id, product_variant_id)`

### 3.8 `payment_methods` & `sales_channel_payment_methods` *(Decision Q2 Option A)*
- **`payment_methods`** (Canonical master catalog mapped 1:1 to `PaymentMethod` enum per company):
  - `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `code` (`PaymentMethod NOT NULL`), `name` (`VARCHAR(100) NOT NULL`), `name_ar` (`VARCHAR(100)`), `is_system` (`BOOLEAN NOT NULL DEFAULT TRUE`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `supports_refund` (`BOOLEAN NOT NULL DEFAULT TRUE`), `requires_reference` (`BOOLEAN NOT NULL DEFAULT FALSE`), `created_at`, `updated_at` (`TIMESTAMPTZ(6)`). `UNIQUE (company_id, code)`.
- **`sales_channel_payment_methods`**:
  - `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NOT NULL`), `payment_method_id` (`UUID NOT NULL`, FK $\to$ `payment_methods.id ON DELETE RESTRICT`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `priority` (`SMALLINT NOT NULL DEFAULT 100`), `created_at`, `updated_at` (`TIMESTAMPTZ(6)`).
  - `UNIQUE (sales_channel_id, payment_method_id)`.

### 3.9 External Marketplace Integrations, Encrypted Secrets, Sync Logs & Entity Mappings
- **`sales_channel_integrations`**:
  - `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NOT NULL`)
  - `provider` (`VARCHAR(60) NOT NULL` — e.g., `AMAZON`, `NOON`, `SHOPIFY`, `WOOCOMMERCE`, `SALLA`, `ZID`, `WHATSAPP`, `CUSTOM_WEBHOOK`)
  - `external_account_id` (`VARCHAR(150) NOT NULL`), `external_store_id` (`VARCHAR(150) NULL`)
  - `connection_status` (`SalesChannelConnectionStatus NOT NULL DEFAULT 'DISCONNECTED'`)
  - `last_sync_at` (`TIMESTAMPTZ(6) NULL`), `last_sync_status` (`SalesChannelSyncStatus NOT NULL DEFAULT 'IDLE'`)
  - `sync_settings` (`JSONB NOT NULL DEFAULT '{}'`) — non-secret toggles (auto-import orders, sync interval, webhook URL metadata)
  - `created_by`, `updated_by`, `created_at`, `updated_at`
  - `UNIQUE (sales_channel_id, provider, external_account_id)`
- **`sales_channel_integration_secrets`** *(Strictly isolated zero-client-access table)*:
  - `id` (`UUID`, PK), `integration_id` (`UUID NOT NULL UNIQUE`, FK $\to$ `sales_channel_integrations.id ON DELETE CASCADE`), `company_id` (`BIGINT NOT NULL`), `encrypted_payload` (`TEXT NOT NULL` — AES-256-GCM envelope `v<keyVersion>:<12B random CSPRNG IV base64>:<16B authTag base64>:<ciphertext base64>`), `encryption_key_version` (`SMALLINT NOT NULL DEFAULT 1`), `key_hint` (`VARCHAR(16) NULL` — `'••••' + last 4 chars` only when source secret length $\ge 8$, `NULL` otherwise), `rotated_at` (`TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()`), `rotated_by` (`BIGINT NULL`)
- **`sales_channel_external_mappings`**:
  - `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NOT NULL`)
  - `entity_type` (`SalesChannelMappingEntityType NOT NULL`) — `PRODUCT | VARIANT | ORDER`
  - `internal_entity_id` (`BIGINT NOT NULL`) — `products.id`, `product_variants.id`, or `sales_orders.id`
  - `external_entity_id` (`VARCHAR(150) NOT NULL`)
  - `external_reference` (`VARCHAR(200) NULL`)
  - `created_at`, `updated_at` (`TIMESTAMPTZ(6)`)
  - `UNIQUE (sales_channel_id, entity_type, external_entity_id)` *(Guarantees external order webhook idempotency and external SKU uniqueness!)*
  - `UNIQUE (sales_channel_id, entity_type, internal_entity_id)` *(1:1 active mapping per channel for PRODUCT/VARIANT/ORDER)*
- **`sales_channel_integration_logs`**:
  - `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NOT NULL`), `integration_id` (`UUID NOT NULL`, FK $\to$ `sales_channel_integrations.id ON DELETE CASCADE`), `job_type` (`SalesChannelSyncJobType`), `direction` (`SalesChannelSyncDirection`), `status` (`SalesChannelSyncStatus`), `external_entity_id` (`VARCHAR(150) NULL`), `items_total` (`INT`), `items_succeeded` (`INT`), `items_failed` (`INT`), `retry_count` (`SMALLINT DEFAULT 0`), `error_code` (`VARCHAR(80) NULL`), `error_message` (`TEXT NULL`), `error_details` (`JSONB NULL`), `started_at`, `completed_at`.

### 3.10 `sales_channel_approval_requests`, `sales_channel_audit_logs` & `customer_addresses`
- **`sales_channel_approval_requests`** *(Decoupled dual-control approval hold table mirroring `pos_action_approvals`)*:
  `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NOT NULL`, composite FK `(sales_channel_id, company_id)`), `branch_id` (`BIGINT NULL`), `warehouse_id` (`BIGINT NULL`), `approval_policy_id` (`UUID NULL`, FK $\to$ `approval_policies.id ON DELETE SET NULL`), `operation_type` (`SalesChannelApprovalOperationType NOT NULL`), `reference_entity_type` (`VARCHAR(60) NOT NULL`), `reference_entity_id` (`VARCHAR(100) NOT NULL`), `requested_payload` (`JSONB NOT NULL`), `requested_by_employee_id` (`BIGINT NOT NULL`, FK $\to$ `employees.id ON DELETE RESTRICT`), `approver_employee_id` (`BIGINT NULL`, FK $\to$ `employees.id ON DELETE SET NULL`), `status` (`SalesChannelApprovalStatus NOT NULL DEFAULT 'PENDING'`), `reason` (`TEXT NOT NULL`), `decision_notes` (`TEXT NULL`), `requested_at` (`TIMESTAMPTZ(6) DEFAULT NOW()`), `decided_at` (`TIMESTAMPTZ(6) NULL`), `expires_at` (`TIMESTAMPTZ(6) NULL`), `applied_at` (`TIMESTAMPTZ(6) NULL`). `CHECK (approver_employee_id IS NULL OR approver_employee_id <> requested_by_employee_id)` when `allow_self_approval = FALSE`; indexes on `(company_id, status, requested_at)` and `(sales_channel_id, status)`.
- **`sales_channel_audit_logs`**: `id` (`UUID`, PK), `company_id` (`BIGINT NOT NULL`), `sales_channel_id` (`UUID NULL`, FK `ON DELETE RESTRICT`), `branch_id` (`BIGINT NULL`), `warehouse_id` (`BIGINT NULL`), `actor_employee_id` (`BIGINT NULL`), `entity_type` (`VARCHAR(60) NOT NULL`), `entity_id` (`VARCHAR(80) NOT NULL`), `action` (`VARCHAR(60) NOT NULL`), `previous_values` (`JSONB NULL` — strict secret redaction enforced), `new_values` (`JSONB NULL` — strict secret redaction enforced), `metadata` (`JSONB NULL`), `created_at` (`TIMESTAMPTZ(6) DEFAULT NOW()`). *(Zero UPDATE/DELETE allowed via RLS + `BEFORE UPDATE OR DELETE` PostgreSQL trigger `prevent_sales_channel_audit_log_mutation()`).*
- **`customer_addresses`** *(Decision Q3 Option A — reuses `addresses` & `address_types`)*:
  `id` (`BIGINT`, PK), `company_id` (`BIGINT NOT NULL`), `customer_id` (`BIGINT NOT NULL`, FK $\to$ `customers.id ON DELETE CASCADE`), `address_id` (`BIGINT NOT NULL`, FK $\to$ `addresses.id ON DELETE RESTRICT`), `address_type_id` (`SMALLINT NOT NULL`, FK $\to$ `address_types.id`), `label` (`VARCHAR(80)`), `recipient_name` (`VARCHAR(120)`), `recipient_phone` (`VARCHAR(30)`), `is_default` (`BOOLEAN NOT NULL DEFAULT FALSE`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `created_at`, `updated_at`. Partial unique default index on `(customer_id) WHERE is_default = TRUE AND is_active = TRUE`.

---

## 4. Additive Non-Breaking Extensions to Existing Tables

| Existing Table | Column / Index Addition | Purpose & Backfill Strategy |
|---|---|---|
| `price_list_assignments` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT`, `is_default BOOLEAN NOT NULL DEFAULT FALSE` | Connects Pricing (`012`) cleanly to canonical Sales Channels (`Q1: Option A`); partial `btree_gist` exclusion constraint ensures at most one active `is_default = TRUE` per channel in overlapping `[valid_from, valid_to]` periods; backfill matches existing `scope_type = 'SALES_CHANNEL'` string targets (`POS`, etc.) to seeded company channels and updates BOTH `sales_channel_id` and `target_id = sales_channel_id::text` so `PriceListAssignmentService.getCandidateAssignmentsForContext` (`targetId: context.salesChannelId`) resolves channel UUID lookups seamlessly. |
| `pos_terminals` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT` | Links every terminal explicitly to its company's internal POS `sales_channels` record so `PosPricingService` stops hardcoding `'POS'` and passes canonical channel UUIDs while keeping `sales_channel VARCHAR(30)` synced. |
| `sales_orders` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT`, `external_order_id VARCHAR(150) NULL`, `order_source VARCHAR(40) NULL`, `fulfillment_location_id UUID NULL`, `shipping_address_id BIGINT NULL REFERENCES addresses(id)`, `delivery_method_code VARCHAR(50) NULL` | Retains immutable channel attribution (`idx_sales_orders_channel`) + external order reference + Q3 delivery address without touching existing order totals/status engines. Partial unique `(sales_channel_id, external_order_id) WHERE external_order_id IS NOT NULL`. |
| `sales_invoices` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT` | Immutable channel attribution on posted invoices for fast channel BI & reporting; backfilled cleanly from existing `sales_channel` code. |
| `sales_returns` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT` | Preserves originating channel attribution on returns & return rate analytics. |
| `payment_transactions` | `sales_channel_id UUID NULL REFERENCES sales_channels(id) ON DELETE RESTRICT` | Preserves tender breakdown per sales channel cleanly. |

---

## 5. Supabase RLS, Write Posture & Security Matrix

All 17 new tables enable Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`). Matching Feature 014 (`pos`), the `authenticated` (and `anon`) PostgreSQL roles have **zero direct `INSERT / UPDATE / DELETE` RLS policies** across all channel tables (fail-closed at PostgREST against direct browser mutations); all mutations execute strictly through server-side APIs (`service_role` / Prisma inside `$transaction`) after `SalesChannelAuthService` verifies `Employee.status = 'ACTIVE'`, active RBAC permissions, `DENY` overrides, branch/warehouse scopes, and `ApprovalPolicy` dual-control:

| Table | `service_role` | `authenticated` (`SELECT`) | `authenticated` (`INSERT / UPDATE / DELETE`) |
|---|---|---|---|
| Company-scoped channel types & config: `sales_channel_types`, `sales_channels`, `sales_channel_settings`, `sales_channel_order_settings`, `sales_channel_listings`, `sales_channel_inventory_policies`, `payment_methods`, `sales_channel_payment_methods`, `sales_channel_integrations`, `sales_channel_external_mappings`, `sales_channel_integration_logs` | Full access | `company_id = public.current_company_id()` AND mapped `public.has_permission(...)` (e.g., `sales_channels.view` / `.settings.view` for types) | **DENIED** (zero `authenticated` write policies; server-side APIs only enforcing composite `company_id` + RBAC + scope checks, e.g., `sales_channels.settings.update` for custom channel types with `is_system = TRUE` immutable) |
| Scoped operational: `sales_channel_fulfillment_locations`, `sales_channel_inventory_allocations` | Full access | `company_id = public.current_company_id()` AND (`public.has_warehouse_scope(warehouse_id)` / `public.has_branch_scope(branch_id)`) AND respective `.view` permission | **DENIED** (server-side APIs enforce company + `has_warehouse_scope` + `has_branch_scope` + `WarehouseServiceBranch`/`Warehouse.isCentral` + `sales_channels.fulfillment.*` / `sales_channels.inventory.allocations.*`) |
| `sales_channel_approval_requests` | Full access | `company_id = public.current_company_id()` AND (`public.has_permission('sales_channels.view')` AND (`requested_by_employee_id = public.current_employee_id()` OR holds the active policy `required_permission_key`)) + optional branch/warehouse scope | **DENIED** (server-side approval service enforces active `ApprovalPolicy`, SoD `requested_by_employee_id != approver_employee_id`, `allow_self_approval = FALSE`, and atomic `ApprovalAction` write) |
| `sales_channel_integration_secrets` | Full access | **DENIED** (`USING (FALSE)`) | **DENIED** (`WITH CHECK (FALSE)`) — strictly zero client exposure |
| `sales_channel_audit_logs` | `SELECT`, `INSERT` only | `company_id = public.current_company_id()` AND `public.has_permission('sales_channels.audit_logs.view')` (filtered by branch/warehouse scope when non-null) | **IMMUTABLE** (`UPDATE` / `DELETE` denied by zero RLS write policies + `BEFORE UPDATE OR DELETE` PostgreSQL trigger `prevent_sales_channel_audit_log_mutation()`) |
| `customer_addresses` | Full access | `company_id = public.current_company_id()` AND (`public.has_permission('customers.customer.view')` OR `public.has_permission('sales_channels.orders.view')`) | **DENIED** (server-side sales/customer/channel APIs only) |

### 6. Database Cross-Table Tenant Triggers, Negative Stock & Non-Deletable FK Guards

1. **Cross-Table Tenant (`company_id`) Integrity**: Composite unique indexes `(id, company_id)` on `sales_channels`, `payment_methods`, `sales_channel_integrations`, `sales_channel_listings`, `sales_channel_external_mappings`, and `customer_addresses` combined with `BEFORE INSERT OR UPDATE` PostgreSQL triggers validate that every cross-referenced `sales_channel_id`, `branch_id`, `warehouse_id`, `product_id`, `product_variant_id`, `price_list_id`, `payment_method_id`, `customer_id`, `customer_address_id`, `sales_order_id`, and `sales_order_line_id` belongs to the exact same `company_id`.
2. **Negative Stock & Negative Override Prevention**: `sales_channel_inventory_policies` enforces `CHECK (allow_negative_stock = FALSE)` and `CHECK (max_reserved_percent >= 0 AND max_reserved_percent <= 100)`; allocations enforce `CHECK (allocated_qty >= 0 AND reserved_qty >= 0 AND buffer_qty >= 0)`. Overselling/negative overrides are unconditionally rejected at schema, Zod contract, and service transaction levels.
3. **Non-Deletable Reference Guards (`ON DELETE RESTRICT`)**: Foreign keys from `sales_orders.sales_channel_id`, `price_list_assignments.sales_channel_id`, `pos_terminals.sales_channel_id`, `sales_channel_listings.sales_channel_id`, `sales_channel_fulfillment_locations`, `sales_channel_inventory_allocations`, `sales_channel_payment_methods`, `sales_channel_integrations`, `sales_channel_external_mappings`, `sales_channel_audit_logs`, `sales_channel_approval_requests`, and `sales_orders.shipping_address_id` / `billing_address_id` use `ON DELETE RESTRICT` (soft-disable via `status = 'ARCHIVED'` / `is_active = FALSE` only when no active orders or enabled integrations exist).

