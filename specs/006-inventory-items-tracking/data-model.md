# Phase 1: Data Model & Schema Architecture

**Feature**: Inventory Items & Multi-Warehouse Tracking Module  
**Branch**: `006-inventory-items-tracking`  
**Date**: 2026-11-05  
**Status**: Completed  

---

## 1. Relational Entity Overview

The Inventory Items & Multi-Warehouse Tracking Module introduces 10 dedicated relational entities in PostgreSQL managed via Prisma 7. The architecture strictly separates item configuration and policy rules from physical stock quantities (`on_hand`, `reserved`, `available`), which reside in the future Stock Ledger module.

```mermaid
erDiagram
    COMPANIES ||--o{ INVENTORY_ITEMS : "owns"
    PRODUCT_VARIANTS ||--|| INVENTORY_ITEMS : "1:1 tracks"
    UNITS_OF_MEASURE ||--o{ INVENTORY_ITEMS : "stock UOM"
    
    INVENTORY_ITEMS ||--|| INVENTORY_ITEM_TRACKING_POLICIES : "governs"
    INVENTORY_ITEMS ||--o{ INVENTORY_ITEM_WAREHOUSE_SETTINGS : "assigned to"
    WAREHOUSES ||--o{ INVENTORY_ITEM_WAREHOUSE_SETTINGS : "authorized for"
    
    INVENTORY_ITEMS ||--o{ INVENTORY_REORDER_POLICIES : "configures"
    WAREHOUSES ||--o{ INVENTORY_REORDER_POLICIES : "overrides (optional)"
    INVENTORY_REORDER_POLICIES ||--o{ INVENTORY_REORDER_POLICY_HISTORY : "audits changes"
    
    INVENTORY_ITEMS ||--o{ INVENTORY_ITEM_STORAGE_CONSTRAINTS : "scoped constraints"
    WAREHOUSES ||--o{ INVENTORY_ITEM_STORAGE_CONSTRAINTS : "warehouse scope (optional)"
    WAREHOUSE_LOCATIONS ||--o{ INVENTORY_ITEM_STORAGE_CONSTRAINTS : "location scope (optional)"
    
    INVENTORY_ITEMS ||--o{ INVENTORY_BATCHES : "produces / receives"
    INVENTORY_ITEMS ||--o{ INVENTORY_SERIAL_NUMBERS : "registers"
    INVENTORY_BATCHES ||--o{ INVENTORY_SERIAL_NUMBERS : "batches (optional)"
    
    INVENTORY_ITEMS ||--o{ INVENTORY_ITEM_DOCUMENTS : "attaches"
    INVENTORY_ITEMS ||--o{ INVENTORY_ITEM_AUDIT_LOGS : "logs history"
```

---

## 2. Enumerated Types (Enums)

### 2.1 `InventoryItemStatus`
Operational lifecycle status of the inventory item master record.
- `ACTIVE`: Fully operational and available for lookups, receiving, issuing, and warehouse assignment.
- `INACTIVE`: Temporarily disabled for operations; excluded from default lookup lists.
- `ARCHIVED`: Permanently archived master record; read-only historical reference. Cannot be archived if referenced by open operational stock dependencies.

### 2.2 `TrackingIssueStrategy`
Algorithm utilized for picking and issuing inventory units.
- `FIFO`: First-In, First-Out (standard default based on receipt sequence).
- `FEFO`: First-Expired, First-Out (mandatory for perishable / regulated batches with expiration dates).
- `LIFO`: Last-In, First-Out (specialized non-perishable bulk goods).
- `MANUAL`: Operator manually selects specific batch or serial unit.

### 2.3 `ReorderPlanningMethod`
Replenishment planning algorithm utilized for calculating purchase or transfer orders.
- `MIN_MAX`: Static threshold replenishment (`Reorder Point`, `Min Stock`, `Max Stock`, `Reorder Qty`).
- `MANUAL`: Non-automated planning; orders placed strictly by manual human requisition.
- `DYNAMIC`: Automated demand-driven replenishment based on `Average Daily Demand * Lead Time + Safety Stock`.

