# Feature Specification: Inventory Items & Multi-Warehouse Tracking Module

**Feature Branch**: `006-inventory-items-tracking`  
**Created**: 2026-11-05  
**Status**: Ready for Planning  
**Input**: User description: "Analyze, design, and implement a production-ready Inventory Items & Inventory Tracking Module within existing multi-tenant Inventory & POS Management System"

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inventory Item Master Creation & Optional Variant Stock Tracking (Priority: P1)

As an Inventory Controller or Catalog Specialist, I need to configure inventory tracking for individual product variants on an optional basis and establish authoritative inventory item master records with unique inventory codes and stock units of measure, so that stockable physical goods can be tracked operationally across warehouses while service items and non-stock products remain unburdened by inventory tracking.

**Why this priority**: Core master data foundation. In modern retail and enterprise operations, services, warranties, and non-inventory items must never be forced into stock tracking. Without a distinct inventory master record linked to product variants, no warehouse assignments, reorder rules, batch tracking, or serial controls can be established.

**Independent Test**: Can be fully tested by selecting an active stockable product variant, creating an inventory item record with a company-unique inventory code and stock UOM, verifying that non-stock variants reject inventory creation, and verifying that duplicate inventory items for the same variant within the same company are blocked.

**Acceptance Scenarios**:

1. **Given** an authorized user with inventory item creation permissions and an active stockable product variant, **When** they create an inventory item with an inventory code, stock UOM, and optional description, **Then** the system registers the inventory item in `ACTIVE` status bound to the company and variant.
2. **Given** a product variant that already has an inventory item in the company, **When** a user attempts to create a second inventory item for the same variant, **Then** the system rejects the operation with an explicit duplicate-item error.
3. **Given** a product variant marked as a service or non-stock product, **When** a user attempts to create an inventory item for it, **Then** the system rejects the creation, confirming that non-stock goods cannot be tracked in inventory.
4. **Given** an inventory item with no historical stock ledger movements, **When** an authorized user deactivates or archives the item, **Then** the item transitions to inactive status and is excluded from operational lookups.
5. **Given** an inventory item that is actively referenced by open stock transactions or non-zero physical ledger balances, **When** a user attempts to archive the item directly, **Then** the system blocks the action and prompts the user to resolve open operational dependencies first.

---

### User Story 2 - Multi-Warehouse Operational Capability & Default Assignment (Priority: P1)

As a Warehouse Logistics Director or Branch Operations Manager, I need to assign inventory items to specific authorized warehouses and configure granular operational capabilities (receiving, issuing, transferring, purchasing) along with exactly one default warehouse per item, so that warehouses are authorized to handle the item operationally without creating artificial stock balances or violating branch service boundaries.

**Why this priority**: Prevents unauthorized inventory routing and ensures operational safety. Warehouses have distinct roles (e.g., regional distribution centers vs. retail backrooms). Controlling which warehouses can receive, purchase, or issue an item prevents logistical chaos and ensures POS registers and purchasing orders route to approved facilities.

**Independent Test**: Can be fully tested by assigning an inventory item to two authorized warehouses, toggling purchasing on one and issuing on both, designating one as the default warehouse, attempting to assign an unauthorized warehouse from another branch/company (verifying rejection), and updating the default warehouse (verifying atomic switch).

**Acceptance Scenarios**:

1. **Given** an active inventory item and an active warehouse authorized to serve the item's branch or company, **When** an authorized user assigns the item to the warehouse with receiving, issuing, and transfer capabilities enabled, **Then** the system records the warehouse assignment.
2. **Given** an inventory item assigned to a warehouse, **When** the user designates this warehouse as the default warehouse, **Then** the system sets it as default and atomically clears any previously designated default warehouse for that item.
3. **Given** a warehouse that belongs to another company or is inactive, **When** a user attempts to assign an item to that warehouse, **Then** the system rejects the assignment with a security and authorization error.
4. **Given** a warehouse that does not have an approved service relationship with the relevant branch, **When** a user attempts to assign an item to that warehouse for branch operations, **Then** the system rejects the assignment until the service branch authorization is established.
5. **Given** an inventory item assigned to a warehouse with `is_purchasing_allowed = false`, **When** a purchase order line is drafted for that item at that warehouse, **Then** the system flags the warehouse as ineligible for purchasing this item.

