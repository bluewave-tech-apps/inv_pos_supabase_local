# Tasks: Supplier Management Module

**Input**: Design documents from `specs/009-supplier-management/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Feature 001-008 foundation & purchasing migrations applied, `pnpm` installed.  
**Tests**: Vitest tests included per specification acceptance criteria and TDD workflow.  
**Organization**: Tasks are grouped strictly by user story to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US10]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, and domain types.

- [x] T001 Initialize Supplier Management module directory structure and barrel exports in `src/modules/suppliers/index.ts`
- [x] T002 [P] Create comprehensive supplier domain TypeScript types, enums, and DTOs in `src/modules/suppliers/types/supplier.types.ts`
- [x] T003 [P] Implement AES-256-GCM encryption, decryption, and data masking utility in `src/modules/suppliers/utils/banking-crypto.ts`
- [x] T004 [P] Implement immutable audit logging helper service in `src/modules/suppliers/services/supplier-audit.service.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, migrations, PostgreSQL check constraints, immutability triggers, Supabase RLS policies, and RBAC catalog registrations that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against the local Supabase PostgreSQL instance.

- [x] T005 Define extended Prisma schema models (`SupplierCategory`, `Supplier`, `SupplierStatusHistory`, `SupplierContact`, `SupplierAddress`, `SupplierBankAccount`, `SupplierProduct`, `SupplierProductPrice`, `SupplierPriceBreak`, `SupplierDocument`, `SupplierDocumentAlert`, `SupplierEvaluation`, `SupplierEvaluationItem`) and relations in `prisma/schema.prisma`
- [x] T006 Create SQL migration for supplier tables, foreign keys, and column constraints in `prisma/migrations/20261109000003_suppliers_module_foundation/migration.sql`
- [x] T007 Implement PostgreSQL triggers for `supplier_status_history` immutability and `supplier_product_prices` non-overlapping date check in `prisma/migrations/20261109000004_suppliers_triggers_and_immutability/migration.sql`
- [x] T008 Implement Supabase Row-Level Security (RLS) policies and security-definer helper functions for supplier tables in `prisma/migrations/20261109000005_suppliers_rls_and_permissions/migration.sql`
- [x] T009 [P] Register Supplier screens (`/suppliers`, `/suppliers/new`, `/suppliers/:id`, `/suppliers/reports`) in `src/modules/rbac/registry/screens.registry.ts`
- [x] T010 [P] Register granular `suppliers.*` permission catalog entries in `src/modules/rbac/registry/permissions.catalog.ts`
- [x] T011 [P] Implement base Zod validation schemas for supplier master data in `src/modules/suppliers/schemas/supplier.schema.ts`

**Checkpoint**: Foundation ready — database schema, constraints, immutability triggers, and base schemas validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Supplier Registration, Classification & Status Lifecycle (Priority: P1) 🎯 MVP

