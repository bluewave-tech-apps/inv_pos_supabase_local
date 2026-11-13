# Feature Specification: Sales Channels Management Module

**Feature Branch**: `015-sales-channels-management`  
**Created**: 2026-11-13  
**Status**: Draft  
**Input**: User description: "Sales Channels Management Module within the existing single-company Inventory & POS ERP system covering channel definitions, extensible channel types, product/variant listings, pricing, fulfillment branches/warehouses, shared/allocated/priority inventory policies, payment methods, order settings, external marketplace integrations and mappings, POS/Customer/Promotions/Orders/Invoices/Returns/Delivery orchestration, RBAC/audit security, and channel analytics."

## Clarifications

### Session 2026-11-13

- Q: How should channel Price List assignments be owned and stored (FR-016)? → A: Option A — Store channel price list assignments directly inside the existing unified Price List Assignment mechanism (`price_list_assignments`), extended with `sales_channel_id` linkage, single-active-default guards, and currency compatibility validation.
- Q: Should Payment Methods be modeled as a shared master catalog or raw tender codes (FR-023)? → A: Option A — Introduce a shared company-scoped `payment_methods` master catalog seeded idempotently from existing ERP tender types (`CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`, `GIFT_CARD`, `OTHER`) so each channel links canonical payment method records with display names, fees, ordering, and availability rules.
- Q: How should Customer Delivery Addresses and Fleetbase shipment integration hooks be handled before a Delivery module exists (FR-028)? → A: Option A — Introduce normalized `customer_addresses`, configurable per-channel `shipment_trigger_stage` settings, and non-PII `sales_channels.order.ready_for_shipment` `EventOutbox` domain events ready for downstream Delivery/Fleetbase consumers while deferring the concrete Fleetbase transport adapter to the Delivery module.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sales Channel Registry, Types & Core Settings (Priority: P1)

As a Commercial Operations Manager, I want to define and configure all company sales channels—across POS, E-Commerce, Mobile App, External Marketplaces, B2B Wholesale, Social Commerce, Call Center, and Direct Sales—in a centralized registry with channel-specific business and order rules so that every downstream sale operates under unified, auditable commercial governance without creating siloed systems.

**Why this priority**: The Sales Channel registry and its configuration policies form the foundational identity and rule boundary required before products, price lists, warehouses, payment methods, POS terminals, or orders can attach to any channel.

**Acceptance Scenarios**:

1. **Given** an authorized administrator in the single-company workspace, **When** they create a new sales channel with a unique channel code, name, supported channel type, default currency, internal/external classification, and initial business/order settings, **Then** the channel is saved in `ACTIVE` (or `DRAFT`) status, linked to an extensible channel type definition, and recorded in the immutable audit log with creator identity and timestamp.
2. **Given** an existing sales channel with historical sales orders or invoices, **When** an administrator attempts to hard-delete the channel, **Then** the system blocks permanent deletion, preserves all historical channel references on orders, invoices, returns, and payments, and allows only deactivation (`INACTIVE` or `SUSPENDED`).
3. **Given** an `INACTIVE` or `SUSPENDED` sales channel, **When** any internal checkout, POS transaction, or external marketplace order import targets that channel, **Then** the system rejects the new transaction with a clear channel-unavailable reason while still permitting read-only reporting and authorized return/refund processing for past orders.
4. **Given** an administrator registering a new custom channel type (e.g., `WHOLESALE_PORTAL` or `LIVE_COMMERCE`) alongside the 8 core types, **When** they configure the new channel type entry without altering system structure, **Then** new channels can immediately adopt that channel type, and marketplace providers (such as Amazon or Noon) remain configured cleanly as external integration providers rather than top-level channel types.

---

### User Story 2 - Centralized Product & Variant Channel Listings (Priority: P1)

As a Merchandising Manager, I want to control which centralized products and individual product variants are published to each sales channel—with optional channel-specific display names, descriptions, and external SKU identifiers—so that each channel exposes an accurate, approved assortment without duplicating master catalog items.

**Why this priority**: Channel selling cannot happen cleanly until merchants control per-channel product/variant visibility, channel content overrides, and approval compliance using the single centralized catalog.

**Acceptance Scenarios**:

1. **Given** an active and approved product with multiple variants in the centralized Product Catalog, **When** the manager publishes selected variants to an online channel with custom display names and descriptions, **Then** channel listings are created referencing the authoritative product and variant SKUs, leaving the master catalog unchanged and preventing duplicate listings for the same channel and variant.
2. **Given** a product in `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, or `INACTIVE` status when product approval governance is active, **When** a user attempts to set its channel listing to `PUBLISHED`, **Then** the system blocks publication and informs the user that only active and approved catalog items can be published.
3. **Given** an external marketplace listing that previously held an `external_product_id` and `external_sku`, **When** the manager unpublishes (`UNPUBLISHED`) or suspends (`SUSPENDED`) the listing and later republishes it, **Then** the system records `unpublished_at` / `published_at` timestamps and preserves the external product references across state transitions.
4. **Given** a list of 100 eligible catalog products/variants, **When** the manager executes a bulk publish or bulk unpublish action for a target channel, **Then** all valid items transition atomically or report per-item eligibility outcomes without corrupting existing channel listings.

---

### User Story 3 - Channel Pricing, Fulfillment Locations, Inventory Policies & Payment Methods (Priority: P1)

As an Operations & Finance Lead, I want to assign price lists, fulfillment branches/warehouses, strict non-negative inventory availability policies, and allowed payment methods to each sales channel so that every channel sells at valid currencies/prices, fulfills from authorized stock locations without overselling, and accepts only permitted payment tender types.

**Why this priority**: Pricing integrity, real-time centralized inventory protection (zero negative stock), branch/warehouse routing, and approved tender control are essential commercial safeguards before taking any channel live.

**Acceptance Scenarios**:

1. **Given** a sales channel with a default currency, **When** the finance user assigns a compatible active Price List with priority and effective date range (setting it as default if desired), **Then** the assignment is stored without duplicating price list records, conflicting overlapping defaults on the same channel are rejected, and checkout/quote resolution respects the company's existing price specificity hierarchy (Customer > Customer Group > POS Terminal > Store > Branch > Sales Channel > Company Default).
2. **Given** an `ACTIVE` branch and authorized company warehouses (branch-local or shared central warehouse), **When** the operations user assigns multiple fulfillment locations to a channel with explicit priorities and a single default location (and assigns the same warehouse to multiple channels), **Then** fulfillment routing follows priority order cleanly and validates every branch-warehouse relationship.
3. **Given** centralized stock with `On Hand = 50` and `Reserved = 10` (`Available = 40`), **When** an E-Commerce channel applies an `ALLOCATED` inventory policy reserving an allocation cap of `15` units with `safety_stock = 3` and `buffer_quantity = 2`, **Then** the E-Commerce channel reports at most `10` sellable units (respecting caps and buffers), central `Stock Balance` rows remain single-source and unduplicated, total allocations across channels cannot exceed allocatable central inventory, and any attempt to enable negative stock on a channel is unconditionally rejected.
4. **Given** a channel configured with active payment methods (e.g., `CARD` and `MOBILE_WALLET` enabled; `CASH` disabled) and priority ordering, **When** a customer checks out on that channel, **Then** only active channel payment methods are offered and accepted during payment capture.

---

### User Story 4 - Cross-Module Sales Execution (POS, Orders, Customers, Promotions & Returns) (Priority: P1)

As a Sales Associate or Automated Order Flow, I want transactions originating from POS terminals, B2B reps, call centers, or online channels to seamlessly share customers, apply channel-eligible promotions/coupons, enforce channel order/credit rules, reserve and deduct centralized inventory, and retain channel attribution through invoicing, returns, and refunds.

**Why this priority**: Commercial value depends on unified end-to-end execution across POS, Sales Orders, Customers, Promotions, Inventory Reservations, Invoices, and Payments without breaking existing operational workflows.

**Acceptance Scenarios**:

1. **Given** a physical customer record in Customer Management who previously purchased via a POS terminal, **When** the same customer places an E-Commerce or B2B order, **Then** the existing customer master record is reused (no duplicate customer created), customer-specific pricing, customer-group rules, and B2B credit limit validations apply seamlessly, and guest checkout succeeds only if `allow_guest_checkout` is enabled and `require_customer` is disabled on that channel.
2. **Given** a POS terminal assigned to an employee, branch, warehouse, and POS sales channel, **When** the cashier rings up an order, **Then** the terminal resolves pricing and channel-eligible promotions under its configured POS channel, applies terminal-permitted payment methods intersected with channel rules, and stamps both the transaction and generated sales invoice with the POS sales channel reference.
3. **Given** a promotion or coupon restricted to `E-COMMERCE` and `MOBILE_APP` channels, **When** an order is evaluated on a `POS` or `CALL_CENTER` channel, **Then** the Promotions engine rejects or withholds that promotion while applying company-wide or matching-channel promotions accurately.
4. **Given** an `E-COMMERCE` order placed under a channel configured with `require_payment_before_confirmation = false`, `reservation_policy = RESERVE_ON_CONFIRMATION` (or `RESERVE_ON_CHECKOUT`), `reservation_expiry_minutes = 30`, and `allow_partial_fulfillment = true`, **When** the reservation expires unpaid or the order is cancelled, **Then** centralized stock reservations release automatically back into central `Available Stock`, and when an eligible return is processed (`allow_returns = true`), stock returns to the authorized warehouse and refunds execute via Payments with original channel attribution.

---

### User Story 5 - External Marketplace Integrations, Sync Jobs & Mapping Queue (Priority: P2)

As an Integration Administrator, I want to configure external marketplace/storefront connections (such as Amazon, Noon, Shopify, or social commerce providers) with securely encrypted credentials, external entity mappings, idempotent order imports, and automated/manual sync monitoring so that external channel sales stay synchronized with internal ERP inventory and orders safely.

**Why this priority**: External marketplaces unlock omnichannel growth but require isolated credential protection, strict SKU/order mapping, and idempotency before going live in production.

**Acceptance Scenarios**:

1. **Given** a `MARKETPLACE` channel configured for an external provider (e.g., Noon or Amazon), **When** an administrator saves API tokens or client secrets, **Then** sensitive credentials are encrypted and excluded from ordinary client-readable queries (displaying only masked indicators), while non-sensitive connection metadata (`provider`, `external_account_id`, `external_store_id`, `connection_status`, `last_sync_at`, `last_sync_status`) remains visible to authorized operators.
2. **Given** a published channel listing mapped in external entity mappings (`PRODUCT`/`VARIANT`), **When** centralized stock changes or an operator triggers a catalog/inventory push, **Then** the channel computes sellable quantity per its inventory policy (`shared`, `allocated`, or `priority_based`, always >= 0), updates the external platform, and logs structured sync results.
3. **Given** an incoming external order webhook or scheduled polling batch, **When** the exact same `external_entity_id` order arrives twice within the same channel integration, **Then** the uniqueness constraint and idempotency pipeline process the first order cleanly into the Sales Orders workflow and safely acknowledge/deduplicate the replay without creating duplicate orders or duplicate stock reservations.
4. **Given** an incoming external order containing an unmapped `external_sku` or missing product mapping, **When** ingestion runs, **Then** the system flags the sync failure in the integration log and mapping exception queue for operator resolution without leaving half-committed orders or corrupting inventory balances.

---

### User Story 6 - Channel Access Control, Audit Governance & Channel Performance Analytics (Priority: P3)

As an Audit & Business Intelligence Stakeholder, I want all sales channel configuration and operational actions restricted by granular RBAC and branch/warehouse data scopes, tracked in immutable audit logs, and summarized in omnichannel sales and sync health analytics so that management maintains strict compliance and commercial visibility.

**Why this priority**: Governance, branch/warehouse data scoping, auditability, and comparative channel BI complete enterprise readiness once core operational flows are established.

**Acceptance Scenarios**:

1. **Given** a branch manager assigned scope limited to Branch A and Warehouse A1, **When** they open Sales Channels Fulfillment or Channel Sales Reports, **Then** they view and manage fulfillment assignments and order metrics strictly within their authorized branches/warehouses (unless granted company-wide scope or explicit override permissions).
2. **Given** a user lacking `sales_channels.integrations.update` or `sales_channels.integrations.sync` (or explicitly denied via user-level override, having an inactive employee status, an expired role assignment, or lacking required branch/warehouse scope), **When** they attempt to modify marketplace credentials or trigger sync, **Then** server-side authorization fails closed, blocks the action, and writes immutable denial audit records (`SecurityAuditLog` and `sales_channel_audit_logs`) cleanly.
3. **Given** orders, invoices, returns, discounts, and marketplace sync jobs executed over a selected date range, **When** an authorized user views Channel Performance Reports, **Then** they can compare gross/net revenue, order count, average order value, return rate, fulfillment status, top products per channel, promotion/price-list attribution, and integration sync error rates, and export reports in CSV, Excel, or PDF formats.

---

### Edge Cases

- **Concurrent Last-Unit Checkout Across Multiple Channels**: When two channels share centralized stock (`Available = 1`) and two customers submit orders simultaneously, centralized atomic stock reservation ensures exactly one order succeeds while the second receives an out-of-stock rejection (or authorized backorder ONLY when `allow_backorders` is enabled without creating negative stock).
- **Negative Stock Policy Override Attempt**: Even if a store or warehouse master record permits emergency overrides, attempting to enable negative stock in any sales channel inventory policy or allowing channel checkout to push physical available stock below zero MUST fail validation unconditionally.
- **Unapproved or Deactivated Product Mid-Lifecycle**: If an active product already listed as `PUBLISHED` is deactivated, archived, or placed back under approval review (`PENDING_APPROVAL`/`INACTIVE`) in the centralized Product Catalog, new checkouts on that channel are blocked automatically until the catalog item becomes active/approved again, without deleting external SKU mappings.
- **Currency Mismatch on Price List Assignment**: Assigning a Price List whose currency differs from the channel's configured `default_currency_id` is rejected unless multi-currency conversion rules explicitly validate compatibility.
- **Overlapping Default Price Lists or Fulfillment Locations**: Setting a second Price List as `is_default = true` for an overlapping effective date window (or setting a second default warehouse for the same channel) either rejects the conflict or requires explicit atomic replacement so checkout never encounters ambiguous defaults.
- **Allocation Exceeding Allocatable Stock**: When decreasing central stock (via manual adjustment, transfer, or reservation) causes total channel allocations to exceed current central available inventory, sellable channel quantity dynamically caps at available central stock minus higher-priority commitments (`min(allocated_remaining, central_available)`), never over-promising stock.
- **Duplicate External Webhook Replay & Partial Mapping Failure**: Concurrent duplicate delivery of the same external marketplace order ID returns deterministic idempotency without double-reserving stock; multi-line external orders with one invalid SKU reject or park atomically in the failure/exception queue without partial reservation leaks.
- **Deleting Channels or Branches With Historical Activity**: Deactivating a warehouse, branch, or sales channel preserves every historical Sales Order, Sales Invoice, Sales Return, Payment, Promotion Application, and Inventory Ledger attribution while immediately preventing new transactions or new fulfillment routing to inactive targets.
- **POS Offline/Channel Identity Consistency**: POS terminal sales must continue resolving against the terminal's configured POS sales channel and store/branch rules without broken references when channel configuration updates occur.
- **Settings Duplication & Conflict Guard**: Checkout identity rules (`allow_guest_checkout`, `require_customer`) maintain one canonical source of truth per channel; invalid combinations (e.g., `allow_guest_checkout = true` AND `require_customer = true`, or `minimum_order_amount > maximum_order_amount`) are rejected at save time.

## Requirements *(mandatory)*

### Functional Requirements

#### Channel Types, Registry & Lifecycle

- **FR-001**: The system MUST support an extensible Sales Channel Type registry pre-populated with `POS`, `E-COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, and `DIRECT_SALES`, allowing new channel types to be added via data/configuration without schema redesign.
- **FR-002**: External marketplace platforms (e.g., Amazon, Noon, Shopify, WooCommerce, Salla, Zid) MUST be modeled as external integration provider configurations linked to a Sales Channel rather than hardcoded channel types.
- **FR-003**: Each Sales Channel MUST belong to the single company context and capture unique `code`, `name`, `channel_type`, optional `description`, `status` (e.g., `ACTIVE`, `INACTIVE`, `SUSPENDED`), `is_internal` flag, `default_currency_id`, and creator/updater audit references (`created_at`, `updated_at`, `created_by`, `updated_by`).
- **FR-004**: Inactive or suspended channels MUST reject all new sales orders, POS transactions, checkouts, and external order imports, while keeping historical orders, invoices, returns, refunds, and reports accessible.
- **FR-005**: Channels referenced by any historical transaction (order, invoice, return, POS transaction, external mapping, or financial ledger record) MUST NOT be hard-deleted; operators may only deactivate or suspend them.