---

### User Story 3 - Multi-Tier Reorder Policy Governance & Replenishment Planning (Priority: P1)

As an Inventory Planner or Procurement Manager, I need to configure company-wide default reorder policies and warehouse-specific overrides with planning parameters (minimum stock, safety stock, reorder point, maximum stock, reorder quantity, lead time, average daily demand), so that the business maintains automated replenishment thresholds tailored to local demand while inheriting corporate defaults when no local override exists.

**Why this priority**: Stockout prevention and working capital optimization. Central distribution warehouses and small city-center stores have completely different lead times and daily demand velocities. A hierarchical fallback (Warehouse Override > Company Default > Unconfigured) guarantees deterministic reorder logic without data duplication.

**Independent Test**: Can be fully tested by defining a company-wide default reorder policy for an item, verifying that all assigned warehouses inherit those values, adding a warehouse-specific override with higher safety stock, verifying that the override takes precedence for that warehouse, and removing the override to confirm seamless return to company defaults.

**Acceptance Scenarios**:

1. **Given** an inventory item, **When** an authorized user defines a company default reorder policy with planning method `MIN_MAX`, minimum stock 50, reorder point 100, maximum stock 300, and lead time 7 days, **Then** the system validates that Minimum <= Reorder Point <= Maximum and activates the company default policy.
2. **Given** an existing company default policy, **When** an authorized user creates a warehouse-specific override for Warehouse A, **Then** queries for Warehouse A resolve the override values while queries for Warehouse B resolve the company default values.
3. **Given** a warehouse with an active override, **When** the override is deleted or deactivated, **Then** replenishment queries for that warehouse automatically fall back to the active company default policy.
4. **Given** an item with neither a warehouse override nor a company default, **When** reorder parameters are queried, **Then** the system returns an explicit `UNCONFIGURED` state without inventing synthetic stock numbers.
5. **Given** an attempt to save a reorder policy where Minimum Stock exceeds Reorder Point or Reorder Point exceeds Maximum Stock, **When** submitted, **Then** the system rejects the policy with a mathematical range error.
6. **Given** any update to an active reorder policy, **When** saved, **Then** the system creates an immutable historical record capturing previous values, new values, changed by, timestamp, and business justification.

---

### User Story 4 - Hierarchical Storage & Environmental Constraints (Priority: P2)

As a Warehouse Safety Supervisor or Quality Assurance Auditor, I need to configure storage constraints across three distinct scopes (Item Default, Warehouse Override, Location Override) covering weight, volume, stacking limits, temperature bands, humidity bands, and special handling instructions, so that goods are stored in compliant physical environments without violating facility safety rules.

**Why this priority**: Compliance, food safety, pharmaceutical regulations, and workplace safety. Hazardous, refrigerated, or fragile items require strict environmental control. A location override may tighten constraints (e.g., lower temperature in a deep freeze bin) but must never relax mandatory corporate safety bounds.

**Independent Test**: Can be fully tested by setting an item-level temperature constraint of 2°C to 8°C, configuring a cold-room warehouse override, attempting to configure an override on an ambient storage location that violates the item's temperature envelope (verifying rejection), and verifying that resolution hierarchy prioritizes Location > Warehouse > Item.

**Acceptance Scenarios**:

1. **Given** an inventory item, **When** an authorized user configures an Item Default storage constraint with a temperature range of 2°C to 8°C and max stack height of 3 tiers, **Then** the system records the constraint as the base physical storage rule.
2. **Given** an item default constraint, **When** a user configures a Location Override for Location L1 within Warehouse W1, **Then** the system verifies that Location L1 actually belongs to Warehouse W1 before accepting the constraint.
3. **Given** a query for storage constraints for an item at Location L1 in Warehouse W1, **When** resolved, **Then** the system returns values prioritizing Location Override > Warehouse Override > Item Default and identifies the origin level of each applied rule.
4. **Given** an attempt to create a storage constraint where minimum temperature exceeds maximum temperature or maximum storage quantity is less than minimum storage quantity, **When** submitted, **Then** the system rejects the input with an invalid range error.

---

### User Story 5 - Batch/Lot Tracking, Shelf-Life & Strategic Issue Governance (Priority: P2)

As a Warehouse Operations Supervisor or Receiving Inspector, I need to define item tracking policies (FIFO, FEFO, LIFO, MANUAL), mandate batch numbers upon receipt, and record manufacture and expiration dates for batch-tracked items, so that goods with finite shelf-lives are rotated systematically and expired or recalled lots are prevented from being picked or shipped.

**Why this priority**: Regulatory compliance and loss prevention. Selling or shipping expired pharmaceutical, food, or chemical products causes severe regulatory penalties, lawsuits, and health hazards. FEFO (First-Expired, First-Out) issue strategies require strict coupling between batch data and expiration dates.

**Independent Test**: Can be fully tested by enabling batch and expiry tracking on an item with issue strategy `FEFO`, registering a batch with manufacture and expiry dates, attempting to register a batch with an expiry date earlier than manufacture date (verifying rejection), flagging a batch as `RECALLED` or `EXPIRED`, and verifying that the system blocks stock issue operations against that batch.

**Acceptance Scenarios**:

1. **Given** an inventory item, **When** an authorized user configures a tracking policy with issue strategy `FEFO`, **Then** the system enforces that both batch tracking and expiry tracking are enabled.
2. **Given** a batch-tracked item, **When** receiving inventory, **Then** the user can register a unique batch number, supplier reference, manufacture date, and expiry date, with expiry date strictly greater than or equal to manufacture date.
3. **Given** a batch marked with status `EXPIRED` or `RECALLED`, **When** an operational stock issue or sales picking order attempts to draw from this batch, **Then** the system strictly blocks the issue operation.
4. **Given** an item with historical recorded batches, **When** a user attempts to disable batch tracking on the item, **Then** the system requires a controlled administrative override while preserving all historical batch records intact.

---

### User Story 6 - Serial Number Registration & Enterprise-Wide Uniqueness (Priority: P2)

As a Quality Control Officer or High-Value Asset Controller, I need to register and track individual serial numbers for serial-tracked inventory items, ensuring each serial number is globally unique within the company, so that warranties, returns, repairs, and individual asset lifecycles can be audited unambiguously.

**Why this priority**: Fraud prevention and warranty lifecycle management. In high-value electronics, medical devices, or serialized machinery, duplicate serial numbers across variants or products cause warranty fraud, loss of chain of custody, and inventory tracking failure.

**Independent Test**: Can be fully tested by enabling serial tracking on an item, registering unique serial numbers, attempting to register a duplicate serial number under a different product variant within the same company (verifying rejection), linking a serial number to a parent batch, and tracking the serial status across operational milestones.

**Acceptance Scenarios**:

1. **Given** a serial-tracked inventory item, **When** an authorized user registers serial numbers, **Then** the system verifies that none of the serial numbers exist in any product or variant within the entire company before saving.
2. **Given** an existing registered serial number `SN-998877` for Variant A, **When** any user attempts to register `SN-998877` for Variant B in the same company, **Then** the system rejects registration with a company-wide duplicate serial violation.
3. **Given** an inventory item with both batch and serial tracking enabled, **When** registering serial numbers, **Then** each serial number must reference a valid batch belonging to that same inventory item.
4. **Given** a serial number record, **When** its operational status transitions (e.g., `REGISTERED` → `IN_STOCK` → `ISSUED` → `RETURNED` → `DEFECTIVE`), **Then** each status transition is recorded with timestamp and responsible employee.