### 2.4 `StorageConstraintScope`
Scope tier indicating the hierarchy origin of a physical or environmental storage constraint.
- `ITEM_DEFAULT`: Company-wide default storage rules for the item (`warehouse_id = NULL`, `location_id = NULL`).
- `WAREHOUSE_OVERRIDE`: Facility-wide override for the item within a specific warehouse (`warehouse_id != NULL`, `location_id = NULL`).
- `LOCATION_OVERRIDE`: Bin-specific override for the item within a specific location (`warehouse_id != NULL`, `location_id != NULL`).

### 2.5 `BatchStatus`
Operational quarantine and safety status of a specific batch/lot.
- `ACTIVE`: Approved and available for issuance and transfer.
- `QUARANTINED`: Temporarily placed on quality hold; blocked from sales picking and issuing.
- `EXPIRED`: Batch has surpassed its expiration date; strictly blocked from all issuance.
- `RECALLED`: Batch recalled due to quality, safety, or legal directive; strictly blocked and isolated.

### 2.6 `SerialNumberStatus`
Operational lifecycle status of an individual serialized unit.
- `REGISTERED`: Serial number created in master catalog prior to physical warehouse receipt.
- `IN_STOCK`: Unit physically received into warehouse inventory.
- `RESERVED`: Unit allocated to an active sales order or transfer order.
- `ISSUED`: Unit picked, shipped, or sold to an external customer.
- `RETURNED`: Unit returned by customer; pending inspection.
- `DEFECTIVE`: Unit damaged, failed quality inspection, or marked for salvage.

### 2.7 `DocumentCategory`
Classification of digital compliance and technical documents.
- `MSDS`: Material Safety Data Sheet.
- `COMPLIANCE_CERTIFICATE`: Formal safety, halal, kosher, or regulatory certification.
- `USER_MANUAL`: Operational, installation, or user manual.
- `QUALITY_REPORT`: Certificate of Analysis (CoA) or batch test report.
- `OTHER`: General specification or supplementary attachment.

---

## 3. Relational Entities Specification

