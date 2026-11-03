# Phase 0 Research & Technical Architecture Decisions: Products Module

**Feature**: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle  
**Branch**: `004-products-module`  
**Status**: Completed  
**Date**: 2026-11-03  

---

## 1. Enterprise Product Master Data Architecture vs Legacy Starter Table Migration

### Context & Problem Statement
The current repository contains an early, minimalist starter `Product` table (`id` UUID, `storeId` UUID, flat `category` string, `stockQuantity`, `minStockThreshold`) referenced by legacy `stock_movements` and `order_items`. In contrast, the enterprise specification dictates a multi-tenant product master (`company_id: BigInt`, bilingual `name` / `name_ar`, hierarchical `category_id`, optional `brand_id`, `product_type`, `status`, `has_variants`, `base_uom_id: BigInt`, `default_tax_id: BigInt`, storage compliance, etc.) with strict separation of concerns between catalog master data and physical warehouse inventory balances.

### Decision
Upgrade the `Product` model to full enterprise master specifications with `BigInt` ID, `companyId: BigInt` tenant isolation, and link to existing foundational entities (`Company`, `UnitOfMeasure`, `Tax`, `StorageCondition`, `Employee`). For existing legacy relations (`OrderItem`, `StockMovement`):
1. In `products` table, use `id BigInt @id @default(autoincrement())`.
2. Transition `order_items.productId` and `stock_movements.productId` to reference the enterprise `Product.id` (`BigInt`).
3. Explicitly remove physical inventory balances (`stockQuantity`, `minStockThreshold`) from the Product Master entity as required by Functional Requirements FR-009 and FR-010. Real physical balances are stored in dedicated warehouse location stock balance tables.
4. Maintain `storeId` or `companyId` compatibility by ensuring company-level catalog ownership with branch/store operational availability.

### Rationale
- All Phase A through Phase E enterprise models (`Company`, `Branch`, `Warehouse`, `Employee`, `UnitOfMeasure`, `Tax`) use `BigInt` identifiers for maximum scalability, index compactness, and performance in PostgreSQL.
- Storing stock quantities on product master records violates core enterprise ERP architecture principles: a product exists in multiple warehouses, storage zones, and shelf bins across different branches. Storing a single scalar `stockQuantity` on the master record causes race conditions, lock contention, and prevents multi-warehouse inventory tracking.
- Upgrading the schema cleanly in Prisma 7 with a dedicated migration ensures alignment with the project constitution and avoids dual-model divergence.

### Alternatives Considered
- *Alternative A: Separate `EnterpriseProduct` table alongside legacy `Product` table.* Rejected because it would introduce permanent architectural debt, confusion over which product table to query, and duplicate API endpoints.
- *Alternative B: Keep UUID for `Product` while using `BigInt` for everything else.* Rejected because foreign keys to `Company`, `UnitOfMeasure`, `Tax`, and `Employee` are all `BigInt`, making relational joins inconsistent and increasing foreign key index overhead by 4x.

---

## 2. Hierarchical Category Taxonomy & Circular Reference Prevention

### Context & Problem Statement
Categories must support arbitrary nesting depth (e.g., *Beverages → Hot Drinks → Coffee → Whole Bean*), bilingual labels (English/Arabic), and category codes unique within a company. The system must strictly prevent circular loops (e.g., Category A is parent of Category B, and Category B is set as parent of Category A).

### Decision
Implement `ProductCategory` with self-referencing adjacency list (`parentCategoryId BigInt?`), indexed by `(companyId, code)` and `(companyId, parentCategoryId)`. Loop prevention is enforced at two levels:
1. **Application Service Validation**: A recursive cycle-detection query (`getAncestorCategoryIds`) checks that the target `parentCategoryId` is not the category itself and does not appear in the subtree of the category being moved.
2. **Database Constraint / CTE Validation**: A PostgreSQL check function / recursive CTE trigger prevents circular parent assignments even under direct SQL operations.
3. Prohibit deletion of categories that have active child categories (`count(children) > 0`) or assigned products (`count(products) > 0`), requiring explicit deactivation (`isActive = false`) or reassignment instead.

### Rationale
- Adjacency list with indexed parent pointer is standard, simple to maintain, supports atomic node renames, and easily allows subtree retrieval using standard recursive CTEs (`WITH RECURSIVE category_tree AS (...)`).
- Enforcing cycle detection in both application logic and database triggers provides defense-in-depth against race conditions.

### Alternatives Considered
- *Alternative A: Materialized Path string (e.g. `1/4/12/`).* Rejected because moving a parent category requires updating the paths of all descendants in a batch transaction, increasing lock contention on large category trees.
- *Alternative B: Nested Set Model (`lft`, `rgt`).* Rejected because inserts and tree reorganization require rewriting massive index ranges, creating performance bottlenecks during catalog updates.