#### Channel Business & Order Settings

- **FR-006**: Each Sales Channel MUST maintain exactly one canonical general settings profile containing `allow_guest_checkout`, `require_customer`, `allow_discount`, `allow_returns`, `allow_backorders`, `minimum_order_amount`, and `maximum_order_amount`, enforcing logical consistency (`allow_guest_checkout` cannot coexist with mandatory `require_customer = true`; `minimum_order_amount <= maximum_order_amount`).
- **FR-007**: Each Sales Channel MUST maintain one canonical order-behavior settings profile containing `require_payment_before_confirmation`, `reservation_policy`, `reservation_expiry_minutes`, `allow_partial_fulfillment`, and `allow_order_cancellation`—without duplicating general channel setting fields.
- **FR-008**: All monetary, discount, tax, and order amount checks on a channel MUST enforce channel order rules at order creation and confirmation time (min/max order totals, guest vs. customer enforcement, discount permission, and tax compatibility with centralized Tax & Currency setup).

#### Product & Variant Channel Listings

- **FR-009**: The module MUST maintain channel listings (`DRAFT`, `PUBLISHED`, `UNPUBLISHED`, `SUSPENDED`) linking a Sales Channel to centralized Products and optionally specific Product Variants without duplicating master product records, SKUs, or UOM conversions.
- **FR-010**: The system MUST enforce uniqueness of listings per channel, product, and optional variant (supporting both product-level and independent variant-level publishing while verifying that every referenced variant belongs to its stated product).
- **FR-011**: Publishing a listing (`PUBLISHED`) MUST validate that the centralized Product (and Variant if applicable) is active and approved whenever product approval governance is active, recording `published_at` / `unpublished_at` timestamps automatically.
- **FR-012**: Listings MUST allow per-channel `display_name` and `description_override` overrides and preserve `external_product_id` and `external_sku` values across unpublish, suspend, and republish transitions.
- **FR-013**: Operators MUST be able to execute bulk publish, bulk unpublish, and bulk suspension operations across filtered sets of products/variants for a channel with transactional validation and detailed per-item results.