### 3.1 `inventory_items` (Inventory Item Master)
Master operational record governing how a specific physical product variant is tracked and managed across warehouses.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique internal master item ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise tenant boundary. |
| `product_variant_id` | `BigInt` | `NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT` | 1:1 link to physical stockable product variant. |
| `inventory_code` | `VarChar(40)` | `NOT NULL` | Authoritative inventory code (e.g., `INV-VAR-0012`). |
| `stock_uom_id` | `BigInt` | `NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT` | Authoritative stocking Unit of Measure. |
| `status` | `InventoryItemStatus` | `NOT NULL DEFAULT 'ACTIVE'` | Operational lifecycle status. |
| `description` | `Text` | `NULLABLE` | Internal operational description or notes. |
| `is_archived` | `Boolean` | `NOT NULL DEFAULT false` | Soft archive flag. |
| `archived_at` | `Timestamptz(6)` | `NULLABLE` | Timestamp when item was archived. |
| `archived_by_employee_id` | `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Responsible employee for archiving. |
| `created_by_employee_id` | `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Creator employee reference. |
| `updated_by_employee_id` | `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Last updater employee reference. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Constraints**:
- `UNIQUE (company_id, product_variant_id)`: Enforces exactly one inventory item per variant in a company (FR-002).
- `UNIQUE (company_id, inventory_code)`: Enforces unique inventory codes within the company.
- `INDEX idx_inventory_items_status (company_id, status)`: Accelerates active item lookups.
- `INDEX idx_inventory_items_variant (product_variant_id)`: Fast variant-to-item lookups.

---

### 3.2 `inventory_item_tracking_policies` (Tracking Policy Configuration)
Defines tracking modalities (batch, serial, expiry) and issue strategy for an inventory item.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique policy ID. |
| `inventory_item_id` | `BigInt` | `NOT NULL UNIQUE REFERENCES inventory_items(id) ON DELETE CASCADE` | 1:1 relationship with inventory item. |
| `is_batch_tracked` | `Boolean` | `NOT NULL DEFAULT false` | Mandatory batch/lot number tracking flag. |
| `is_serial_tracked` | `Boolean` | `NOT NULL DEFAULT false` | Mandatory unit serial number tracking flag. |
| `is_expiry_tracked` | `Boolean` | `NOT NULL DEFAULT false` | Mandatory expiration date tracking flag. |
| `is_mfg_date_tracked` | `Boolean` | `NOT NULL DEFAULT false` | Mandatory manufacture date tracking flag. |
| `issue_strategy` | `TrackingIssueStrategy`| `NOT NULL DEFAULT 'FIFO'` | Issue strategy algorithm (`FIFO`, `FEFO`, `LIFO`, `MANUAL`). |
| `min_shelf_life_days` | `Integer` | `NOT NULL DEFAULT 0 CHECK (min_shelf_life_days >= 0)` | Minimum remaining shelf life required on receipt (days). |
| `require_supplier_batch`| `Boolean` | `NOT NULL DEFAULT false` | Whether external supplier batch number is mandatory on receipt. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Database Check Constraints**:
- `CONSTRAINT chk_fefo_requires_batch_and_expiry CHECK (issue_strategy != 'FEFO' OR (is_batch_tracked = true AND is_expiry_tracked = true))`: Guarantees that FEFO issue strategy strictly mandates both batch and expiration tracking (FR-006).

---

### 3.3 `inventory_item_warehouse_settings` (Warehouse Assignment Matrix)
Governs item eligibility and operational capabilities across company warehouses.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique assignment ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Company scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE` | Assigned inventory item. |
| `warehouse_id` | `BigInt` | `NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT` | Assigned warehouse. |
| `is_default` | `Boolean` | `NOT NULL DEFAULT false` | Designated default warehouse flag for this item. |
| `is_receiving_allowed` | `Boolean` | `NOT NULL DEFAULT true` | Warehouse is authorized to receive stock for this item. |
| `is_issuing_allowed` | `Boolean` | `NOT NULL DEFAULT true` | Warehouse is authorized to issue/pick stock for this item. |
| `is_transfer_allowed` | `Boolean` | `NOT NULL DEFAULT true` | Warehouse is authorized for stock transfers for this item. |
| `is_purchasing_allowed`| `Boolean` | `NOT NULL DEFAULT true` | Warehouse is authorized for purchase order receipts. |
| `is_active` | `Boolean` | `NOT NULL DEFAULT true` | Operational toggle for this assignment. |
| `notes` | `Text` | `NULLABLE` | Operational routing notes. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Constraints**:
- `UNIQUE (inventory_item_id, warehouse_id)`: An inventory item can only have one assignment row per warehouse.
- `CREATE UNIQUE INDEX uq_inventory_item_default_warehouse ON inventory_item_warehouse_settings (company_id, inventory_item_id) WHERE is_default = true AND is_active = true`: Partial unique index guaranteeing exactly one active default warehouse per inventory item (FR-008).
- `INDEX idx_item_warehouse_lookup (warehouse_id, is_active)`: Fast filtering of sellable/receivable items per warehouse.

---