---

## 3. Product Lifecycle State Machine, Approval Policies & Segregation of Duties

### Context & Problem Statement
Products must progress through discrete lifecycle states: `DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` → `ARCHIVED` (and `REJECTED`). Unverified products cannot be ordered, received, or sold at POS. When approval workflow is enabled in company settings, self-approval by the creator must be blocked if anti-self-approval is configured. Furthermore, products with `has_variants = true` cannot be activated with zero variants.

### Decision
1. **Discrete State Enum**: `ProductStatus` enum with values: `DRAFT`, `PENDING_APPROVAL`, `ACTIVE`, `INACTIVE`, `ARCHIVED`, `REJECTED`.
2. **Dedicated Mutation Server Functions**: Direct mutation of the `status` field via standard update APIs is strictly prohibited. State transitions must occur exclusively through dedicated transition functions:
   - `submitProductForApprovalServerFn(productId)`: Validates completeness; transitions `DRAFT` / `REJECTED` → `PENDING_APPROVAL`.
   - `approveProductServerFn(productId, notes)`: Checks `products.approval.approve` permission, validates company approval policy, enforces anti-self-approval (rejection if `approverEmployeeId == product.createdByEmployeeId` when `allowSelfApproval == false`), and transitions `PENDING_APPROVAL` → `ACTIVE`.
   - `rejectProductServerFn(productId, reason)`: Records rejection reason; transitions `PENDING_APPROVAL` → `REJECTED`.
   - `activateProductServerFn(productId)`: For companies with approval disabled, directly validates completeness and transitions `DRAFT` → `ACTIVE`.
   - `deactivateProductServerFn(productId, reason)`: Transitions `ACTIVE` → `INACTIVE`.
   - `archiveProductServerFn(productId, reason)`: Transitions `INACTIVE` → `ARCHIVED`.
3. **Variant Activation Gate**: If `product.hasVariants == true`, the activation validator executes a count check: `SELECT COUNT(*) FROM product_variants WHERE product_id = :id AND is_active = true`. If count is 0, activation throws `ValidationError: "Cannot activate variant-enabled product with zero active variants"`.
4. **Audit Trail**: Every transition appends a record to `product_approval_history` and `security_audit_logs`.

### Rationale
- State transitions require strict business invariant checks that cannot be safely captured in generic CRUD operations.
- Anti-self-approval enforces Segregation of Duties (SoD) required for ISO, SOX, and enterprise financial compliance.

### Alternatives Considered
- *Alternative A: Generic update API with status payload.* Rejected because clients could bypass validation gates, approval rules, and anti-self-approval by simply sending `{ status: 'ACTIVE' }`.

---

## 4. Multi-Dimensional Attribute Matrix Permutation & Unique SKU Generator

### Context & Problem Statement
Enterprises sell simple goods (single sellable unit, `has_variants = false`) and complex configurable goods (`has_variants = true`, e.g. T-Shirt with Size and Color). For configurable goods, merchandising specialists select attributes and values, generate the permutation matrix, and selectively enable combinations, each receiving an unambiguous SKU.

### Decision
1. **Attribute Data Model**:
   - `ProductAttribute`: `company_id`, `code`, `name`, `name_ar`, `display_type` (`SELECT`, `COLOR_SWATCH`, `RADIO`, `BUTTON_GROUP`).
   - `ProductAttributeValue`: `attribute_id`, `code`, `value`, `value_ar`, `color_hex`, `sort_order`.
   - `ProductVariant`: `product_id`, `company_id`, `variant_code`, `variant_name`, `variant_name_ar`, `sku`, `base_uom_id`, `tax_id`, `is_active`.
   - `ProductVariantAttributeValue`: Junction table linking `variant_id`, `attribute_id`, and `attribute_value_id`.
2. **Permutation Engine (Cartesian Product)**:
   - Client-side & server-side pure Cartesian product utility: `generateVariantMatrix(attributesWithValues)`.
   - Default SKU generation pattern: `${productCode}-${valCode1}-${valCode2}` (sanitized to uppercase alphanumeric and dashes).
   - Duplicate attribute combination guard: Unique composite index or application-level sorting guard ensuring no two variants of the same product share the identical set of attribute values.
3. **Simple Product Simplicity**: When `has_variants = false`, no `ProductVariant` records are created; the product master itself possesses the primary SKU, base UOM, barcodes, and pricing.

### Rationale
- Forcing simple products to create "dummy" variants introduces needless cognitive and database overhead. Simple products remain simple; variant-enabled products receive full matrix power.
- Decoupling attributes into reusable master entities allows company-wide attribute standards (e.g. Standard European Shoe Sizes) across multiple product lines.