#### Channel Pricing Integration

- **FR-014**: The module MUST reuse the existing centralized Price Lists module and resolution hierarchy without creating a second independent pricing engine or duplicating price list items/tiers.
- **FR-015**: Administrators MUST be able to link Price Lists to Sales Channels with priority, default flag, and effective date range, validating currency compatibility with the channel's currency rules and preventing conflicting overlapping default Price List assignments on the same channel.
- **FR-016**: Channel Price List assignments MUST be stored directly inside the existing unified Price List Assignment mechanism—extended with explicit sales channel linkage, single-active-default enforcement across overlapping effective windows, and currency compatibility guards—without maintaining a second duplicate assignment store.

#### Channel Fulfillment Locations & Strict Non-Negative Inventory Policies

- **FR-017**: Each Sales Channel MUST support assigning one or more active Branches and Warehouses (including branch warehouses and central shared warehouses) with priority, default designation, and active flags, allowing many-to-many channel-warehouse relationships while validating that each warehouse exists, belongs to the company, and is authorized for the designated branch (or is shared centrally).
- **FR-018**: Channel fulfillment assignment MUST prevent conflicting multiple defaults per channel and respect branch/warehouse data scopes and service eligibility rules.
- **FR-019**: Each Sales Channel MUST maintain an inventory availability policy supporting `SHARED` (default), `ALLOCATED`, and `PRIORITY_BASED`, alongside safety stock, buffer quantity, maximum sellable quantity, and an enforced non-negative stock invariant.
- **FR-020**: Negative stock MUST ALWAYS remain strictly forbidden for all sales channels; the system MUST reject any configuration, order, reservation, or policy override that attempts to permit or cause negative sellable or physical stock.
- **FR-021**: The Sales Channels module MUST NEVER create separate per-channel stock balance ledgers; all sellable calculations MUST derive from centralized `Available Stock = On Hand - Reserved` (incorporating variant stock-tracking optionality and unit conversions). Optional `ALLOCATED` channel caps MUST never exceed total centralized allocatable stock across the channel's eligible warehouses.

