# Tasks: Sales Channels Management Module

**Input**: Design documents from `specs/015-sales-channels-management/` (`spec.md`, `phase1-existing-system-analysis.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features `001`–`014` applied, `pnpm` installed, local Supabase PostgreSQL 15+ (`btree_gist`) running, Vitest 3 ready.  
**Tests**: Automated Vitest unit, integration, RBAC/ABAC/RLS security, concurrency (zero negative stock & webhook replay), and performance suites are explicitly required by `spec.md` (`SC-001`–`SC-007`, `checklists/security.md`) and included in every user story phase. Write story test tasks BEFORE or alongside implementation so failures prove requirement coverage before passing.  
**Organization**: Tasks are grouped by user story (`US1`–`US6`) in priority order (`P1` $\to$ `P2` $\to$ `P3`) so each increment is independently implementable and testable.

## Format: `[ID] [P?] [Story?] Description with file path`

- **[P]**: Can execute in parallel (distinct files, no dependency on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US6]`) included on user story phase tasks only (omitted in Setup, Foundational, and Polish phases)
- Every task specifies exact target file path(s).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the `sales-channels` module structure, TypeScript contracts/DTOs, modular Zod validation schemas synchronized with database constraints, `Decimal.js` availability math utilities, AES-256-GCM integration credential & redaction helper, outbox event definitions, and bilingual (`en`/`ar`) localization bundles.