### 3.4 `inventory_reorder_policies` (Replenishment Planning Matrix)
Unified replenishment policy table supporting Company Defaults (`warehouse_id = NULL`) and Warehouse-Specific Overrides (`warehouse_id != NULL`).

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique policy ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE` | Target inventory item. |
| `warehouse_id` | `BigInt` | `NULLABLE REFERENCES warehouses(id) ON DELETE RESTRICT` | Specific warehouse override; `NULL` = Company Default. |
| `planning_method` | `ReorderPlanningMethod` | `NOT NULL DEFAULT 'MIN_MAX'` | Replenishment algorithm (`MIN_MAX`, `MANUAL`, `DYNAMIC`). |
| `min_stock` | `Decimal(18, 4)` | `NOT NULL DEFAULT 0` | Minimum stock threshold (alarm limit). |
| `safety_stock` | `Decimal(18, 4)` | `NOT NULL DEFAULT 0` | Buffer safety stock for demand variance. |
| `reorder_point` | `Decimal(18, 4)` | `NOT NULL DEFAULT 0` | Trigger threshold to generate replenishment order. |
| `max_stock` | `Decimal(18, 4)` | `NOT NULL DEFAULT 0` | Maximum inventory ceiling (holding capacity). |
| `reorder_quantity` | `Decimal(18, 4)` | `NOT NULL DEFAULT 1` | Standard replenishment batch quantity. |
| `lead_time_days` | `Integer` | `NOT NULL DEFAULT 0` | Estimated vendor/transfer lead time (calendar days). |
| `average_daily_demand` | `Decimal(18, 4)` | `NOT NULL DEFAULT 0` | Historical or forecasted daily burn rate. |
| `preferred_supplier_id`| `BigInt` | `NULLABLE` | Preferred replenishment vendor identifier. |
| `is_active` | `Boolean` | `NOT NULL DEFAULT true` | Operational activation status. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Check Constraints**:
- `CONSTRAINT chk_reorder_quantities_positive CHECK (min_stock >= 0 AND safety_stock >= 0 AND reorder_point >= 0 AND max_stock >= 0 AND reorder_quantity > 0 AND lead_time_days >= 0 AND average_daily_demand >= 0)`: Strict non-negative quantity validation (FR-011, FR-022).
- `CONSTRAINT chk_reorder_math_range CHECK (min_stock <= reorder_point AND reorder_point <= max_stock)`: Enforces mathematical consistency: Min <= Reorder Point <= Max (FR-011).
- `CREATE UNIQUE INDEX uq_reorder_policy_company_default ON inventory_reorder_policies (company_id, inventory_item_id) WHERE warehouse_id IS NULL AND is_active = true`: Guarantees exactly one active company default.
- `CREATE UNIQUE INDEX uq_reorder_policy_warehouse_override ON inventory_reorder_policies (company_id, inventory_item_id, warehouse_id) WHERE warehouse_id IS NOT NULL AND is_active = true`: Guarantees exactly one active override per warehouse.
- `INDEX idx_reorder_resolution (inventory_item_id, warehouse_id, is_active)`: Composite B-tree index enabling sub-20ms resolution queries (SC-002).

---

### 3.5 `inventory_reorder_policy_history` (Immutable Reorder Policy Audit Log)
Tamper-proof audit table tracking every adjustment, revision, and deactivation of a reorder policy.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique history entry ID. |
| `policy_id` | `BigInt` | `NOT NULL REFERENCES inventory_reorder_policies(id) ON DELETE CASCADE` | Reference to policy record. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Company scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE` | Item reference. |
| `warehouse_id` | `BigInt` | `NULLABLE REFERENCES warehouses(id) ON DELETE SET NULL` | Target warehouse; `NULL` for company default. |
| `change_type` | `VarChar(30)` | `NOT NULL` | `CREATED`, `UPDATED`, `DEACTIVATED`, `REACTIVATED`. |
| `previous_values` | `Jsonb` | `NULLABLE` | Previous policy parameters snapshot. |
| `new_values` | `Jsonb` | `NOT NULL` | New policy parameters snapshot. |
| `changed_by_employee_id` | `BigInt`| `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Responsible employee. |
| `change_reason` | `Text` | `NULLABLE` | Business justification for threshold adjustment. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Timestamp of modification. |

**Indexes**:
- `INDEX idx_reorder_history_policy (policy_id, created_at DESC)`: Fast history playback for a policy.
- `INDEX idx_reorder_history_item (inventory_item_id, created_at DESC)`: Comprehensive item audit view.

---

### 3.6 `inventory_item_storage_constraints` (3-Tier Storage & Environmental Envelope)
Physical parameters and environmental requirements scoped at Item Default, Warehouse Override, or Location Override levels.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique constraint rule ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE` | Governed inventory item. |
| `warehouse_id` | `BigInt` | `NULLABLE REFERENCES warehouses(id) ON DELETE RESTRICT` | Specific warehouse scope; `NULL` = Item Default. |
| `location_id` | `BigInt` | `NULLABLE REFERENCES warehouse_locations(id) ON DELETE RESTRICT` | Specific bin/location scope; `NULL` = Warehouse Override. |
| `scope` | `StorageConstraintScope` | `NOT NULL` | Evaluated scope (`ITEM_DEFAULT`, `WAREHOUSE_OVERRIDE`, `LOCATION_OVERRIDE`). |
| `min_storage_qty` | `Decimal(18, 4)` | `NULLABLE` | Minimum storage batch quantity for this location. |
| `max_storage_qty` | `Decimal(18, 4)` | `NULLABLE` | Maximum physical capacity permitted for this item. |
| `max_weight` | `Decimal(18, 3)` | `NULLABLE` | Maximum weight limit in kg. |
| `max_stack_height` | `Integer` | `NULLABLE` | Maximum vertical stacking tiers (units or pallets). |
| `min_temperature` | `Decimal(5, 2)` | `NULLABLE` | Minimum allowable temperature in °C. |
| `max_temperature` | `Decimal(5, 2)` | `NULLABLE` | Maximum allowable temperature in °C. |
| `min_humidity` | `Decimal(5, 2)` | `NULLABLE` | Minimum allowable relative humidity (%). |
| `max_humidity` | `Decimal(5, 2)` | `NULLABLE` | Maximum allowable relative humidity (%). |
| `special_handling_notes`| `Text` | `NULLABLE` | Hazardous material or fragile handling notes. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Check Constraints**:
- `CONSTRAINT chk_temp_range CHECK (min_temperature IS NULL OR max_temperature IS NULL OR min_temperature <= max_temperature)`: Minimum temperature must not exceed maximum temperature (FR-013).
- `CONSTRAINT chk_humidity_range CHECK (min_humidity IS NULL OR max_humidity IS NULL OR (min_humidity >= 0 AND max_humidity <= 100 AND min_humidity <= max_humidity))`: Valid percentage humidity range.
- `CONSTRAINT chk_qty_range CHECK (min_storage_qty IS NULL OR max_storage_qty IS NULL OR (min_storage_qty >= 0 AND max_storage_qty >= min_storage_qty))`: Valid storage quantity bounds.
- `CONSTRAINT chk_scope_validity CHECK ((scope = 'ITEM_DEFAULT' AND warehouse_id IS NULL AND location_id IS NULL) OR (scope = 'WAREHOUSE_OVERRIDE' AND warehouse_id IS NOT NULL AND location_id IS NULL) OR (scope = 'LOCATION_OVERRIDE' AND warehouse_id IS NOT NULL AND location_id IS NOT NULL))`: Enforces structural scoping integrity.
- `CREATE UNIQUE INDEX uq_storage_item_default ON inventory_item_storage_constraints (company_id, inventory_item_id) WHERE warehouse_id IS NULL AND location_id IS NULL`: Exactly one item default.
- `CREATE UNIQUE INDEX uq_storage_warehouse_override ON inventory_item_storage_constraints (company_id, inventory_item_id, warehouse_id) WHERE warehouse_id IS NOT NULL AND location_id IS NULL`: Exactly one override per warehouse.
- `CREATE UNIQUE INDEX uq_storage_location_override ON inventory_item_storage_constraints (company_id, inventory_item_id, warehouse_id, location_id) WHERE location_id IS NOT NULL`: Exactly one override per location.