#### Channel Payment Methods Integration

- **FR-022**: Each Sales Channel MUST configure which payment methods are permitted (`is_active`, display/execution priority) and validate checkout/payment requests against active channel payment methods.
- **FR-023**: The module MUST maintain a shared company-scoped payment methods master catalog (`payment_methods`) seeded idempotently from the ERP's canonical tender types (`CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`, `GIFT_CARD`, `OTHER`), and allow each sales channel to link canonical payment methods, customize display labels, set default/sort order, configure processing fees, and enforce enabled payment methods across order creation and external order import.

#### Cross-Module Integration (Customers, POS, Promotions, Orders, Invoices, Returns, Delivery)

- **FR-024**: Customer transactions across all channels MUST reuse the unified centralized Customer master without duplicating customers, enforcing channel guest-checkout rules, B2B credit policies (`credit_limit`, `allow_credit_sales`), customer groups, and delivery address capture where delivery applies.
- **FR-025**: POS terminals MUST associate with a Sales Channel (`POS` or designated internal channel), apply its channel pricing, payment methods, warehouse fulfillment policies, and promotion attribution while retaining channel references on every POS order, invoice, return, and refund.
- **FR-026**: Promotions & Coupons MUST respect the Sales Channel of the transaction, mapping channel identities seamlessly across both legacy promotion channel scopes and newly defined/configured channels without duplicating promotion engines.
- **FR-027**: Sales Orders, Sales Invoices, Sales Returns, Payment Transactions, and Refund Transactions MUST capture and retain immutable original Sales Channel references; order creation, reservation creation/expiry (`reservation_expiry_minutes`), partial fulfillment, cancellation, return intake, and refund settlement MUST delegate execution to the authoritative existing modules (Orders, Inventory/Stock Reservations, Invoicing, Payments).
- **FR-028**: The module MUST introduce structured customer delivery addresses (`customer_addresses`) linked to customers and channel orders, configurable per-channel `shipment_trigger_stage` settings (`NONE`, `ON_ORDER_CONFIRM`, `ON_ORDER_PAID`, `ON_PACKING`, `MANUAL`), and transactional emission of an integration-ready `sales_channels.order.ready_for_shipment` `EventOutbox` domain event containing strictly non-PII routing identifiers (`companyId`, `salesOrderId`, `salesChannelId`, `branchId`, `warehouseId`, `shippingAddressId`, `deliveryMethodCode`, `triggeredStage`, `triggeredAt`) for downstream Fleetbase/Delivery module consumption, while deferring the external Fleetbase API adapter to the Delivery module.

