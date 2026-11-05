# Phase 0: Technical Research & Architecture Decisions

**Feature**: Inventory Items & Multi-Warehouse Tracking Module  
**Branch**: `006-inventory-items-tracking`  
**Date**: 2026-11-05  
**Status**: Completed  

---

## 1. System Context & Existing Architecture Audit

### 1.1 Existing Database Foundations
A comprehensive audit of the current database schema (`prisma/schema.prisma`), migrations, and previous feature implementations (`004-products-module`, `005-store-warehouse-assignment`) revealed the following foundational assets:

- **Companies (`companies`)**: Root enterprise entity (`id BigInt`). Single company application; multi-tenancy columns (`tenant_id`) are forbidden.
- **Branches (`branches`)**: Operating branches (`id BigInt`, `company_id BigInt`, `branch_code VarChar(30)`, `name VarChar(150)`). Enforces `UNIQUE (company_id, branch_code)`.
- **Warehouses (`warehouses`)**: Logistical storage facilities (`id BigInt`, `branch_id BigInt`, `warehouse_code VarChar(30)`, `is_central Boolean`). Enforces `UNIQUE (branch_id, warehouse_code)`.
- **Warehouse Locations (`warehouse_locations`)**: Physical bins and zones (`id BigInt`, `warehouse_id BigInt`, `location_code VarChar(50)`). Enforces `UNIQUE (warehouse_id, location_code)`.
- **Warehouse Service Branches (`warehouse_service_branches`)**: Multi-branch operational authorization matrix allowing Central Warehouses to serve designated operating branches with approved workflows.
- **Products & Variants (`products`, `product_variants`)**: Master product catalog. `products` tracks `product_type` (`STOCKABLE`, `CONSUMABLE`, `SERVICE`, `DIGITAL`, `BUNDLE`, `KIT`), `base_uom_id`, environmental flags (`is_fragile`, `requires_refrigeration`, `min_storage_temp`, `max_storage_temp`), and tracking flags (`track_expiration`, `track_batch_lot`, `track_serial_number`). `product_variants` tracks variant attributes, SKUs, and variant-specific base UOMs.
- **Units of Measure (`units_of_measure`, `product_unit_conversions`)**: Standard measurement and conversion system.
- **RBAC & Security Scopes**: Centralized permission registry (`permissions`), scoped employee role assignments (`employee_role_assignments`), and assignment scopes (`assignment_scopes` covering company, branch, and warehouse levels).
- **PostgreSQL RLS Functions**: Native security definer helper functions:
  - `public.current_employee_id()`
  - `public.has_branch_scope(p_branch_id BIGINT)`
  - `public.has_warehouse_scope(p_warehouse_id BIGINT)`
  - `public.has_permission(p_permission_key VARCHAR, p_branch_id BIGINT, p_warehouse_id BIGINT)`

---

## 2. Architecture Decisions & Trade-off Analysis

### Decision 1: Master Data Decoupling & Optional Stock Tracking
- **Context**: In enterprise ERP systems (SAP, Dynamics 365, NetSuite), not every product variant in the catalog requires physical inventory tracking (e.g., service labor, software licenses, warranties, consulting fees, drop-shipped goods). Furthermore, mixing physical stock quantities into catalog or item master tables leads to ledger discrepancies and concurrency bottlenecks.
- **Decision**:
  1. Create `inventory_items` as a distinct operational master table linked to `product_variants` via a 1:1 relationship per company (`company_id + product_variant_id UNIQUE`).
  2. Inventory item creation is strictly restricted to active `ProductVariant` records whose parent `Product` has `product_type = 'STOCKABLE'` (or consumable where inventory tracking is required).
  3. Non-stock variants (e.g. `product_type = 'SERVICE'` or `'DIGITAL'`) are rejected from inventory item creation.
  4. System strictly prohibits storing physical stock quantities (`on_hand`, `reserved`, `available`, `damaged`) inside `inventory_items`, `inventory_batches`, or `inventory_serial_numbers`. Physical stock belongs exclusively to the future Stock Ledger and Bin Balance tables.
- **Rationale**: Keeps master catalog lightweight and clean; allows service items to flow through POS and invoicing without phantom inventory requirements; guarantees a single source of truth for physical stock in dedicated ledger tables.
- **Alternatives Considered**: 
  - *Adding inventory tracking fields directly onto `product_variants`*: Rejected because it bloats the product catalog, forces non-stock products to carry dead inventory configuration columns, and creates tight coupling between product marketing and warehouse logistics.

