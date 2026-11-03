# Data Model: Products Module — Master Catalog, Variants, Units & SKU Governance

**Feature**: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle  
**Branch**: `004-products-module`  
**Status**: Draft / Complete  
**Date**: 2026-11-03  

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    Company ||--o{ ProductCategory : "owns"
    Company ||--o{ Brand : "owns"
    Company ||--o{ Product : "owns"
    Company ||--o{ ProductAttribute : "owns"
    Company ||--o{ ProductSkuHistory : "owns"
    Company ||--o{ ProductBarcode : "owns"
    Company ||--o{ ProductUnitConversion : "owns"

    ProductCategory ||--o{ ProductCategory : "subcategories"
    ProductCategory ||--o{ Product : "classifies"
    Brand ||--o{ Product : "manufactures"
    
    UnitOfMeasure ||--o{ Product : "base UOM"
    Tax ||--o{ Product : "default tax"
    StorageCondition ||--o{ Product : "storage requirements"
    Employee ||--o{ Product : "created/updated by"

    Product ||--o{ ProductVariant : "has variants"
    Product ||--o{ ProductSkuHistory : "tracks SKU"
    Product ||--o{ ProductBarcode : "scannable barcodes"
    Product ||--o{ ProductUnitConversion : "packaging conversions"
    Product ||--o{ ProductApprovalHistory : "governance audit"

    ProductAttribute ||--o{ ProductAttributeValue : "defines values"
    ProductVariant ||--o{ ProductVariantAttributeValue : "exhibits"
    ProductAttributeValue ||--o{ ProductVariantAttributeValue : "assigned to"
    ProductVariant ||--o{ ProductSkuHistory : "variant SKU"
    ProductVariant ||--o{ ProductBarcode : "variant barcodes"
    ProductVariant ||--o{ ProductUnitConversion : "variant conversions"
```

---

## 2. Enumerated Types

### 2.1 `ProductType`
Specifies the operational behavior of the product across warehousing, procurement, and point of sale.
- `STOCKABLE`: Physical goods tracked in inventory ledgers, stock counts, and warehouse bin locations.
- `CONSUMABLE`: Low-value operational supplies expensed upon receipt; no strict perpetual ledger tracking.
- `SERVICE`: Intangible labor, consultation, or service charges; zero physical stock tracking.
- `DIGITAL`: Electronic items, software licenses, or digital downloads; zero physical storage requirements.
- `BUNDLE`: Commercial grouping of existing products sold together under a single price point; components deducted from stock upon sale.
- `KIT`: Assembled or manufactured package requiring bill-of-materials (BOM) components.

### 2.2 `ProductStatus`
Discrete lifecycle state machine governing operational availability.
- `DRAFT`: Initial creation state. Master metadata can be edited freely. Cannot be purchased or sold.
- `PENDING_APPROVAL`: Submitted for formal governance verification. Master record is locked for modifications.
- `ACTIVE`: Fully approved and complete. Selectable in purchase orders, warehouse receiving, and POS checkouts.
- `INACTIVE`: Temporarily discontinued or off-season. Historical transactions remain valid; blocked on new purchase/sale orders.
- `ARCHIVED`: Permanently retired. Retained for historical ledger and audit purposes only.
- `REJECTED`: Governance approval denied with mandatory documented feedback. Returned to author for correction.

### 2.3 `BarcodeType`
Standard scannable symbologies.
- `EAN13`: International Article Number (13 digits) standard in retail.
- `UPC_A`: Universal Product Code (12 digits) standard in North America.
- `CODE128`: High-density alphanumeric barcode standard for logistics and packaging cartons.
- `QR_CODE`: 2D matrix barcode for direct scanning, serial verification, and digital lookups.

### 2.4 `AttributeDisplayType`
Visual rendering mode for variant configuration interfaces.
- `SELECT`: Standard dropdown menu.
- `COLOR_SWATCH`: Visual color palette swatch utilizing `color_hex`.
- `RADIO`: Radio button group for small sets (2-4 choices).
- `BUTTON_GROUP`: Segmented button pills (e.g. Size: XS, S, M, L, XL).

### 2.5 `ApprovalActionType`
Lifecycle transition action record.
- `SUBMIT`: Product drafted and submitted for governance approval.
- `APPROVE`: Authorized approver transitioned status to `ACTIVE`.
- `REJECT`: Approver rejected submission with feedback comments.
- `ACTIVATE`: Direct activation by catalog manager (when approval workflow disabled).
- `DEACTIVATE`: Active product deactivated.
- `ARCHIVE`: Product permanently archived.

---

## 3. Relational Schema & Table Definitions

### 3.1 `product_categories`
Hierarchical product taxonomy supporting arbitrary depth, bilingual nomenclature, and company tenant isolation.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `parent_category_id` | `BigInt` | Yes | `NULL` | Foreign key to `product_categories.id` (Self-referencing tree) |
| `code` | `VarChar(40)` | No | - | Unique business category code (e.g. `CAT-BEV-HOT`) |
| `name` | `VarChar(150)` | No | - | Primary category name (English) |
| `name_ar` | `VarChar(150)` | Yes | `NULL` | Bilingual category name (Arabic) |
| `description` | `Text` | Yes | `NULL` | Detailed category scope or description |
| `image_url` | `VarChar(500)` | Yes | `NULL` | Optional category display icon or banner image |
| `sort_order` | `SmallInt` | No | `0` | Visual display sort order |
| `is_active` | `Boolean` | No | `true` | Active status flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Record creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Record last modification timestamp |
| `deleted_at` | `Timestamptz(6)` | Yes | `NULL` | Soft deletion timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, code)`
- `INDEX idx_product_categories_parent (company_id, parent_category_id)`
- `INDEX idx_product_categories_lookup (company_id, is_active, sort_order)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (parent_category_id) REFERENCES product_categories(id) ON DELETE RESTRICT`

---

### 3.2 `brands`
Manufacturer and brand entity registry.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `code` | `VarChar(40)` | No | - | Unique brand identifier code (e.g. `BRD-NESPRESSO`) |
| `name` | `VarChar(150)` | No | - | Primary brand name (English) |
| `name_ar` | `VarChar(150)` | Yes | `NULL` | Bilingual brand name (Arabic) |
| `description` | `Text` | Yes | `NULL` | Brand profile or description |
| `logo_url` | `VarChar(500)` | Yes | `NULL` | Brand logo image URL |
| `website` | `VarChar(255)` | Yes | `NULL` | Manufacturer website URL |
| `is_active` | `Boolean` | No | `true` | Active status flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Last modification timestamp |
| `deleted_at` | `Timestamptz(6)` | Yes | `NULL` | Soft deletion timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, code)`
- `INDEX idx_brands_company_active (company_id, is_active)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`

---

### 3.3 `products`
Authoritative product master record.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `product_code` | `VarChar(40)` | No | - | Master product code (e.g. `PRD-10024`) |
| `name` | `VarChar(200)` | No | - | Primary product title (English) |
| `name_ar` | `VarChar(200)` | Yes | `NULL` | Bilingual product title (Arabic) |
| `description` | `Text` | Yes | `NULL` | Detailed product narrative or catalog description |
| `category_id` | `BigInt` | No | - | Foreign key to `product_categories.id` |
| `brand_id` | `BigInt` | Yes | `NULL` | Foreign key to `brands.id` |
| `product_type` | `ProductType` | No | `'STOCKABLE'` | Product classification enum |
| `status` | `ProductStatus` | No | `'DRAFT'` | Lifecycle governance status enum |
| `has_variants` | `Boolean` | No | `false` | Flag indicating variant matrix presence |
| `base_uom_id` | `BigInt` | No | - | Foreign key to `units_of_measure.id` (Base stocking unit) |
| `default_tax_id` | `BigInt` | Yes | `NULL` | Foreign key to `taxes.id` (Default VAT/sales tax) |
| `storage_condition_id`| `SmallInt` | Yes | `NULL` | Foreign key to `storage_conditions.id` |
| `is_fragile` | `Boolean` | No | `false` | Fragile handling instruction flag |
| `requires_refrigeration`| `Boolean` | No | `false`| Cold chain storage requirement flag |
| `min_storage_temp` | `Decimal(5, 2)` | Yes | `NULL`| Minimum required temperature in Celsius |
| `max_storage_temp` | `Decimal(5, 2)` | Yes | `NULL`| Maximum allowed temperature in Celsius |
| `track_expiration` | `Boolean` | No | `false` | Warehouse expiration date enforcement |
| `track_batch_lot` | `Boolean` | No | `false` | Batch/Lot number tracking enforcement |
| `track_serial_number` | `Boolean` | No | `false` | Serial number tracking enforcement |
| `primary_sku` | `VarChar(50)` | No | - | Primary SKU (for simple products or parent reference) |
| `image_url` | `VarChar(500)` | Yes | `NULL` | Primary product photography URL |
| `gallery_urls` | `Text[]` | No | `'{}'` | Supplementary product media gallery URLs |
| `created_by_employee_id`| `BigInt` | Yes | `NULL` | Employee creator ID (for SoD and audits) |
| `updated_by_employee_id`| `BigInt` | Yes | `NULL` | Last modifying employee ID |
| `created_at` | `Timestamptz(6)` | No | `now()` | Record creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Record modification timestamp |
| `deleted_at` | `Timestamptz(6)` | Yes | `NULL` | Soft deletion timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, product_code)`
- `UNIQUE (company_id, primary_sku)`
- `INDEX idx_products_category (company_id, category_id)`
- `INDEX idx_products_brand (company_id, brand_id)`
- `INDEX idx_products_status (company_id, status)`
- `INDEX idx_products_type (company_id, product_type)`
- `INDEX idx_products_base_uom (base_uom_id)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (category_id) REFERENCES product_categories(id) ON DELETE RESTRICT`
- `FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL`
- `FOREIGN KEY (base_uom_id) REFERENCES units_of_measure(id) ON DELETE RESTRICT`
- `FOREIGN KEY (default_tax_id) REFERENCES taxes(id) ON DELETE SET NULL`
- `FOREIGN KEY (storage_condition_id) REFERENCES storage_conditions(id) ON DELETE SET NULL`
- `FOREIGN KEY (created_by_employee_id) REFERENCES employees(id) ON DELETE SET NULL`
- `FOREIGN KEY (updated_by_employee_id) REFERENCES employees(id) ON DELETE SET NULL`

---

### 3.4 `product_variants`
Specific sellable or stockable variation of a parent product where `has_variants = true`.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `product_id` | `BigInt` | No | - | Foreign key to `products.id` |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `variant_code` | `VarChar(40)` | No | - | Distinct variant code (e.g. `PRD-10024-BLK-XL`) |
| `variant_name` | `VarChar(200)` | No | - | Formatted variant title (English, e.g. "T-Shirt - Black, XL") |
| `variant_name_ar` | `VarChar(200)` | Yes | `NULL` | Formatted variant title (Arabic) |
| `sku` | `VarChar(50)` | No | - | Distinct variant SKU |
| `tax_id` | `BigInt` | Yes | `NULL` | Optional variant tax override (inherits product tax if null) |
| `base_uom_id` | `BigInt` | Yes | `NULL` | Optional variant base UOM override |
| `image_url` | `VarChar(500)` | Yes | `NULL` | Variant-specific photography URL |
| `is_active` | `Boolean` | No | `true` | Variant active availability flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Record creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Record modification timestamp |
| `deleted_at` | `Timestamptz(6)` | Yes | `NULL` | Soft deletion timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, variant_code)`
- `UNIQUE (company_id, sku)`
- `INDEX idx_product_variants_parent (product_id, is_active)`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (tax_id) REFERENCES taxes(id) ON DELETE SET NULL`
- `FOREIGN KEY (base_uom_id) REFERENCES units_of_measure(id) ON DELETE SET NULL`

---

### 3.5 `product_attributes`
Configurable dimensional attribute types (e.g. Size, Color, Material, Flavor).

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `code` | `VarChar(40)` | No | - | Unique attribute code (e.g. `ATTR-SIZE`) |
| `name` | `VarChar(100)` | No | - | Attribute name in English |
| `name_ar` | `VarChar(100)` | Yes | `NULL` | Bilingual attribute name in Arabic |
| `display_type` | `AttributeDisplayType`| No | `'BUTTON_GROUP'` | UI presentation mode |
| `is_active` | `Boolean` | No | `true` | Active status flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Modification timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, code)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`

---

### 3.6 `product_attribute_values`
Discrete allowable values for an attribute (e.g. Size: "Small", "Medium", "Large"; Color: "Red" with `#FF0000`).

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `attribute_id` | `BigInt` | No | - | Foreign key to `product_attributes.id` |
| `code` | `VarChar(40)` | No | - | Value code (e.g. `VAL-SZ-XL`) |
| `value` | `VarChar(100)` | No | - | Display value in English |
| `value_ar` | `VarChar(100)` | Yes | `NULL` | Bilingual value in Arabic |
| `color_hex` | `VarChar(7)` | Yes | `NULL` | Hex color code (e.g. `#1E40AF` for Navy) |
| `sort_order` | `SmallInt` | No | `0` | Sort sequence |
| `is_active` | `Boolean` | No | `true` | Active status flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Creation timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (attribute_id, code)`
- `INDEX idx_product_attr_values_attr (attribute_id, sort_order)`
- `FOREIGN KEY (attribute_id) REFERENCES product_attributes(id) ON DELETE CASCADE`

---

### 3.7 `product_variant_attribute_values`
Junction table linking a `ProductVariant` to its constituent attribute values.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `variant_id` | `BigInt` | No | - | Foreign key to `product_variants.id` |
| `attribute_id` | `BigInt` | No | - | Foreign key to `product_attributes.id` |
| `attribute_value_id`| `BigInt`| No | - | Foreign key to `product_attribute_values.id` |

**Indexes & Constraints**:
- `PRIMARY KEY (variant_id, attribute_id)`
- `INDEX idx_pvav_lookup (attribute_id, attribute_value_id)`
- `FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE`
- `FOREIGN KEY (attribute_id) REFERENCES product_attributes(id) ON DELETE RESTRICT`
- `FOREIGN KEY (attribute_value_id) REFERENCES product_attribute_values(id) ON DELETE RESTRICT`

---

### 3.8 `product_sku_history`
Append-only, immutable registry of all current and historical SKUs. Once a SKU is recorded here, it can NEVER be reissued to any other product or variant in the same company.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `product_id` | `BigInt` | No | - | Foreign key to `products.id` |
| `variant_id` | `BigInt` | Yes | `NULL` | Optional foreign key to `product_variants.id` |
| `sku` | `VarChar(50)` | No | - | Formatted SKU |
| `normalized_sku` | `VarChar(50)` | No | - | Uppercase, space-stripped SKU for collision prevention |
| `is_current` | `Boolean` | No | `true` | True if this is the currently active SKU |
| `effective_from` | `Timestamptz(6)` | No | `now()` | Timestamp when this SKU became active |
| `effective_to` | `Timestamptz(6)` | Yes | `NULL` | Timestamp when this SKU was retired/superseded |
| `change_reason` | `Text` | Yes | `NULL` | Documented reason for SKU alteration |
| `changed_by_employee_id`| `BigInt`| Yes | `NULL`| Employee who authorized/executed the SKU change |
| `created_at` | `Timestamptz(6)` | No | `now()` | Immutable log creation timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `INDEX idx_sku_history_normalized (company_id, normalized_sku)`
- `INDEX idx_sku_history_product (product_id, is_current)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`
- `FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE`
- `FOREIGN KEY (changed_by_employee_id) REFERENCES employees(id) ON DELETE SET NULL`

---

### 3.9 `product_barcodes`
Registry of scannable barcodes associated with products and variants. Supports multiple barcodes per item and multi-packaging scan resolution.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `product_id` | `BigInt` | No | - | Foreign key to `products.id` |
| `variant_id` | `BigInt` | Yes | `NULL` | Optional foreign key to `product_variants.id` |
| `barcode` | `VarChar(80)` | No | - | Scannable barcode string |
| `barcode_type` | `BarcodeType` | No | `'EAN13'` | Symbology classification enum |
| `uom_id` | `BigInt` | Yes | `NULL` | Associated packaging unit (e.g. piece vs carton) |
| `is_primary` | `Boolean` | No | `false` | Primary barcode flag for this item/packaging |
| `is_active` | `Boolean` | No | `true` | Active scanning flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Creation timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (company_id, barcode)`
- `INDEX idx_product_barcodes_item (company_id, product_id, variant_id)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`
- `FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE`
- `FOREIGN KEY (uom_id) REFERENCES units_of_measure(id) ON DELETE SET NULL`

---

### 3.10 `product_unit_conversions`
Product-specific and variant-specific packaging unit conversions (e.g. 1 Box = 12 Pieces; 1 Carton = 48 Pieces).

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `product_id` | `BigInt` | No | - | Foreign key to `products.id` |
| `variant_id` | `BigInt` | Yes | `NULL` | Optional foreign key to `product_variants.id` |
| `from_uom_id` | `BigInt` | No | - | Packaging unit foreign key (`units_of_measure.id`) |
| `to_uom_id` | `BigInt` | No | - | Base unit foreign key (`units_of_measure.id`) |
| `conversion_factor`| `Decimal(24, 12)`| No | - | Multiplier: `1 * from_uom = conversion_factor * to_uom` |
| `is_active` | `Boolean` | No | `true` | Active conversion flag |
| `created_at` | `Timestamptz(6)` | No | `now()` | Creation timestamp |
| `updated_at` | `Timestamptz(6)` | No | `now()` | Modification timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `UNIQUE (product_id, coalesce(variant_id, 0), from_uom_id, to_uom_id)`
- `CHECK (conversion_factor > 0)`
- `CHECK (from_uom_id <> to_uom_id)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`
- `FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE`
- `FOREIGN KEY (from_uom_id) REFERENCES units_of_measure(id) ON DELETE RESTRICT`
- `FOREIGN KEY (to_uom_id) REFERENCES units_of_measure(id) ON DELETE RESTRICT`

---

### 3.11 `product_approval_history`
Audit and governance log capturing lifecycle submissions, approvals, rejections, and state changes.

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `BigInt` | No | `autoincrement()` | Primary key |
| `company_id` | `BigInt` | No | - | Foreign key to `companies.id` (Tenant boundary) |
| `product_id` | `BigInt` | No | - | Foreign key to `products.id` |
| `action` | `ApprovalActionType`| No | - | Transition action enum |
| `from_status` | `ProductStatus` | No | - | Previous status |
| `to_status` | `ProductStatus` | No | - | New status |
| `performed_by_employee_id`| `BigInt`| No | - | Employee executing the action |
| `comments` | `Text` | Yes | `NULL` | Approval/rejection feedback remarks |
| `created_at` | `Timestamptz(6)` | No | `now()` | Action timestamp |

**Indexes & Constraints**:
- `PRIMARY KEY (id)`
- `INDEX idx_product_approval_hist_prod (product_id, created_at DESC)`
- `FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`
- `FOREIGN KEY (performed_by_employee_id) REFERENCES employees(id) ON DELETE RESTRICT`

---

## 4. State Machine Transition Matrix

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Product
    DRAFT --> PENDING_APPROVAL : Submit for Approval (Workflow Enabled)
    DRAFT --> ACTIVE : Activate Directly (Workflow Disabled)
    
    PENDING_APPROVAL --> ACTIVE : Approve (Anti-Self-Approval Enforced)
    PENDING_APPROVAL --> REJECTED : Reject (Comments Mandatory)
    
    REJECTED --> DRAFT : Edit & Resubmit
    REJECTED --> PENDING_APPROVAL : Resubmit for Approval
    
    ACTIVE --> INACTIVE : Deactivate
    INACTIVE --> ACTIVE : Reactivate
    INACTIVE --> ARCHIVED : Archive (Permanent)
```

### Transition Validation Guard Rules:
1. **DRAFT → PENDING_APPROVAL**:
   - `product_code`, `name`, `category_id`, `base_uom_id`, `primary_sku` must be non-empty and valid.
   - If `has_variants = true`: At least 1 valid variant must exist.
2. **PENDING_APPROVAL → ACTIVE**:
   - Approver must possess permission `products.approval.approve`.
   - If company policy `allow_self_approval == false`, `performed_by_employee_id != product.created_by_employee_id`.
3. **DRAFT → ACTIVE (Workflow Disabled)**:
   - User must possess `products.product.activate`.
   - All completeness checks from Guard Rule 1 are enforced.
4. **ACTIVE → INACTIVE**:
   - Permitted anytime; leaves existing purchase and sales order lines valid, but hides product from new order selection.
5. **INACTIVE → ARCHIVED**:
   - User must possess `products.product.delete`. Once archived, cannot be reactivated.

---

## 5. PostgreSQL Row-Level Security (RLS) Policies

All product module tables execute under PostgreSQL Row-Level Security:

```sql
-- Enable RLS on all product tables
ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories FORCE ROW LEVEL SECURITY;

ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE brands FORCE ROW LEVEL SECURITY;

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;

ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants FORCE ROW LEVEL SECURITY;

ALTER TABLE product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_attributes FORCE ROW LEVEL SECURITY;

ALTER TABLE product_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_attribute_values FORCE ROW LEVEL SECURITY;

ALTER TABLE product_variant_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variant_attribute_values FORCE ROW LEVEL SECURITY;

ALTER TABLE product_sku_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sku_history FORCE ROW LEVEL SECURITY;

ALTER TABLE product_barcodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_barcodes FORCE ROW LEVEL SECURITY;

ALTER TABLE product_unit_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_unit_conversions FORCE ROW LEVEL SECURITY;

ALTER TABLE product_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_approval_history FORCE ROW LEVEL SECURITY;

-- Product Master Policies
CREATE POLICY "products_select_tenant" ON products
  FOR SELECT USING (
    company_id = app_current_company_id()
    AND has_permission('products.product.view')
  );

CREATE POLICY "products_insert_tenant" ON products
  FOR INSERT WITH CHECK (
    company_id = app_current_company_id()
    AND has_permission('products.product.create')
  );

CREATE POLICY "products_update_tenant" ON products
  FOR UPDATE USING (
    company_id = app_current_company_id()
    AND has_permission('products.product.update')
  );

CREATE POLICY "products_delete_tenant" ON products
  FOR DELETE USING (
    company_id = app_current_company_id()
    AND has_permission('products.product.delete')
  );
```

