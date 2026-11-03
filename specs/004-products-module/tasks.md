# Tasks: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle

**Input**: Design documents from `/specs/004-products-module/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`)  
**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/`  
**Status**: Ready for Execution  

**Organization**: Tasks are grouped by user story to enable independent, test-driven implementation and verification of each capability slice.

## Format: `- [ ] [TaskID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (distinct file targets, no incomplete dependencies)
- **[Story]**: Mapped user story tag (`[US1]` through `[US7]`)
- Every task includes explicit repository file paths.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish product module directory structure, domain TypeScript types, permissions, and routing registry.

- [x] T001 Create directory structure for products module in `src/modules/products/api/`, `src/modules/products/components/`, `src/modules/products/hooks/`, `src/modules/products/schemas/`, `src/modules/products/services/`, `src/modules/products/stores/`, `src/modules/products/types/`, `src/routes/products/`, and `src/test/products/`
- [x] T002 [P] Define domain TypeScript types and enums (`ProductType`, `ProductStatus`, `BarcodeType`, `AttributeDisplayType`, `ApprovalActionType`) in `src/modules/products/types/products.types.ts`
- [x] T003 [P] Register standard product permissions (`products.product.view`, `products.product.create`, `products.product.update`, `products.product.delete`, `products.approval.approve`, `products.sku.change`, `products.product.import`, `products.category.manage`) in `src/modules/rbac/registry/permissions.catalog.ts` and screens in `src/modules/rbac/registry/screens.registry.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema expansion, Prisma 7 client generation, core models, and PostgreSQL RLS security infrastructure that blocks all downstream user stories.

**⚠️ CRITICAL**: No user story implementation can begin until this foundational phase is complete.

- [x] T004 Define complete Prisma schema models for `ProductCategory`, `Brand`, `Product`, `ProductVariant`, `ProductAttribute`, `ProductAttributeValue`, `ProductVariantAttributeValue`, `ProductSkuHistory`, `ProductBarcode`, `ProductUnitConversion`, and `ProductApprovalHistory` in `prisma/schema.prisma`
- [x] T005 Generate updated Prisma 7 client and types via `pnpm prisma:generate` in `src/generated/prisma/`
- [x] T006 Create and apply PostgreSQL migration with tables, foreign keys, unique constraints, and indexes in `prisma/migrations/20261103000001_products_module_foundation/migration.sql`
- [x] T007 [P] Apply PostgreSQL Row-Level Security (RLS) policies and security functions for all 11 product tables in `prisma/migrations/20261103000002_products_rls_policies/migration.sql`
- [x] T008 [P] Implement base product catalog filter state management store in `src/modules/products/stores/product-filter.store.ts`

**Checkpoint**: Foundation ready — database tables, Prisma models, RLS security policies, and base types are operational.

---

## Phase 3: User Story 1 - Enterprise Product Master Foundation & Classification (Priority: P1) 🎯 MVP

**Goal**: Deliver authoritative product master records with bilingual metadata (English/Arabic), hierarchical categories with circular loop prevention, brand assignments, product types (`STOCKABLE`, `CONSUMABLE`, `SERVICE`, `DIGITAL`, `BUNDLE`, `KIT`), base UOM, default tax, and search filtering.

**Independent Test**: Create a multi-level category hierarchy, define a brand, create a standard stockable product linked to both, and verify that the product master record is persisted, tenant-isolated, search-indexed, and viewable in the catalog.

### Tests for User Story 1

- [x] T009 [P] [US1] Unit and schema validation tests for category taxonomy, brand, and product master validation in `src/test/products/product-master.test.ts`
- [x] T010 [P] [US1] Integration test for hierarchical category cycle prevention and deletion protection in `src/test/products/category-cycle.test.ts`

### Implementation for User Story 1

- [x] T011 [P] [US1] Create Zod schemas for Category and Brand management in `src/modules/products/schemas/category.schema.ts` and `src/modules/products/schemas/brand.schema.ts`
- [x] T012 [P] [US1] Create Zod schema for Product Master creation and updates in `src/modules/products/schemas/product.schema.ts`
- [x] T013 [US1] Implement Category business service with cycle detection and delete protection in `src/modules/products/services/categories.service.ts`
- [x] T014 [US1] Implement Brand business service in `src/modules/products/services/brands.service.ts`
- [x] T015 [US1] Implement Product Master foundation service (CRUD, search, filtering) in `src/modules/products/services/products.service.ts`
- [x] T016 [US1] Implement Category and Brand server functions (`createCategoryServerFn`, `updateCategoryServerFn`, `deleteCategoryServerFn`, `getCategoryTreeServerFn`, `createBrandServerFn`, `listBrandsServerFn`) in `src/modules/products/api/categories.server.ts` and `src/modules/products/api/brands.server.ts`
- [x] T017 [US1] Implement Product Master server functions (`createProductServerFn`, `updateProductServerFn`, `getProductByIdServerFn`, `listProductsServerFn`) in `src/modules/products/api/products.server.ts`
- [x] T018 [P] [US1] Create React Query hooks for products, categories, and brands in `src/modules/products/hooks/useProducts.ts`, `src/modules/products/hooks/useProductCategories.ts`, and `src/modules/products/hooks/useBrands.ts`
- [x] T019 [P] [US1] Implement Hierarchical Category Tree manager component in `src/modules/products/components/CategoryTreeManager.tsx`
- [x] T020 [P] [US1] Implement Brand management modal and list component in `src/modules/products/components/BrandManagerDialog.tsx`
- [x] T021 [P] [US1] Implement Product Master Form component with bilingual fields, category picker, and UOM selector in `src/modules/products/components/ProductMasterForm.tsx`
- [x] T022 [P] [US1] Implement Product Catalog Table component using TanStack Table with pagination, search, and type badges in `src/modules/products/components/ProductCatalogTable.tsx`
- [x] T023 [US1] Create Product Catalog list route view in `src/routes/products/index.tsx`
- [x] T024 [US1] Create Category Tree management route view in `src/routes/products/categories.tsx`
- [x] T025 [US1] Create Brand management route view in `src/routes/products/brands.tsx`
- [x] T026 [US1] Create New Product wizard route view in `src/routes/products/new.tsx`
- [x] T027 [US1] Create Product Detail overview route view in `src/routes/products/$productId/index.tsx`
- [x] T028 [US1] Create Product Edit route view in `src/routes/products/$productId/edit.tsx`

**Checkpoint**: User Story 1 complete — product master records, taxonomy categories, brands, and catalog browsing function independently.

---

## Phase 4: User Story 2 - Product Lifecycle Governance, Status Transitions & Optional Multi-Level Approval (Priority: P1)

**Goal**: Implement a discrete product lifecycle state machine (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` → `ARCHIVED` / `REJECTED`) with configurable company approval policies, Segregation of Duties (Anti-Self-Approval), and variant completeness gates.