**Goal**: Register new suppliers (Company or Individual) with legal credentials, assign categories, and enforce the lifecycle state machine (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` / `SUSPENDED` / `BLOCKED`) with immutable audit logging.

**Independent Test**: Create a draft supplier profile with unique code, legal name, category, tax ID, submit it for approval, have an authorized manager approve it, and verify the status transitions to `Active`, rendering the supplier selectable in Purchase Orders while retaining an immutable audit trail.

### Tests for User Story 1
- [x] T012 [P] [US1] Create unit and integration tests for supplier creation, duplicate tax ID check, and lifecycle state transitions in `src/test/suppliers/supplier-lifecycle.spec.ts`

### Implementation for User Story 1
- [x] T013 [P] [US1] Implement supplier category lookup and management service in `src/modules/suppliers/services/supplier-category.service.ts`
- [x] T014 [US1] Implement core Supplier master service (create, update, transition status, get by id, list with pagination) in `src/modules/suppliers/services/supplier.service.ts`
- [x] T015 [US1] Implement server functions for supplier CRUD, status transitions, and search in `src/modules/suppliers/api/suppliers.api.ts`
- [x] T016 [P] [US1] Implement Zustand store for supplier list filtering and pagination in `src/modules/suppliers/stores/supplier-list.store.ts`
- [x] T017 [P] [US1] Implement SupplierStatusBadge and SupplierStatusDialog components in `src/modules/suppliers/components/list/SupplierStatusBadge.tsx` and `src/modules/suppliers/components/list/SupplierStatusDialog.tsx`
- [x] T018 [P] [US1] Implement SupplierTable with server-side pagination, sorting, and status chips in `src/modules/suppliers/components/list/SupplierTable.tsx`
- [x] T019 [US1] Implement Supplier Catalog list screen and route in `src/routes/suppliers/index.tsx`
- [x] T020 [US1] Implement New Supplier registration wizard and route in `src/routes/suppliers/new.tsx`
- [x] T021 [US1] Implement Supplier Detail Master view and route shell in `src/routes/suppliers/$supplierId.tsx`
- [x] T022 [US1] Implement SupplierOverviewTab component with lifecycle actions and KPIs in `src/modules/suppliers/components/profile/SupplierOverviewTab.tsx`

**Checkpoint**: User Story 1 functional and independently testable. Suppliers can be created in draft, submitted, approved to active, deactivated, and listed.

---

## Phase 4: User Story 2 - Supplier Contacts & Multi-Address Directory (Priority: P1)

**Goal**: Maintain multiple commercial contacts (with department, title, email, phone) and categorized business addresses (`HEAD_OFFICE`, `BILLING`, `DELIVERY`, `RETURN`), enforcing exactly one primary contact and one primary address per type.

**Independent Test**: Add two contacts (marking the second as primary) and verify the first contact's primary status is atomically cleared; add two addresses (one Billing, one Delivery) and verify default location resolution.

### Tests for User Story 2
- [x] T023 [P] [US2] Create unit and integration tests for single-primary contact toggling and categorized address defaults in `src/test/suppliers/contacts-addresses.spec.ts`

### Implementation for User Story 2
- [x] T024 [P] [US2] Implement Zod validation schemas for contacts and addresses in `src/modules/suppliers/schemas/supplier-contact.schema.ts` and `src/modules/suppliers/schemas/supplier-address.schema.ts`
- [x] T025 [P] [US2] Implement SupplierContactService with atomic primary contact unsetting in `src/modules/suppliers/services/supplier-contact.service.ts`
- [x] T026 [P] [US2] Implement SupplierAddressService with categorized address defaults in `src/modules/suppliers/services/supplier-address.service.ts`
- [x] T027 [US2] Implement server functions for contacts and addresses CRUD in `src/modules/suppliers/api/supplier-contacts.api.ts` and `src/modules/suppliers/api/supplier-addresses.api.ts`
- [x] T028 [P] [US2] Implement SupplierContactsTab and ContactDialog components in `src/modules/suppliers/components/profile/SupplierContactsTab.tsx` and `src/modules/suppliers/components/profile/ContactDialog.tsx`
- [x] T029 [P] [US2] Implement SupplierAddressesTab and AddressDialog components in `src/modules/suppliers/components/profile/SupplierAddressesTab.tsx` and `src/modules/suppliers/components/profile/AddressDialog.tsx`

**Checkpoint**: User Story 2 functional. Contacts and multi-addresses can be managed with strict primary/default constraints.

---

## Phase 5: User Story 3 - Financial Configuration, Credit Management & Bank Account Protection (Priority: P1)

**Goal**: Configure payment modes (`CASH`, `CREDIT`, `BOTH`), credit limits, and credit periods; store AES-256-GCM encrypted bank accounts with masked display and secondary verification; enforce RBAC masking and soft credit limits.

**Independent Test**: Configure a supplier with `CREDIT` payment mode and 50,000 credit limit; verify non-financial staff cannot view plaintext bank accounts; verify credit exposure calculations; verify secondary verification before bank account activation.

### Tests for User Story 3
- [x] T030 [P] [US3] Create integration tests for bank account AES-256 encryption, unmasking permissions, CASH vs CREDIT rules, and credit exposure in `src/test/suppliers/financials-banking.spec.ts`

### Implementation for User Story 3
- [x] T031 [P] [US3] Implement Zod validation schemas for financials and bank accounts in `src/modules/suppliers/schemas/supplier-bank.schema.ts` and `src/modules/suppliers/schemas/supplier-financials.schema.ts`
- [x] T032 [US3] Implement SupplierBankingService with encryption at rest, masked returns, unmasking audit, and secondary verification in `src/modules/suppliers/services/supplier-banking.service.ts`
- [x] T033 [US3] Implement credit exposure calculation service in `src/modules/suppliers/services/supplier-credit.service.ts`
- [x] T034 [US3] Implement server functions for financial terms and bank account operations in `src/modules/suppliers/api/supplier-banking.api.ts`
- [x] T035 [P] [US3] Implement CreditExposureGauge and FinancialTermsCard in `src/modules/suppliers/components/profile/CreditExposureGauge.tsx` and `src/modules/suppliers/components/profile/FinancialTermsCard.tsx`
- [x] T036 [P] [US3] Implement SupplierBankAccountsTable and BankAccountDialog with masked fields in `src/modules/suppliers/components/profile/SupplierBankAccountsTable.tsx` and `src/modules/suppliers/components/profile/BankAccountDialog.tsx`
- [x] T037 [US3] Implement SupplierFinancialsTab component integrating financial terms, exposure, and bank accounts in `src/modules/suppliers/components/profile/SupplierFinancialsTab.tsx`

**Checkpoint**: User Story 3 functional. Sensitive bank accounts are encrypted and masked, credit limits are monitored, and cash/credit rules are enforced.

---

## Phase 6: User Story 4 - Supplier-Product Catalog & Purchasing Units (UOM) Association (Priority: P1)

**Goal**: Link central catalog products/variants to qualified suppliers, specifying supplier SKU, barcode, purchase UOM (with approved base conversion factor), MOQ, lead time, and preferred supplier designation.

**Independent Test**: Map Product A to Supplier S1 with Purchase UOM "Box of 24", MOQ 5 Boxes, and lead time 7 days; designate S1 as preferred supplier; verify duplicate mapping rejection and valid UOM conversion validation.

### Tests for User Story 4
- [x] T038 [P] [US4] Create unit and integration tests for supplier-product linking, UOM conversion validation, and preferred supplier toggling in `src/test/suppliers/products-catalog.spec.ts`

### Implementation for User Story 4
- [x] T039 [P] [US4] Implement Zod validation schemas for supplier product mapping in `src/modules/suppliers/schemas/supplier-product.schema.ts`
- [x] T040 [US4] Implement SupplierProductService with UOM conversion factor verification and preferred supplier assignment in `src/modules/suppliers/services/supplier-product.service.ts`
- [x] T041 [US4] Implement server functions for supplier-product catalog CRUD in `src/modules/suppliers/api/supplier-products.api.ts`
- [x] T042 [P] [US4] Implement LinkProductDialog with product search, variant picker, and UOM selector in `src/modules/suppliers/components/profile/LinkProductDialog.tsx`
- [x] T043 [P] [US4] Implement SupplierProductsTab and SupplierProductsTable in `src/modules/suppliers/components/profile/SupplierProductsTab.tsx` and `src/modules/suppliers/components/profile/SupplierProductsTable.tsx`

**Checkpoint**: User Story 4 functional. Catalog products can be linked with logistics parameters, approved purchase UOMs, and preferred vendor flags.

---

## Phase 7: User Story 5 - Historical Supplier Pricing & Quantity-Based Price Breaks (Priority: P1)

**Goal**: Maintain effective-dated supplier pricing agreements with quantity-based volume tiers (e.g. 1-49 @ $100, 50-99 @ $95, 100+ @ $90) with approval workflow and complete isolation from historical POs and retail POS prices.

**Independent Test**: Create a tiered price schedule for Product P1 from Supplier S1 effective for 1 year; verify resolution for 60 units applies $95; verify date range overlap collision detection; verify modifying pricing does not alter past POs or retail POS prices.

### Tests for User Story 5
- [x] T044 [P] [US5] Create unit and integration tests for tiered price resolution, date collision prevention, and pricing approval transitions in `src/test/suppliers/tiered-pricing.spec.ts`

### Implementation for User Story 5
- [x] T045 [P] [US5] Implement Zod validation schemas for price schedules and non-overlapping quantity breaks in `src/modules/suppliers/schemas/supplier-pricing.schema.ts`
- [x] T046 [US5] Implement SupplierPricingService with volume-break resolution, date-collision checking, and approval workflows in `src/modules/suppliers/services/supplier-pricing.service.ts`
- [x] T047 [US5] Implement server functions for price schedules and tier lookups in `src/modules/suppliers/api/supplier-pricing.api.ts`
- [x] T048 [P] [US5] Implement PriceBreaksTable and PriceScheduleDialog components in `src/modules/suppliers/components/profile/PriceBreaksTable.tsx` and `src/modules/suppliers/components/profile/PriceScheduleDialog.tsx`
- [x] T049 [US5] Implement SupplierPricingTab component in `src/modules/suppliers/components/profile/SupplierPricingTab.tsx`

**Checkpoint**: User Story 5 functional. Effective-dated tiered price agreements can be created, approved, and resolved without date overlaps or POS price mutations.

---

## Phase 8: User Story 7 - Centralized Approval Workflow & Separation of Duties (Priority: P1)

**Goal**: Route critical supplier actions (onboarding, bank account modifications, credit limit adjustments, price schedules, supplier suspension) through the Approval Engine with strict prohibition of self-approval.

**Independent Test**: Submit a bank account change as User A; attempt approval as User A (verify blocked with `SeparationOfDutiesError`); approve as User B (verify change committed and audit entry recorded).

### Tests for User Story 7
- [x] T050 [P] [US7] Create integration tests verifying separation of duties, self-approval prevention, rejection handling, and audit trail in `src/test/suppliers/separation-of-duties.spec.ts`

### Implementation for User Story 7
- [x] T051 [US7] Implement SupplierApprovalService integrating with `ApprovalPolicy` and `ApprovalAction` with systemic separation of duties enforcement in `src/modules/suppliers/services/supplier-approval.service.ts`
- [x] T052 [US7] Implement server functions for approval requests, approvals, and rejections in `src/modules/suppliers/api/supplier-approvals.api.ts`
- [x] T053 [P] [US7] Implement ApprovalDecisionModal and SupplierApprovalQueueDialog in `src/modules/suppliers/components/profile/ApprovalDecisionModal.tsx` and `src/modules/suppliers/components/profile/SupplierApprovalQueueDialog.tsx`
- [x] T054 [US7] Implement SupplierAuditTab displaying immutable status history and approval records in `src/modules/suppliers/components/profile/SupplierAuditTab.tsx`

**Checkpoint**: User Story 7 functional. Critical vendor operations require authorized approval with 0% allowance for self-approval.

---

## Phase 9: User Story 9 - Purchase Order & Goods Receipt Integration Safety (Priority: P1)

**Goal**: Integrate the supplier module with purchasing: active suppliers auto-populate purchasing defaults, credit limits trigger approval workflows on excess, suspended suppliers block new POs but allow receiving, and blocked suppliers prohibit dock receiving without direct inventory writes.

**Independent Test**: Create a PO for an active supplier; attempt PO creation for a suspended vendor (verify blocked); attempt PO exceeding credit limit (verify routed to elevated financial approval); receive goods at warehouse (confirm supplier receipt history updates with zero direct inventory ledger writes).

### Tests for User Story 9
- [x] T055 [P] [US9] Create integration tests for PO vendor search filtering, credit limit excess routing, suspension vs blocked dock behavior, and zero direct stock manipulation in `src/test/suppliers/purchasing-integration.spec.ts`

### Implementation for User Story 9
- [x] T056 [US9] Update PurchaseOrderService to enforce supplier active status checks, credit limit threshold evaluation, and `EXCEEDS_CREDIT_LIMIT` approval routing in `src/modules/purchasing/services/purchase-order.service.ts`
- [x] T057 [US9] Update PurchaseReceiveService to enforce blocked supplier dock receiving prevention in `src/modules/purchasing/services/purchase-receive.service.ts`
- [x] T058 [US9] Implement SupplierPurchasingService to query branch and warehouse scoped POs and receipts in `src/modules/suppliers/services/supplier-purchasing.service.ts`
- [x] T059 [US9] Implement server functions for scoped purchasing and receipt history in `src/modules/suppliers/api/supplier-purchasing.api.ts`
- [x] T060 [P] [US9] Implement SupplierPurchasingTab displaying scoped Purchase Orders and Goods Receipts in `src/modules/suppliers/components/profile/SupplierPurchasingTab.tsx`

**Checkpoint**: User Story 9 functional. Purchasing and receiving integrate safely with vendor lifecycle states, credit limit governance, and warehouse permissions.

---

## Phase 10: User Story 6 - Supplier Compliance Documents & Expiration Alerting (Priority: P2)

**Goal**: Upload, store, categorize, and verify statutory compliance documents in Supabase Storage; run automated daily expiration sweeps dispatching idempotent alerts at 30, 7, and 1-day thresholds; block PO creation on expired mandatory documents after grace period.

**Independent Test**: Upload a Tax Certificate expiring in 10 days; run expiration sweep and verify 7-day alert dispatched with zero duplicate replay; mark document verified; let document expire and verify new PO creation is blocked for this vendor.

### Tests for User Story 6
- [x] T061 [P] [US6] Create integration tests for document upload, verification transitions, idempotent alert sweeps, and mandatory document expiration PO blocking in `src/test/suppliers/documents-alerts.spec.ts`

### Implementation for User Story 6
- [x] T062 [P] [US6] Implement Zod validation schemas for compliance documents and verification decisions in `src/modules/suppliers/schemas/supplier-document.schema.ts`
- [x] T063 [US6] Implement SupplierDocumentService with Supabase Storage upload, verification state machine, and mandatory status checks in `src/modules/suppliers/services/supplier-document.service.ts`
- [x] T064 [US6] Implement SupplierDocumentMonitorService with idempotent 30/7/1-day expiration sweep runner in `src/modules/suppliers/services/supplier-document-monitor.service.ts`
- [x] T065 [US6] Implement server functions for document uploads, verification, download URLs, and alert dispatch in `src/modules/suppliers/api/supplier-documents.api.ts`
- [x] T066 [P] [US6] Implement UploadDocumentDialog with Supabase Storage file picker and expiration date inputs in `src/modules/suppliers/components/profile/UploadDocumentDialog.tsx`
- [x] T067 [P] [US6] Implement DocumentVerificationDialog and DocumentExpirationBadge in `src/modules/suppliers/components/profile/DocumentVerificationDialog.tsx` and `src/modules/suppliers/components/profile/DocumentExpirationBadge.tsx`
- [x] T068 [US6] Implement SupplierDocumentsTab component in `src/modules/suppliers/components/profile/SupplierDocumentsTab.tsx`

**Checkpoint**: User Story 6 functional. Statutory documents are tracked with verifiable expiration dates, idempotent advance alerts, and automated procurement blocks.

---

## Phase 11: User Story 8 - Automated & Manual Supplier Performance Evaluation (Priority: P2)

**Goal**: Compute automated performance scorecards from goods receipts (on-time 30%, quality 30%, fulfillment 20%, price competitiveness 10%, lead time 10%) and conduct structured manual periodic evaluations with qualitative scoring lines.

**Independent Test**: Run automated scorecard for a supplier with historical goods receipts; verify mathematical calculation matches weighted formula; verify insufficient data handling for vendors under minimum transaction threshold; submit and approve manual evaluation.

### Tests for User Story 8
- [x] T069 [P] [US8] Create unit and integration tests for scorecard mathematical weighting, minimum transaction threshold, and manual evaluation submission in `src/test/suppliers/scorecards.spec.ts`

### Implementation for User Story 8
- [x] T070 [P] [US8] Implement scorecard calculation mathematical engine and grade mapper in `src/modules/suppliers/utils/scorecard-calculator.ts`
- [x] T071 [P] [US8] Implement Zod validation schemas for automated and manual evaluations in `src/modules/suppliers/schemas/supplier-evaluation.schema.ts`
- [x] T072 [US8] Implement SupplierEvaluationService (computing receipt delivery metrics, quality acceptance ratios, and manual review records) in `src/modules/suppliers/services/supplier-evaluation.service.ts`
- [x] T073 [US8] Implement server functions for scorecard calculation and manual review submissions in `src/modules/suppliers/api/supplier-evaluations.api.ts`
- [x] T074 [P] [US8] Implement ScorecardSummaryCard with radar/breakdown metrics in `src/modules/suppliers/components/profile/ScorecardSummaryCard.tsx`
- [x] T075 [P] [US8] Implement ManualEvaluationDialog and EvaluationItemRow in `src/modules/suppliers/components/profile/ManualEvaluationDialog.tsx`
- [x] T076 [US8] Implement SupplierEvaluationTab component in `src/modules/suppliers/components/profile/SupplierEvaluationTab.tsx`

**Checkpoint**: User Story 8 functional. Automated scorecards and periodic reviews accurately reflect vendor delivery reliability and quality.

---

## Phase 12: User Story 10 - Comprehensive Supplier Reporting, Analytics & Data Export (Priority: P3)

**Goal**: Deliver an executive Supplier Analytics dashboard featuring spend analysis, compliance matrices, vendor score leaderboards, and CSV/Excel data exports.

**Independent Test**: Filter supplier reports by date range and category; verify spend KPIs match historical approved POs; export filtered dataset to CSV/Excel; verify compliance matrix accurately reflects document expirations.

### Tests for User Story 10
- [x] T077 [P] [US10] Create integration tests for spend aggregation, compliance matrix generation, and export formatting in `src/test/suppliers/reports-analytics.spec.ts`

### Implementation for User Story 10
- [x] T078 [P] [US10] Implement Zod validation schemas for report filtering and export options in `src/modules/suppliers/schemas/supplier-reports.schema.ts`
- [x] T079 [US10] Implement SupplierReportsService with spend aggregations, compliance matrices, and performance rankings in `src/modules/suppliers/services/supplier-reports.service.ts`
- [x] T080 [US10] Implement server functions for analytics metrics and spreadsheet export in `src/modules/suppliers/api/supplier-reports.api.ts`
- [x] T081 [P] [US10] Implement SupplierSpendChart and SpendByCategoryWidget in `src/modules/suppliers/components/reports/SupplierSpendChart.tsx` and `src/modules/suppliers/components/reports/SpendByCategoryWidget.tsx`
- [x] T082 [P] [US10] Implement ComplianceMatrixTable and VendorLeaderboardTable in `src/modules/suppliers/components/reports/ComplianceMatrixTable.tsx` and `src/modules/suppliers/components/reports/VendorLeaderboardTable.tsx`
- [x] T083 [US10] Implement Supplier Reports & Analytics screen and route in `src/routes/suppliers/reports.tsx`

**Checkpoint**: User Story 10 functional. Executives and procurement analysts have complete visibility over vendor spend, compliance health, and performance rankings.

---

## Phase 13: Polish & Cross-Cutting Concerns

**Purpose**: System integration, navigation menu wiring, quickstart validation, security audit, and full test suite verification.

- [x] T084 [P] Update navigation sidebar with Suppliers menu item (`/suppliers`, `/suppliers/reports`) and Lucide `Truck` icon in `src/components/layout/AppSidebar.tsx`
- [x] T085 [P] Add internationalization translations for supplier labels, tab titles, and error messages in `src/locales/en/suppliers.json` and `src/locales/ar/suppliers.json`
- [x] T086 Execute end-to-end quickstart walkthrough validation per `specs/009-supplier-management/quickstart.md`
- [x] T087 Run TypeScript typechecking across the entire repository with zero errors (`pnpm typecheck`)
- [x] T088 Run Vitest complete automated test suite verifying all supplier specifications pass (`pnpm test src/test/suppliers/`)

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    Setup["Phase 1: Setup"] --> Foundation["Phase 2: Foundational (Prerequisites)"]
    Foundation --> US1["Phase 3: US1 - Supplier Lifecycle (P1) 🎯 MVP"]
    US1 --> US2["Phase 4: US2 - Contacts & Addresses (P1)"]
    US1 --> US3["Phase 5: US3 - Financials & Banking (P1)"]
    US1 --> US4["Phase 6: US4 - Products & UOMs (P1)"]
    US4 --> US5["Phase 7: US5 - Tiered Pricing (P1)"]
    US1 --> US7["Phase 8: US7 - Approvals & SoD (P1)"]
    US3 & US5 --> US9["Phase 9: US9 - PO & Receiving Integration (P1)"]
    US1 --> US6["Phase 10: US6 - Compliance Documents (P2)"]
    US9 --> US8["Phase 11: US8 - Performance Evaluations (P2)"]
    US1 & US9 & US6 & US8 --> US10["Phase 12: US10 - Reports & Analytics (P3)"]
    US10 --> Polish["Phase 13: Polish & Cross-Cutting"]
```

### Within Each User Story
1. Tests written first (marked `[P]`) and verified
2. Validation schemas and domain types
3. Services and server functions
4. UI components and profile tab integration
5. Checkpoint verification before proceeding to the next story

---

## Parallel Execution Opportunities

### User Story 1 (MVP)
- T012 (Tests), T013 (Category Service), T016 (Zustand Store), T017 (Status Badges), T018 (Supplier Table) can all be authored in parallel.

### User Story 2 & 3
- US2 (Contacts & Addresses: T023-T029) and US3 (Financials & Bank Encryption: T030-T037) operate on completely separate files and can execute concurrently once US1 is complete.

### User Story 4 & 6
- US4 (Supplier Products & UOM: T038-T043) and US6 (Compliance Documents: T061-T068) can proceed in parallel.

---

## Implementation Strategy

### MVP First (User Story 1 Only)
1. Complete **Phase 1: Setup** (T001-T004)
2. Complete **Phase 2: Foundational** (T005-T011)
3. Complete **Phase 3: User Story 1** (T012-T022)
4. **STOP and VALIDATE**: Verify draft creation, approval, deactivation, and table listing work end-to-end.

### Incremental Delivery Schedule
1. **Increment 1 (MVP)**: Master vendor registration, lifecycle state machine, and table view (US1).
2. **Increment 2**: Contacts, multi-address logistics, and encrypted banking credentials (US2, US3).
3. **Increment 3**: Catalog products, purchase UOMs, tiered pricing, and approval governance (US4, US5, US7).
4. **Increment 4**: Purchasing & dock receiving integration safety (US9).
5. **Increment 5**: Compliance documents, expiration sweeps, and performance scorecards (US6, US8).
6. **Increment 6**: Spend analytics, compliance matrix, leaderboards, and exports (US10, Polish).