### Alternatives Considered
- *Alternative A: JSONB column on Product for all variant data.* Rejected because JSONB makes relational joins with inventory balances, stock movements, and POS order items fragile, unindexable by foreign keys, and prevents strict RLS and uniqueness enforcement.
- *Alternative B: Always require 1 default variant for every simple product.* Rejected because it adds unnecessary table joins and complexity for 80% of retail and F&B products that are non-variant.

---

## 5. Immutable SKU Governance, History Registry & Multi-Barcode Resolution Engine

### Context & Problem Statement
In retail and ERP operations, a SKU (Stock Keeping Unit) is a mission-critical alphanumeric identifier. SKUs are occasionally changed due to supplier repackaging, rebranding, or catalog restructuring. When a SKU is changed, historical sales and warehouse movements must remain auditable, and retired SKUs must NEVER be reissued to different products within the company. Furthermore, products and variants often have multiple barcodes (e.g. single piece barcode, 6-pack box barcode, 24-carton barcode).

### Decision
1. **Normalized SKU Registry & Uniqueness**:
   - Primary `sku` column on `Product` (for simple products) and `ProductVariant` (for variants).
   - Normalized SKU helper: `normalizedSku = sku.trim().toUpperCase().replace(/\s+/g, '')`.
   - Company-wide uniqueness: `UNIQUE(company_id, sku)`.
2. **Immutable SKU History Table (`product_sku_history`)**:
   - Columns: `id`, `company_id`, `product_id`, `variant_id?`, `sku`, `normalized_sku`, `is_current`, `effective_from`, `effective_to?`, `change_reason`, `changed_by_employee_id`, `created_at`.
   - Invariant Enforcement: When allocating or changing a SKU, the system queries both `products`, `product_variants`, AND `product_sku_history`. If `normalized_sku` has ever been used in the company, assignment to a different entity is strictly rejected (`ConflictError: "SKU 'XYZ' was previously used and retired. Reissuing retired SKUs is prohibited."`).
   - Atomic change: Modifying a SKU sets `is_current = false` and `effective_to = NOW()` on the old history entry, inserts a new history entry with `is_current = true`, updates the product/variant table, and writes to `security_audit_logs`.
3. **Multi-Barcode Resolution Engine (`product_barcodes`)**:
   - Columns: `id`, `company_id`, `product_id`, `variant_id?`, `barcode`, `barcode_type` (`EAN13`, `UPC_A`, `CODE128`, `QR_CODE`), `uom_id?`, `is_primary`, `is_active`, `created_at`.
   - Exactly one primary barcode per product/variant is enforced via partial unique index: `CREATE UNIQUE INDEX uq_primary_barcode ON product_barcodes (company_id, product_id, coalesce(variant_id, 0)) WHERE is_primary = true`.
   - Company-wide barcode uniqueness: `UNIQUE(company_id, barcode)`.
   - Resolution speed: Direct index lookup `WHERE company_id = :companyId AND barcode = :scannedBarcode` executes in < 5ms, resolving `{ product, variant, packagingUom }` immediately for POS registers and warehouse scanners.

### Rationale
- Historical SKU reuse is a notorious source of inventory corruption in supply chains (e.g. warehouse scanner picks item A thinking it is item B).
- Explicit barcode entities with UOM association allow scanning a carton barcode to automatically register 24 units in POS or receiving.

### Alternatives Considered
- *Alternative A: Soft-deleting old SKUs without a dedicated history table.* Rejected because relational integrity and audit reporting require structured effective-date intervals, change reasons, and modifying employee IDs.

---

## 6. Multi-Tier Unit of Measure Conversions & High-Precision Decimal Math

### Context & Problem Statement
Products are purchased in bulk containers (e.g. Pallet, Drum, Carton, Pack) and stocked or sold in base units (e.g. Piece, Liter, Kilogram). Conversion ratios can have high decimal precision. The spec requires zero mathematical drift across millions of transactions.

### Decision
1. **Base Unit Anchor**:
   - Every product has a mandatory `baseUomId` referencing the foundational `units_of_measure` table (from Phase D).
   - Invariant: The product's base UOM must belong to a valid unit category (e.g., Count, Weight, Volume).
2. **Product & Variant Unit Conversions (`product_unit_conversions`)**:
   - Columns: `id`, `company_id`, `product_id`, `variant_id?`, `from_uom_id`, `to_uom_id`, `conversion_factor: Decimal(24, 12)`, `is_active`.
   - `conversion_factor` represents: `1 * from_uom = conversion_factor * to_uom` (or factor to base UOM).
   - Validation rules:
     - `conversion_factor > 0` (strictly positive, non-zero).
     - Prohibit circular definitions (`from_uom_id != to_uom_id`).
     - Must share compatible unit category or represent packaging multiples of the base unit.