**Independent Test**: Draft an incomplete product, submit for approval, verify approval is blocked if self-approving when prohibited, approve with an authorized approver, verify product activates, and verify variant-enabled product activation is blocked with zero variants.

### Tests for User Story 2

- [x] T029 [P] [US2] Unit and integration test for lifecycle state machine, completeness validation, and anti-self-approval rule in `src/test/products/lifecycle-governance.test.ts`

### Implementation for User Story 2

- [x] T030 [P] [US2] Define lifecycle transition Zod schemas (`submitForApprovalSchema`, `approveProductSchema`, `rejectProductSchema`, `activateProductSchema`, `deactivateProductSchema`, `archiveProductSchema`) in `src/modules/products/schemas/lifecycle.schema.ts`
- [x] T031 [US2] Implement Lifecycle Governance service enforcing transitions, anti-self-approval, and variant activation checks in `src/modules/products/services/lifecycle.service.ts`
- [x] T032 [US2] Implement lifecycle transition server functions (`submitForApprovalServerFn`, `approveProductServerFn`, `rejectProductServerFn`, `activateProductServerFn`, `deactivateProductServerFn`, `archiveProductServerFn`) in `src/modules/products/api/products.server.ts`
- [x] T033 [P] [US2] Implement Product Lifecycle status badge and state indicator component in `src/modules/products/components/ProductLifecycleBadge.tsx`
- [x] T034 [P] [US2] Implement Product Approval & Transition action bar component in `src/modules/products/components/ProductApprovalActions.tsx`
- [x] T035 [P] [US2] Implement Product Approval History timeline drawer in `src/modules/products/components/ProductApprovalHistoryDrawer.tsx`
- [x] T036 [US2] Integrate lifecycle actions and status badges into Product Details view in `src/routes/products/$productId/index.tsx`

**Checkpoint**: User Story 2 complete — controlled lifecycle transitions, audit logging, and anti-self-approval operate reliably.

---

## Phase 5: User Story 3 - Advanced Variant Matrix & Multi-Dimensional Attribute Management (Priority: P2)

**Goal**: Build multi-dimensional attribute definitions (Size, Color, Flavor, Material) with display types (`SELECT`, `COLOR_SWATCH`, `RADIO`, `BUTTON_GROUP`) and a Cartesian product permutation generator for products where `has_variants = true`, while keeping simple products streamlined.

