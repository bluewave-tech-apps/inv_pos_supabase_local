# Feature Specification: Store Management & Warehouse Assignment

**Feature Branch**: `005-store-warehouse-assignment`  
**Created**: 2026-11-03  
**Status**: Draft  
**Input**: User description: "Store Management & Warehouse Assignment — Production-Ready ERP Module"

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enterprise Store Master & Operational Profile Management (Priority: P1)

As a Retail Operations Director or Branch Manager, I need to create and manage physical and logical store locations (Retail, Online, Wholesale) attached to an active operational branch, so that our business can execute POS transactions, accept online customer orders, route returns, and configure selling capabilities without duplicating corporate branch data or inventing artificial inventory pools.

**Why this priority**: A Store is the central operational unit for point-of-sale terminals, customer order intake, and sales accounting. Without a validated store master record bound to an active branch, neither POS sales, customer checkout, nor order fulfillment routing can take place.

**Independent Test**: Can be fully tested by creating a store of type `RETAIL` under an existing active branch, specifying a unique store code, assigning contact details and operational toggles (allow POS sales, allow returns, allow online orders), verifying that code uniqueness within the branch is enforced, and confirming that the store appears in the organization directory with its complete operational profile.

**Acceptance Scenarios**:

1. **Given** an authorized user with store creation permissions, **When** they submit a store with a valid store code, name, active branch ID, store type (`RETAIL`, `ONLINE`, or `WHOLESALE`), contact info, and default currency, **Then** the system creates the store in active status linked to the branch and logs the creation event in the audit trail.
2. **Given** a user attempting to create a store using a store code that already exists within the same branch, **When** they submit the form, **Then** the system rejects the operation with a descriptive duplicate-code validation error (`VAL-003`).
3. **Given** two distinct branches (e.g., Cairo Hub and Alexandria Hub), **When** a user creates a store with code `STR-01` in Cairo and another store with code `STR-01` in Alexandria, **Then** the system allows both, confirming that store code uniqueness is scoped per branch (`BR-002`).
4. **Given** an inactive or soft-deleted branch, **When** a user attempts to create or assign a store under that branch, **Then** the system rejects the operation with an inactive-branch violation (`VAL-001`, `VAL-002`).
5. **Given** an existing store with recorded historical sales transactions, **When** an administrator attempts to change the store's branch association, **Then** the system blocks the branch reassignment to preserve historical and accounting integrity (`BR-016`, `FR-003`).

---

### User Story 2 - Multi-Warehouse Capability Assignment & Priority Routing (Priority: P1)

As an Inventory Planner or Store Operations Lead, I need to associate multiple warehouses with a store and configure independent operational capabilities (`can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`) and fulfillment priorities for each warehouse, so that POS checkout registers and order processing systems know exactly which warehouses can be drawn from for sales, stock replenishment, and customer returns.

**Why this priority**: Stores do not own physical stock; stock balances belong exclusively to warehouses. Decoupling capabilities ensures a warehouse can be designated purely as an inbound returns depot or backroom replenishment point without inadvertently allowing direct point-of-sale checkout from it.

**Independent Test**: Can be fully tested by associating a branch warehouse and a central warehouse with a store, toggling `can_sell = true` and `can_fulfill = true` on the local warehouse with priority 1, toggling `can_replenish = true` on the central warehouse with priority 2, and verifying that the assignment matrix correctly reflects these independent capabilities.

**Acceptance Scenarios**:

1. **Given** an active store and an active warehouse, **When** an authorized user creates an assignment with `can_sell = true`, priority 1, and valid effective date range, **Then** the system creates the assignment record with operational capabilities explicitly set.
2. **Given** an active store, **When** a user attempts to create a duplicate assignment for a warehouse that is already assigned to the store, **Then** the system rejects the creation to prevent duplicate active relationships (`VAL-008`).
3. **Given** an assignment configuration where a user attempts to assign a negative or zero priority value, **When** submitted, **Then** the system rejects the priority with an invalid-priority error (`VAL-014`).
4. **Given** an assignment where the user specifies an `effective_to` date earlier than the `effective_from` date, **When** submitted, **Then** the system rejects the assignment with an invalid date range error (`VAL-015`).
5. **Given** an assignment with `can_sell = false`, **When** the operational POS system attempts to query sellable sources for the store, **Then** this warehouse is strictly excluded from the sellable inventory sources (`BR-008`).
6. **Given** an assignment with `can_receive_returns = false`, **When** a cashier attempts to process a customer return to this warehouse, **Then** the system blocks the warehouse selection for return intake (`BR-011`).

