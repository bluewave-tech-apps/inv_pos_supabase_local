# Research & Schema Compatibility Report: Customer Management Module

**Feature**: `018-customer-management` | **Date**: 2026-11-17  
**Purpose**: Mandatory Initial Project Analysis & Phase 0 Architectural Decisions grounded in the actual repository.

---

## 1. Existing System Inventory (16-Point Audit)

1. **Frontend Framework & Architecture**: React 19, TypeScript 5.7, TanStack Start + TanStack Router (file-based routing under `src/routes/`), TanStack Query v5 (`@tanstack/react-query`), TanStack Table v8, React Hook Form + Zod, Zustand v5, Framer Motion, shadcn/ui + Radix primitives + Tailwind CSS 4, `lucide-react` / `react-icons`, `i18next` / `react-i18next` (`src/locales/{en,ar}/*.json` with LTR/RTL). Modular domain layout under `src/modules/<domain>/{api,components,schemas,services,stores,types,utils}`.
2. **Backend Architecture & API Conventions**: TanStack Start Server Functions (`createServerFn` in `src/modules/*/api/*.ts`) and REST API route handlers (`src/routes/api/**/*.ts`) running in Node.js 22 with Prisma 7 (`@prisma/client` + `@prisma/adapter-pg` in `src/lib/db/prisma.ts`). Sensitive writes never execute directly from browser Supabase clients.
3. **Supabase Configuration**: Local Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`), PostgreSQL database, private Supabase Storage buckets (referenced via `file_key` metadata, matching `supplier_documents`), and `supabase/functions/` Edge Functions. Service-role credentials remain strictly server-side.
4. **Existing PostgreSQL / Prisma Schema (`prisma/schema.prisma`)**:
   - **Existing Customer Tables**:
     - `customer_groups` (`CustomerGroup`): `id` (`BigInt`), `company_id` (`BigInt`), `code`, `name`, `discount_percent`, `priority`, `is_active`, `created_at`, `updated_at`.
     - `customers` (`Customer`): `id` (`BigInt`), `company_id` (`BigInt`), `customer_group_id` (`BigInt?`), `customer_code`, `name`, `tax_id`, `phone`, `email`, `payment_terms`, `credit_limit`, `current_balance`, `allow_credit_sales`, `is_active`, `created_at`, `updated_at`.
     - `customer_credits` (`CustomerCredit`): store credit memos (`source_document_type`, `source_document_id`, `original_amount`, `remaining_amount`, `expiry_date`, `status`).
     - `customer_addresses` (`CustomerAddress`): `id` (`BigInt`), `company_id` (`BigInt`), `customer_id` (`BigInt`), `address_id` (`BigInt` FK -> `addresses.id`), `address_type_id` (`SmallInt` FK -> `address_types.id`), `label`, `recipient_name`, `recipient_phone`, `is_default_shipping`, `is_default_billing`, `is_active`, `created_at`, `updated_at`.
     - `customer_credit_profiles` (`CustomerCreditProfile`): `id` (`BigInt`), `company_id`, `customer_id` (unique), `credit_limit`, `payment_terms_days`, `grace_period_days`, `max_overdue_days_allowed`, `is_credit_hold`, `credit_hold_reason`, `hold_placed_at`, `hold_placed_by_employee_id`, `currency_id` (`SmallInt` FK -> `currencies.id`), `notes`, `created_at`, `updated_at`.
     - `customer_credit_holds` (`CustomerCreditHold`): `id` (`BigInt`), `company_id`, `customer_id`, `sales_order_id`, `hold_type`, `outstanding_balance`, `credit_limit`, `overdue_days`, `status`, `override_reason`, `overridden_by_employee_id`, `overridden_at`, `created_at`.
   - **Existing Foreign Keys Pointing to `customers.id`**: `sales_orders`, `sales_invoices`, `sales_returns`, `payment_transactions`, `promotion_scopes`, `coupons` (`assignedCustomerId`), `coupon_assignments`, `coupon_reservations`, `coupon_redemptions`, `promotion_applications`, `promotion_usages`, `pos_suspended_carts`, `refund_requests`, `customer_credits`, `customer_addresses`, `customer_credit_profiles`, `customer_credit_holds`.
5. **Authentication Implementation**: Supabase Auth (`auth.users`) mapped 1:1 to `employees.auth_user_id` (`UUID`). Active session context resolves to `Employee` (`id: BigInt`, `status`, `primary_branch_id`, `primaryBranch.companyId`).
6. **RBAC & RLS Architecture**:
   - Tables: `modules`, `screens`, `permissions`, `roles`, `role_permissions`, `employee_role_assignments` (`COMPANY` | `BRANCH` | `WAREHOUSE`), `assignment_scopes`, `user_permission_overrides` (`GRANT` / `DENY`), `approval_policies`, `approval_actions`, `security_audit_logs`.
   - PostgreSQL `SECURITY DEFINER` RLS helpers (`20261102000001_rls_helpers` + `20261117000002_sync_screens_and_super_admin_rls`): `public.current_employee_id()`, `public.has_permission(text)`, `public.has_branch_scope(bigint)`, `public.has_warehouse_scope(bigint)`.
   - Backend permission evaluation helper: `evaluateEffectivePermission` in `src/modules/rbac/schemas/override.schema.ts` (and domain auth services such as `SalesAuthService`).
7. **Users, Employees, Roles & Assignments**:
   - Existing roles in `src/modules/rbac/registry/default-roles.ts` include `super_admin`, `company_admin`, `branch_manager`, `sales_manager`, `sales_representative`, `sales_associate`, `pos_cashier`, `cashier`, `senior_cashier`, `accountant`, `system_support`, `dispatch_officer`, etc.
   - New Customer Management business profiles (`Credit Manager`, `Customer Service`, `Delivery Manager`, `Delivery Driver`) map cleanly onto existing roles plus additive role definitions where missing, without altering the RBAC engine.
8. **Module & Screen Registration**:
   - `modules` table + `src/modules/rbac/registry/modules.registry.ts` ALREADY register module #10: `key: 'customers'`, `name: 'Customers & CRM'`, `routePrefix: '/customers'`, `isNavVisible: true`.
   - `screens` table + `src/modules/rbac/registry/screens.registry.ts` + `20261117000002_sync_screens_and_super_admin_rls` register screens dynamically; `permissions.catalog.ts` already contains `customers.customer.view` and `customers.customer.manage` (legacy keys) plus `sales.credit.*`.
9. **Dynamic Sidebar Implementation**:
   - `src/components/layout/AppSidebar.tsx` renders `NavSection[]` gated via `useAuthorization()` (`hasPermission`, `hasAnyPermission`) synchronized with `useSecurityRealtimeListener()` and `/rbac` registry. No second sidebar will be created; Customer Management items will be added to `AppSidebar.tsx` and synced in `screens.registry.ts` + DB `screens`.
10. **Geography & Address Lookup Tables**:
    - `countries` (`SmallInt` PK), `regions` (`BigInt` PK with `parent_region_id` self-hierarchy), `address_types` (`SmallInt` PK), and `addresses` (`BigInt` PK with `country_id`, `region_id`, `city_name`, `district`, `street`, `building_number`, `floor_number`, `apartment_number`, `postal_code`, `latitude`, `longitude`, `additional_information`).
11. **Company, Branch, Store & Warehouse Tables**:
    - `companies`, `branches`, `stores`, `warehouses`, `store_warehouses`, `warehouse_service_branches`. System is single-company (`companies.id = 1` in practice) while retaining `company_id` FKs on every business table for schema consistency.
12. **Price Lists & Pricing Engine**:
    - `price_lists`, `price_list_versions`, `price_list_items`, `price_list_quantity_tiers`, `price_list_assignments`, `pricing_settings`.
    - `ScopeSpecificityResolver` (`src/modules/pricing/services/scope-specificity-resolver.service.ts`) ALREADY resolves `CUSTOMER (700) > CUSTOMER_GROUP (600) > POS_TERMINAL (500) > STORE (400) > BRANCH (300) > SALES_CHANNEL (200) > COMPANY (100)`.
13. **Payment Terms & Currency Tables**:
    - `currencies` (`SmallInt` PK) and `currency_rates` exist. No separate `payment_terms` table exists; the codebase consistently uses `payment_terms` (`VarChar(100)`) and `payment_terms_days` (`Int`).
14. **System Settings Pattern**:
    - Each domain owns a `company_id`-scoped settings table (`purchasing_settings`, `pricing_settings`, `promotion_settings`, `pos_settings`, `sales_channel_settings`, `inventory_transfer_settings`).
15. **POS, Sales, Transactions, Invoices, Returns, Refunds & Delivery**:
    - `src/modules/sales/services/customer.service.ts` provides basic customer & address CRUD and POS cart group-discount recalculation.
    - `src/modules/sales/services/sales-credit.service.ts` provides `calculateCreditExposure` reading live AR from `sales_invoices` (`POSTED`, `UNPAID`/`PARTIALLY_PAID`) + committed uninvoiced `sales_orders`, with `FOR UPDATE` locking on `customer_credit_profiles`.
    - `src/modules/pos/components/CustomerSelectorDrawer.tsx` and `CustomerChangeConfirmationModal.tsx` handle POS selection and mid-cart customer switch confirmation.
    - `src/modules/payments/` (`CustomerBalanceTable.tsx`, `balance-ledger.service.ts`) handles AR/AP balance ledger.
    - `src/modules/sales/services/sales-fulfillment.service.ts` + `sales_fulfillments` (`delivery_contact_name`, `delivery_phone`, `shipping_address_id`) + `@fleetbase/sdk` own delivery fulfillment.
    - `src/modules/documents/services/document-sequence.service.ts` + `document_sequences` handle concurrency-safe code sequences.
16. **Notification & Event Infrastructure**:
    - `event_outbox` (`EventOutbox`), `app_notifications` (`AppNotification`), `src/lib/events/domain-events.ts`, `src/lib/events/outbox.ts`, `src/modules/notifications/services/notification.service.ts`.

---

## 2. Schema Compatibility & Architectural Decisions

### Decision 1: Non-Destructive Extension of Existing `BigInt` Customer Tables
- **Decision**: Preserve `BigInt` primary keys and `company_id` foreign keys on `customers`, `customer_groups`, `customer_addresses`, `customer_credit_profiles`, and `customer_credit_holds`, extending them via additive `ALTER TABLE` migrations and adding only genuinely missing tables (`customer_individual_details`, `customer_business_details`, `customer_contacts`, `customer_tags`, `customer_tag_assignments`, `customer_group_history`, `customer_notes`, `customer_documents`, `customer_credit_limit_history`, `customer_merge_history`, `customer_audit_logs`, `customer_settings`, `customer_external_references`).
- **Rationale**: Replacing `BigInt` PKs with UUIDs or recreating `customers`/`customer_addresses`/`customer_credit_profiles` would break 15+ existing foreign keys (`sales_orders`, `sales_invoices`, `refund_requests`, `promotions`, `pos_suspended_carts`) and existing `010`/`012`/`013`/`014`/`015`/`016`/`017` services/tests.
- **Alternatives Considered**: Creating parallel `crm_customers` tables (rejected: creates duplicate master data and breaks POS/Sales/Refund integrations).

### Decision 2: Column & Semantics Mapping (Prompt Logical Names -> Existing Repo Schema)
- **Decision**: Maintain backward-compatible column names (`customers.name`, `customers.tax_id`, `customers.is_active`, `customer_groups.code`, `customer_credit_profiles.is_credit_hold`) while adding new normalized/lifecycle columns (`customer_type`, `normalized_phone`, `normalized_email`, `source`, `status`, `approval_status`, `approved_by_employee_id`, `approved_at`, `merged_into_customer_id`, `notes`, `created_by_employee_id`, `updated_by_employee_id`, `deleted_at`) and syncing `is_active` with `status = 'ACTIVE'`.
- **Rationale**: Existing `SalesOrderService`, `SalesCreditService`, `CustomerService`, and `PosSalesService` query `customer.isActive`, `customer.name`, `customer.taxId`, `profile.isCreditHold`. Keeping existing columns synchronized via application domain services and DB constraints guarantees zero regression.

### Decision 3: Subtype Mutual Exclusion & Completeness Enforcement
- **Decision**: Enforce `customer_individual_details` vs `customer_business_details` exclusivity at both PostgreSQL and Prisma service levels using `customer_type` on `customers` + composite FK `(customer_id, customer_type)` with `CHECK (customer_type = 'INDIVIDUAL')` / `CHECK (customer_type = 'BUSINESS')` + a `DEFERRABLE INITIALLY DEFERRED` constraint trigger ensuring a committed customer always has its corresponding detail row (after Phase 0 backfill of existing/walk-in rows).
- **Rationale**: Composite FK + check constraint statically prevents mixed subtype rows; a deferred constraint trigger prevents orphan `customers` rows without requiring single-statement multi-table inserts.

### Decision 4: Address Reuse Over Existing `addresses` + `regions` + `countries`
- **Decision**: Keep `customer_addresses` linked to `addresses` (`country_id`, `region_id`, `city_name`, `district`, `street`, `building_number`, `floor_number`, `apartment_number`, `postal_code`, `latitude`, `longitude`) and `address_types`, extending `customer_addresses` with `delivery_instructions`, `deleted_at`, `created_by_employee_id`, `updated_by_employee_id`, and adding partial unique indexes:
  - `UNIQUE (customer_id) WHERE is_default_billing = true AND is_active = true AND deleted_at IS NULL`
  - `UNIQUE (customer_id) WHERE is_default_shipping = true AND is_active = true AND deleted_at IS NULL`
  - Plus trigger validation ensuring `addresses.region_id` (when provided) belongs to `addresses.country_id`.
- **Rationale**: Eliminates duplicate geography tables, preserves `SalesOrder.shippingAddressId` and `SalesFulfillment.shippingAddressId` references to `addresses.id`, and guarantees database-level single-default invariants.

### Decision 5: Credit Governance & Authoritative Finance Balances
- **Decision**: Reuse `customer_credit_profiles` (extending with `allow_credit_sales`, `payment_terms`, `effective_from`, `effective_to`, `approved_by_employee_id`, `approved_at`, `approval_status`, `pending_credit_limit`) + `customer_credit_holds` + new `customer_credit_limit_history`. Delegate all outstanding/overdue/available balance calculations to `SalesCreditService.calculateCreditExposure()` (`sales_invoices` + `sales_orders`). Deprecate writes to legacy `customers.current_balance` in favor of live AR queries.
- **Rationale**: Avoids duplicate AR ledgers and keeps `/sales/credit` and `/customers/$customerId/credit` 100% consistent.

### Decision 6: RBAC Compatibility (Legacy + Granular Permissions)
- **Decision**: Keep existing module key `customers` (ID 10 in `modules.registry.ts`) and preserve legacy keys `customers.customer.view` / `customers.customer.manage` (mapping them in authorization checks as aliases or co-granted with the full granular catalog `customers.view`, `customers.create`, `customers.update`, `customers.archive`, `customers.activate`, `customers.block`, `customers.unblock`, `customers.merge`, `customers.import`, `customers.export`, `customers.approve`, `customers.reject`, `customers.groups.*`, `customers.tags.*`, `customers.addresses.*`, `customers.contacts.*`, `customers.credit.*`, `customers.documents.*`, `customers.notes.*`, `customers.history.view`, `customers.audit.view`, `customers.settings.*`, `customers.duplicates.*`).
- **Rationale**: Zero breakage for existing routes/tests using `customers.customer.view` or `sales.credit.*`, while delivering every required granular permission and role profile.

### Decision 7: Private Storage & Document Metadata
- **Decision**: Store customer document binaries in a private Supabase Storage bucket (`customer-documents`, mirroring private bucket patterns) and store only metadata (`file_key`, `file_name`, `mime_type`, `file_size_bytes`, `document_type`, `uploaded_by_employee_id`) in `customer_documents`, served through authorized signed-URL backend server functions gated by `customers.documents.view`.
- **Rationale**: Complies with NFR-02, NFR-07, and prevents unauthorized direct bucket reads.

### Decision 8: Duplicate Detection & Concurrency Safety
- **Decision**: Normalize phones (`E.164`/digits stripping leading zeros/formatting via shared `normalizePhone`) and emails (`trim().toLowerCase()`) into indexed `normalized_phone` / `normalized_email` columns. Inside customer creation/update transactions, acquire PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) keyed on company + normalized identifier hashes when `duplicate_*_check = 'BLOCK'` (or `WARNING` without override), excluding `is_walkin = true` (`CUS-WALKIN`) and `status = 'MERGED'`.
- **Rationale**: Prevents race conditions on concurrent duplicate submissions even when `WARNING` + override or `DISABLED` policies allow non-unique rows (so a hard `UNIQUE` index would be too rigid for `WARNING`/`DISABLED` modes).

### Decision 9: Customer Settings & Walk-in Customer Seed
- **Decision**: Create `customer_settings` (one row per company) storing all 14 settings (`approval_required`, `phone_required`, `email_required`, `group_required`, `duplicate_phone_check`, `duplicate_email_check`, `duplicate_tax_number_check`, `allow_duplicate_override`, `auto_code_enabled`, `credit_enabled`, `credit_approval_required`, `address_required_for_delivery`, `default_group_id`, `walkin_customer_id`) and idempotently seed permanent Walk-in Customer `CUS-WALKIN` (`is_walkin = true`, `customer_type = 'INDIVIDUAL'`, `status = 'ACTIVE'`, `approval_status = 'NOT_REQUIRED'`, `allow_credit_sales = false`) with its `customer_individual_details` row.
- **Rationale**: Matches the codebase's module-settings pattern (`pricing_settings`, `promotion_settings`, `purchasing_settings`) and guarantees `CUS-WALKIN` is protected from deletion, archiving, merging, credit sales, and duplicate blocking.
