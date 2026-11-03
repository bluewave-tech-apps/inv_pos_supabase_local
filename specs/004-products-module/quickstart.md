# Quickstart Guide: Products Module

**Feature**: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle  
**Branch**: `004-products-module`  
**Date**: 2026-11-03  

---

## 1. Overview & Architecture Summary

The **Products Module** provides the single authoritative master catalog for the ERP Inventory & POS platform. It handles:
- **Hierarchical Taxonomy**: Multi-level categories with circular reference prevention.
- **Brand Registry**: Centralized brand and manufacturer definitions.
- **Product Master Foundation**: Complete item catalog supporting 6 product types, base UOM links, default tax rates, and cold-chain/storage compliance.
- **Lifecycle & Governance**: Discrete state transitions (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` → `ARCHIVED`) with anti-self-approval enforcement.
- **Variant Permutation Matrix**: Configurable multi-dimensional attributes generating Cartesian product variants with unique SKUs.
- **SKU History Registry**: Immutable tracking of all current and historical SKUs; retired SKUs cannot be reassigned.
- **Multi-Barcode Resolution Engine**: High-speed lookup (<200ms) for POS scanners and warehouse terminals.
- **Unit Conversions**: High-precision packaging ratios (`Decimal(24, 12)`) integrated with the Phase D foundational UOM service.

---

## 2. Prerequisites & Dependencies

Before executing product operations, ensure the foundational services and database are healthy:
1. **Local Supabase Postgres**: Running on port `5433` (direct) / `6543` (pooled).
2. **Foundational Master Data**:
   - At least 1 active `Company` and `Branch`.
   - Units of Measure (e.g. `Piece`, `Box`, `Carton`, `Kilogram`) in `units_of_measure`.
   - Tax jurisdiction and standard tax rates (e.g. `15% Standard VAT`) in `taxes`.
   - Active employee credentials with permissions:
     - `products.product.view`
     - `products.product.create`
     - `products.product.update`
     - `products.product.delete`
     - `products.approval.approve`
     - `products.category.manage`

---

## 3. Database Migration & Schema Setup

Apply the Prisma migration to create all product tables and PostgreSQL Row-Level Security (RLS) policies:

```bash
# 1. Generate Prisma Client
pnpm prisma:generate

# 2. Run Prisma Migration for Products Module
pnpm prisma migrate dev --name 20261103000001_products_module_foundation

# 3. Verify Database Tables
pnpm prisma studio
```

Tables created:
- `product_categories`
- `brands`
- `products`
- `product_variants`
- `product_attributes`
- `product_attribute_values`
- `product_variant_attribute_values`
- `product_sku_history`
- `product_barcodes`
- `product_unit_conversions`
- `product_approval_history`

---

## 4. Key Workflows & Code Examples

### Workflow A: Hierarchical Category Creation (With Loop Prevention)

```typescript
import { createCategoryServerFn } from '@/modules/products/api/categories.server'

// 1. Create Parent Category
const parent = await createCategoryServerFn({
  data: {
    code: 'CAT-BEV',
    name: 'Beverages',
    nameAr: 'مشروبات',
    sortOrder: 1,
    isActive: true,
  },
})

// 2. Create Child Subcategory
const subcategory = await createCategoryServerFn({
  data: {
    code: 'CAT-BEV-COF',
    name: 'Specialty Coffee',
    nameAr: 'قهوة مختصة',
    parentCategoryId: parent.id,
    sortOrder: 1,
    isActive: true,
  },
})
```

---

### Workflow B: Create Simple Product & Lifecycle Governance

```typescript
import { createProductServerFn, submitForApprovalServerFn, approveProductServerFn } from '@/modules/products/api/products.server'

// 1. Create Draft Product
const draft = await createProductServerFn({
  data: {
    productCode: 'PRD-ESP-01',
    name: 'Espresso Roast Whole Beans 1kg',
    nameAr: 'حبوب قهوة إسبريسو 1 كجم',
    categoryId: subcategory.id,
    productType: 'STOCKABLE',
    hasVariants: false,
    baseUomId: '1', // Piece
    primarySku: 'SKU-ESP-1KG',
    trackExpiration: true,
    requiresRefrigeration: false,
  },
})
// Result: draft.status === 'DRAFT'

// 2. Submit for Formal Approval
const pending = await submitForApprovalServerFn({
  data: {
    productId: draft.id,
    notes: 'Master catalog review ready',
  },
})
// Result: pending.status === 'PENDING_APPROVAL'

// 3. Authorized Approver Approves (Segregation of Duties enforced)
const active = await approveProductServerFn({
  data: {
    productId: pending.id,
    notes: 'Approved for procurement and sales',
  },
})
// Result: active.status === 'ACTIVE'
```

---

### Workflow C: Configurable Product & Variant Matrix Generation

```typescript
import { generateMatrixPreviewServerFn, bulkCreateVariantsServerFn } from '@/modules/products/api/variants.server'

// 1. Preview Cartesian Matrix for Size (S, M, L) and Color (Black, White)
const preview = await generateMatrixPreviewServerFn({
  data: {
    productId: '1001',
    selectedAttributeValueIds: ['val-s', 'val-m', 'val-l', 'val-blk', 'val-wht'],
  },
})
// Generates 6 combinations with suggested SKUs (e.g. PRD-1001-S-BLK)

// 2. Persist Combinations Atomically
const createdVariants = await bulkCreateVariantsServerFn({
  data: {
    productId: '1001',
    variants: preview.map(p => ({
      variantCode: p.variantCode,
      variantName: p.variantName,
      sku: p.suggestedSku,
      attributeValueIds: p.attributeValueIds,
    })),
  },
})
```

---

### Workflow D: Immutable SKU Change & Collision Guard

```typescript
import { changeSkuServerFn } from '@/modules/products/api/sku-barcodes.server'

// 1. Update SKU with mandatory business reason
await changeSkuServerFn({
  data: {
    productId: '1001',
    newSku: 'SKU-ESP-1KG-V2',
    changeReason: 'Supplier packaging rebranding',
  },
})

// 2. Attempting to assign the old SKU ('SKU-ESP-1KG') to a new product
// THROWS: ConflictError: "SKU 'SKU-ESP-1KG' was previously used and retired. Reissuing retired SKUs is prohibited."
```

---

### Workflow E: High-Speed POS Barcode Scanning (< 200ms)

```typescript
import { resolveBarcodeServerFn } from '@/modules/products/api/sku-barcodes.server'

const item = await resolveBarcodeServerFn({
  data: '6291040001234',
})

console.log(item)
// {
//   matched: true,
//   productId: '1001',
//   productName: 'Espresso Roast Whole Beans 1kg',
//   sku: 'SKU-ESP-1KG-V2',
//   uomName: 'Carton',
//   conversionFactorToBase: '12.000000000000'
// }
```

---

## 5. Verification & Automated Test Suite

Run the Vitest test suite to verify all business rules, lifecycle constraints, and tenant isolation:

```bash
# Run unit & schema tests
pnpm test src/tests/products.test.ts

# Run contract tests
pnpm test specs/004-products-module/contracts/

# Run complete test suite
pnpm test
```