---

### User Story 3 - Default Operational Source Governance (Priority: P1)

As a Store Manager or POS Supervisor, I need each store to designate exactly one approved default sales warehouse, one default fulfillment warehouse, and one default replenishment warehouse, so that point-of-sale checkout and automated reordering have unambiguous primary sources without requiring cashiers to manually pick warehouses for routine transactions.

**Why this priority**: Operational ambiguity during checkout or replenishment leads to cashier errors, inventory discrepancy, and failed order fulfillment. Strict database-enforced defaults guarantee that automated operations always have a deterministic source.

**Independent Test**: Can be fully tested by assigning two warehouses to a store, setting Warehouse A as the default sales source, then updating the store configuration to designate Warehouse B as the default sales source, verifying that Warehouse A's default sales flag is atomically cleared and Warehouse B becomes the sole default sales source.

**Acceptance Scenarios**:

1. **Given** a store with POS sales enabled (`allow_pos_sales = true`), **When** saved or activated, **Then** the system enforces that exactly one active, approved warehouse with `can_sell = true` is designated as the default sales source (`BR-012`, `VAL-020`).
2. **Given** an assignment where `can_sell = false`, **When** a user attempts to designate it as the default sales source, **Then** the system rejects the designation with a capability mismatch error (`VAL-011`).
3. **Given** an assignment where `can_fulfill = false`, **When** a user attempts to designate it as the default fulfillment source, **Then** the system rejects the designation (`VAL-012`).
4. **Given** an assignment where `can_replenish = false`, **When** a user attempts to designate it as the default replenishment source, **Then** the system rejects the designation (`VAL-013`).
5. **Given** an existing default sales warehouse, **When** an authorized user promotes another approved warehouse with `can_sell = true` to be the default sales source, **Then** the system executes the switch in an atomic transaction, ensuring at no point are there multiple active default sales sources (`VAL-014`).

---

### User Story 4 - Central Warehouse Service Authorization & Cross-Branch Approval Workflow (Priority: P2)

As a Central Logistics Director or Corporate Controller, I need to govern which branches may access company-level Central Warehouses and approve or reject cross-branch store-warehouse assignments, so that regional inventory is not depleted by unauthorized branches and company inventory policies are maintained.

**Why this priority**: Central warehouses hold large, company-wide stock reserves. Allowing arbitrary cross-branch access without explicit multi-level authorization risks regional stockouts, logistics overruns, and unauthorized inter-branch inventory consumption.

**Independent Test**: Can be fully tested by submitting a branch service request for a Central Warehouse to serve Alexandria Branch, having an authorized logistics director approve the request, then assigning that Central Warehouse to an Alexandria retail store with cross-branch approval granted, and verifying that unapproved requests remain in `PENDING` status and cannot be used for operational sales.

**Acceptance Scenarios**:

1. **Given** a Central Warehouse (ownership at company level), **When** a branch requests service authorization, **Then** the system creates a warehouse-branch service record in `PENDING` status (`FR-009`).
2. **Given** a pending warehouse service branch request, **When** an authorized administrator with approval permission reviews it, **Then** they can either approve or reject with a documented business reason (`VAL-022`).
3. **Given** a Central Warehouse that has NOT been approved to serve Branch B, **When** a user attempts to assign that Central Warehouse to a Store in Branch B, **Then** the system rejects the assignment or blocks approval until the branch-level service relationship is approved (`VAL-009`).
4. **Given** a store assignment to a warehouse belonging to a different branch or central facility, **When** created, **Then** the assignment enters `PENDING` approval status and cannot be used in live sales or fulfillment until explicitly approved (`BR-007`, `VAL-010`).
5. **Given** a user who requested a cross-branch warehouse assignment, **When** that same user attempts to approve their own request under a separation-of-duties approval policy, **Then** the system rejects the self-approval action with a policy violation notice.
6. **Given** an approved Central Warehouse assignment permitting sales (`can_sell = true`), **When** a store executes a direct sale fulfilled from the Central Warehouse, **Then** the system issues stock directly from the Central Warehouse without generating an artificial inter-warehouse transfer (`BR-014`).

---