---

### 3.7 `inventory_batches` (Lot / Batch Master Record)
Distinct production or receipt lot for an item, tracking batch numbers, expiration dates, and quarantine states.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique internal batch ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT` | Parent inventory item. |
| `batch_number` | `VarChar(60)` | `NOT NULL` | Authoritative batch / lot identifier (e.g., `LOT-202611-009`). |
| `supplier_batch_number`| `VarChar(100)` | `NULLABLE` | External manufacturer / vendor batch number. |
| `supplier_id` | `BigInt` | `NULLABLE` | Supplier identifier reference. |
| `manufacture_date` | `Date` | `NULLABLE` | Date of manufacturing / compounding. |
| `expiry_date` | `Date` | `NULLABLE` | Quality / regulatory expiration date. |
| `retest_date` | `Date` | `NULLABLE` | Next scheduled quality control retest date. |
| `status` | `BatchStatus` | `NOT NULL DEFAULT 'ACTIVE'` | Operational status (`ACTIVE`, `QUARANTINED`, `EXPIRED`, `RECALLED`). |
| `quarantine_reason` | `Text` | `NULLABLE` | Reason if placed in quarantine. |
| `quality_notes` | `Text` | `NULLABLE` | Certificate of analysis inspection notes. |
| `created_by_employee_id`| `BigInt`| `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Receiving / inspecting employee. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Check Constraints**:
- `UNIQUE (company_id, inventory_item_id, batch_number)`: Batch numbers are unique per inventory item in a company (FR-015).
- `CONSTRAINT chk_batch_expiry_after_mfg CHECK (manufacture_date IS NULL OR expiry_date IS NULL OR expiry_date >= manufacture_date)`: Expiry date must be greater than or equal to manufacture date (FR-015).
- `INDEX idx_batch_status_lookup (inventory_item_id, status)`: Fast filtering to exclude `EXPIRED` and `RECALLED` lots during sales picking (FR-016).
- `INDEX idx_batch_fefo_sort (inventory_item_id, expiry_date ASC, id ASC)`: High-performance index for FEFO issue strategy queries.