**Independent Test**: Create a product with variants enabled, define Size and Color attributes, generate a 20-variant permutation matrix with unique suggested SKUs in under 2 seconds, persist combinations, and toggle individual variant active status.

### Tests for User Story 3

- [x] T037 [P] [US3] Unit tests for attribute validation, Cartesian product generator, and variant uniqueness in `src/test/products/variant-matrix.test.ts`

### Implementation for User Story 3

- [x] T038 [P] [US3] Define Zod schemas for Attributes, Attribute Values, and Variant Matrix in `src/modules/products/schemas/variant.schema.ts`
- [x] T039 [US3] Implement Cartesian product permutation generator and attribute service in `src/modules/products/services/variants.service.ts`
- [x] T040 [US3] Implement Variant & Attribute server functions (`createAttributeServerFn`, `listAttributesServerFn`, `generateMatrixPreviewServerFn`, `bulkCreateVariantsServerFn`, `getProductVariantsServerFn`, `toggleVariantStatusServerFn`) in `src/modules/products/api/variants.server.ts`
- [x] T041 [P] [US3] Create React Query hooks for product variants and attributes in `src/modules/products/hooks/useProductVariants.ts`
- [x] T042 [P] [US3] Implement Attribute Manager dialog with color picker and swatch preview in `src/modules/products/components/AttributeManagerDialog.tsx`
- [x] T043 [P] [US3] Implement Variant Matrix Generator dialog displaying permutation preview table and SKU builder in `src/modules/products/components/VariantMatrixGenerator.tsx`
- [x] T044 [P] [US3] Implement Variant Detail drawer component with independent active toggle in `src/modules/products/components/VariantDetailDrawer.tsx`
- [x] T045 [US3] Create Variant Matrix & Attribute management route view in `src/routes/products/$productId/variants.tsx`

**Checkpoint**: User Story 3 complete — multi-dimensional attribute configuration and high-throughput variant matrix generation operational.

---

## Phase 6: User Story 4 - Immutable SKU History, Governance & Multi-Barcode Resolution (Priority: P2)

**Goal**: Enforce company-wide SKU uniqueness, immutable historical tracking across SKU changes (preventing reissuing retired SKUs), multi-barcode management with primary tagging, and sub-200ms POS/scanner resolution.

**Independent Test**: Assign a primary SKU, change the SKU with a mandatory reason, verify the old SKU is preserved in `product_sku_history`, attempt to assign that old SKU to another product (verify rejected), and scan a barcode to resolve the product and packaging unit in under 200ms.

### Tests for User Story 4

- [x] T046 [P] [US4] Integration tests for SKU alteration, immutable history recording, retired SKU collision rejection, and barcode scanning in `src/test/products/sku-barcode.test.ts`

### Implementation for User Story 4

- [x] T047 [P] [US4] Define Zod schemas for SKU changes and barcode management in `src/modules/products/schemas/sku-barcode.schema.ts`
- [x] T048 [US4] Implement SKU Governance service enforcing historical uniqueness, normalization, and audit logging in `src/modules/products/services/sku-governance.service.ts`
- [x] T049 [US4] Implement Multi-Barcode resolution service with primary barcode constraint and sub-200ms lookup in `src/modules/products/services/barcodes.service.ts`
- [x] T050 [US4] Implement SKU & Barcode server functions (`changeSkuServerFn`, `getSkuHistoryServerFn`, `addBarcodeServerFn`, `removeBarcodeServerFn`, `resolveBarcodeServerFn`) in `src/modules/products/api/sku-barcodes.server.ts`
- [x] T051 [P] [US4] Implement SKU History timeline modal component in `src/modules/products/components/SkuHistoryModal.tsx`
- [x] T052 [P] [US4] Implement Multi-Barcode manager component with symbology selector and primary tag in `src/modules/products/components/MultiBarcodeManager.tsx`
- [x] T053 [P] [US4] Implement client-side `useBarcodeScanner` hook for keyboard/wedge scanner event listening in `src/modules/products/hooks/useBarcodeScanner.ts`
- [x] T054 [US4] Integrate SKU Change button and Barcode Manager into Product Details view in `src/routes/products/$productId/index.tsx`

**Checkpoint**: User Story 4 complete — immutable SKU history, retired SKU guard, and scanner barcode resolution operational.

---

## Phase 7: User Story 5 - Hierarchical Unit of Measure Conversions & Precision Calculations (Priority: P2)

**Goal**: Deliver multi-tier packaging unit conversions (Piece, Pack, Carton, Pallet) with exact decimal precision (`Decimal(24, 12)`), preventing zero rounding drift in warehouse receiving and inventory ledgers.