---

### User Story 7 - Digital Document Attachments & Storage Compliance (Priority: P3)

As a Compliance Officer or Product Safety Specialist, I need to upload and associate digital compliance certificates, Material Safety Data Sheets (MSDS), user manuals, and quality inspection reports to an inventory item, so that warehouse staff and auditors can access official documentation directly from the item master.

**Why this priority**: Regulatory and legal compliance. Many items require safety handling certificates or chemical data sheets to be legally stored and transported. Storing file binaries securely in cloud storage while tracking metadata and file paths in the database provides scalable, secure document management.

**Independent Test**: Can be fully tested by uploading a compliance PDF document to an inventory item, specifying document type, title, and expiration date, verifying that the file is stored in secure storage, verifying that authorized users can retrieve the document metadata and signed download URL, and confirming unauthorized users cannot access files.

**Acceptance Scenarios**:

1. **Given** an authorized user with document management permissions, **When** they upload a document with category `COMPLIANCE_CERTIFICATE`, file size under limits, and document metadata, **Then** the file path is securely persisted and linked to the inventory item.
2. **Given** an attached document with an expiration date, **When** the document passes its expiration date, **Then** the item view highlights a compliance renewal notice.
3. **Given** an unauthorized user lacking document view permissions, **When** they view the inventory item, **Then** document attachments remain hidden and download endpoints are blocked.

---

### User Story 8 - Immutable Audit Trails & Granular ABAC Scoping (Priority: P3)

As a Corporate Auditor, Compliance Inspector, or Branch Manager, I need all inventory item configurations, warehouse assignments, reorder policies, and tracking adjustments to be immutably audited with before-and-after snapshots, while ensuring all user interactions are strictly restricted by Company, Branch, Warehouse, and Location scopes.

**Why this priority**: Accountability, tamper-proofing, and multi-tenant security. Enterprise ERP systems must withstand regulatory scrutiny. Branch or warehouse operators must never have visibility or modification rights over facilities or companies they are not authorized to govern.

**Independent Test**: Can be fully tested by modifying an inventory item's reorder policy and warehouse settings, verifying that entries are written to the audit trail with old and new JSON snapshots, attempting to view or modify an item from an unauthorized company or branch (verifying access denied), and confirming that audit logs cannot be updated or deleted even by managers.

**Acceptance Scenarios**:

1. **Given** any modification to an inventory item, tracking policy, reorder policy, or warehouse assignment, **When** the transaction commits, **Then** the system records an immutable audit entry containing actor employee ID, timestamp, entity type, entity ID, old values JSONB, new values JSONB, and optional change reason.
2. **Given** a user attempting to update or delete audit records, **When** the request is submitted, **Then** the database strictly rejects the modification via row-level security and permission controls.
3. **Given** a warehouse manager assigned exclusively to Cairo Warehouse, **When** they access inventory management, **Then** they can only view and configure warehouse settings and storage constraints for Cairo Warehouse, and are prevented from modifying Alexandria Warehouse or company-wide default policies.
4. **Given** a user from Company A, **When** attempting to query or modify inventory records of Company B via API or direct database call, **Then** the operation is rejected by tenant isolation policies.

---

### Edge Cases

