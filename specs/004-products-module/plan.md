# Implementation Plan: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle

**Branch**: `004-products-module` | **Date**: 2026-11-03 | **Spec**: [spec.md](./spec.md)  
**Input**: Products Module Specification — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle

---

## Summary

Implement an enterprise-grade Products Module providing an authoritative single source of truth for all sellable, purchasable, and stockable items. The system delivers:
1. **Hierarchical Categorization & Brand Management** with cycle detection and company isolation.
2. **Authoritative Product Master Foundation** supporting multiple product types (`STOCKABLE`, `CONSUMABLE`, `SERVICE`, `DIGITAL`, `BUNDLE`, `KIT`), bilingual metadata (English/Arabic), base UOM, tax defaults, and storage condition compliance.
3. **Discrete Lifecycle State Machine & Approval Governance** (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` → `ARCHIVED` / `REJECTED`) with configurable company policies, Segregation of Duties (Anti-Self-Approval), and variant completeness gates.
4. **Advanced Multi-Dimensional Attribute & Variant Permutation Matrix** for configurable products (`has_variants = true`), generating combinations with unique variant SKUs while keeping simple products streamlined.
5. **Immutable SKU History & Multi-Barcode Resolution Engine**, guaranteeing zero SKU collision, un-reissuable retired SKUs, and <200ms barcode scanning lookup.
6. **High-Precision Multi-Tier Unit of Measure Conversions** (`Decimal(24, 12)`) integrated with the foundational units module to guarantee zero mathematical inventory drift.
7. **PostgreSQL Multi-Tenant Row-Level Security (RLS) & Security Audit Trail** for complete multi-tenant isolation and regulatory traceability.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js v26.1  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg.Pool`)
- `zod` v3.24.2, `react-hook-form` v7.54.2
- `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `i18next` & `react-i18next` v17, `decimal.js` v10.6.0  
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS  
**Testing**: Vitest v3.0.7 (unit, integration, schema validation, contract tests)  
**Target Platform**: Web (modern desktop and tablet/mobile browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (TanStack Start SSR + React 19)  
**Performance Goals**:
- Product search by code, name, SKU, or barcode: < 300ms across 100,000 catalog items (SC-001).
- POS / Scanner barcode resolution: < 200ms (SC-005).
- Variant matrix generation (20 combinations): < 2 seconds without UI freeze (SC-003).
- Fast product creation: complete simple product in < 90 seconds (SC-002).  
**Constraints**:
- Strict multi-tenant isolation via `company_id` and PostgreSQL RLS.
- Zero SKU collision: 100% rejection of in-use and historically retired SKUs (SC-004).
- Zero inventory drift: Unit conversions calculated with exact decimal precision (`Decimal(24, 12)`).
- Complete physical balance separation: No stock quantities stored on Product Master (FR-009, FR-010).
- Anti-Self-Approval enforcement when configured in company approval policy.  
**Scale/Scope**: Support 100,000+ products per company, up to 100 variants per configurable product, unlimited hierarchical category depth, multi-level UOM conversions, and bilingual English/Arabic localization.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
|---|---|---|
| **I. Package Manager: pnpm** | The repository strictly uses `pnpm` (`pnpm-lock.yaml`, `pnpm-workspace.yaml`). | **PASS** |
| **II. Testing: Vitest** | Testing suite runs Vitest v3.0.7 (`vitest.config.ts`, `src/tests/*`). | **PASS** |
| **III. UI & Design System** | Uses Radix UI primitives, shadcn-compatible structure, Tailwind CSS 4, and Lucide React icons. | **PASS** |
| **IV. Client State Management: Zustand** | Zustand stores manage catalog filters, variant generator modal state, and dry-run import preview. | **PASS** |
| **V. API & Server State: TanStack Query & TanStack Start** | Server functions via `createServerFn` and client data fetching via `@tanstack/react-query`. | **PASS** |
| **VI. Forms & Validation: React Hook Form + Zod** | All mutations validated with synchronized Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies enforcing tenant isolation. | **PASS** |
| **VIII. Localization: Bilingual Support** | Full English & Arabic bidirectional UI support with bilingual name fields (`name`, `nameAr`). | **PASS** |
| **IX. Separation of Concerns: Master vs Balances** | Product Master contains zero warehouse physical stock quantities; physical balances reside in stock tables. | **PASS** |
| **X. Immutability & Audit Trail** | Sensitive master updates, SKU alterations, and approvals append to `product_sku_history` and `security_audit_logs`. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/004-products-module/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical audit & architecture decisions
├── data-model.md        # Phase 1 complete relational entities & dictionary
├── quickstart.md        # Phase 1 operational & setup quickstart guide
├── contracts/           # Phase 1 interface contracts
│   ├── products-api.contract.ts
│   ├── categories-brands-api.contract.ts
│   ├── variants-attributes-api.contract.ts
│   ├── sku-uom-api.contract.ts
│   └── import-export-api.contract.ts
└── tasks.md             # Phase 2 task execution breakdown (/speckit.tasks)
```

### Source Code Architecture

```text
src/
├── generated/
│   └── prisma/                              # Prisma 7 generated client
├── modules/
│   └── products/                            # Products Module
│       ├── api/                             # TanStack Start Server Functions
│       │   ├── products.server.ts           # Product CRUD & lifecycle transitions
│       │   ├── categories.server.ts         # Categories & taxonomy operations
│       │   ├── brands.server.ts             # Brand management operations
│       │   ├── variants.server.ts           # Attributes & variant matrix operations
│       │   ├── sku-barcodes.server.ts       # SKU history & barcode resolution
│       │   ├── unit-conversions.server.ts   # Product packaging UOM conversions
│       │   └── import-export.server.ts      # Bulk dry-run validation & import
│       ├── components/                      # React UI Components (Tailwind 4 + Radix)
│       │   ├── ProductCatalogTable.tsx      # Main catalog data table (TanStack Table)
│       │   ├── ProductMasterForm.tsx        # Product creation / editing form
│       │   ├── ProductLifecycleBadge.tsx    # Lifecycle state visualization
│       │   ├── ProductApprovalActions.tsx   # Submit, approve, reject actions
│       │   ├── VariantMatrixGenerator.tsx   # Cartesian matrix generator UI
│       │   ├── VariantDetailDrawer.tsx      # Variant attribute & SKU editor
│       │   ├── SkuHistoryModal.tsx          # SKU audit & change history dialog
│       │   ├── MultiBarcodeManager.tsx      # Barcode manager & primary designation
│       │   ├── UnitConversionTable.tsx      # Packaging conversion factor manager
│       │   ├── CategoryTreeManager.tsx      # Interactive hierarchical taxonomy tree
│       │   ├── BrandManagerDialog.tsx       # Brand list & editor
│       │   └── BulkImportWizard.tsx         # Dry-run preview & error table
│       ├── hooks/                           # React Query hooks
│       │   ├── useProducts.ts
│       │   ├── useProductCategories.ts
│       │   ├── useBrands.ts
│       │   ├── useProductVariants.ts
│       │   └── useBarcodeScanner.ts
│       ├── schemas/                         # Zod Validation Schemas
│       │   ├── product.schema.ts
│       │   ├── category.schema.ts
│       │   ├── brand.schema.ts
│       │   ├── variant.schema.ts
│       │   ├── sku-barcode.schema.ts
│       │   └── import.schema.ts
│       ├── services/                        # Core Backend Services & Business Logic
│       │   ├── products.service.ts
│       │   ├── categories.service.ts
│       │   ├── brands.service.ts
│       │   ├── variants.service.ts
│       │   ├── sku-governance.service.ts
│       │   ├── barcodes.service.ts
│       │   ├── unit-conversions.service.ts
│       │   └── import-export.service.ts
│       ├── stores/                          # Zustand Client Stores
│       │   └── product-filter.store.ts      # Filter, search, and table preferences
│       └── types/                           # TypeScript Domain Types
│           └── products.types.ts
├── routes/
│   └── products/                            # TanStack Router Pages
│       ├── index.tsx                        # Catalog list & filtering view
│       ├── new.tsx                          # Create product wizard
│       ├── categories.tsx                   # Category tree management view
│       ├── brands.tsx                       # Brand management view
│       ├── import-export.tsx                # Bulk catalog import/export
│       └── $productId/
│           ├── index.tsx                    # Product master detail overview
│           ├── edit.tsx                     # Product master edit view
│           └── variants.tsx                 # Variant matrix & attribute manager
```

---

## Complexity Tracking

| Violation / Complexity | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Dedicated `product_sku_history` table | Guaranteed prevention of historical SKU reassignment across years of catalog changes | Soft-delete or unique index on current products allows reusing old SKUs after deletion, causing severe warehouse scanner picking errors |
| Separate `Product` vs `ProductVariant` entities | Supports both simple products (no artificial variants) and complex matrix products without clutter | "Always create a default variant" pattern adds overhead and joins for 80% of catalog items that are non-variant |
| Discrete Server Functions for Lifecycle Transitions | Enforces approval rules, anti-self-approval, completeness verification, and immutability | Generic update endpoint allows client payloads to bypass state machine validation gates |