---

### 3.8 `inventory_serial_numbers` (Individual Unit Serial Registry)
Authoritative registry of individual serialized units with enterprise-wide uniqueness.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique internal serial ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT` | Parent inventory item. |
| `batch_id` | `BigInt` | `NULLABLE REFERENCES inventory_batches(id) ON DELETE RESTRICT` | Parent batch (if item is both batch and serial tracked). |
| `serial_number` | `VarChar(100)` | `NOT NULL` | Globally unique serial number (e.g., `SN-8849-00192`). |
| `status` | `SerialNumberStatus` | `NOT NULL DEFAULT 'REGISTERED'`| Lifecycle status (`REGISTERED`, `IN_STOCK`, `RESERVED`, `ISSUED`, `RETURNED`, `DEFECTIVE`). |
| `registered_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Date and time serial was registered. |
| `issued_at` | `Timestamptz(6)` | `NULLABLE` | Date and time unit was issued/sold. |
| `issued_to_order_reference` | `VarChar(100)` | `NULLABLE` | Sales order or dispatch shipment reference. |
| `warranty_start_date`| `Date` | `NULLABLE` | Warranty activation date. |
| `warranty_end_date` | `Date` | `NULLABLE` | Warranty expiration date. |
| `notes` | `Text` | `NULLABLE` | Inspection notes or serial history. |
| `last_scanned_by_employee_id` | `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Responsible employee for last transition. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record creation timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Record last update timestamp. |

**Indexes & Check Constraints**:
- `UNIQUE (company_id, serial_number)`: Enforces enterprise-wide uniqueness across all products and variants (FR-017, SC-003).
- `CONSTRAINT chk_warranty_dates CHECK (warranty_start_date IS NULL OR warranty_end_date IS NULL OR warranty_end_date >= warranty_start_date)`: Valid warranty date range.
- `INDEX idx_serial_item_status (inventory_item_id, status)`: Fast serialized unit availability lookups.
- `INDEX idx_serial_batch (batch_id)`: Rapid lookup of all serial numbers belonging to a specific batch.

---

### 3.9 `inventory_item_documents` (Digital Compliance & Technical Attachments)
Stores metadata for compliance certificates, MSDS sheets, and manuals backed by Supabase Storage.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique document ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `inventory_item_id` | `BigInt` | `NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE` | Associated inventory item. |
| `document_category` | `DocumentCategory` | `NOT NULL DEFAULT 'OTHER'` | Document category (`MSDS`, `COMPLIANCE_CERTIFICATE`, etc.). |
| `title` | `VarChar(200)` | `NOT NULL` | Human-readable document title. |
| `file_name` | `VarChar(255)` | `NOT NULL` | Original uploaded file name. |
| `file_path` | `VarChar(500)` | `NOT NULL` | Relative path within Supabase Storage bucket. |
| `file_size_bytes` | `BigInt` | `NOT NULL CHECK (file_size_bytes > 0)` | Binary file size in bytes. |
| `mime_type` | `VarChar(100)` | `NOT NULL` | MIME type (e.g., `application/pdf`). |
| `expiration_date` | `Date` | `NULLABLE` | Certificate expiration date (triggers renewal notice). |
| `uploaded_by_employee_id` | `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Uploader employee. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Upload timestamp. |
| `updated_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Last update timestamp. |

**Indexes**:
- `INDEX idx_item_documents (inventory_item_id, document_category)`: Fast retrieval of item attachments.
- `INDEX idx_document_expirations (expiration_date)`: Fast detection of expired compliance documents (SC-005, FR-019).

---

### 3.10 `inventory_item_audit_logs` (Immutable Audit Trail)
Tamper-proof change record capturing all sensitive operations on inventory items, tracking policies, warehouse settings, and reorder policies.

| Column | Type | Constraints / References | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique audit record ID. |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise scope. |
| `entity_type` | `VarChar(60)` | `NOT NULL` | `InventoryItem`, `TrackingPolicy`, `WarehouseSetting`, `ReorderPolicy`, `StorageConstraint`. |
| `entity_id` | `VarChar(60)` | `NOT NULL` | Identifier of the affected record. |
| `action` | `VarChar(30)` | `NOT NULL` | `CREATE`, `UPDATE`, `STATUS_CHANGE`, `ARCHIVE`, `DEFAULT_SWITCH`. |
| `previous_data` | `Jsonb` | `NULLABLE` | Snapshot of state prior to change. |
| `new_data` | `Jsonb` | `NOT NULL` | Snapshot of state after change. |
| `actor_employee_id`| `BigInt` | `NULLABLE REFERENCES employees(id) ON DELETE SET NULL` | Employee who performed the action. |
| `ip_address` | `VarChar(45)` | `NULLABLE` | Client IP address for security forensics. |
| `change_reason` | `Text` | `NULLABLE` | User-provided or system justification. |
| `created_at` | `Timestamptz(6)` | `NOT NULL DEFAULT now()` | Immutable timestamp of change. |

**Security Safeguards**:
- `REVOKE UPDATE, DELETE ON inventory_item_audit_logs FROM public, authenticated`: Database-level immutability.
- `INDEX idx_item_audit_entity (entity_type, entity_id, created_at DESC)`: Fast historical audit playback for any record.

---

## 4. State Machines

### 4.1 Inventory Item Status Machine
```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Create Item (Valid Stockable Variant)
    ACTIVE --> INACTIVE : Deactivate (No open dependencies)
    INACTIVE --> ACTIVE : Reactivate
    INACTIVE --> ARCHIVED : Archive (No historical stock ledger rows or open orders)
    ARCHIVED --> [*]