---

### Decision 2: Multi-Warehouse Assignment Matrix & Atomic Default Warehouse Governance
- **Context**: An inventory item may be stocked in some company warehouses (e.g., Central Distribution Center and Cairo North Retail Backroom) while being completely unauthorized in others (e.g., Refrigerated Chemical Hub). Additionally, POS and requisition workflows require an unambiguous default warehouse for each item.
- **Decision**:
  1. Implement `inventory_item_warehouse_settings` as a junction table between `inventory_items` and `warehouses`.
  2. Equip each assignment with operational capability toggles: `is_receiving_allowed`, `is_issuing_allowed`, `is_transfer_allowed`, and `is_purchasing_allowed`.
  3. Enforce that an item can only be assigned to a warehouse if that warehouse belongs to the item's company, is active, and—for branch-level warehouses—belongs to an authorized operating branch or holds an approved `warehouse_service_branches` relationship.
  4. Enforce exactly one active default warehouse per inventory item using a PostgreSQL partial unique index:
     ```sql
     CREATE UNIQUE INDEX uq_inventory_item_default_warehouse
     ON inventory_item_warehouse_settings (company_id, inventory_item_id)
     WHERE is_default = true AND is_active = true;
     ```
  5. Provide an atomic database function / transaction to switch the default warehouse cleanly.
- **Rationale**: Partial unique index provides tamper-proof database-level guarantees against multiple default warehouses without relying on fragile application-level checks. Granular operational toggles prevent unauthorized logistics operations (e.g., purchasing an item directly into a retail store backroom).
- **Alternatives Considered**:
  - *Storing `default_warehouse_id` on the `inventory_items` table*: Rejected because it creates circular foreign key dependencies between `inventory_items` and `inventory_item_warehouse_settings`, and makes it possible for the designated default warehouse to not even have an active assignment record.

---

### Decision 3: Multi-Tier Reorder Policy Hierarchy & Fallback Resolution
- **Context**: Different warehouses have vastly different replenishment realities (e.g., central distribution hub has 30-day lead time with bulk pallet reorder points; small kiosk backrooms have 2-day replenishment lead times). The system must support company-wide defaults while enabling warehouse-specific overrides without data duplication.
- **Decision**:
  1. Create a unified `inventory_reorder_policies` table where `warehouse_id IS NULL` denotes the Company Default policy, and `warehouse_id IS NOT NULL` denotes a Warehouse-Specific Override.
  2. Enforce uniqueness:
     - Exactly one active company default: `UNIQUE (company_id, inventory_item_id) WHERE warehouse_id IS NULL AND is_active = true`.
     - Exactly one active override per warehouse: `UNIQUE (company_id, inventory_item_id, warehouse_id) WHERE warehouse_id IS NOT NULL AND is_active = true`.
  3. Enforce mathematical parameter validation via database `CHECK` constraints:
     ```sql
     CHECK (min_stock <= reorder_point AND reorder_point <= max_stock),
     CHECK (safety_stock >= 0 AND min_stock >= 0 AND reorder_quantity > 0)
     ```
  4. Query Resolution Logic:
     - Step 1: Check for active Warehouse Override (`warehouse_id = :target_warehouse_id AND is_active = true`).
     - Step 2: If found, return override values with resolution origin `WAREHOUSE_OVERRIDE`.
     - Step 3: If not found, check for active Company Default (`warehouse_id IS NULL AND is_active = true`).
     - Step 4: If found, return default values with resolution origin `COMPANY_DEFAULT`.
     - Step 5: If neither exists, return `UNCONFIGURED` state.
  5. Performance: Covered by composite B-Tree indexes on `(inventory_item_id, warehouse_id, is_active)` ensuring sub-20ms resolution (SC-002).
  6. Audit: Every change, deactivation, or addition to a reorder policy creates an immutable log in `inventory_reorder_policy_history` capturing old values, new values, employee ID, and change reason.
- **Rationale**: Eliminates redundant copy-pasting of identical reorder policies across 50+ warehouses; provides transparent inheritance; mathematical constraints eliminate illegal order point configurations at the database engine level.
- **Alternatives Considered**:
  - *Two separate tables (`company_reorder_policies` and `warehouse_reorder_policies`)*: Rejected because it duplicates schema columns, complicates history tracking, and requires union queries.

---