**Independent Test**: Configure a product with base unit `Piece`, define packaging unit `Carton` with factor 24, calculate stock conversion for 10 cartons, and verify that the calculated base quantity equals exactly 240 pieces with zero drift.

### Tests for User Story 5

- [x] T055 [P] [US5] Unit tests verifying decimal conversion calculations (`Decimal(24, 12)`), non-zero/non-negative validation, and zero rounding drift in `src/test/products/unit-conversions.test.ts`

### Implementation for User Story 5

- [x] T056 [P] [US5] Define Zod schemas for Product Packaging Unit Conversions in `src/modules/products/schemas/unit-conversion.schema.ts`
- [x] T057 [US5] Implement Product Unit Conversion service using `decimal.js` for exact base quantity translation in `src/modules/products/services/unit-conversions.service.ts`
- [x] T058 [US5] Implement Unit Conversion server functions (`addUnitConversionServerFn`, `getUnitConversionsServerFn`, `calculateBaseQuantityServerFn`) in `src/modules/products/api/unit-conversions.server.ts`
- [x] T059 [P] [US5] Implement Unit Conversion Table component with factor calculation preview in `src/modules/products/components/UnitConversionTable.tsx`
- [x] T060 [US5] Integrate Unit Conversion manager into Product Details view in `src/routes/products/$productId/index.tsx`

**Checkpoint**: User Story 5 complete — high-precision packaging conversions and drift-free quantity translations operational.

---

## Phase 8: User Story 6 - Tax Inheritance, Variant Overrides & Storage/Handling Compliance (Priority: P3)

**Goal**: Enable default product tax inheritance with variant tax override precedence, alongside storage compliance specifications (refrigeration, fragile, temperature ranges, batch/lot tracking, and expiration requirements).

**Independent Test**: Set a 15% standard VAT on a parent product, set a zero-rated tax override on a variant, verify tax lookup honors the override hierarchy, and verify storage compliance flags surface in storage specifications.

### Tests for User Story 6

- [x] T061 [P] [US6] Unit tests for tax inheritance, variant tax override resolution, and storage compliance validation in `src/test/products/tax-storage.test.ts`

### Implementation for User Story 6

- [x] T062 [US6] Implement Tax & Storage compliance resolution service (variant override precedence, lot/expiration rule validation) in `src/modules/products/services/tax-storage.service.ts`
- [x] T063 [P] [US6] Implement Storage & Compliance specifications card component (refrigeration, temperature, fragile, batch/expiration flags) in `src/modules/products/components/StorageComplianceCard.tsx`
- [x] T064 [US6] Integrate Storage Compliance card and Tax override selector into Product Form and Detail view in `src/modules/products/components/ProductMasterForm.tsx` and `src/routes/products/$productId/index.tsx`

**Checkpoint**: User Story 6 complete — tax inheritance, variant overrides, and storage compliance rules operational.

---

## Phase 9: User Story 7 - Controlled Bulk Import, Export & Comprehensive Audit Logging (Priority: P3)

**Goal**: Implement CSV/Excel bulk catalog import with non-destructive dry-run error preview, atomic batch execution, permission-filtered catalog export, and immutable audit log tracking.

**Independent Test**: Upload a catalog file containing validation errors, verify dry-run reports all errors without committing, correct the file, execute atomic import, and verify audit log records capture batch creation with user attribution.

### Tests for User Story 7

- [x] T065 [P] [US7] Integration tests for dry-run validation, duplicate SKU detection, transactional import execution, and audit log generation in `src/test/products/import-export.test.ts`

### Implementation for User Story 7

- [x] T066 [P] [US7] Define Zod schemas for CSV/Excel catalog import and export filters in `src/modules/products/schemas/import-export.schema.ts`
- [x] T067 [US7] Implement Bulk Import & Export service with non-destructive dry-run error aggregation, batch committing, and column permission filtering in `src/modules/products/services/import-export.service.ts`
- [x] T068 [US7] Implement Import & Export server functions (`validateImportFileServerFn`, `executeImportServerFn`, `exportCatalogServerFn`) in `src/modules/products/api/import-export.server.ts`
- [x] T069 [P] [US7] Implement Bulk Import Wizard component with file drag-and-drop, dry-run error preview table, and progress bar in `src/modules/products/components/BulkImportWizard.tsx`
- [x] T070 [US7] Create Bulk Catalog Import & Export route view in `src/routes/products/import-export.tsx`

**Checkpoint**: User Story 7 complete — dry-run bulk import, permission-filtered export, and comprehensive audit trail operational.

---

## Final Phase: Polish & Cross-Cutting Concerns

