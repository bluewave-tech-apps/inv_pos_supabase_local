# Tasks: Customer Management Module

**Input**: Design documents from `/specs/018-customer-management/`  
**Prerequisites**: [plan.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/plan.md), [spec.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/spec.md), [research.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/research.md), [data-model.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/data-model.md), [quickstart.md](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/quickstart.md), [contracts/](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/specs/018-customer-management/contracts)  
**Tests**: Explicitly required per specification and project verification plan (Database constraints, Backend CRUD/services, RBAC & RLS security, Frontend UI, POS/Pricing/Sales/Delivery/Finance integration tests).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US8]`) for user story phases only
- Exact file paths included in every task

---

## Phase 1: Setup (Module Skeleton, Schemas, Utils & Localization)

**Purpose**: Initialize `src/modules/customers/` structure, TypeScript DTOs, Zod schemas aligned with `contracts/`, normalization utilities, and bilingual EN/AR locales.

- [X] T001 Create module directory structure (`api/`, `components/`, `schemas/`, `services/`, `stores/`, `types/`, `utils/`) under `src/modules/customers/`
- [X] T002 [P] Define strict TypeScript domain types and DTOs (Individual/Business profiles, Groups, Tags, Addresses, Contacts, Credit, Notes, Documents, Merge, Timeline, Settings) in `src/modules/customers/types/customer.types.ts`
- [X] T003 [P] Create shared Zod validation schemas aligned with `specs/018-customer-management/contracts/*.ts` in `src/modules/customers/schemas/customer.schema.ts`
- [X] T004 [P] Implement phone/email normalization utilities (`normalizePhone`, `normalizeEmail`) and CSV sanitization helpers in `src/modules/customers/utils/customer-normalizers.ts`
- [X] T005 [P] Create English localization bundle for Customer Management screens, forms, statuses, credit, and settings in `src/locales/en/customers.json`
- [X] T006 [P] Create Arabic (RTL) localization bundle for Customer Management screens, forms, statuses, credit, and settings in `src/locales/ar/customers.json`
- [X] T007 Register `customers` i18n namespace in `src/lib/i18n/config.ts` and create Zustand UI state store in `src/modules/customers/stores/customer-ui.store.ts`

---

## Phase 2: Foundational (Database Foundation, Constraints, RLS, RBAC, Settings & Walk-in Seed)

**Purpose**: Blocking database schema extensions, new tables, constraints/triggers, PostgreSQL RLS, private storage bucket, RBAC registration, `customer_settings`, `CUS-WALKIN` seed, and core auth/audit/settings services. Corresponds to **Phase 0 – Architecture & Database Foundation**.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete and `pnpm prisma:generate` + Phase 0 DB/RLS verification succeed.

- [X] T008 Update `prisma/schema.prisma` with customer enums (`CustomerType`, `CustomerStatus`, `CustomerApprovalStatus`, `CustomerSource`, `DuplicateCheckPolicy`), non-destructive extensions on `CustomerGroup`, `Customer`, `CustomerAddress`, `CustomerCreditProfile`, and 13 new models (`CustomerIndividualDetail`, `CustomerBusinessDetail`, `CustomerContact`, `CustomerTag`, `CustomerTagAssignment`, `CustomerGroupHistory`, `CustomerNote`, `CustomerDocument`, `CustomerCreditLimitHistory`, `CustomerMergeHistory`, `CustomerAuditLog`, `CustomerExternalReference`, `CustomerSetting`)
- [X] T009 Create SQL migration `prisma/migrations/20261117100001_customers_schema_extension/migration.sql` altering existing customer tables and creating new tables, composite FKs, `CHECK` constraints, deferred subtype completeness trigger (`trg_customers_require_subtype_detail`), partial unique indexes (`uq_customer_addresses_default_billing`, `uq_customer_addresses_default_shipping`, `uq_customers_single_walkin`), geography validation trigger, append-only audit/merge triggers, search indexes, and `COMMENT ON TABLE/COLUMN`
- [X] T010 Create SQL migration `prisma/migrations/20261117100002_customers_rls_and_storage/migration.sql` enabling RLS on all customer tables using `public.current_employee_id()` and `public.has_permission(text)` and creating private Supabase Storage bucket `customer-documents` with authenticated server-controlled policies
- [X] T011 Create SQL migration `prisma/migrations/20261117100003_customers_rbac_settings_walkin/migration.sql` upserting `customers` module, registered screens, all granular `customers.*` permissions, role permission grants (preserving `super_admin`, `company_admin`, `branch_manager`, `sales_manager`, `sales_representative`/`sales_associate`, `pos_cashier`/`cashier`, `accountant`, plus `credit_manager`, `customer_service`, `delivery_manager`, `delivery_driver`), `customer_settings` company defaults, `CUS` document sequence, and permanent `CUS-WALKIN` Walk-in Customer
- [X] T012 [P] Update `src/modules/rbac/registry/modules.registry.ts`, `src/modules/rbac/registry/screens.registry.ts`, `src/modules/rbac/registry/permissions.catalog.ts`, and `src/modules/rbac/registry/default-roles.ts` with all Customer Management module, screen, permission, and role definitions
- [X] T013 [P] Add typed `customer.*` domain event payloads (`customer.created` through `customer.merged`) in `src/lib/events/domain-events.ts`
- [X] T014 Run `pnpm prisma:generate` and apply local database migrations, verifying generated Prisma client types via `pnpm typecheck`
- [X] T015 Implement `CustomerAuthService` enforcing granular `customers.*` permissions (with legacy `customers.customer.view`/`manage` compatibility), `GRANT`/`DENY` overrides, maker-checker credit approval rules, and company-wide vs branch/warehouse boundaries in `src/modules/customers/services/customer-auth.service.ts`
- [X] T016 Implement `CustomerAuditService` writing immutable `customer_audit_logs`, `security_audit_logs`, and `event_outbox` events without PII leakage in `src/modules/customers/services/customer-audit.service.ts`
- [X] T017 Implement `CustomerSettingsService` (read, validate, and update `customer_settings`) in `src/modules/customers/services/customer-settings.service.ts`
- [X] T018 Write Phase 0 database constraints, deferred subtype trigger, partial unique index, Walk-in seed, and RLS policy verification tests in `src/test/customers/phase0-foundation.test.ts`

**Checkpoint**: Phase 0 database foundation, RLS, RBAC, settings, and Walk-in Customer seed are verified and ready for story phases.

---

## Phase 3: User Story 1 - Individual & Business Customer Master Profiles (Priority: P1) 🎯 MVP

**Goal**: Provide centralized company-wide CRUD, automatic unique `CUS-*` code generation, strict Individual vs Business subtype enforcement, fast paginated search/filtering, and lifecycle status management (`ACTIVE`, `INACTIVE`, `BLOCKED`, `MERGED`/archived).

**Independent Test**: Create an Individual and a Business customer, verify automatic unique `CUS-*` codes and subtype detail exclusivity, search by code/name/legal name/phone/email/tax number, update profile fields, and block/deactivate/reactivate/archive a customer while confirming historical transactions stay intact.

### Tests for User Story 1

- [X] T019 [P] [US1] Write unit & integration tests for Individual/Business customer creation, auto-code generation, search filters, pagination, and status transitions in `src/test/customers/customer-core.test.ts`

### Implementation for User Story 1

- [X] T020 [US1] Implement `CustomerService` core Individual/Business CRUD, `DocumentSequence` `CUS-*` auto-code generation, paginated search across code/name/legal name/phone/email/tax number, and status lifecycle transitions (`ACTIVATE`, `DEACTIVATE`, `BLOCK`, `UNBLOCK`, `ARCHIVE`) in `src/modules/customers/services/customer.service.ts`
- [X] T021 [US1] Bridge `src/modules/sales/services/customer.service.ts` to delegate or remain 100% compatible with `src/modules/customers/services/customer.service.ts`
- [X] T022 [P] [US1] Implement TanStack Start server functions for Customer CRUD, listing, status changes, and settings in `src/modules/customers/api/customers.api.ts`
- [X] T023 [P] [US1] Implement REST API handlers (`GET/POST /api/customers`, `GET/PATCH /api/customers/:id`, `PATCH /api/customers/:id/status`, `GET/PATCH /api/customers/settings`) in `src/routes/api/customers/index.ts`, `src/routes/api/customers/$customerId.ts`, `src/routes/api/customers/$customerId/status.ts`, and `src/routes/api/customers/settings.ts`
- [X] T024 [P] [US1] Build reusable Customer UI components (StatusBadge, CustomerTable with TanStack Table, Individual/Business tabbed form, CustomerDetailsView, StatusChangeDialog, CustomerSettingsPage) under `src/modules/customers/components/`
- [X] T025 [US1] Create TanStack Router pages (`/customers`, `/customers/create`, `/customers/$customerId`, `/customers/$customerId/edit`, `/customers/settings`) under `src/routes/customers/`

**Checkpoint**: User Story 1 (Company-wide Individual & Business Customer Master + Settings) is independently functional and testable.

---

## Phase 4: User Story 2 - Configurable Duplicate Detection & Optional Customer Approval (Priority: P1)

**Goal**: Detect duplicate normalized phones, normalized emails, tax numbers, and commercial registration numbers using `DISABLED`/`WARNING`/`BLOCK` settings with concurrency-safe advisory locking and authorized override logging, plus optional `PENDING` -> `APPROVED`/`REJECTED` customer approval workflow.

**Independent Test**: Test duplicate checks under `WARNING` and `BLOCK`, test concurrent submissions, verify override requires `customers.duplicates.override` and reason, verify Walk-in Customer exclusion and identical-name non-blocking, and test enabling `approval_required` so pending customers cannot transact until approved.

### Tests for User Story 2

- [X] T026 [P] [US2] Write tests for phone/email/tax/CR duplicate policies (`DISABLED`, `WARNING`, `BLOCK`), concurrent submission locking, override audit, Walk-in exclusion, and approval gating in `src/test/customers/customer-duplicates-approval.test.ts`

### Implementation for User Story 2

- [X] T027 [US2] Implement `CustomerDuplicateService` with normalized phone/email/tax/CR lookup, PostgreSQL `pg_advisory_xact_lock` concurrency protection, `CUS-WALKIN` exclusion, and override logging in `src/modules/customers/services/customer-duplicate.service.ts`
- [X] T028 [US2] Integrate duplicate detection and optional `approval_required` workflow (`approveCustomer`, `rejectCustomer`, transaction eligibility checks) into `src/modules/customers/services/customer.service.ts`
- [X] T029 [P] [US2] Expose approve/reject server functions and REST routes (`POST /api/customers/:id/approve`, `POST /api/customers/:id/reject`) in `src/modules/customers/api/customers.api.ts`, `src/routes/api/customers/$customerId/approve.ts`, and `src/routes/api/customers/$customerId/reject.ts`
- [X] T030 [US2] Build DuplicateMatchWarningDialog (showing matched records + authorized override reason form) and ApprovalActionBar components in `src/modules/customers/components/` and integrate into create/edit/detail pages

**Checkpoint**: Duplicate detection and optional customer approval are fully functional and enforced server-side.

---

## Phase 5: User Story 3 - Customer Groups, Tags & Pricing/Promotion Integration (Priority: P1)

**Goal**: Provide Customer Groups CRUD (with default Price List, default Credit Policy, group assignment history, inactive-group guard, and delete protection), Customer Tags CRUD and multi-tag assignments, and verified integration with Pricing Engine and Promotions Engine.

**Independent Test**: Create a Customer Group with a default price list and credit limit, assign a customer + multiple tags, verify `customer_group_history`, confirm inactive/used groups cannot accept new assignments or be deleted, and verify Pricing & Promotions evaluate customer group and tags accurately.

### Tests for User Story 3

- [X] T031 [P] [US3] Write tests for Customer Groups CRUD, history tracking, delete/inactive guards, Customer Tags multi-assignment, Price List fallback, and Promotion tag/group eligibility in `src/test/customers/customer-groups-tags.test.ts`

### Implementation for User Story 3

- [X] T032 [P] [US3] Implement `CustomerGroupService` (CRUD, activate/deactivate, assign customer, list group customers, price list sync, group history, historical-usage delete protection) in `src/modules/customers/services/customer-group.service.ts`
- [X] T033 [P] [US3] Implement `CustomerTagService` (tag CRUD, assign/remove multiple tags per customer) in `src/modules/customers/services/customer-tag.service.ts`
- [X] T034 [P] [US3] Add server functions and REST routes for `/api/customer-groups/**` and `/api/customer-tags/**` + `/api/customers/:id/tags/**` in `src/modules/customers/api/customer-groups-tags.api.ts` and `src/routes/api/customer-groups/` / `src/routes/api/customer-tags/`
- [X] T035 [US3] Integrate `customer_groups.default_price_list_id` into `src/modules/pricing/services/pricing-resolution.service.ts` and verify customer/group/tag evaluation in `src/modules/promotions/services/condition-evaluator.service.ts`
- [X] T036 [P] [US3] Build Groups & Tags UI screens (GroupsList, GroupFormDialog, GroupDetailsView, GroupCustomersTable, TagsManagementView, TagPicker) and TanStack Router routes (`/customers/groups`, `/customers/groups/create`, `/customers/groups/$groupId`, `/customers/tags`) under `src/modules/customers/components/` and `src/routes/customers/`

**Checkpoint**: Customer Groups, Tags, Pricing fallback, and Promotion segmentation work end-to-end.

---

## Phase 6: User Story 6 - POS Customer Selection & Permanent Walk-in Customer (Priority: P1)

**Goal**: Provide sub-second lightweight POS customer search (`GET /api/customers/search`), quick customer creation where permitted, permanent `CUS-WALKIN` protection, mid-cart repricing confirmation, and POS checkout validation (allowing cash sales on Credit Hold when customer is Active).

**Independent Test**: Search customers from POS without loading documents/history, select `CUS-WALKIN` (and confirm delete/archive/merge/credit-sale attempts fail), quick-create a customer where permitted, switch customers mid-cart to trigger repricing policy, and confirm Credit Hold blocks credit sales while allowing cash sales.

### Tests for User Story 6

- [X] T037 [P] [US6] Write POS lookup, Walk-in protection, mid-cart repricing, and cash-vs-credit-hold checkout tests in `src/test/customers/customer-pos-integration.test.ts`

### Implementation for User Story 6

- [X] T038 [US6] Implement lightweight `searchCustomersForPos` query projection in `src/modules/customers/services/customer.service.ts` and `GET /api/customers/search` handler in `src/routes/api/customers/search.ts`
- [X] T039 [US6] Upgrade `src/modules/pos/api/pos-checkout.api.ts`, `src/modules/pos/services/pos-sales.service.ts`, and `src/modules/pos/services/pos-checkout.service.ts` to validate customer `status`/`approval_status`, resolve Price List via `PricingResolutionService`, allow pure cash sales on Credit Hold, and enforce `CUS-WALKIN` rules
- [X] T040 [US6] Update `src/modules/pos/components/CustomerSelectorDrawer.tsx` and `src/modules/pos/components/CustomerChangeConfirmationModal.tsx` to use lightweight search, quick Walk-in selection, permission-gated quick create, and credit/hold status badges

**Checkpoint**: POS integration and permanent Walk-in Customer behavior are verified and fast.

---

## Phase 7: User Story 8 - Granular RBAC, Scope Enforcement, Audit & Domain Events (Priority: P1)

**Goal**: Ensure every customer screen, button, server function, API route, and database table enforces granular `customers.*` permissions, `GRANT`/`DENY` overrides, Delivery Driver data minimization, immutable audit logging, and reliable `EventOutbox` publishing (`customer.*` events) without blocking POS.

**Independent Test**: Test all 11 business role profiles (Super Admin, Company Admin, Branch Manager, Sales Manager, Sales Employee, POS Cashier, Accountant, Credit Manager, Customer Service, Delivery Manager, Delivery Driver) against allowed/denied endpoints and RLS queries, plus verify `EventOutbox` event emission.

### Tests for User Story 8

- [X] T041 [P] [US8] Write comprehensive RBAC & PostgreSQL RLS security tests (cashier credit denial, sales employee credit denial, driver customer-directory denial, direct API bypass rejection, document isolation, merge permission check) in `src/test/customers/customer-rbac-rls.test.ts`

### Implementation for User Story 8

- [X] T042 [US8] Enforce `RBACRouteGuard` and `PermissionGate` across all customer routes (`src/routes/customers/**`) and action buttons (`src/modules/customers/components/**`)
- [X] T043 [US8] Restrict Delivery Driver projections in fulfillment/delivery queries (`src/modules/sales/services/sales-fulfillment.service.ts`) so drivers only receive assigned delivery recipient name, phone, and shipping snapshot
- [X] T044 [US8] Implement `EventOutbox` dispatcher hooks for all 13 `customer.*` events (`customer.created`..`customer.merged`) with PII minimization and non-blocking execution in `src/modules/customers/services/customer-audit.service.ts` and `src/modules/notifications/services/notification.service.ts`

**Checkpoint**: Full defense-in-depth RBAC/RLS security and domain event delivery verified.

---

## Phase 8: User Story 4 - Multiple Customer Addresses, Contacts & Delivery Snapshots (Priority: P2)

**Goal**: Manage multiple geographic addresses (over `addresses`, `countries`, `regions`, `address_types`) with independent active default billing and shipping addresses, GPS coordinates, delivery instructions, soft-archiving, multiple business contacts, and immutable snapshots across Sales Orders, Invoices, and Delivery/Fleetbase.

**Independent Test**: Add multiple addresses to a customer, verify independent default billing & shipping toggles (including one address as both), verify geographic country/region validation, edit/archive an address after creating a Sales Order/Invoice/Fulfillment, and verify historical snapshots remain unchanged.

### Tests for User Story 4

- [X] T045 [P] [US4] Write tests for multi-address CRUD, independent default billing/shipping uniqueness, country/region hierarchy validation, soft-archive, multi-contact primary constraint, and Sales/Invoice/Delivery snapshot immutability in `src/test/customers/customer-addresses-contacts.test.ts`

### Implementation for User Story 4

- [X] T046 [P] [US4] Implement `CustomerAddressService` (add, edit, soft-archive, set default billing/shipping/both atomically, validate country/region hierarchy & GPS coordinates) in `src/modules/customers/services/customer-address.service.ts`
- [X] T047 [P] [US4] Implement `CustomerContactService` (add, edit, deactivate, single active primary contact toggle) in `src/modules/customers/services/customer-contact.service.ts`
- [X] T048 [P] [US4] Add server functions and REST routes for `/api/customers/:id/addresses/**` and `/api/customers/:id/contacts/**` in `src/modules/customers/api/customer-addresses-contacts.api.ts` and `src/routes/api/customers/$customerId/`
- [X] T049 [US4] Ensure `SalesOrderService`, `SalesInvoiceService`, and `SalesFulfillmentService` capture immutable customer name/code/tax/billing/shipping/recipient/GPS snapshots at creation/posting/dispatch without storing Fleetbase IDs on customer records in `src/modules/sales/services/`
- [X] T050 [P] [US4] Build CustomerAddressesTab, AddressFormDialog (country/region cascade + GPS picker), DefaultAddressBadges, and CustomerContactsTab components and integrate into Customer Details (`/customers/$customerId`)

**Checkpoint**: Multiple addresses, independent defaults, contacts, and immutable Sales/Invoice/Delivery snapshots work cleanly.

---

## Phase 9: User Story 5 - Customer Credit Profile, Credit Hold & Finance Integration (Priority: P2)

**Goal**: Provide full credit profile management (limit, currency, payment terms, credit allowance, effective dates), separate credit limit modification and approval permissions (with maker-checker enforcement), credit hold/release workflows, credit limit history, and real-time AR/outstanding/overdue balance integration via Finance (`SalesCreditService`).

**Independent Test**: Update a credit limit, confirm pending approval when `credit_approval_required = true` and verify maker-checker blocks self-approval, place and release a Credit Hold with dedicated permissions, and verify live Finance outstanding/available credit calculation.

### Tests for User Story 5

- [X] T051 [P] [US5] Write tests for credit profile CRUD, credit approval separation/maker-checker, hold/release permissions, credit limit history, non-negative constraints, and live Finance exposure integration in `src/test/customers/customer-credit.test.ts`

### Implementation for User Story 5

- [X] T052 [US5] Implement `CustomerCreditService` wrapping `customer_credit_profiles`, `customer_credit_holds`, `customer_credit_limit_history`, maker-checker approval, hold/release, and delegating live exposure to `SalesCreditService.calculateCreditExposure` in `src/modules/customers/services/customer-credit.service.ts`
- [X] T053 [P] [US5] Add server functions and REST routes for `/api/customers/:id/credit-profile/**` and credit approval queue in `src/modules/customers/api/customer-credit.api.ts` and `src/routes/api/customers/$customerId/credit-profile/`
- [X] T054 [P] [US5] Build CreditProfileTab, CreditLimitEditDialog, CreditApprovalQueuePage (`/customers/credit-approvals`), CreditHoldsPage (`/customers/credit`), and CreditLimitHistoryTable under `src/modules/customers/components/` and `src/routes/customers/`

**Checkpoint**: Credit profile governance, approval separation, holds, and Finance-sourced exposure are complete.

---

## Phase 10: User Story 7 - Timeline, Notes, Private Documents, Merge, Import/Export, Channels & Reports (Priority: P2)

**Goal**: Implement cross-module Customer Activity Timeline (querying POS, Sales, Invoices, Payments, Returns/Refunds, Deliveries, Promotions, Notes, Group/Credit changes), Notes & Private Documents (Supabase Storage signed URLs), non-cyclic Customer Merge, CSV Import/Export, Sales Channel external customer deduplication, and Customer Statistics/Reports.

**Independent Test**: Add notes and upload a document to private storage, inspect the unified Customer Timeline across modules, sync an online order via `customer_external_references` without creating duplicates, import/export CSV rows, and merge a duplicate source customer into a master customer while verifying cycle rejection and preserved history.

### Tests for User Story 7

- [X] T055 [P] [US7] Write tests for cross-module Customer Timeline, private document signed URLs, non-cyclic Customer Merge, CSV Import/Export validation/duplicates, and Sales Channel external reference deduplication in `src/test/customers/customer-advanced.test.ts`

### Implementation for User Story 7

- [X] T056 [P] [US7] Implement `CustomerNotesDocsService` (notes CRUD + private Supabase Storage `customer-documents` upload/signed-download metadata) in `src/modules/customers/services/customer-notes-docs.service.ts`
- [X] T057 [P] [US7] Implement `CustomerHistoryService` aggregating chronological events from `sales_orders`, `sales_invoices`, `payment_transactions`, `sales_returns`, `refund_requests`, `sales_fulfillments`, `coupon_redemptions`, `promotion_applications`, `customer_group_history`, `customer_credit_limit_history`, `customer_notes`, and `customer_audit_logs` in `src/modules/customers/services/customer-history.service.ts`
- [X] T058 [US7] Implement `CustomerMergeService` (self-merge/already-merged/cyclic guard, Walk-in guard, transactional reference preservation, mark source `MERGED`, immutable `customer_merge_history`, emit `customer.merged`) in `src/modules/customers/services/customer-merge.service.ts`
- [X] T059 [P] [US7] Implement `CustomerImportExportService` (CSV row validation, auto-code generation, configured duplicate checks, filtered export) and `CustomerReportsService` (KPIs, acquisition, status, group, credit summaries) in `src/modules/customers/services/customer-import-export.service.ts` and `src/modules/customers/services/customer-reports.service.ts`
- [X] T060 [US7] Update `src/modules/sales-channels/services/sales-channel-order-import.service.ts` to resolve/link `customer_external_references` before creating customers so online channel sync prevents duplicates
- [X] T061 [P] [US7] Add server functions and REST routes for notes, documents, history, merge, import/export, and reports under `src/modules/customers/api/` and `src/routes/api/customers/`
- [X] T062 [P] [US7] Build TimelineTab, NotesDocsTab, CustomerMergeWizard (`/customers/merge`), CustomerImportExportPage (`/customers/import-export`), and CustomerReportsPage (`/customers/reports`) under `src/modules/customers/components/` and `src/routes/customers/`

**Checkpoint**: All advanced features (Timeline, Notes/Documents, Merge, Import/Export, Online Channel deduplication, Reports) are operational.

---

## Phase 11: Polish, Dynamic Sidebar & Full Regression Verification

**Purpose**: Wire the dynamic permission-gated Customer Management sidebar tree, global command search, end-to-end integration tests, typechecking, and documentation updates.

- [X] T063 Update `src/components/layout/AppSidebar.tsx` and `src/components/layout/CommandSearchDialog.tsx` with the complete permission-gated Customer Management navigation hierarchy (Customers, Groups, Tags, Credit Management, Merge, Import/Export, Settings)
- [X] T064 [P] Write frontend component & route protection tests (form validation, dynamic sidebar visibility, unauthorized route/button hiding) in `src/test/customers/customer-ui.test.tsx`
- [X] T065 [P] Update module documentation in `docs/` and `specs/018-customer-management/quickstart.md` with verified implementation notes
- [X] T066 Run full verification: `pnpm typecheck`, `pnpm test`, and existing POS/Sales/Pricing/Promotions/Refunds regression suites (`vitest run`) and fix any failures

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Independent — starts immediately.
- **Phase 2 (Foundational / Phase 0)**: Depends on Phase 1 — **BLOCKS** all user stories (`US1`–`US8`).
- **Phase 3 (`US1` - Customer Core)**: Depends on Phase 2.
- **Phase 4 (`US2` - Duplicates & Approval)**: Depends on Phase 2 + `T020` (`CustomerService`).
- **Phase 5 (`US3` - Groups & Tags)**: Depends on Phase 2 (can run in parallel with `US1`/`US2` after Phase 2).
- **Phase 6 (`US6` - POS Integration & Walk-in)**: Depends on `US1`, `US2`, `US3`.
- **Phase 7 (`US8` - RBAC, RLS & Events)**: Depends on Phase 2 + integrates across `US1`–`US6`.
- **Phase 8 (`US4` - Addresses, Contacts & Delivery)**: Depends on Phase 2 + `US1`.
- **Phase 9 (`US5` - Credit & Finance)**: Depends on Phase 2 + `US1` + `US3`.
- **Phase 10 (`US7` - Timeline, Notes/Docs, Merge, Import/Export, Reports)**: Depends on `US1`, `US3`, `US4`, `US5`.
- **Phase 11 (Polish & Verification)**: Depends on all desired stories completing.

### Parallel Opportunities

- Within Phase 1: `T002`–`T006` run in parallel.
- Within Phase 2: `T012` (RBAC registries) and `T013` (domain events) run in parallel while migrations (`T009`–`T011`) are authored.
- After Phase 2 & `US1` core (`T020`): `US3` (Groups/Tags), `US4` (Addresses/Contacts), and `US5` (Credit) can be developed in parallel by separate engineers.
- Within each story: test files (`[P]`), server functions/REST handlers (`[P]`), and atomic UI components (`[P]`) execute concurrently once the story's core service interface is fixed.

---

## Implementation Strategy

### MVP Scope (P1 Core)
1. Complete **Phase 1 (Setup)** + **Phase 2 (Foundational / Phase 0 DB, RLS, RBAC, Settings, Walk-in)**.
2. Complete **Phase 3 (`US1`)**, **Phase 4 (`US2`)**, **Phase 5 (`US3`)**, **Phase 6 (`US6`)**, and **Phase 7 (`US8`)**.
3. Validate MVP independently: Individual & Business customers, Groups & Tags, duplicate detection, optional approval, POS lightweight search + `CUS-WALKIN`, and RBAC/RLS enforcement.

### Incremental Delivery (P2 Extensions)
4. Add **Phase 8 (`US4` Addresses, Contacts & Delivery Snapshots)**.
5. Add **Phase 9 (`US5` Credit Profiles & Finance Exposure)**.
6. Add **Phase 10 (`US7` Timeline, Notes/Docs, Merge, Import/Export, Reports)**.
7. Complete **Phase 11 (Sidebar, UI Tests & Full Regression Suite)**.