### Decision 4: 3-Tier Storage & Environmental Constraint Resolution
- **Context**: High-value goods, chemicals, perishable foods, and fragile electronics have strict physical storage requirements (e.g. temperature bands, humidity bands, max stack height, max weight). Rules can be defined at the item level, tightened at the warehouse level (e.g. Cold Storage Facility), or customized for a specific location bin (e.g. Deep Freeze Shelf B-04).
- **Decision**:
  1. Implement `inventory_item_storage_constraints` with a 3-tier hierarchy:
     - **Item Default**: `warehouse_id IS NULL AND location_id IS NULL`
     - **Warehouse Override**: `warehouse_id IS NOT NULL AND location_id IS NULL`
     - **Location Override**: `warehouse_id IS NOT NULL AND location_id IS NOT NULL`
  2. Enforce that if `location_id` is specified, `warehouse_id` must match `warehouse_locations.warehouse_id`.
  3. Resolution Hierarchy: Location Override > Warehouse Override > Item Default.
  4. Validation: Minimum temperature <= Maximum temperature; Minimum humidity <= Maximum humidity; Stack height and weights are positive.
- **Rationale**: Ensures warehouse workers and automated picking algorithms do not place temperature-sensitive or fragile items into illegal physical locations; allows granular overrides without duplicating standard item handling rules.
- **Alternatives Considered**:
  - *Flat constraint table on warehouses only*: Rejected because physical constraints are fundamentally inherent to the inventory item, with warehouse and bin capabilities acting as filters/envelopes.

---

### Decision 5: Batch & Lot Governance with Strategic Issue Policies
- **Context**: Regulated industries (pharmaceuticals, food, cosmetics, chemicals) mandate batch/lot tracking. Regulatory standards require First-Expired, First-Out (`FEFO`) or First-In, First-Out (`FIFO`), and strict prohibition of issuing expired or recalled lots.
- **Decision**:
  1. Create `inventory_item_tracking_policies` governing tracking modalities: `is_batch_tracked`, `is_serial_tracked`, `is_expiry_tracked`, `is_mfg_date_tracked`, `issue_strategy` (`FIFO`, `FEFO`, `LIFO`, `MANUAL`), and `min_shelf_life_days`.
  2. Database constraint: If `issue_strategy = 'FEFO'`, then `is_batch_tracked = true` and `is_expiry_tracked = true`.
  3. Create `inventory_batches` master table with `batch_number`, `supplier_id`, `manufacture_date`, `expiry_date`, and `status` (`ACTIVE`, `QUARANTINED`, `EXPIRED`, `RECALLED`).
  4. Constraint: `expiry_date >= manufacture_date`.
  5. Issue Guard: Outbound transactions (sales picking, transfer issue, assembly consumption) must immediately reject any batch with status `EXPIRED` or `RECALLED` (FR-016).
- **Rationale**: Regulatory compliance; prevents life-safety hazards and legal liabilities resulting from dispensing expired or recalled inventory.
- **Alternatives Considered**:
  - *Dynamic batch calculation without master batch table*: Rejected because batches have supplier lot certificates, independent quarantine lifecycles, and formal recall workflows that require persistent master identities.

---

### Decision 6: Serial Number Registry & Enterprise-Wide Uniqueness
- **Context**: Serial numbers uniquely identify physical units (e.g. laptops, engines, medical equipment). If serial numbers are duplicated across variants or products within the company, warranty verification, asset auditing, and return processing collapse.
- **Decision**:
  1. Create `inventory_serial_numbers` with `(company_id, serial_number) UNIQUE` across the entire enterprise.
  2. Relate serial numbers to `inventory_items` and optionally to `inventory_batches` (if item has both batch and serial tracking enabled).
  3. Validation: If `batch_id` is supplied, enforce that the batch belongs to the exact same `inventory_item_id`.
  4. Operational Lifecycle Status: `REGISTERED` -> `IN_STOCK` -> `RESERVED` -> `ISSUED` -> `RETURNED` -> `DEFECTIVE`.
- **Rationale**: Guarantees global uniqueness within the company; prevents duplicate serial conflicts even if products are misclassified or variants change.
- **Alternatives Considered**:
  - *Scoping serial uniqueness to `(inventory_item_id, serial_number)`*: Rejected because two different products sharing the same serial number within the same company causes catastrophic confusion in barcode scanning, warranty registration, and field service repairs.

---