### User Story 5 - Store Operational Lifecycle & Dependency-Aware Deactivation (Priority: P2)

As a Compliance Officer or Systems Administrator, I need to activate, deactivate, or reactivate stores with rigorous pre-flight validation against active transactions and open terminal shifts, so that obsolete stores can be retired cleanly without stranding open orders or destroying historical sales audits.

**Why this priority**: Abruptly deactivating a store that currently has open POS checkout sessions, pending orders, or active replenishment requests corrupts ongoing transactions. Conversely, hard-deleting stores destroys financial reporting and audit trails.

**Independent Test**: Can be fully tested by attempting to deactivate a store with simulated active dependencies, observing the system warn and require controlled closure, then deactivating a fully reconciled store, verifying that historical sales remain viewable, and verifying that cashiers cannot initiate new sales from the deactivated store.

**Acceptance Scenarios**:

1. **Given** an active store with no pending orders or open POS terminal sessions, **When** an authorized user deactivates the store, **Then** the store status transitions to inactive and a security audit entry is recorded with the deactivation reason.
2. **Given** an inactive store, **When** a user or external service attempts to initiate a new POS checkout sale or online order against the store, **Then** the system strictly rejects the transaction (`BR-017`, `VAL-017`).
3. **Given** an existing store with historical orders and sales logs, **When** an administrator views historical financial reports, **Then** all historical store records, names, codes, and transaction associations remain fully intact and legible (`BR-016`).
4. **Given** an active warehouse assignment referenced by historical orders, **When** the assignment is deactivated or expired, **Then** previously recorded stock movements and sales are completely preserved without alteration (`BR-018`).
5. **Given** an inactive store, **When** an authorized administrator reactivates the store after verifying its branch and default warehouse assignments, **Then** the store returns to active status and resumes operational readiness.

---

### User Story 6 - Assignment Audit History & Operational Visibility (Priority: P3)

As an Internal Auditor or Operations Controller, I need a comprehensive, immutable audit log of all changes to store master records, warehouse assignments, capability toggles, priority adjustments, and approval decisions, so that regulatory compliance, security reviews, and operational traceability are guaranteed.

**Why this priority**: Operational changes such as altering default replenishment sources, enabling negative stock, or granting selling permissions across branches carry significant financial and operational consequences.

**Independent Test**: Can be fully tested by updating warehouse assignment capabilities on a store, approving a cross-branch assignment, switching the default fulfillment warehouse, and querying the audit log to verify that actor ID, timestamps, old values, new values, and business reasons are immutably captured.

**Acceptance Scenarios**:

1. **Given** any update to store operational settings (e.g., toggling `allow_negative_stock` or `allow_returns`), **When** saved, **Then** the system writes an entry to the audit log detailing the previous state, new state, acting employee, and timestamp (`BR-020`).
2. **Given** an assignment approval or rejection, **When** processed, **Then** the system records the approver identity, action timestamp, decision (`APPROVED`/`REJECTED`), and documented rationale (`FR-010`).
3. **Given** an authorized auditor with `organization.stores.view_audit_logs` permission, **When** they inspect the Store Audit History screen, **Then** they can view chronologically sorted audit records with structured field diffs and filtering by date, actor, and event type.

---

### Edge Cases

- **What happens when a branch is deactivated while stores under it remain active?**  
  The system must execute a cascading deactivation check: all stores under an inactive branch are immediately blocked from initiating operational sales, and users cannot reactivate a store whose parent branch is inactive.
- **What happens when a Central Warehouse's service access to a branch is revoked while active store assignments depend on it?**  
  The system blocks immediate silent deactivation if active store assignments or in-flight fulfillment orders reference the warehouse. It requires a controlled deactivation workflow where dependencies are either reassigned or fulfillment pipelines cleared (`VAL-022`).
- **What happens when a customer order requires split fulfillment across two different warehouses?**  
  The Store Management module provides the validated store-warehouse relationship graph, confirming that both warehouses have `can_fulfill = true` and approved status. The order fulfillment engine can generate separate reservation lines per warehouse without requiring stock transfers between them (`BR-013`).
- **What happens when a store's default warehouse assignment reaches its `effective_to` expiration date?**  
  The system considers the assignment expired (`VAL-016`). When operational transactions attempt to resolve default sources, the system flags the expired default and prompts store supervisors to designate an active replacement default.