- **Zero-Demand Items**: How does dynamic reorder point calculation behave when average daily demand is zero? The system defaults to pure safety stock without divide-by-zero errors.
- **Concurrent Serial Registration**: What happens when two users attempt to register the exact same serial number simultaneously? PostgreSQL unique index constraint ensures exactly one transaction commits and the other receives a descriptive conflict error.
- **Deactivating In-Use Warehouses**: What happens if an inventory item assignment is disabled while active stock or open transfer orders exist in that warehouse? The system blocks deactivation until physical stock is transferred or open operational tasks are closed.
- **Unit of Measure Incompatibility**: What happens if an inventory item's stock UOM has no valid conversion factor to the parent product's base UOM? Creation is rejected until a valid conversion ratio is defined in `product_unit_conversions`.
- **Negative Stock Prohibition**: What happens if any future transaction or configuration setting attempts to allow or record negative stock? The system strictly prevents negative stock through database constraints and business validations without exception.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow creating an `inventory_items` master record linked to an existing active stockable `ProductVariant`.
- **FR-002**: System MUST enforce a 1:1 relationship between a `ProductVariant` and an `inventory_item` per company (`company_id + product_variant_id` UNIQUE).
- **FR-003**: System MUST permit non-stock product variants and services to exist without requiring an inventory item record.
- **FR-004**: System MUST NOT store physical stock quantities (`on_hand`, `reserved`, `available`) inside `inventory_items`, `inventory_batches`, or `inventory_serial_numbers`.
- **FR-005**: System MUST allow configuring tracking policies per inventory item supporting batch tracking, serial tracking, expiry date tracking, and manufacture date tracking.
- **FR-006**: System MUST enforce that `FEFO` issue strategy requires both batch tracking and expiry tracking to be enabled.
- **FR-007**: System MUST allow assigning an inventory item to multiple authorized warehouses within the same company.
- **FR-008**: System MUST enforce that exactly one active warehouse is designated as the default warehouse per inventory item.
- **FR-009**: System MUST validate warehouse assignments against existing branch relationships and `warehouse_service_branches` approvals.
- **FR-010**: System MUST support a hierarchical Reorder Policy model where an active Warehouse Override takes precedence over an active Company Default policy.
- **FR-011**: System MUST validate that Reorder Policies satisfy `Minimum Stock <= Reorder Point <= Maximum Stock` and all quantities are non-negative.
- **FR-012**: System MUST preserve an immutable version history of all reorder policy changes in `inventory_reorder_policy_history`.
- **FR-013**: System MUST support three tiers of storage constraints (Item Default, Warehouse Override, Location Override) where Location overrides Warehouse and Warehouse overrides Item Default.
- **FR-014**: System MUST validate that Location storage constraints reference a valid location belonging to the specified warehouse.
- **FR-015**: System MUST allow registering batches for batch-tracked items with unique batch numbers and enforce that expiration date is not earlier than manufacture date.
- **FR-016**: System MUST prohibit the operational issuance of batches flagged with `EXPIRED` or `RECALLED` status.
- **FR-017**: System MUST enforce company-wide uniqueness for all serial numbers (`company_id + serial_number` UNIQUE).
- **FR-018**: System MUST validate that serial numbers registered with a batch reference a batch belonging to the exact same inventory item.
- **FR-019**: System MUST support digital document attachments with metadata stored in PostgreSQL and files stored in secure storage.
- **FR-020**: System MUST record all sensitive modifications to inventory items, tracking policies, warehouse settings, and reorder policies in audit logs.
- **FR-021**: System MUST enforce Role-Based and Attribute-Based Access Control (RBAC/ABAC) across Company, Branch, Warehouse, and Location scopes.
- **FR-022**: System MUST prohibit negative stock across all database constraints and operational logic.

---

### Key Entities *(include if feature involves data)*