3. **Exact Mathematical Engine**:
   - All conversions use `decimal.js` with 12 decimal places of precision, matching the existing `UnitsService` in `src/modules/units/services/units.service.ts`.
   - Inventory calculations always convert incoming quantities into base units before persisting to ledger tables, guaranteeing zero rounding drift.

### Rationale
- Standardizing conversion logic on `decimal.js` and `Decimal(24, 12)` matches the established Phase D foundational unit service.
- Performing all ledger accounting in base units eliminates fractional inventory discrepancies across order lifecycles.

### Alternatives Considered
- *Alternative A: Native JavaScript `number` (IEEE 754 float).* Rejected because binary floating-point representation causes well-known precision errors (e.g., `0.1 + 0.2 = 0.30000000000000004`), which destroys inventory ledger accuracy.

---

## 7. PostgreSQL Multi-Tenant Row-Level Security (RLS) & Audit Logging Integration

### Context & Problem Statement
The application is a multi-tenant enterprise system where multiple companies share the database infrastructure. Complete isolation between companies must be guaranteed at the database engine level via PostgreSQL Row-Level Security (RLS). Every sensitive action (creation, updates, activation, SKU change, approval, deletion) must be immutably recorded in `security_audit_logs`.

### Decision
1. **RLS Strategy**:
   - All new product tables (`product_categories`, `brands`, `products`, `product_variants`, `product_attributes`, `product_attribute_values`, `product_variant_attribute_values`, `product_sku_history`, `product_barcodes`, `product_unit_conversions`, `product_approval_history`) include `company_id BigInt NOT NULL`.
   - Enable RLS on all tables: `ALTER TABLE ... ENABLE ROW LEVEL SECURITY; ALTER TABLE ... FORCE ROW LEVEL SECURITY;`.
   - RLS Policies leverage established helper functions `app_current_company_id()` and `has_permission()`:
     - `SELECT`: `company_id = app_current_company_id() AND has_permission('products.product.view')`.
     - `INSERT`: `company_id = app_current_company_id() AND has_permission('products.product.create')`.
     - `UPDATE`: `company_id = app_current_company_id() AND has_permission('products.product.update')`.
     - `DELETE`: `company_id = app_current_company_id() AND has_permission('products.product.delete')`.
     - Super Admin bypass policy allows system operators to inspect data without tenant lockout.
2. **Audit Logging Integration**:
   - Integrated with existing `logSecurityEvent` from `src/modules/rbac/services/audit.server.ts`.
   - Events recorded: `PRODUCT_CREATED`, `PRODUCT_UPDATED`, `PRODUCT_STATUS_CHANGED`, `PRODUCT_APPROVED`, `PRODUCT_REJECTED`, `SKU_CHANGED`, `BARCODE_ADDED`, `BARCODE_REMOVED`, `CATEGORY_CREATED`, `CATEGORY_UPDATED`, `CATEGORY_DELETED`, `BRAND_CREATED`.
   - Audit payload captures actor employee ID, target ID, old values, new values, and client IP/user agent.

### Rationale
- Enforces Zero Trust and Defense-in-Depth: even if an application bug omitted a tenant filter in a query, PostgreSQL RLS physically blocks cross-tenant reads and writes.
- Satisfies strict compliance requirements for enterprise traceability.

---

## Technical Stack Summary & Decisions Matrix

| Capability | Chosen Technology / Pattern | Justification |
|---|---|---|
| **ORM & Database** | Prisma 7 + PostgreSQL 15+ (`@prisma/adapter-pg`) | Type-safe queries, migration management, high performance connection pooling |
| **Numeric Precision** | `Decimal(24, 12)` + `decimal.js` | Zero precision drift for unit conversions and dimensional ratios |
| **Tenant Isolation** | PostgreSQL Row-Level Security (RLS) + `company_id` | Engine-level security boundary preventing multi-tenant data leakage |
| **API Architecture** | TanStack Start Server Functions (`createServerFn`) | Type-safe RPC with built-in request caching and SSR hydration |
| **Validation** | Zod v3.24.2 | Synchronized client and server schema validation |
| **State Management** | Zustand v5 + TanStack Query v5 | Lightweight client UI state + robust server-state caching |
| **UI Components** | Radix UI + Tailwind CSS v4 + Lucide React | High-density enterprise ERP components with dark mode and RTL support |
| **Internationalization** | `i18next` + bilingual DB fields (`name`, `name_ar`) | Native English / Arabic bidirectional enterprise UI |
| **Testing** | Vitest v3.0.7 | Fast unit, integration, and contract test suite |