- [X] T001 Initialize `sales-channels` module directories (`src/modules/sales-channels/{api,schemas,services,adapters,stores,components,types,utils}`) and barrel export in `src/modules/sales-channels/index.ts`
- [X] T002 [P] Create TypeScript domain types, enums, and DTO interfaces matching `contracts/` (including `SalesChannelApprovalRequestDto`, `MaskedIntegrationDto`) in `src/modules/sales-channels/types/sales-channels.types.ts`
- [X] T003 [P] Create modular Zod validation schemas synchronized with `specs/015-sales-channels-management/contracts/*.contract.ts` in `src/modules/sales-channels/schemas/sales-channels-core.schema.ts`, `src/modules/sales-channels/schemas/sales-channels-listings.schema.ts`, `src/modules/sales-channels/schemas/sales-channels-fulfillment.schema.ts`, and `src/modules/sales-channels/schemas/sales-channels-integrations.schema.ts`
- [X] T004 [P] Implement `Decimal.js` channel availability, soft-allocation cap, safety/buffer deduction, UOM conversion scaling, and non-negative clamp utilities in `src/modules/sales-channels/utils/inventory-policy-math.ts`
- [X] T005 [P] Implement built-in Node `crypto` AES-256-GCM authenticated encryption/decryption (random 12-byte CSPRNG IV per write, 16-byte AEAD tag, fail-closed `INTEGRATION_ENCRYPTION_KEY` + versioned `INTEGRATION_ENCRYPTION_KEY_V<n>` key rotation fallback), safe `keyHint` masking (`••••` + last 4 chars only when source length $\ge 8$, `null` otherwise), and recursive `redactSensitiveFields` sanitizer in `src/lib/security/integration-crypto.ts`
- [X] T006 [P] Register `sales_channel.*` and non-PII `sales_channel.order.ready_for_shipment` (`companyId`, reference IDs only) outbox domain event payload types in `src/lib/events/domain-events.ts`
- [X] T007 [P] Add bilingual `salesChannels.*` localization keys (all 12 UI screens, 10 detail tabs, channel statuses, policy/approval labels, validation errors) in `src/locales/en/sales-channels.json`, `src/locales/ar/sales-channels.json`, and wire namespace merging in `src/lib/i18n/index.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema design (`17` new models, `12` new enums, `6` extended existing models), SQL migrations, constraints, PostgreSQL integrity/immutability triggers, read-only `authenticated` Supabase RLS policies, RBAC permissions/screens/roles seeds, fail-closed channel authorization evaluator, dual-control approval engine, and redacted immutable audit trail service.

**⚠️ CRITICAL**: No user story work begins until this phase completes and Prisma Client types are regenerated.

- [X] T008 Update `prisma/schema.prisma` to add 12 new channel enums, 17 new models (`SalesChannelType`, `SalesChannel`, `SalesChannelSettings`, `SalesChannelOrderSettings`, `SalesChannelListing`, `SalesChannelFulfillmentLocation`, `SalesChannelInventoryPolicy`, `SalesChannelInventoryAllocation`, `PaymentMethodCatalog`, `SalesChannelPaymentMethod`, `SalesChannelIntegration`, `SalesChannelIntegrationSecret`, `SalesChannelIntegrationLog`, `SalesChannelExternalMapping`, `SalesChannelApprovalRequest`, `SalesChannelAuditLog`, `CustomerAddress`), and extend `PriceListAssignment`, `PosTerminal`, `SalesOrder`, `SalesInvoice`, `SalesReturn`, and `PaymentTransaction`
- [X] T009 Create SQL migration for `sales_channel_types` (seeded with `POS`, `E_COMMERCE`, `MOBILE_APP`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`, `CALL_CENTER`, `DIRECT_SALES`), `sales_channels` (`UNIQUE (id, company_id)` composite FK target), `sales_channel_settings`, `sales_channel_order_settings`, `updated_at` triggers, `is_system` immutable type guard, and channel deletion-protection trigger in `prisma/migrations/20261113200001_sales_channels_core_types_settings/migration.sql`
- [X] T010 Create SQL migration for `sales_channel_listings` (dual partial unique indexes for nullable variant + `product.company_id`/`variant.product_id`/active publish trigger), `sales_channel_fulfillment_locations` (single active default index + branch/warehouse/approved `warehouse_service_branches` (`approval_status = 'APPROVED'`) validation trigger), `sales_channel_inventory_policies` (`CHECK (allow_negative_stock = FALSE)`), and `sales_channel_inventory_allocations` in `prisma/migrations/20261113200002_sales_channels_listings_fulfillment_inventory/migration.sql`
- [X] T011 Create SQL migration for `payment_methods` (seeded from `PaymentMethod` enum), `sales_channel_payment_methods`, `sales_channel_integrations`, `sales_channel_integration_secrets`, `sales_channel_integration_logs`, `sales_channel_external_mappings`, `sales_channel_approval_requests`, `sales_channel_audit_logs` (plus `BEFORE UPDATE OR DELETE` immutability trigger `prevent_sales_channel_audit_log_mutation`), `customer_addresses`, cross-table `company_id` ownership triggers, and additive FKs + backfills on `price_list_assignments` (updating BOTH `sales_channel_id` and `target_id = sales_channel_id::text` + `btree_gist` default exclusion constraint), `pos_terminals`, `sales_orders`, `sales_invoices`, `sales_returns`, and `payment_transactions` in `prisma/migrations/20261113200003_sales_channels_payments_integrations_cross_links/migration.sql`
- [X] T012 Create SQL migration for complete `COMMENT ON TABLE` / `COMMENT ON COLUMN` documentation, Supabase RLS policies (`current_company_id()`, `has_branch_scope()`, `has_warehouse_scope()`, `has_permission()`, `customers.customer.view` on `customer_addresses`, fail-closed read-only `FOR SELECT` posture with ZERO `authenticated` write policies across all 17 tables, zero client access `USING (FALSE)` on `sales_channel_integration_secrets`, append-only `sales_channel_audit_logs`), and RBAC `modules` / `screens` / `permissions` / `roles` SQL seeds in `prisma/migrations/20261113200004_sales_channels_rls_comments_rbac_seed/migration.sql`
- [X] T013 Apply migrations and regenerate Prisma Client TypeScript definitions (`pnpm prisma migrate deploy` and `pnpm prisma generate`) verified against `prisma/schema.prisma`
- [X] T014 [P] Register all 40 canonical `sales_channels.*` permissions (`moduleKey: 'sales_channels'`, explicit `{ resource, action }`, zero duplication of `sales.*` keys) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T015 [P] Register all 12 Sales Channels UI screens and permission guards in `src/modules/rbac/registry/screens.registry.ts`
- [X] T016 [P] Map 7 existing roles (`super_admin`, `sales_manager`, `branch_manager`, `inventory_manager`, `pos_supervisor`, `cashier`, `auditor`) and add 6 new channel role templates (`company_admin`, `channel_manager`, `product_manager`, `pricing_manager`, `warehouse_manager`, `integration_manager`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T017 Implement `SalesChannelAuthService` (fail-closed `Employee.status === 'ACTIVE'` & company check, active assignment date-window check, `DENY`-override precedence across `COMPANY`/`BRANCH`/`WAREHOUSE` scopes, SoD check, and dual denial logging to `SecurityAuditLog` & `sales_channel_audit_logs`) in `src/modules/sales-channels/services/sales-channel-auth.service.ts`
- [X] T018 [P] Implement `SalesChannelApprovalService` (`ApprovalPolicy` resolution by company/branch/warehouse & `documentType`, `sales_channel_approval_requests` pending-hold persistence without live mutation, strict dual-control `allowSelfApproval = FALSE`, atomic `ApprovalAction` write & callback execution) in `src/modules/sales-channels/services/sales-channel-approval.service.ts` (depends on T013)
- [X] T019 [P] Implement `SalesChannelAuditService` (secret-redacted immutable `sales_channel_audit_logs` writer via `redactSensitiveFields`, `SecurityAuditLog` bridge, and non-PII `stageEventInOutbox` wrapper) in `src/modules/sales-channels/services/sales-channel-audit.service.ts` (depends on T005, T006, T013)

**Checkpoint**: Database schema (`17` models, `12` enums), triggers, RLS policies, RBAC registry, fail-closed auth guard, dual-control approval service, and immutable redacted audit infrastructure complete. User story phases can now proceed.

---

## Phase 3: User Story 1 - Sales Channel Registry, Types & Core Settings (Priority: P1) 🎯 MVP

**Goal**: Full lifecycle CRUD for Sales Channels and extensible Sales Channel Types, activation/deactivation/suspension rules (with `ApprovalPolicy` pending-hold support), non-deletable historical channel protection, and canonical general business & order-workflow settings management.

**Independent Test**: Register a custom channel type without schema changes (`is_system = false` while verifying system types cannot be altered), create an `E_COMMERCE` channel with unique code and default currency, configure non-conflicting general and order settings, verify `ApprovalPolicy` holds activation when configured (and rejects self-approval), deactivate an unused/used channel confirming new checkouts fail while historical links persist, and verify deleting a channel linked to transactions fails with `CHANNEL_HAS_HISTORICAL_TRANSACTIONS`.

### Tests for User Story 1

- [X] T020 [P] [US1] Create Vitest unit and integration tests covering channel type extensibility, `is_system` guard, unique code validation, lifecycle transitions, `ApprovalPolicy` dual-control pending hold (`ACTIVATE_CHANNEL`/`SUSPEND_CHANNEL`), historical deletion protection, and settings/order-rules validation in `src/test/sales-channels/sales-channels-core.spec.ts`

### Implementation for User Story 1

- [X] T021 [US1] Implement `SalesChannelService` (list/filter/paginate, get detail, create with default settings/order/policy initialization, update, activate/deactivate/suspend via `SalesChannelApprovalService`, safe historical delete guard, custom channel types CRUD) in `src/modules/sales-channels/services/sales-channel.service.ts` (depends on T017, T018, T019)
- [X] T022 [US1] Implement `SalesChannelSettingsService` (1:1 general settings + 1:1 order rules validation, guest vs. customer exclusivity, min/max amount bounds, reservation expiry & `shipment_trigger_stage` settings) in `src/modules/sales-channels/services/sales-channel-settings.service.ts` (depends on T021)
- [X] T023 [US1] Implement TanStack `createServerFn` APIs and REST endpoints (`/api/sales-channels`, `/types`, `/approvals`, `/approvals/$approvalId/decide`, `/$channelId`, `/$channelId/settings`, `/$channelId/activate`, `/$channelId/deactivate`) in `src/modules/sales-channels/api/sales-channels-core.api.ts`, `src/routes/api/sales-channels/index.ts`, `src/routes/api/sales-channels/types.ts`, `src/routes/api/sales-channels/approvals.ts`, `src/routes/api/sales-channels/approvals/$approvalId/decide.ts`, `src/routes/api/sales-channels/$channelId.ts`, `src/routes/api/sales-channels/$channelId/settings.ts`, `src/routes/api/sales-channels/$channelId/activate.ts`, and `src/routes/api/sales-channels/$channelId/deactivate.ts` (depends on T021, T022)
- [X] T024 [P] [US1] Create Zustand channel workspace UI store (filters, active channel tab, wizard step state, bulk selection state) in `src/modules/sales-channels/stores/sales-channels.store.ts`
- [X] T025 [P] [US1] Build atomic UI components (`SalesChannelsTable`, `SalesChannelFormWizard`, `SalesChannelStatusModal`, `SalesChannelSettingsForm`, `SalesChannelOrderSettingsForm`, `ChannelTypeManagerModal`, `ChannelPendingApprovalsDrawer`) in `src/modules/sales-channels/components/core/`
- [X] T026 [US1] Implement routes for Channels List (Screen 2 `/sales-channels`), Create/Edit Channel (Screen 3 `/sales-channels/create`, `/sales-channels/$channelId/edit`), and Channel Details Hub with Overview & General Settings tabs (Screen 4 `/sales-channels/$channelId`) in `src/routes/sales-channels/index.tsx`, `src/routes/sales-channels/create.tsx`, `src/routes/sales-channels/$channelId/edit.tsx`, and `src/routes/sales-channels/$channelId/index.tsx` (depends on T023, T024, T025)

**Checkpoint**: User Story 1 (MVP Channel Registry, Extensible Types, Core Settings & Dual-Control Lifecycle Approvals) functional and independently testable.

---

## Phase 4: User Story 2 - Centralized Product & Variant Channel Listings (Priority: P1)

**Goal**: Publish, unpublish, and suspend centralized Products and individual Product Variants per channel with display overrides, preserved external product/SKU references, strict catalog approval gating (`ACTIVE`), and high-speed bulk operations (up to 500 items, honoring `BULK_PUBLISH_LISTINGS` approval holds when configured).

**Independent Test**: Publish an `ACTIVE` product and individual variants to a channel with custom `displayName`/`descriptionOverride` and `externalSku`, verify `DRAFT`/`PENDING_APPROVAL`/`INACTIVE` catalog products are blocked from publishing, verify duplicate product-level or variant-level `(channel, product, variant)` listings fail, unpublish/republish and confirm external IDs persist, and execute a bulk publish of 100+ items cleanly.

### Tests for User Story 2

- [X] T027 [P] [US2] Create Vitest tests for product/variant listing uniqueness, variant-product ownership check, approval status gating (`ACTIVE` required), external reference retention, `BULK_PUBLISH_LISTINGS` approval hold flow, and bulk publish/unpublish/suspend workflows in `src/test/sales-channels/sales-channels-listings.spec.ts`

### Implementation for User Story 2

- [X] T028 [US2] Implement `SalesChannelListingService` (paginated catalog + listing query avoiding full catalog load, scoped active catalog picker, create/update overrides, publish/unpublish/suspend state machine, `ProductStatus === 'ACTIVE'` & active variant check, transactional chunked bulk publish/unpublish for up to 500 items with `SalesChannelApprovalService` hook) in `src/modules/sales-channels/services/sales-channel-listing.service.ts` (depends on T017, T018, T019, T021)
- [X] T029 [US2] Implement `createServerFn` APIs and REST endpoints (`/listings`, `/listings/$listingId`, `/listings/$listingId/publish`, `/listings/$listingId/unpublish`, `/listings/bulk-publish`) in `src/modules/sales-channels/api/sales-channels-listings.api.ts`, `src/routes/api/sales-channels/$channelId/listings.ts`, `src/routes/api/sales-channels/$channelId/listings/$listingId.ts`, `src/routes/api/sales-channels/$channelId/listings/$listingId/publish.ts`, `src/routes/api/sales-channels/$channelId/listings/$listingId/unpublish.ts`, and `src/routes/api/sales-channels/$channelId/listings/bulk-publish.ts` (depends on T028)
- [X] T030 [P] [US2] Build UI components (`ChannelListingsTable`, `PublishProductsModal`, `VariantListingDrawer`, `ListingOverridesForm`, `BulkListingActionBar`) in `src/modules/sales-channels/components/listings/`
- [X] T031 [US2] Implement Screen 5 route (`/sales-channels/$channelId/listings`) and wire the Products tab inside Screen 4 (`/sales-channels/$channelId`) in `src/routes/sales-channels/$channelId/listings.tsx` and `src/routes/sales-channels/$channelId/index.tsx` (depends on T029, T030)

**Checkpoint**: User Story 2 (Channel Product & Variant Publishing + Bulk Operations) independently testable.

---

## Phase 5: User Story 3 - Channel Pricing, Fulfillment Locations, Inventory Policies & Payment Methods (Priority: P1)

**Goal**: Connect channels to centralized Price Lists (via consolidated `PriceListAssignment` with Q1 Option A currency & single-default guards), authorized Branches/Warehouses (`Warehouse.isCentral` or approved `WarehouseServiceBranch`) with priority & defaults, strict non-negative inventory availability policies (`SHARED`, `ALLOCATED`, `PRIORITY_BASED`), and canonical channel payment methods (`Q2 Option A`).

**Independent Test**: Assign currency-compatible Price Lists (`PriceListVersion.currencyId === SalesChannel.defaultCurrencyId`, confirming conflicting overlapping defaults and mismatched currencies reject), link branch/central warehouses validating branch-warehouse authorization and user branch/warehouse scope, verify central `Available = On Hand - Reserved` computes sellable stock accurately across `SHARED`/`ALLOCATED`/`PRIORITY_BASED` policies with unit conversions and zero negative stock, and toggle active channel payment methods.

### Tests for User Story 3

- [X] T032 [P] [US3] Create Vitest tests for Price List currency & default overlap validation, Branch/Warehouse fulfillment validation (`Warehouse.isCentral` + approved `WarehouseServiceBranch`), `SHARED`/`ALLOCATED`/`PRIORITY_BASED` inventory math, allocation cap & `ALLOCATION_OVERRIDE` approval limits, strict `allowNegativeStock = false` enforcement, and canonical payment method toggling in `src/test/sales-channels/sales-channels-commercial-config.spec.ts`

### Implementation for User Story 3

- [X] T033 [P] [US3] Implement `SalesChannelPricingService` (consolidated over `PriceListAssignmentService`, validating `PriceListVersion.currencyId === channel.defaultCurrencyId`, overlapping active default rejection, priority management) and extend `src/modules/pricing/services/price-list-assignment.service.ts` in `src/modules/sales-channels/services/sales-channel-pricing.service.ts` (depends on T017, T019, T021)
- [X] T034 [P] [US3] Implement `SalesChannelFulfillmentService` (branch/warehouse relationship validation via `Warehouse.isCentral`/`branchId`/approved `WarehouseServiceBranch`, explicit `COMPANY` or `WAREHOUSE` scope check for central warehouses, single active default enforcement, priority ordering) in `src/modules/sales-channels/services/sales-channel-fulfillment.service.ts` (depends on T017, T019, T021)
- [X] T035 [P] [US3] Implement `SalesChannelInventoryService` (policy CRUD enforcing unconditional `allowNegativeStock = false`, optional soft allocations capped against central allocatable `Available = On Hand - Reserved` with `ALLOCATION_OVERRIDE` `SalesChannelApprovalService` hook, real-time sellable availability resolver across active channel warehouses + `ProductUnitConversion` without touching `StockBalance`) in `src/modules/sales-channels/services/sales-channel-inventory.service.ts` (depends on T004, T017, T018, T019, T021)
- [X] T036 [P] [US3] Implement `SalesChannelPaymentService` (canonical `payment_methods` reader/updater, channel tender toggle/priority updates, checkout & import tender validation helper) in `src/modules/sales-channels/services/sales-channel-payment.service.ts` (depends on T017, T019, T021)
- [X] T037 [US3] Implement `createServerFn` APIs and REST handlers for `/price-lists`, `/fulfillment-locations`, `/inventory-policy`, `/inventory-availability`, `/inventory-allocations`, and `/payment-methods` in `src/modules/sales-channels/api/sales-channels-pricing.api.ts`, `src/modules/sales-channels/api/sales-channels-fulfillment.api.ts`, `src/modules/sales-channels/api/sales-channels-inventory.api.ts`, `src/modules/sales-channels/api/sales-channels-payments.api.ts`, `src/routes/api/sales-channels/$channelId/price-lists.ts`, `src/routes/api/sales-channels/$channelId/price-lists/$assignmentId.ts`, `src/routes/api/sales-channels/$channelId/fulfillment-locations.ts`, `src/routes/api/sales-channels/$channelId/fulfillment-locations/$locationId.ts`, `src/routes/api/sales-channels/$channelId/inventory-policy.ts`, `src/routes/api/sales-channels/$channelId/inventory-availability.ts`, `src/routes/api/sales-channels/$channelId/inventory-allocations.ts`, and `src/routes/api/sales-channels/$channelId/payment-methods.ts` (depends on T033, T034, T035, T036)
- [X] T038 [P] [US3] Build UI components for Screen 6 Pricing (`ChannelPriceListsPanel`), Screen 7 Inventory (`ChannelInventoryPolicyForm`, `ChannelAllocationsTable`, `ChannelAvailabilityPreview`), Screen 8 Fulfillment (`ChannelFulfillmentLocationsPanel`), and Screen 9 Payments (`ChannelPaymentMethodsPanel`) in `src/modules/sales-channels/components/{pricing,inventory,fulfillment,payments}/`
- [X] T039 [US3] Implement routes for Screen 6 (`/sales-channels/$channelId/pricing`), Screen 7 (`/sales-channels/$channelId/inventory`), Screen 8 (`/sales-channels/$channelId/fulfillment`), Screen 9 (`/sales-channels/$channelId/payments`), and wire corresponding tabs in Screen 4 in `src/routes/sales-channels/$channelId/pricing.tsx`, `src/routes/sales-channels/$channelId/inventory.tsx`, `src/routes/sales-channels/$channelId/fulfillment.tsx`, `src/routes/sales-channels/$channelId/payments.tsx`, and `src/routes/sales-channels/$channelId/index.tsx` (depends on T037, T038)

**Checkpoint**: User Story 3 (Pricing, Fulfillment, Inventory Policy & Canonical Payment Methods) complete and independently verified.

---

## Phase 6: User Story 4 - Cross-Module Sales Execution: POS, Orders, Customers, Promotions & Returns (Priority: P1)

**Goal**: Integrate Sales Channels cleanly with POS terminals (`PosTerminal.salesChannelId`, removing hardcoded `'POS'` pricing lookups), shared Customers (+ `customer_addresses` & B2B credit), Promotions & Coupons (`promotion_channel_map`), Sales Orders (validation, atomic reservations with `allowNegativeOverride = false`, expiry release, partial fulfillment, cancellation, non-PII `EventOutbox` shipment readiness hooks), Invoices, Returns, and Payments.

**Independent Test**: Ring up a sale on a POS terminal and verify automatic terminal `salesChannelId` pricing/promo/invoice attribution; place an online order reusing an existing POS customer (without duplication) + `customer_addresses` applying channel-restricted promotions; race two concurrent multi-channel checkouts on the last 1 available unit verifying only one succeeds with zero negative stock; cancel/expire an unpaid reservation confirming stock releases; process a return preserving channel attribution and inspect emitted non-PII `sales_channel.order.ready_for_shipment` payload.

### Tests for User Story 4

- [X] T040 [P] [US4] Create Vitest cross-module integration & concurrency tests (POS terminal canonical `salesChannelId` pricing/invoice attribution, shared customer & `customer_addresses`, channel-restricted Promotions evaluation, Sales Order validation + reservation expiry/cancellation + non-PII `EventOutbox` shipment trigger, Return channel retention, concurrent last-unit checkout race across two channels) in `src/test/sales-channels/sales-channels-execution-integration.spec.ts`

### Implementation for User Story 4

- [X] T041 [P] [US4] Wire POS integration: validate & attach `PosTerminal.salesChannelId` on terminal config and refactor hardcoded `'POS'` lookup in `src/modules/pos/services/pos-terminal.service.ts` and `src/modules/pos/services/pos-pricing.service.ts`
- [X] T042 [P] [US4] Wire Promotions integration: resolve channel type bridge (`promotion_channel_map` + channel code matching across legacy `PromotionChannelType` and extensible channels) in `src/modules/promotions/services/condition-evaluator.service.ts` and `src/modules/promotions/services/promotion-calculation.service.ts`
- [X] T043 [P] [US4] Wire Customer Address book (`customer_addresses` CRUD reusing `addresses` / `address_types`) + customer status & B2B credit validations in `src/modules/sales/services/customer.service.ts`
- [X] T044 [US4] Wire Sales Order, Invoice, Return & Payment orchestration hooks: enforce active channel status, listing eligibility, guest/customer rule, min/max total, active channel payment methods, atomic `StockReservationsService` locking (`inventory_item_id ASC, warehouse_id ASC`, `allowNegativeOverride = false`), reservation expiry window, `salesChannelId` attribution on orders/invoices/returns/payments, and non-PII `sales_channel.order.ready_for_shipment` outbox staging in `src/modules/sales/schemas/sales.schema.ts`, `src/modules/sales/services/sales-order.service.ts`, `src/modules/sales/services/sales-invoice.service.ts`, `src/modules/returns/services/sales-return.service.ts`, and `src/modules/payments/services/payment.service.ts` (depends on T021, T022, T028, T033, T034, T035, T036, T042, T043)
- [X] T045 [US4] Wire Channel Details Orders tab (filtered channel orders summary, shipment readiness badge, reservation expiry status) in `src/modules/sales-channels/components/core/ChannelOrdersTab.tsx` and `src/routes/sales-channels/$channelId/index.tsx` (depends on T044)

**Checkpoint**: User Story 4 (Full End-to-End Omnichannel Commercial Execution & Concurrent Stock Safety) verified.

---

## Phase 7: User Story 5 - External Marketplace Integrations, Sync Jobs & Mapping Queue (Priority: P2)

**Goal**: Manage external marketplace providers (Amazon, Noon, Shopify, WooCommerce, Salla, Zid, custom webhooks) with write-only AES-256-GCM encrypted credentials, key rotation, partial-update secret preservation, HMAC-SHA256 + replay-protected webhooks, outbound catalog/price/inventory sync, idempotent inbound order imports, retryable sanitized failure logs, and an external SKU/order mapping queue.

**Independent Test**: Save marketplace credentials and confirm API responses expose masked `keyHint` (`••••` + last 4 only when len $\ge 8$, `null` otherwise) while direct client queries return zero rows under RLS; edit `syncSettings` without `credentials` confirming secrets remain intact; rotate encryption key version confirming decryption continuity; send unsigned/stale webhook confirming `401` denial without partial writes; deliver the same valid signed webhook concurrently twice and confirm exactly 1 `SalesOrder` + 1 `StockReservation`; import an order with an unmapped external SKU, confirm it logs cleanly without PII/secrets into the error/mapping queue, map the SKU, and retry successfully.

### Tests for User Story 5

- [X] T046 [P] [US5] Create Vitest tests for AES-256-GCM encryption/rotation (`INTEGRATION_ENCRYPTION_KEY_V<n>`), partial-update secret preservation & `clearCredentialFields`, strict `keyHint` & `redactSensitiveFields` redaction, HMAC-SHA256 `X-Webhook-Signature` (`crypto.timingSafeEqual`) & $\pm 300\text{s}$ `X-Webhook-Timestamp` replay guard, payload bounds (`1 MB` / `500` lines), atomic rollback, concurrent duplicate order webhook idempotency, and unmapped-SKU queue resolution in `src/test/sales-channels/sales-channels-integrations.spec.ts`

### Implementation for User Story 5

- [X] T047 [P] [US5] Define pluggable marketplace provider adapter interface (`ChannelMarketplaceAdapter`) and webhook/reference connector adapters (`CustomWebhookAdapter`, `MarketplaceConnectorRegistry`) in `src/modules/sales-channels/adapters/marketplace-adapter.ts`
- [X] T048 [US5] Implement `SalesChannelIntegrationService` (CRUD, partial-update secret preservation & `clearCredentialFields`, AES-256-GCM encryption & `rotateIntegrationSecrets` via `integration-crypto.ts`, strict `keyHint` & log redaction, connection tests, manual catalog/price/inventory/order sync execution, structured log & retry runner) in `src/modules/sales-channels/services/sales-channel-integration.service.ts` (depends on T005, T017, T019, T021, T047)
- [X] T049 [P] [US5] Implement `SalesChannelExternalMappingService` (`PRODUCT`/`VARIANT`/`ORDER` mapping CRUD, uniqueness validation, unmapped SKU resolution queue) in `src/modules/sales-channels/services/sales-channel-external-mapping.service.ts` (depends on T017, T019, T021)
- [X] T050 [US5] Implement `SalesChannelOrderImportService` (constant-time HMAC-SHA256 `X-Webhook-Signature` check over raw body, $\pm 300\text{s}$ `X-Webhook-Timestamp` replay guard, `ACTIVE` channel & `CONNECTED` integration gate, 1 MB / 500-line bounds & per-channel rate-limit hook, deterministic idempotency lookup, customer/address resolution, canonical `payment_methods` validation, SKU mapping lookup, atomic transaction delegation to `SalesOrderService` & `StockReservationsService`, sanitized error response & failure queueing) in `src/modules/sales-channels/services/sales-channel-order-import.service.ts` (depends on T043, T044, T048, T049)
- [X] T051 [US5] Implement integration RPCs, REST routes (`/integrations`, `/integrations/$integrationId`, `/test`, `/sync`, `/logs`, `/external-mappings`, `/orders`), and external webhook ingress (`/api/sales-channels/$channelId/webhooks/orders`) in `src/modules/sales-channels/api/sales-channels-integrations.api.ts`, `src/routes/api/sales-channels/$channelId/integrations.ts`, `src/routes/api/sales-channels/$channelId/integrations/$integrationId.ts`, `src/routes/api/sales-channels/$channelId/integrations/$integrationId/test.ts`, `src/routes/api/sales-channels/$channelId/integrations/$integrationId/sync.ts`, `src/routes/api/sales-channels/$channelId/integrations/$integrationId/logs.ts`, `src/routes/api/sales-channels/$channelId/external-mappings.ts`, `src/routes/api/sales-channels/$channelId/orders.ts`, and `src/routes/api/sales-channels/$channelId/webhooks/orders.ts` (depends on T048, T049, T050)
- [X] T052 [P] [US5] Build UI components (`IntegrationsListPanel`, `IntegrationCredentialsModal` with partial-update preserve UX, `SyncLogsRetryTable`, `ExternalMappingsQueue`) in `src/modules/sales-channels/components/integrations/`
- [X] T053 [US5] Implement Screen 10 route (`/sales-channels/$channelId/integrations`) and wire the Integrations tab in Screen 4 in `src/routes/sales-channels/$channelId/integrations.tsx` and `src/routes/sales-channels/$channelId/index.tsx` (depends on T051, T052)

**Checkpoint**: User Story 5 (External Marketplace Integrations, Secret Vaulting & Hardened Webhook Order Ingestion) complete.

---

## Phase 8: User Story 6 - Channel Access Control, Audit Governance & Performance Analytics (Priority: P3)

**Goal**: Enforce strict fail-closed RBAC + override precedence + branch/warehouse data scope + read-only `authenticated` Supabase RLS across all 40 permissions & 13 roles, expose warehouse-scoped cross-channel performance/profitability dashboards & reports (CSV/Excel/PDF exports), and provide an append-only Audit Logs explorer.

**Independent Test**: Verify `Cashier` holds 0/40 permissions and gets blocked everywhere; `Product Manager` cannot modify inventory allocations, pricing, or secrets; `Branch Manager` / `Warehouse Manager` sees only authorized branch/warehouse fulfillment, allocations, and multi-warehouse report rows; inactive employees (`Employee.status !== 'ACTIVE'`) and explicit `DENY` overrides fail closed and emit entries in both `SecurityAuditLog` and `sales_channel_audit_logs`; direct client `SELECT` on `sales_channel_integration_secrets` and direct client `INSERT/UPDATE/DELETE` across all 17 tables fail under RLS; `UPDATE/DELETE` on `sales_channel_audit_logs` fails even for privileged roles; and reports/exports calculate KPIs accurately.

### Tests for User Story 6

- [X] T054 [P] [US6] Create Vitest security, RBAC/override precedence, 13-role boundary checks, fail-closed inactive/unscoped denial logging, `ApprovalPolicy` SoD, and RLS isolation tests (verifying zero direct `authenticated` write access on all 17 tables, zero `SELECT` on secrets, and append-only audit trigger) in `src/test/sales-channels/sales-channels-security-rls.spec.ts`
- [X] T055 [P] [US6] Create Vitest tests for multi-warehouse scoped dashboard KPI aggregation, channel profitability/returns/sync health reports, audit log filtering, and CSV/Excel/PDF exports in `src/test/sales-channels/sales-channels-reports-audit.spec.ts`

### Implementation for User Story 6

- [X] T056 [US6] Implement `SalesChannelReportsService` (dashboard summary KPIs, revenue & orders by channel/branch/warehouse, top products, return rates, discount/price-list impact, profitability & marketplace fees, integration sync health, and CSV/Excel/PDF export builders filtering rows strictly by authenticated employee's active branch/warehouse scopes) in `src/modules/sales-channels/services/sales-channel-reports.service.ts` (depends on T017, T021, T044, T048)
- [X] T057 [US6] Implement `createServerFn` APIs and REST endpoints for `/api/sales-channels/reports` (KPIs + export download) and `/api/sales-channels/audit-logs` in `src/modules/sales-channels/api/sales-channels-reports.api.ts`, `src/routes/api/sales-channels/reports.ts`, and `src/routes/api/sales-channels/audit-logs.ts` (depends on T019, T056)
- [X] T058 [P] [US6] Build UI components (`ChannelDashboardKPIs`, `ChannelComparisonCharts`, `ChannelReportsWorkspace`, `ChannelAuditLogsTable`) using `shadcn/ui`, `lucide-react`, TanStack Table, and Framer Motion in `src/modules/sales-channels/components/{reports,audit}/`
- [X] T059 [US6] Implement Screen 1 Dashboard overview inside `/sales-channels`, Screen 11 Channel Reports (`/sales-channels/reports`), Screen 12 Audit Logs (`/sales-channels/audit-logs`), and Audit Logs tab inside Screen 4 (`/sales-channels/$channelId`) in `src/routes/sales-channels/index.tsx`, `src/routes/sales-channels/reports.tsx`, `src/routes/sales-channels/audit-logs.tsx`, and `src/routes/sales-channels/$channelId/index.tsx` (depends on T057, T058)

**Checkpoint**: User Story 6 (Security/RLS Governance, Scoped BI Reports & Immutable Audit Logs) complete.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Sidebar & search navigation integration, global reliability wrappers, SEO metadata, performance benchmark verification (`SC-004`, `SC-007`), documentation sync, and final full-suite regression verification.

- [X] T060 Register Sales Channels navigation links (Dashboard, Channels List, Reports, Audit Logs) with permission gating (`sales_channels.view`, `sales_channels.reports.view`, `sales_channels.audit_logs.view`) in `src/components/layout/AppSidebar.tsx` and `src/components/layout/CommandSearchDialog.tsx`
- [X] T061 [P] Add route SEO metadata (`src/lib/seo/meta.ts`) and Global Error Boundary / loading / empty / unauthorized state wrappers across all 12 routes under `src/routes/sales-channels/`
- [X] T062 [P] Create Vitest performance benchmark tests validating 500-item bulk publish ($\le 5\text{s}$ per `SC-004`) and 30-day channel analytics queries ($\le 2\text{s}$ per `SC-007`) in `src/test/sales-channels/sales-channels-performance.spec.ts`
- [X] T063 [P] Update technical & user documentation (database comments verification, API endpoint catalog, RBAC role matrix guide, migration notes) in `specs/015-sales-channels-management/quickstart.md` and `docs/` per `.agents/rules/docs-update.md`
- [X] T064 Run full verification pipeline (`pnpm typecheck`, `pnpm test src/test/sales-channels`, and regression suites `pnpm test src/test/pos src/test/pricing src/test/promotions src/test/sales`) and capture observed pass results

---

## Dependencies & Execution Order

### Phase Dependencies

1. **Setup (`Phase 1`: `T001`–`T007`)**: Immediate start; no prerequisites.
2. **Foundational (`Phase 2`: `T008`–`T019`)**: Depends on Phase 1 types/schemas/crypto (`T001`–`T006`). **BLOCKS all User Stories (`US1`–`US6`)**.
3. **User Stories P1 Priority Order (`Phase 3`–`Phase 6`)**:
   - **`US1` (`Phase 3`: `T020`–`T026`)** — Core channel identity, types, settings & approval holds (MVP baseline). Depends on Phase 2.
   - **`US2` (`Phase 4`: `T027`–`T031`)** — Product & variant listings. Depends on Phase 2 + `US1` channel service (`T021`).
   - **`US3` (`Phase 5`: `T032`–`T039`)** — Pricing, Fulfillment, Inventory & Payment configs. Depends on Phase 2 + `US1` channel service (`T021`); its 4 core domain services (`T033`, `T034`, `T035`, `T036`) execute in parallel.
   - **`US4` (`Phase 6`: `T040`–`T045`)** — Cross-module POS/Promotions/Customers/Orders/Returns execution. Depends on `US1`, `US2`, and `US3` services; `T041`, `T042`, `T043` execute in parallel before `T044`.
4. **User Stories P2 & P3 (`Phase 7`–`Phase 8`)**:
   - **`US5` (`Phase 7`: `T046`–`T053`)** — External marketplace sync, secrets & hardened order webhooks. Depends on `US1`–`US4` (delegates order creation/reservations to `SalesOrderService` + `SalesChannelListingService` + `SalesChannelInventoryService`).
   - **`US6` (`Phase 8`: `T054`–`T059`)** — RBAC/RLS verification, scoped BI reports & audit logs. Security tests (`T054`) can start immediately after Phase 2/`US1`; full report metrics (`T056`) depend on `US4` orders and `US5` sync metrics.
5. **Polish (`Phase 9`: `T060`–`T064`)**: Depends on all desired stories completing.

### Story Dependency Graph

```text
Phase 1 (T001-T007) -> Phase 2 (T008-T019)
                         |
                         +--> US1 [P1 MVP] (T020-T026)
                                |
                                +--> US2 [P1] (T027-T031) --+
                                |                           |
                                +--> US3 [P1] (T032-T039) --+--> US4 [P1] (T040-T045) --> US5 [P2] (T046-T053) --+
                                |                                                                              |
                                +----------------------------------------------------------------------------> US6 [P3] (T054-T059) --> Phase 9 (T060-T064)
```

---

## Parallel Execution Examples

### Setup & Foundational Parallel Batch
```text
After T001: run T002, T003, T004, T005, T006, T007 concurrently (distinct modules/schemas/crypto/events/locales).
After T013: run T014, T015, T016 (RBAC registries), T018 (ApprovalService), T019 (AuditService) concurrently.
```

### Parallel Example: User Story 1 (MVP)
```text
Parallel batch A: T020 (core Vitest suite), T024 (Zustand store), T025 (atomic UI components)
Sequential spine: T021 (SalesChannelService) -> T022 (SettingsService) -> T023 (APIs & Routes) -> T026 (UI Routes)
```

### Parallel Example: User Story 2
```text
Parallel batch A: T027 (listings Vitest suite), T030 (listings UI components)
Sequential spine: T028 (ListingService) -> T029 (listings APIs/routes) -> T031 (listings UI routes)
```

### Parallel Example: User Story 3
```text
Parallel batch A: T032 (commercial config Vitest suite), T033 (PricingService), T034 (FulfillmentService), T035 (InventoryService), T036 (PaymentService), T038 (Pricing/Inventory/Fulfillment/Payments UI components)
Sequential merge: T037 (APIs & REST endpoints) -> T039 (UI routes Screens 6-9)
```

### Parallel Example: User Story 4
```text
Parallel batch A: T040 (integration/concurrency Vitest suite), T041 (POS wiring), T042 (Promotions bridge), T043 (Customer addresses book)
Sequential merge: T044 (SalesOrder/Invoice/Return/Payment/Outbox orchestration) -> T045 (ChannelOrdersTab UI)
```

### Parallel Example: User Story 5
```text
Parallel batch A: T046 (integrations/crypto/webhook Vitest suite), T047 (adapter interface), T049 (ExternalMappingService), T052 (Integrations UI components)
Sequential merge: T048 (IntegrationService) -> T050 (OrderImportService) -> T051 (integration & webhook routes) -> T053 (Screen 10 UI route)
```

### Parallel Example: User Story 6
```text
Parallel batch A: T054 (RBAC/RLS security Vitest suite), T055 (reports/exports Vitest suite), T058 (dashboard/reports/audit UI components)
Sequential merge: T056 (ReportsService) -> T057 (reports & audit APIs) -> T059 (Screens 1, 11, 12 UI routes)
```

---

## Implementation Strategy

### MVP First (`User Story 1` Only)
1. Complete **Phase 1: Setup** (`T001`–`T007`) and **Phase 2: Foundational** (`T008`–`T019`) — **CRITICAL blocker gate**.
2. Complete **Phase 3: User Story 1** (`T020`–`T026`).
3. **STOP and VALIDATE**: Execute `pnpm test src/test/sales-channels/sales-channels-core.spec.ts` and verify channel registry, extensible types, lifecycle approvals, historical delete guards, and settings independently.

### Incremental Delivery
1. **Foundation Ready** (`Phase 1` + `Phase 2`) $\to$ DB (`17` tables, `12` enums), RLS, RBAC (`40` keys, `13` roles), dual-control approvals, and redacted audit ready.
2. **US1 (P1 MVP)** $\to$ Core Channel Registry, Types & Settings (`T020`–`T026`).
3. **US2 (P1)** $\to$ Product & Variant Channel Listings & Bulk Publishing (`T027`–`T031`).
4. **US3 (P1)** $\to$ Price Lists, Fulfillment Warehouses, Non-Negative Inventory & Payments (`T032`–`T039`).
5. **US4 (P1)** $\to$ Full Omnichannel Execution across POS, Promotions, Customers, Orders, Invoices, Returns & Outbox (`T040`–`T045`).
6. **US5 (P2)** $\to$ Encrypted External Marketplace Integrations, Sync Logs & Hardened Webhooks (`T046`–`T053`).
7. **US6 (P3) + Phase 9** $\to$ RBAC/RLS Audit Verification, Scoped Analytics/Exports, Navigation & Full Regression (`T054`–`T064`).

### Parallel Team Strategy
Once **Phase 2** (`T008`–`T019`) completes:
- **Backend Track**: `US1` (`T021`–`T023`) $\to$ `US2` (`T028`–`T029`) + `US3` services in parallel (`T033`–`T037`) $\to$ `US4` (`T041`–`T044`) $\to$ `US5` (`T047`–`T051`) $\to$ `US6` (`T056`–`T057`).
- **Frontend Track**: `T024`–`T026` (`US1` UI) $\to$ `T030`–`T031` (`US2` UI) $\to$ `T038`–`T039` (`US3` UI) $\to$ `T045` (`US4` Orders tab) $\to$ `T052`–`T053` (`US5` UI) $\to$ `T058`–`T059` (`US6` UI) $\to$ `T060`–`T061`.
- **QA/Security Track**: Author & execute story test specs ahead/alongside each increment (`T020`, `T027`, `T032`, `T040`, `T046`, `T054`, `T055`, `T062`, `T064`).

---

## Notes

- All **64** tasks follow strict checklist formatting (`- [ ] TXXX [P?] [US?] Description with file path`).
- Every story ends with an explicit checkpoint and independent test criteria before integrating downstream modules.
- Commit cleanly using Conventional Commits (`feat(sales-channels): ...`) per task/story checkpoint on branch `015-sales-channels-management`.