- **InventoryItem (`inventory_items`)**: Master record representing how a specific product variant is managed, tracked, and stored across company warehouses. Contains company reference, product variant reference, inventory code, stock UOM, tracking flag, status (`ACTIVE`, `INACTIVE`, `ARCHIVED`), and metadata.
- **InventoryItemTrackingPolicy (`inventory_item_tracking_policies`)**: Defines tracking modalities (batch, serial, expiry, manufacture date), issue strategy (`FIFO`, `FEFO`, `LIFO`, `MANUAL`), minimum shelf-life rules, and supplier batch requirements for an item.
- **InventoryItemWarehouseSetting (`inventory_item_warehouse_settings`)**: Governs item eligibility for a specific warehouse (receiving, issuing, transfer, purchasing allowed, default warehouse toggle).
- **InventoryReorderPolicy (`inventory_reorder_policies`)**: Defines planning method (`MANUAL`, `MIN_MAX`, `DYNAMIC`), minimum stock, safety stock, reorder point, maximum stock, reorder quantity, lead time, average daily demand, and preferred supplier. `warehouse_id = NULL` signifies Company Default; `warehouse_id != NULL` signifies Warehouse Override.
- **InventoryReorderPolicyHistory (`inventory_reorder_policy_history`)**: Immutable log of reorder policy modifications capturing previous and new values, actor, reason, and effective dates.
- **InventoryItemStorageConstraint (`inventory_item_storage_constraints`)**: Physical and environmental parameters (min/max qty, max weight, stack height, temperature bands, humidity bands, special handling) scoped at Item Default, Warehouse Override, or Location Override levels.
- **InventoryBatch (`inventory_batches`)**: Distinct production or receipt lot for an item, tracking batch number, supplier, manufacture date, expiry date, status (`ACTIVE`, `QUARANTINED`, `EXPIRED`, `RECALLED`), and quality notes.
- **InventorySerialNumber (`inventory_serial_numbers`)**: Individual serialized asset identity, tracking company-unique serial number, item link, optional batch link, and operational status (`REGISTERED`, `IN_STOCK`, `RESERVED`, `ISSUED`, `RETURNED`, `DEFECTIVE`).
- **InventoryItemDocument (`inventory_item_documents`)**: Digital document metadata (quality certificate, MSDS, user manual) linking an item to secure cloud storage files.
- **InventoryItemAuditLog (`inventory_item_audit_logs`)**: Tamper-proof change record capturing entity type, action, actor, timestamp, and JSONB old/new snapshots.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of physical product variants requiring inventory tracking can be configured with dedicated inventory master records without forcing non-stock or service items.
- **SC-002**: Reorder policy resolution executes in under 20 milliseconds, deterministically returning the active Warehouse Override or falling back to the Company Default.
- **SC-003**: 100% of attempted duplicate serial numbers across products or variants within the same company are rejected by database constraints.
- **SC-004**: Zero occurrences of negative stock permitted across any inventory configuration or future ledger operations.
- **SC-005**: 100% of inventory item configuration changes, policy revisions, and status transitions produce immutable audit entries with complete before-and-after change diffs.
- **SC-006**: Storage constraint resolution accurately verifies environmental compatibility across 3-tier hierarchy (Location > Warehouse > Item) with 100% adherence to inherited mandatory constraints.
- **SC-007**: Users can complete multi-warehouse inventory item onboarding (master data, tracking policy, 3 warehouse assignments, and reorder policies) in under 3 minutes.
- **SC-008**: Warehouse operators and branch staff are restricted to their authorized facility scopes with 100% tenant and location isolation verified by automated security tests.

---

## Assumptions

- **Reused Authentication & Authorization**: The module strictly reuses Supabase Auth for identity (`auth.uid()`) and the existing RBAC system (`employees`, `roles`, `permissions`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`).
- **Separation from Physical Balances**: Physical stock quantities (on hand, reserved, allocated, available) are managed exclusively by the Stock Balances and Inventory Ledger modules, NOT inside inventory item master tables.
- **Reused Organizational Structures**: The module directly references existing `companies`, `branches`, `warehouses`, `warehouse_locations`, `stores`, `store_warehouses`, and `warehouse_service_branches` without duplicating organizational tables.
- **Suppliers Entity**: When a preferred supplier is referenced in reorder policies or batches, the system references the enterprise supplier registry; if the supplier table does not exist in the initial migration phase, it will be safely integrated with a foreign key or extensible identifier.
- **Storage Condition Master**: Storage constraints integrate with existing `storage_conditions` and warehouse facilities.
- **Storage for Attachments**: Binary files for compliance documents are stored in Supabase Storage with storage paths and metadata recorded in PostgreSQL.
- **No Redis Dependency for Truth**: PostgreSQL with ACID transactions and Row-Level Security serves as the sole source of truth for all inventory configurations, rules, and tracking data.
