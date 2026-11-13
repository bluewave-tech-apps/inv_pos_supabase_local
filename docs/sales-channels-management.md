# Feature 015: Omnichannel Sales Channels Management

Comprehensive technical architecture, database design, security model, and API reference for the Sales Channels Management module.

---

## 1. Architectural Overview

The **Sales Channels Management Module** (`src/modules/sales-channels`) acts as the single source of truth and commercial governance plane across all customer touchpoints:
- **POS Terminals**: Brick-and-mortar checkout with automatic `salesChannelId` attribution, price lists, and local receipt printing.
- **E-Commerce & Mobile Apps**: Native and headless online storefronts with customer address books, guest checkout controls, and real-time stock availability.
- **B2B Portals**: Account-restricted channels with credit term checks and tiered wholesale price lists.
- **External Marketplaces**: Amazon, Noon, Shopify, WooCommerce, Salla, Zid, and custom webhooks with encrypted credentials, automated catalog/price/inventory push, and webhook order ingestion.

### Non-Negotiable Invariants
1. **Unconditional Non-Negative Stock (`allow_negative_stock = FALSE`)**:
   Physical or sellable stock may **never** drop below zero under any channel configuration or race condition. Central and local reservations are serialized deterministically (`inventory_item_id ASC, warehouse_id ASC`).
2. **Zero-Trust Credentials**:
   Integration credentials are encrypted at rest with AES-256-GCM (`INTEGRATION_ENCRYPTION_KEY_V<n>`), write-only via client forms, masked in all read responses (`keyHint = ••••1234` or `null`), and protected by Supabase RLS `USING (FALSE)` against PostgREST reads.
3. **Immutable Audit Governance**:
   All lifecycle state transitions, dual-control approvals, and configuration changes are recorded in `sales_channel_audit_logs`, protected at the database level by PostgreSQL trigger `trg_sc_audit_logs_immutable` prohibiting `UPDATE` and `DELETE`.
4. **Dual-Control Maker-Checker Approval**:
   Sensitive actions (`SALES_CHANNEL_ACTIVATE`, `BULK_PUBLISH_LISTINGS`) respect active `ApprovalPolicy` rules. Self-approval is strictly forbidden (`maker !== checker`).

---

## 2. Database Schema & Data Model

The module introduces 17 relational tables and 12 enums in PostgreSQL:

| Table | Purpose |
|---|---|
| `sales_channel_types` | Canonical & custom channel classifications (`POS`, `E_COMMERCE`, etc.). |
| `sales_channels` | Master channel registry with lifecycle statuses (`DRAFT`, `PENDING_APPROVAL`, `ACTIVE`, `SUSPENDED`, `ARCHIVED`). |
| `sales_channel_settings` | Operational rules (guest checkout, currency, language, min/max orders). |
| `sales_channel_order_settings` | Commercial execution settings (reservation policy, expiry minutes, shipment stage). |
| `sales_channel_price_lists` | Priority-ordered price list assignments per channel. |
| `sales_channel_fulfillment_locations` | Priority-ordered warehouse & branch dispatch sources. |
| `sales_channel_inventory_policies` | Pooling strategy (`SHARED`, `ALLOCATED`, `PRIORITY_BASED`), safety buffers, and caps. |
| `sales_channel_inventory_allocations` | Explicit variant quantity reservations per warehouse. |
| `sales_channel_payment_methods` | Allowed canonical tender types (`CASH`, `CARD`, `CREDIT`, etc.) per channel. |
| `sales_channel_listings` | Product & variant catalog publishing and pricing/title overrides. |
| `sales_channel_integrations` | External marketplace connection settings & sync schedule. |
| `sales_channel_integration_secrets` | AES-256-GCM encrypted marketplace API credentials. |
| `sales_channel_integration_logs` | Structured sync history, throughput, and sanitized error traces. |
| `sales_channel_external_mappings` | Deterministic entity mappings (`PRODUCT`, `VARIANT`, `ORDER`). |
| `sales_channel_approval_requests` | Maker-checker dual-control approval staging. |
| `sales_channel_audit_logs` | Immutable audit trail with sensitive credential redaction. |
| `customer_addresses` | Omnichannel customer billing & shipping address book. |

---

## 3. RBAC & Data Scope Model

The module enforces 40 granular permissions across 13 roles:

### Core Roles & Typical Permissions
- **`super_admin`**: Wildcard access across all channels, settings, and secrets.
- **`channel_manager`**: Full administrative access over channel lifecycle, listings, pricing, and fulfillment.
- **`product_manager`**: Catalog & variant publishing (`sales_channels.listings.*`); blocked from pricing, allocations, and integration secrets.
- **`pricing_manager`**: Price list assignments (`sales_channels.pricing.*`); blocked from inventory and secrets.
- **`warehouse_manager`**: Fulfillment warehouse prioritization and allocation previews strictly scoped to authorized warehouses.
- **`integration_manager`**: External marketplace credentials, mapping queue, and sync retries (`sales_channels.integrations.*`).
- **`cashier`**: POS terminal operator; holds `0/40` administrative permissions and is blocked from modifying channel configuration.