### Decision 7: Digital Compliance Document Storage
- **Context**: Inventory items require MSDS (Material Safety Data Sheets), CE certifications, halal/kosher certificates, and operating manuals. Binary files must not be stored in PostgreSQL tables directly.
- **Decision**:
  1. Store binary documents in Supabase Storage within a private bucket `inventory-documents`.
  2. Create `inventory_item_documents` in PostgreSQL storing document metadata: `inventory_item_id`, `document_type` (`MSDS`, `COMPLIANCE_CERTIFICATE`, `USER_MANUAL`, `QUALITY_REPORT`, `OTHER`), `title`, `file_path`, `file_size`, `mime_type`, `expiration_date`, `created_by_employee_id`.
  3. File downloads are served via short-lived signed URLs generated through Supabase Storage API, enforcing RBAC permissions.
- **Rationale**: Keeps database size compact and responsive; offloads file transfer to cloud object storage; provides expiration tracking for compliance certificates.
- **Alternatives Considered**:
  - *Base64 storage in database text/bytea columns*: Rejected due to severe database bloat and performance degradation.

---

### Decision 8: Immutable Audit Trails & Granular ABAC / RLS Scoping
- **Context**: Inventory configurations directly affect accounting valuations, stock replenishment, and life safety. Every change to item settings, reorder rules, and tracking parameters must be auditable and tamper-proof.
- **Decision**:
  1. Implement `inventory_item_audit_logs` as an append-only audit table with `REVOKE UPDATE, DELETE ON inventory_item_audit_logs FROM public, authenticated`.
  2. Capture `entity_type`, `entity_id`, `action` (`CREATE`, `UPDATE`, `STATUS_CHANGE`, `ARCHIVE`), `actor_employee_id`, `timestamp`, `old_values` (JSONB), `new_values` (JSONB), and `change_reason`.
  3. PostgreSQL Row-Level Security (RLS) policies enforce that:
     - Users can only read inventory items belonging to their company.
     - Warehouse settings and storage constraints are restricted to warehouses within the user's authorized `assignment_scopes` (using `has_warehouse_scope` and `has_branch_scope`).
     - Company default policies require enterprise-level permissions (`inventory.items.manage_defaults`).
- **Rationale**: Meets enterprise compliance standards (SOX, ISO 9001, FDA CFR 21 Part 11) while providing seamless operational autonomy for branch/warehouse managers within their assigned boundaries.
- **Alternatives Considered**:
  - *Application-only audit logging*: Rejected because direct database updates, migrations, or administrative scripts bypass application logs, creating audit gaps.

---

### Decision 9: Negative Stock Prohibition
- **Context**: Allowing negative stock corrupts weighted average cost (WAC), FIFO cost layers, inventory valuation, and creates fictitious availability in POS and eCommerce.
- **Decision**:
  1. The Inventory Items module strictly forbids negative stock flags or negative quantity thresholds.
  2. Database `CHECK` constraints enforce:
     - `min_stock >= 0`
     - `safety_stock >= 0`
     - `reorder_point >= 0`
     - `max_stock >= 0`
     - `reorder_quantity > 0`
  3. All future ledger movements and reservations validating against this module must strictly enforce non-negative balances.
- **Rationale**: Absolute financial and operational integrity; complies with International Accounting Standards (IAS 2) for inventory valuation.

---

## 3. Technology Choices & Implementation Stack

| Category | Technology | Rationale |
| :--- | :--- | :--- |
| **Language & Runtime** | TypeScript 5.7.3, Node.js v26.1 | Strong static typing, runtime performance, and alignment with project guidelines. |
| **Database ORM** | Prisma 7.10.1 (`@prisma/adapter-pg` + `pg.Pool`) | Type-safe queries, migration management, and direct integration with PostgreSQL. |
| **Database & Engine** | Local Supabase PostgreSQL (Postgres 15+) | ACID compliance, partial unique indexes, JSONB diffs, check constraints, and native RLS. |
| **Validation** | Zod v3.24.2 | Strict runtime schema validation, synchronization with DB constraints, and client-server type inference. |
| **Server Framework** | TanStack React Start Server Functions (`createServerFn`) | Secure RPC layer with automatic input validation and business permission checks. |
| **Client State** | Zustand v5.0.3 | Lightweight, decoupled client UI state management for filters, selection matrices, and drawer state. |
| **Server State** | TanStack Query v5.66.9 | Smart caching, optimistic updates, and background refetching. |
| **UI Components** | Radix UI primitives + Tailwind CSS 4 + Lucide React | Consistent enterprise design system, zero CLS, fully responsive and accessible. |
| **Testing** | Vitest v3.0.7 | Fast in-memory unit tests, schema validation, and contract testing. |