- **What happens when a user attempts to physically DELETE a store or store-warehouse assignment that has historical transactions?**  
  Physical database deletion is strictly restricted via foreign key constraints (`RESTRICT`) and application logic (`VAL-019`). Only controlled deactivation or soft deletion (`deleted_at`) is permitted.
- **What happens if a store enables returns (`allow_returns = true`), but no assigned warehouse has `can_receive_returns = true`?**  
  The system issues a validation warning upon configuration and blocks customer return processing at the POS until at least one approved warehouse is enabled for return intake (`VAL-021`).

---

## Requirements *(mandatory)*

### Functional Requirements

#### Store Master Management
- **FR-001**: System MUST provide a paginated, filterable, and searchable Store List displaying Store Code, Store Name, Branch, Store Type, Default Sales Warehouse, Assigned Warehouse Count, POS status, Online Order status, and Active status.
- **FR-002**: System MUST allow authorized users with `organization.stores.create` to create stores linked to an existing, active Branch with unique Store Code per branch (`BR-001`, `BR-002`).
- **FR-003**: System MUST support store types `RETAIL`, `ONLINE`, and `WHOLESALE`, architected to accommodate future operational store types without database redesign.
- **FR-004**: System MUST allow authorized users with `organization.stores.update` to update store metadata, contact details, operational toggles, and addresses, while restricting branch reassignment if historical transactions exist (`BR-016`).
- **FR-005**: System MUST validate that the store's default currency references an existing, active currency in the system currency catalog (`BR-019`).
- **FR-006**: System MUST support store activation, deactivation, and reactivation with pre-flight checks verifying open terminal sessions and operational dependencies (`FR-008`).

#### Store-Warehouse Assignments & Capabilities
- **FR-007**: System MUST support a many-to-many relationship between Stores and Warehouses, allowing one store to connect to multiple warehouses and one warehouse to serve multiple stores (`BR-003`, `BR-004`).
- **FR-008**: System MUST allow independent configuration of four operational capabilities per store-warehouse assignment: `can_sell`, `can_fulfill`, `can_replenish`, and `can_receive_returns`.
- **FR-009**: System MUST enforce numeric priority ordering (positive integer) for fulfillment routing across assigned warehouses (`VAL-014`).
- **FR-010**: System MUST enforce valid effective date ranges (`effective_from` <= `effective_to`) and prevent duplicate active assignments for the same store-warehouse pair (`VAL-008`, `VAL-015`).
- **FR-011**: System MUST strictly prohibit the creation or maintenance of store-level physical stock balances or inventory ledger entries; all stock balances remain exclusively at the warehouse level (`BR-015`).

#### Default Source Governance
- **FR-012**: System MUST enforce that each store with POS enabled has exactly one active, approved default sales warehouse with `can_sell = true` (`BR-012`, `VAL-011`, `VAL-020`).
- **FR-013**: System MUST enforce that each store has at most one active, approved default fulfillment warehouse with `can_fulfill = true` (`VAL-012`).
- **FR-014**: System MUST enforce that each store has at most one active, approved default replenishment warehouse with `can_replenish = true` (`VAL-013`).
- **FR-015**: System MUST execute changes to default warehouse sources within an atomic database transaction to prevent split-brain default assignments (`NFR-003`).

#### Central Warehouse & Cross-Branch Access
- **FR-016**: System MUST govern Central Warehouse access through an explicit branch service relationship (`warehouse_service_branches`), allowing company-level central warehouses to serve authorized branches (`BR-005`, `FR-009`).
- **FR-017**: System MUST require explicit approval for cross-branch store-warehouse assignments before they can be used for sales, fulfillment, or replenishment (`BR-007`, `VAL-010`).
- **FR-018**: System MUST support direct sales from Central Warehouses to retail/online store customers without generating artificial inter-warehouse inventory transfers (`BR-014`).
- **FR-019**: System MUST provide a dedicated Assignment Approval interface displaying pending requests, requested capabilities, requesting employee, and actions to approve or reject with a documented reason (`FR-005`).

#### Security, Auditing & Access Control
- **FR-020**: System MUST integrate with the dynamic RBAC permission catalog, enforcing granular permissions across store creation, update, warehouse assignment, default source switching, and assignment approvals (`NFR-001`).
- **FR-021**: System MUST enforce operational scoping (Company, Branch, Warehouse, Store), ensuring users can only view and manage stores within their authorized scope.
- **FR-022**: System MUST record all sensitive operations (store creation, status toggles, capability modifications, default changes, approvals, and rejections) in the immutable security audit log (`BR-020`, `NFR-006`).
- **FR-023**: System MUST enforce database-level Row Level Security (RLS) on all store and assignment tables to guarantee multi-tenant and operational isolation even if application-level checks fail.