```

### 4.2 Batch Status Machine
```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Receipt / Production (Valid Mfg & Expiry Dates)
    ACTIVE --> QUARANTINED : Place on Hold (Quality Inspection)
    QUARANTINED --> ACTIVE : Release from Hold (Passed QC)
    ACTIVE --> EXPIRED : System cron / Expiry date reached
    QUARANTINED --> EXPIRED : Expiry date reached
    ACTIVE --> RECALLED : Quality / Safety Recall Notice
    QUARANTINED --> RECALLED : Recall Notice
    EXPIRED --> [*] : Issue Blocked
    RECALLED --> [*] : Issue Blocked
```

### 4.3 Serial Number Lifecycle Machine
```mermaid
stateDiagram-v2
    [*] --> REGISTERED : Master Pre-registration
    REGISTERED --> IN_STOCK : Physical Warehouse Receipt
    IN_STOCK --> RESERVED : Allocated to Order / Transfer
    RESERVED --> IN_STOCK : Allocation Cancelled
    RESERVED --> ISSUED : Picked & Shipped to Customer
    ISSUED --> RETURNED : Customer Return
    RETURNED --> IN_STOCK : Return Inspected & Restocked
    RETURNED --> DEFECTIVE : Return Damaged
    IN_STOCK --> DEFECTIVE : Damaged during storage
    DEFECTIVE --> [*] : Scrapped / Written Off
```

---

## 5. Security & Row-Level Security (RLS) Policies

All 10 tables enforce native PostgreSQL Row-Level Security (`ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY`).

1. **Company Isolation**:
   - `USING (company_id = public.current_company_id())`
2. **Branch & Warehouse Scope Enforcement**:
   - For `inventory_item_warehouse_settings`, `inventory_reorder_policies` (with warehouse override), and `inventory_item_storage_constraints`:
   - `USING (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))`
3. **Audit Log Protection**:
   - `CREATE POLICY p_audit_logs_read ON inventory_item_audit_logs FOR SELECT USING (company_id = public.current_company_id() AND public.has_permission('inventory.audit.view', NULL, NULL));`
   - `CREATE POLICY p_audit_logs_insert ON inventory_item_audit_logs FOR INSERT WITH CHECK (company_id = public.current_company_id());`
   - No `UPDATE` or `DELETE` policies exist, preventing data alteration even by administrators.