#### External Integrations, Mappings & Sync Operations

- **FR-029**: Marketplace and external channel integrations MUST track `provider`, `external_account_id`, `external_store_id`, `connection_status`, `last_sync_at`, and `last_sync_status`.
- **FR-030**: All sensitive integration credentials (API keys, client secrets, OAuth access/refresh tokens, webhook secrets) MUST be encrypted at rest using AES-256-GCM (unique random 96-bit CSPRNG IV per encryption, 128-bit auth tag, fail-closed 256-bit `INTEGRATION_ENCRYPTION_KEY` with versioned key-rotation support), stored separately in `sales_channel_integration_secrets` denied to all client roles, never exposed in plaintext by read APIs, client queries, logs, errors, or outbox events, returned solely as masked metadata (`hasCredentials`, `keyHint` as `••••` + last 4 characters when length ≥ 8 or `null`/generic mask for shorter secrets without revealing length/prefix), and preserve existing stored secrets whenever credential fields are omitted during partial updates unless explicitly cleared.
- **FR-031**: External entity mappings MUST link internal `PRODUCT`, `VARIANT`, and `ORDER` records to external platform identifiers and external SKU/order references with channel-scoped uniqueness constraints.
- **FR-032**: External order imports and inbound webhooks MUST authenticate every webhook request via HMAC-SHA256 signature verification (`X-Webhook-Signature` over raw request body using the integration's decrypted `webhookSecret` compared in constant time with `crypto.timingSafeEqual`), enforce replay protection (`X-Webhook-Timestamp` within a ±300-second tolerance window), validate that the sales channel is `ACTIVE` and the integration is connected/enabled (rejecting `DISABLED`/`EXPIRED`), enforce bounded request size (max 1 MB payload / max 500 order lines) and per-channel rate limiting hooks, and execute atomically inside a database transaction with `(sales_channel_id, entity_type = 'ORDER', external_entity_id)` deduplication—rolling back all partial order/reservation writes and routing sanitized unmapped-SKU, stock, or validation failures into `sales_channel_integration_logs` with manual retry support without creating duplicate orders or orphaned stock reservations.

#### Security, Approvals, Audit Trail & Analytics

- **FR-033**: Access to Sales Channels configuration, types, listings, pricing, inventory policies & allocations, fulfillment locations, payment methods, integrations, external order imports, approvals, reports/exports, and audit logs MUST be enforced fail-closed (requiring active `Employee.status = 'ACTIVE'`, unexpired active `EmployeeRoleAssignment`, and matching `COMPANY` / `BRANCH` / `WAREHOUSE` scope with explicit `DENY` overrides superseding grants) across all **40 canonical permission keys**:
  - General: `sales_channels.view`, `sales_channels.create`, `sales_channels.update`, `sales_channels.activate`, `sales_channels.deactivate`, `sales_channels.delete`
  - Settings & Types: `sales_channels.settings.view`, `sales_channels.settings.create`, `sales_channels.settings.update`
  - Listings: `sales_channels.listings.view`, `sales_channels.listings.create`, `sales_channels.listings.update`, `sales_channels.listings.publish`, `sales_channels.listings.unpublish`, `sales_channels.listings.bulk_publish`
  - Pricing: `sales_channels.pricing.view`, `sales_channels.pricing.manage`, `sales_channels.pricing.assign`, `sales_channels.pricing.remove`
  - Inventory: `sales_channels.inventory.view`, `sales_channels.inventory.manage`, `sales_channels.inventory.allocations.view`, `sales_channels.inventory.allocations.manage`
  - Fulfillment: `sales_channels.fulfillment.view`, `sales_channels.fulfillment.manage`, `sales_channels.fulfillment.assign_warehouse`
  - Payments: `sales_channels.payments.view`, `sales_channels.payments.manage`
  - Integrations & Orders: `sales_channels.integrations.view`, `sales_channels.integrations.create`, `sales_channels.integrations.update`, `sales_channels.integrations.delete`, `sales_channels.integrations.test`, `sales_channels.integrations.sync`, `sales_channels.integrations.logs.view`, `sales_channels.orders.view`, `sales_channels.orders.import`
  - Reports & Audit: `sales_channels.reports.view`, `sales_channels.reports.export`, `sales_channels.audit_logs.view`
  *(Note: Read-only catalog/price-list/branch/warehouse pickers inherit scoped lookup authorization or corresponding master view permissions, reports/exports filter multi-warehouse channels strictly to authorized user warehouse scopes, and all authorization denials record immutable audit entries.)*
- **FR-034**: Approval governance policies (decoupled from RBAC via `ApprovalPolicy`, `ApprovalAction`, and held `sales_channel_approval_requests` records) MUST enforce maker-checker dual-control (`allowSelfApproval = false`, requester ≠ approver) without mutating live channel/listing/allocation state while pending on sensitive operations (`SALES_CHANNEL_ACTIVATE`, `SALES_CHANNEL_SUSPEND`, `SALES_CHANNEL_BULK_PUBLISH`, `SALES_CHANNEL_ALLOCATION_OVERRIDE`) when active company/branch/warehouse approval workflows are configured.
- **FR-035**: All configuration edits, lifecycle state transitions, listing state changes, secret-redacted credential updates, allocation modifications, approval requests/decisions, RBAC/webhook authorization denials, and manual/automatic sync events MUST write immutable audit records (`sales_channel_audit_logs`, plus `SecurityAuditLog` for security/RBAC denials) with actor, timestamp, action, redacted before/after summary, and target entity, enforced as append-only (`SELECT` + `INSERT` only, `UPDATE`/`DELETE` blocked by DB trigger and RLS).
- **FR-036**: The module MUST provide operational dashboards and exportable analytical reports covering sales by channel, channel comparison, orders and revenue by branch/warehouse, top products by channel, return rates, discount/promotion impact, price list impact, and marketplace integration sync health.

### Key Entities *(include if feature involves data)*

- **Sales Channel Type**: Extensible classification registry (`POS`, `E-COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, `DIRECT_SALES`, plus custom company-added types) specifying behavioral defaults and internal/external capability traits.
- **Sales Channel**: Core commercial channel definition (`code`, `name`, `channel_type`, `description`, `status`, `is_internal`, `default_currency`, audit fields) serving as the immutable reference stamped on orders, invoices, POS terminals, and returns.
- **Sales Channel Settings**: Canonical 1:1 commercial rule profile (`allow_guest_checkout`, `require_customer`, `allow_discount`, `allow_returns`, `allow_backorders`, `minimum_order_amount`, `maximum_order_amount`).
- **Sales Channel Order Settings**: Canonical 1:1 fulfillment & order workflow policy (`require_payment_before_confirmation`, `reservation_policy`, `reservation_expiry_minutes`, `allow_partial_fulfillment`, `allow_order_cancellation`).
- **Sales Channel Listing**: Links a channel to a centralized `Product` and optional `ProductVariant` with channel `display_name`, `description_override`, `listing_status` (`DRAFT`, `PUBLISHED`, `UNPUBLISHED`, `SUSPENDED`), `published_at`/`unpublished_at`, and preserved `external_product_id` / `external_sku`.
- **Sales Channel Price List Assignment**: Links a channel to centralized `PriceList` rules with priority, single active default enforcement per effective period, and currency compatibility.
- **Sales Channel Fulfillment Location**: Many-to-many link mapping a channel to authorized `Branch` and `Warehouse` pairs with `priority`, `is_default`, and `is_active`.
- **Sales Channel Inventory Policy & Allocation**: Governs how a channel calculates sellable stock (`SHARED`, `ALLOCATED`, `PRIORITY_BASED`) with `safety_stock`, `buffer_quantity`, `max_sellable_quantity`, strictly enforced non-negative stock, and optional per-variant/warehouse allocation limits bounded by central allocatable inventory.
- **Sales Channel Payment Method**: Links a channel to enabled payment tender types (`is_active`, `priority`) reused from centralized payment configuration.
- **Sales Channel Integration & Encrypted Secrets**: Stores external platform connection status, provider metadata (`Amazon`, `Noon`, `Shopify`, etc.), sync timestamps, and strictly isolated encrypted credentials, paired with **Integration Sync Logs**.
- **Sales Channel External Mapping**: Uniquely maps internal `PRODUCT`, `VARIANT`, and `ORDER` identifiers to external platform IDs and references per channel integration.
- **Sales Channel Audit Log**: Immutable compliance trail recording structural, commercial, credential, and sync actions across all channel entities.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authorized commercial administrators can create and configure a fully operational sales channel (with type, settings, price list, fulfillment warehouse, payment method, and inventory policy) in under 5 minutes without code changes or database schema alterations.
- **SC-002**: 100% of orders, invoices, returns, refunds, and POS transactions created after channel enablement preserve their originating sales channel attribution, and 0% of channels with historical transactions can be permanently deleted.
- **SC-003**: Across concurrent multi-channel order load testing targeting shared centralized stock, 0% of transactions ever produce negative sellable or physical stock balances or exceed centralized allocatable inventory across `SHARED`, `ALLOCATED`, and `PRIORITY_BASED` policies.
- **SC-004**: Bulk catalog publishing validates 100% of product activation/approval rules and prevents 100% of duplicate `(channel, product, variant)` listings; bulk operations for 500 listings complete within 5 seconds.
- **SC-005**: Repeated or replayed external marketplace order deliveries referencing the same external order identifier result in 0% duplicate Sales Orders or duplicate stock reservations (100% idempotency).
- **SC-006**: 100% of integration secrets are encrypted at rest and never exposed in plaintext in client-facing API responses, UI payloads, or error logs; unauthorized cross-branch or unpermitted channel operations fail 100% of RBAC and scope checks.
- **SC-007**: Channel operational dashboards and comparative revenue/sync health reports load within 2 seconds for a standard 30-day window across up to 100,000 orders and export cleanly in CSV, Excel, and PDF formats.

## Assumptions

- **Single-Company Scope**: All sales channels operate within a single company organizational hierarchy while enforcing branch and warehouse data-scope restrictions per employee role.
- **Centralized System Ownership**: Product Catalog, Inventory Management (balances, ledger entries, and reservations), Price Lists, Customers, Promotions/Coupons, POS, Sales Orders, Invoices, Returns, and Payments remain the authoritative execution owners; Sales Channels acts strictly as the configuration and orchestration layer.
- **Inventory & Optional Variant Tracking**: Products without explicit variants and non-stockable/service items follow the existing centralized Product Catalog and Inventory Management rules (optional variants and per-variant tracking configuration); channel inventory policies apply stock checks only where inventory tracking is enabled while respecting strict non-negativity whenever stock is tracked.
- **Existing Branch & Warehouse Relationships**: Central warehouses and branch warehouses follow existing company/branch authorization and warehouse service-branch rules when validating fulfillment locations for a channel.
- **Backward Compatibility**: Existing POS, Sales Order, Sales Invoice, and Promotion workflows continue functioning without breaking existing open transactions while adopting canonical Sales Channel references during migration.