### Evaluation Order (Fail-Closed)
1. **Employment Status**: If `employee.status !== 'ACTIVE'`, deny all access immediately and emit security audit event.
2. **Explicit User Overrides**: `DENY` override unconditionally takes precedence over role permissions.
3. **Role Permissions**: Matches required permission key against effective roles.
4. **Data Scope**: Filters queries and mutations by `allowedBranchIds` and `allowedWarehouseIds`.

---

## 4. API Endpoint Catalog

### REST & Webhook Endpoints
- `GET /api/sales-channels` - List channels with filters & pagination.
- `POST /api/sales-channels` - Create a new channel (or queue for approval).
- `GET /api/sales-channels/:channelId` - Retrieve channel details, settings, and policies.
- `PUT /api/sales-channels/:channelId` - Update channel identity and localization.
- `DELETE /api/sales-channels/:channelId` - Delete unused draft channel (guarded against historical orders).
- `POST /api/sales-channels/:channelId/activate` - Activate channel (or create approval request).
- `POST /api/sales-channels/:channelId/deactivate` - Deactivate channel.
- `GET /api/sales-channels/:channelId/listings` - List catalog publications with search & filters.
- `POST /api/sales-channels/:channelId/listings` - Create or update listing overrides.
- `POST /api/sales-channels/:channelId/listings/bulk` - Chunked bulk publish/unpublish/suspend (up to 500 items).
- `GET /api/sales-channels/:channelId/price-lists` - List assigned price lists.
- `POST /api/sales-channels/:channelId/price-lists` - Assign price list.
- `GET /api/sales-channels/:channelId/fulfillment-locations` - List fulfillment warehouse priorities.
- `POST /api/sales-channels/:channelId/fulfillment-locations` - Assign fulfillment warehouse.
- `GET /api/sales-channels/:channelId/inventory-policy` - Retrieve inventory pooling policy.
- `PUT /api/sales-channels/:channelId/inventory-policy` - Update inventory pooling policy.
- `GET /api/sales-channels/:channelId/inventory-allocations` - List explicit variant allocations.
- `POST /api/sales-channels/:channelId/inventory-allocations` - Save inventory allocation.
- `GET /api/sales-channels/:channelId/payment-methods` - List allowed payment tender types.
- `PUT /api/sales-channels/:channelId/payment-methods` - Update allowed payment methods.
- `GET /api/sales-channels/:channelId/integrations` - List external marketplace connectors.
- `POST /api/sales-channels/:channelId/integrations` - Register marketplace connector with encrypted secrets.
- `POST /api/sales-channels/:channelId/integrations/:id/test` - Test remote connection.
- `POST /api/sales-channels/:channelId/integrations/:id/sync` - Trigger catalog, price, inventory, or order sync.
- `POST /api/sales-channels/:channelId/webhooks/orders` - Hardened inbound order webhook (HMAC-SHA256 + $\pm 300\text{s}$ replay defense).
- `GET /api/sales-channels/reports` - Multi-warehouse scoped KPIs and comparative reports.
- `GET /api/sales-channels/reports/export` - Export reports in CSV or JSON format.
- `GET /api/sales-channels/audit-logs` - Query immutable audit trail with secret redaction.

---

## 5. External Marketplace Integrations & Webhook Defense

### Cryptographic Security
1. **AES-256-GCM Vaulting**: Credentials stored in `sales_channel_integration_secrets` are encrypted using authenticated AES-256-GCM with unique 12-byte initialization vectors (`iv`), 16-byte authentication tags (`auth_tag`), and versioned keys (`encryption_key_version`).
2. **Partial-Update Preservation**: When saving integration settings without providing `credentials`, existing encrypted secrets remain intact without re-encryption.

### Inbound Webhook Replay & Idempotency Defense
1. **Raw Body HMAC-SHA256**: Authenticates payload signature against webhook secret using `crypto.timingSafeEqual` in constant time.
2. **Timestamp Window ($\pm 300\text{s}$)**: Rejects timestamps older or newer than 5 minutes to prevent replay attacks.
3. **Deterministic Idempotency**: Indexed unique constraint on `(sales_channel_id, entity_type, external_entity_id)` ensures concurrent or repeated webhook deliveries produce exactly 1 `SalesOrder` and 1 `StockReservation`.

---

## 6. Performance Benchmarks

- **`SC-004` (Bulk Catalog Publishing)**: 500 product/variant listings validated and published in **`~690ms`** (threshold $\le 5\text{s}$).
- **`SC-007` (Operational Analytics & BI Queries)**: 30-day multi-report aggregated queries across orders, invoices, returns, and sync health execute in **`~180ms`** (threshold $\le 2\text{s}$).
- **Streaming Export**: CSV and JSON report exports generate in **`~11ms`** (threshold $\le 1\text{s}$).