---

### Key Entities

- **Store**: Represents a physical or logical retail outlet, online storefront, or wholesale sales desk. Belongs to exactly one `Branch`. Key attributes: `store_code`, `name`, `store_type` (`RETAIL`, `ONLINE`, `WHOLESALE`), `branch_id`, `currency_id`, `address_id`, `phone`, `email`, `allow_pos_sales`, `allow_online_orders`, `allow_returns`, `allow_negative_stock`, `is_active`, `created_by`, `updated_by`, `deleted_at`.
- **StoreWarehouse (Junction)**: Represents the operational linkage and capability contract between a `Store` and a `Warehouse`. Key attributes: `store_id`, `warehouse_id`, `can_sell`, `can_fulfill`, `can_replenish`, `can_receive_returns`, `is_default_sales_source`, `is_default_fulfillment_source`, `is_default_replenishment_source`, `priority`, `approval_status` (`PENDING`, `APPROVED`, `REJECTED`), `approved_by_id`, `approved_at`, `rejection_reason`, `effective_from`, `effective_to`, `is_active`.
- **WarehouseServiceBranch**: Authorizes a company-level Central Warehouse or regional hub to provide inventory and fulfillment services to an operational `Branch`. Key attributes: `warehouse_id`, `branch_id`, `approval_status` (`PENDING`, `APPROVED`, `REJECTED`), `approved_by_id`, `approved_at`, `rejection_reason`, `is_active`.
- **Branch (Existing Master)**: The parent organizational unit governing stores, departments, and local warehouses.
- **Warehouse (Existing Master)**: The physical storage facility maintaining bin locations, zones, and actual inventory quantities.
- **Currency (Existing Master)**: Standardized currency master providing pricing context and decimal formatting for sales transactions.
- **Employee (Existing Master)**: Corporate user profile linked to Supabase Auth, providing actor and approver identity for all operations.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authorized managers can configure a new store, assign contact details, and link primary operational warehouses in under 2 minutes.
- **SC-002**: 100% of store-warehouse assignments strictly enforce independent operational capabilities, ensuring zero unauthorized sales or returns occur from unapproved warehouses.
- **SC-003**: System guarantees exactly one active default sales warehouse per POS-enabled store with 0% duplicate or conflicting default occurrences during concurrent updates.
- **SC-004**: Cross-branch assignment approvals and central warehouse access requests transition from pending to approved/rejected with documented audit trails in 100% of verified cases.
- **SC-005**: 100% of inventory stock balance lookups and movements route through warehouses; exactly zero stock balances or ledger records exist inside store records.
- **SC-006**: Store list filtering and assignment resolution return results in under 300ms for enterprise tenants managing over 500 stores and 2,000 warehouse assignments.
- **SC-007**: Direct sales from Central Warehouses execute without creating artificial transfer documents in 100% of direct-sale scenarios.
- **SC-008**: 100% of unauthorized store access attempts outside a user's assigned branch scope are blocked at both application and database RLS layers.

---

## Assumptions

- **Single Company Enterprise Scope**: The current application is designed as a single-company enterprise ERP system; no `tenant_id` or multi-tenancy columns are required or permitted for this module.
- **Inventory Balance Ownership**: Physical inventory counts, bin locations, lot/batch tracking, and valuation are maintained exclusively at the warehouse level. The Store Management module provides the routing and capability matrix, but does not calculate or hold stock numbers.
- **Order Fulfillment Orchestration**: Complex order routing algorithms (e.g., nearest warehouse calculation, split shipment dispatching) will be executed by the upcoming Order Fulfillment engine utilizing the relationship data exposed by this module.
- **POS Terminal Binding**: Individual physical POS terminals and cash registers will be linked to a Store ID in the upcoming POS module, inheriting the store's default sales warehouse and operational toggles.
- **Separation of Duties**: Approval of cross-branch warehouse service access and approval of individual store-warehouse assignments are distinct business operations and can be configured with separate required permissions.
- **Currencies and Geography**: Stores reuse existing `currencies` and `addresses` tables without creating redundant lookup structures.