**Purpose**: System regression testing, bilingual localization validation, main navigation integration, and build health verification.

- [x] T071 End-to-end regression test suite covering complete product lifecycle, variant generation, SKU changes, and barcode scanning in `src/test/products/products-e2e.test.ts`
- [x] T072 [P] Verify English and Arabic translation strings for all products module UI screens and badges in `src/locales/en/products.json` and `src/locales/ar/products.json`
- [x] T073 Add Navigation link for Products Module with permission guard in main application sidebar `src/components/layout/AppSidebar.tsx`
- [x] T074 Execute TypeScript typecheck (`pnpm typecheck`) and Vitest test suite (`pnpm test`) to guarantee zero regression and 100% build health

---

## Dependencies & Execution Order

```mermaid
graph TD
    Phase1[Phase 1: Setup] --> Phase2[Phase 2: Foundational Schema & RLS]
    Phase2 --> US1[Phase 3: US1 - Product Master & Catalog Foundation]
    US1 --> US2[Phase 4: US2 - Lifecycle Governance & Approval]
    US1 --> US3[Phase 5: US3 - Variant Matrix & Attributes]
    US1 --> US4[Phase 6: US4 - SKU Governance & Barcodes]
    US1 --> US5[Phase 7: US5 - Packaging Unit Conversions]
    US1 --> US6[Phase 8: US6 - Tax & Storage Compliance]
    US1 --> US7[Phase 9: US7 - Bulk Import & Export]
    
    US2 --> Polish[Final Phase: Polish & E2E Verification]
    US3 --> Polish
    US4 --> Polish
    US5 --> Polish
    US6 --> Polish
    US7 --> Polish
```

### Story Dependencies:
- **Foundational (Phase 2)**: Prerequisite for ALL user stories.
- **US1 (Product Master Foundation)**: Prerequisite for US2 through US7.
- **US2 (Lifecycle Governance)**: Can proceed immediately after US1.
- **US3 (Variant Matrix)**: Can proceed immediately after US1; independent of US4 and US5.
- **US4 (SKU & Barcodes)**: Can proceed immediately after US1; supports variants from US3 when available.
- **US5 (Unit Conversions)**: Can proceed immediately after US1.
- **US6 (Tax & Storage Compliance)**: Can proceed after US1 and US3.
- **US7 (Bulk Import/Export)**: Can proceed after US1, US4, and US5.

---

## Parallel Execution Opportunities

- **Phase 1**: `T002` (Types) and `T003` (Permissions) can run in parallel.
- **Phase 2**: `T007` (RLS policies) and `T008` (Zustand store) can run in parallel.
- **Phase 3 (US1)**:
  - `T009`, `T010` (Tests) can run in parallel.
  - `T011`, `T012` (Schemas) can run in parallel.
  - `T018`, `T019`, `T020`, `T021`, `T022` (UI components) can run in parallel once services exist.
- **Phase 4 (US2)**:
  - `T029` (Tests), `T030` (Schemas), `T033`, `T034`, `T035` (UI components) can run in parallel.
- **Phase 5 (US3)**:
  - `T037` (Tests), `T038` (Schemas), `T041` (Hooks), `T042`, `T043`, `T044` (UI components) can run in parallel.
- **Phase 6 (US4)**:
  - `T046` (Tests), `T047` (Schemas), `T051`, `T052`, `T053` (UI components/hooks) can run in parallel.
- **Phase 7 (US5)**:
  - `T055` (Tests), `T056` (Schemas), `T059` (UI component) can run in parallel.
- **Phase 8 (US6)**:
  - `T061` (Tests), `T063` (UI card) can run in parallel.
- **Phase 9 (US7)**:
  - `T065` (Tests), `T066` (Schemas), `T069` (Wizard component) can run in parallel.

---

## Implementation Strategy & MVP Scope

1. **MVP Release (Phases 1, 2, 3)**:
   - Establish database tables, Prisma models, RLS security policies.
   - Deliver Category taxonomy, Brand registry, Product Master creation, and Catalog list.
   - At this checkpoint, Catalog Managers can create, classify, search, and view standard products.
2. **Increment 2 (Phase 4)**:
   - Deliver Lifecycle Governance (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE`), Anti-Self-Approval, and audit trails.
3. **Increment 3 (Phases 5, 6, 7)**:
   - Add Variant Permutation Matrix, SKU History Governance, Barcode Scanner lookup (<200ms), and Packaging UOM conversions (`Decimal(24, 12)`).
4. **Increment 4 (Phases 8, 9, Polish)**:
   - Add Tax overrides, Storage Compliance, Dry-run Bulk Import/Export, and complete E2E regression suite.

