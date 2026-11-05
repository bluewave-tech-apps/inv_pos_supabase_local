# Feature Specification: Stock Balance & Centralized Inventory Stock Engine Module

**Feature Branch**: `007-stock-balance-engine`  
**Created**: 2026-11-05  
**Status**: Ready for Planning  
**Input**: User description: "Analyze, design, and implement a complete, production-ready Stock Balance Management Module within the existing Inventory & POS system. Phase 4 – Stock Balance Management. Build a centralized Inventory Stock Engine that integrates with the existing business modules and provides a reliable source of truth for current inventory quantities."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Opening Stock Balance Initialization & Master Balance Onboarding (Priority: P1)

As an Inventory Controller or Warehouse General Manager, I need to record opening stock quantities for tracked inventory items across physical warehouses and specific bin locations with designated stock statuses, so that newly activated warehouses and onboarded catalog items establish a verifiable, auditable baseline inventory count without direct manipulation of balance tables.

**Why this priority**: Absolute operational starting point. No warehouse can conduct sales, fulfill reservations, or process stock transfers without an authoritative opening stock baseline recorded in the perpetual inventory system.

**Independent Test**: Can be fully tested by taking an active inventory item assigned to Warehouse W1, posting an Opening Balance transaction with 100 units in `AVAILABLE` status at Location L1, verifying that `quantity_on_hand` becomes 100, `quantity_reserved` becomes 0, `quantity_available` resolves to 100, exactly one immutable ledger record is created with `quantity_before = 0` and `quantity_after = 100`, and confirming that unposted draft balances produce zero physical stock.

**Acceptance Scenarios**:

1. **Given** an active inventory item assigned to an active warehouse and a user with `inventory.stock.adjust.create` and `post` permissions, **When** they submit and post an Opening Balance transaction of 100.0000 units, **Then** the system creates or updates the specific stock balance record to `quantity_on_hand = 100.0000`, records an immutable ledger entry with `quantity_in = 100.0000`, `quantity_before = 0.0000`, and `quantity_after = 100.0000`, and marks the transaction as `POSTED`.
2. **Given** an Opening Balance transaction in `DRAFT` status, **When** stock availability or balance queries are executed, **Then** the draft quantity does not alter on-hand or available quantities.
3. **Given** an opening balance posting attempt for an inactive warehouse or an item not assigned to that warehouse, **When** posting is attempted, **Then** the system rejects the transaction with an explicit operational eligibility error.
4. **Given** a posted opening balance transaction, **When** an authorized user attempts to edit line quantities or delete the transaction, **Then** the system strictly blocks the operation, enforcing that posted documents are immutable.

---

### User Story 2 - Real-Time Multi-Warehouse Stock Balance & Store Availability Aggregation (Priority: P1)

As a Store Manager, Point-of-Sale (POS) Cashier, or Omnichannel Order Router, I need to view real-time available stock aggregated across all authorized warehouses assigned to my specific retail store—without the store maintaining artificial stock balances—so that stores can accurately sell and route orders against physically authorized facilities.

**Why this priority**: Core architectural mandate. Stores must never maintain separate physical stock balances; physical stock resides strictly in warehouses. A retail store's sellable inventory is an aggregated view calculated dynamically from its active, approved store-to-warehouse assignments (`store_warehouses`).

**Independent Test**: Can be fully tested by assigning Warehouse A (100 available units) and Warehouse B (50 available units) to Store 1, verifying that Store 1 displays exactly 150 available units, assigning only Warehouse B to Store 2 and verifying Store 2 displays exactly 50 available units, deactivating Warehouse A's assignment to Store 1 and verifying Store 1 availability immediately drops to 50 without data corruption.

**Acceptance Scenarios**:

1. **Given** Store A assigned to Warehouse W1 (100 units on hand, 20 reserved) and Warehouse W2 (50 units on hand, 0 reserved), with both assignments having `can_sell = true` and `approval_status = APPROVED`, **When** Store A queries product availability, **Then** the system returns: W1 Available = 80, W2 Available = 50, Total Store Available = 130.
2. **Given** Store B assigned exclusively to Warehouse W2, **When** Store B queries the same product, **Then** the system returns Total Available = 50, strictly excluding W1's stock.
3. **Given** a warehouse assignment where `can_sell = false` or `is_active = false` or `approval_status != APPROVED`, **When** store availability is calculated, **Then** that warehouse's quantities are excluded from store sellable availability.
4. **Given** inventory items with non-sellable stock statuses (`QUARANTINED`, `DAMAGED`, `EXPIRED`, `BLOCKED`), **When** store sellable availability is calculated, **Then** those quantities contribute to physical On Hand in warehouse reports but are strictly excluded from Available-to-Sell stock.

---

### User Story 3 - Atomic Stock Posting Engine & Concurrency-Safe Outbound Execution (Priority: P1)

As an Enterprise Systems Architect or POS Terminal Operator, I need every inventory-affecting business event (POS sales, sales orders, purchase receipts, customer returns, adjustments) to execute through a single centralized Stock Posting Service with row-level locking and ACID transactions, so that simultaneous sales cannot oversell stock or create phantom inventory.

**Why this priority**: Reliability, data integrity, and overselling prevention. Decoupled or direct table updates in high-volume POS or omnichannel environments inevitably lead to race conditions, inventory drift, and negative stock discrepancies.

**Independent Test**: Can be fully tested by placing an item with 10 available units under test, launching two concurrent posting requests each attempting to issue 8 units simultaneously, verifying that exactly one request commits (reducing stock to 2) and the second request fails with an `INSUFFICIENT_STOCK` error, verifying that `quantity_on_hand` never drops below 0.

**Acceptance Scenarios**:

1. **Given** an inventory item with 10.0000 available units in Warehouse W1, **When** two concurrent POS transactions attempt to deduct 8.0000 units simultaneously, **Then** the system processes them sequentially via row-level locking (`FOR UPDATE`); the first succeeds (reducing on hand to 2.0000), and the second fails with an explicit insufficient stock exception.
2. **Given** an outbound stock posting request where requested quantity exceeds available stock and negative stock is disabled, **When** processed, **Then** the posting engine rolls back the entire database transaction, records no ledger movement, and returns an error.
3. **Given** a valid outbound posting (e.g., POS Sale of 5 units), **When** posted, **Then** the system atomically updates `stock_balances` (`on_hand` decremented by 5), inserts an immutable `inventory_ledger_entries` record with `quantity_out = 5`, before-balance and after-balance, and stamps the source document as `POSTED`.
4. **Given** a network retry or duplicate client submission carrying the same `idempotency_key` or source document identifier, **When** processed by the posting engine, **Then** the system recognizes the existing posted transaction and returns the original posting result without duplicating stock deductions or ledger entries.

---

### User Story 4 - Granular Stock Reservation Lifecycle Management (Priority: P1)

As an E-Commerce Fulfillment Coordinator or Sales Order Specialist, I need to allocate inventory to orders via time-bounded stock reservations—supporting partial reservations, incremental fulfillment, and release of unfulfilled quantities—so that stock is guaranteed for pending orders without prematurely decrementing physical on-hand warehouse inventory.

**Why this priority**: Critical order management separation. Physical On Hand represents goods actually inside the warehouse facility. Allocating goods to a customer order must increase `quantity_reserved` and reduce `quantity_available` without changing `quantity_on_hand` until physical dispatch occurs.

**Independent Test**: Can be fully tested by creating a reservation of 30 units against 100 on-hand units (yielding 100 on hand, 30 reserved, 70 available), fulfilling 10 units via outbound dispatch (yielding 90 on hand, 20 reserved, 70 available), releasing 10 units (yielding 90 on hand, 10 reserved, 80 available), and expiring the remainder (yielding 90 on hand, 0 reserved, 90 available).

**Acceptance Scenarios**:

1. **Given** Warehouse W1 with On Hand = 100.0000, Reserved = 0.0000, Available = 100.0000, **When** a reservation for 30.0000 units is created, **Then** On Hand remains 100.0000, Reserved becomes 30.0000, and Available becomes 70.0000.
2. **Given** an active reservation of 30.0000 units, **When** an outbound shipment posts partial fulfillment of 10.0000 units, **Then** On Hand decreases to 90.0000, Reserved decreases to 20.0000, Available remains 70.0000, and the reservation line records `quantity_fulfilled = 10.0000`.
3. **Given** an active reservation with 20.0000 remaining reserved units, **When** the order is partially cancelled and 10.0000 units are released, **Then** On Hand remains 90.0000, Reserved decreases to 10.0000, Available increases to 80.0000, and `quantity_released = 10.0000`.
4. **Given** a reservation that reaches its expiration timestamp (`expires_at < CURRENT_TIMESTAMP`) without fulfillment, **When** processed by the automated expiration service, **Then** all unfulfilled reserved quantities are atomically released back to Available stock and the reservation transitions to `EXPIRED`.
5. **Given** an attempt to reserve 50 units when only 40 are available, **When** strict allocation is requested, **Then** the system rejects the reservation; when partial allocation is permitted by policy, the system reserves 40 units and flags 10 units as unfulfilled demand.

---

### User Story 5 - Immutable Inventory Ledger & Chronological Movement History (Priority: P1)

As a Financial Controller, Chief Internal Auditor, or Operations Analyst, I need every posted inventory transaction line to generate an immutable, sequential ledger entry capturing exact timestamp, transaction type, source document reference, quantity in/out, balance before, and balance after, so that the historical stock state of any item at any point in time can be reconstructed with mathematical certainty.

**Why this priority**: Accounting and ERP compliance foundation. Physical inventory balances are cached aggregates; the inventory ledger is the permanent, unalterable book of record. Without an immutable ledger, ERP audits fail and fraudulent quantity alterations cannot be detected.

**Independent Test**: Can be fully tested by executing a sequence of transactions (Opening +100, Sale -20, Adjustment +5), querying the ledger entries for that item/warehouse, verifying that each entry's `quantity_before + net_movement = quantity_after`, verifying that no database UPDATE or DELETE statement can modify ledger rows, and running a historical balance reconstruction script that matches current on-hand.

**Acceptance Scenarios**:

1. **Given** an inventory posting, **When** committed to the database, **Then** an `inventory_ledger_entries` record is inserted with `quantity_before`, `quantity_in`, `quantity_out`, and `quantity_after`, satisfying `quantity_after = quantity_before + quantity_in - quantity_out`.
2. **Given** an existing ledger entry, **When** any user, administrator, or service executes a SQL `UPDATE` or `DELETE` against `inventory_ledger_entries`, **Then** the database strictly aborts the statement with an immutability trigger exception.
3. **Given** a historical audit request for Item X at Warehouse W1 as of 2026-11-01 00:00:00, **When** reconstructed from the ledger up to that cutoff timestamp, **Then** the calculated stock matches the exact historical balance recorded in the latest ledger entry preceding that cutoff.
4. **Given** an inventory transaction with multiple line items across different items or locations, **When** posted, **Then** each line generates its own distinct ledger entry linked to the transaction line, maintaining granular traceability.

---

### User Story 6 - Inter-Warehouse Transfers with Virtual In-Transit Control (Priority: P2)

As a Logistics Coordinator or Supply Chain Manager, I need to execute two-step inter-warehouse stock transfers (Dispatch from Origin -> In Transit -> Receipt at Destination) with tracking of transfer shortages and damages, so that inventory in transit is never lost between facilities and destination warehouses only gain physical stock upon confirmed receipt.

**Why this priority**: Physical inventory safety and transit visibility. Goods in transit on trucks are physically unavailable at the sending warehouse but not yet physically available at the receiving warehouse. Representing transit inventory accurately prevents premature sales while tracking carrier liability.

**Independent Test**: Can be fully tested by transferring 30 units from Warehouse A (100 units) to Warehouse B (20 units), verifying that after Dispatch, Warehouse A has 70 on hand, In-Transit has 30, and Warehouse B has 20; then confirming receipt of 28 units with 2 units marked damaged, verifying that Warehouse B has 48 on hand, In-Transit drops to 0, and 2 units are recorded in damage adjustment.

**Acceptance Scenarios**:

1. **Given** Warehouse A with 100 units on hand and Warehouse B with 20 units on hand, **When** a transfer order of 30 units is dispatched, **Then** the posting engine posts a `TRANSFER_DISPATCH` transaction: Warehouse A On Hand decreases to 70, Transit stock increases by 30, and Warehouse B On Hand remains 20.
2. **Given** 30 units in transit, **When** Warehouse B inspects and confirms receipt of all 30 units, **Then** the posting engine posts a `TRANSFER_RECEIPT` transaction: Transit stock decreases by 30, and Warehouse B On Hand increases to 50.
3. **Given** 30 units in transit, **When** Warehouse B receives 28 intact units and notes 2 units broken in transit, **Then** Warehouse B On Hand increases by 28, Transit stock decreases by 30, and a linked damage write-off adjustment of 2 units is automatically posted with full audit notes.
4. **Given** a transfer dispatch attempt where origin warehouse stock is insufficient or reserved by other orders, **When** dispatch is attempted, **Then** the transfer dispatch is rejected.

---

### User Story 7 - Cryptographic & Idempotent Inventory Reversals (Priority: P2)

As an Inventory Compliance Officer or Branch Manager, I need the ability to reverse mistakenly posted inventory transactions through dedicated reversal documents that generate inverse ledger movements, without ever deleting or updating original transaction documents, so that the audit trail remains 100% complete and transparent.

**Why this priority**: ERP compliance and anti-fraud standard. In enterprise ERP systems (SAP, Oracle, NetSuite), posted transactions cannot be deleted. Corrections must always be made through compensatory mirror transactions referencing the original transaction ID.

**Independent Test**: Can be fully tested by posting a purchase receipt of 50 units (increasing stock from 100 to 150), executing an authorized reversal with a mandatory business reason, verifying that stock drops back to 100, original transaction status becomes `REVERSED`, a new reversal transaction document is created referencing the original, and two distinct sets of immutable ledger records exist.

**Acceptance Scenarios**:

1. **Given** a posted transaction `TX-1001` that increased on-hand stock by 50 units, **When** an authorized user posts a reversal with reason "Duplicate receipt entry", **Then** the engine creates reversal transaction `TX-1002` with `reversed_transaction_id = TX-1001`, decrements on-hand stock by 50 units, and generates an outbound ledger entry referencing `TX-1002`.
2. **Given** a transaction `TX-1001` that has already been reversed by `TX-1002`, **When** any user attempts to reverse `TX-1001` again, **Then** the system strictly rejects the duplicate reversal attempt.
3. **Given** an outbound transaction whose reversal would require adding stock back, or an inbound transaction whose reversal would cause current available stock to drop below zero (with negative stock disabled), **When** reversal is attempted, **Then** the system blocks the reversal and alerts the user of insufficient stock to absorb the reversal.
4. **Given** a reversal request, **When** submitted, **Then** the system requires an explicit business justification reason and records the responsible employee.

---

### User Story 8 - Automated Stock Reconciliation & Discrepancy Auditing (Priority: P2)

As a Quality Inspector, Cycle Count Specialist, or ERP Auditor, I need an automated reconciliation service that compares cached `stock_balances` against the mathematical sum of all posted `inventory_ledger_entries`, flags discrepancies, and facilitates controlled, audited adjustments without silent background data patching.

**Why this priority**: System integrity verification. Hardware failures, abnormal restarts, or migration anomalies can theoretically produce balance drift. Silent automated patches hide bugs and fraud; reconciliation must detect, report, and provide an authorized adjustment workflow.

**Independent Test**: Can be fully tested by running reconciliation across all items in Warehouse W1, verifying that balanced items report `status = BALANCED`, simulating an artificial discrepancy in a test harness, verifying that reconciliation flags the exact delta with `status = DISCREPANCY_DETECTED`, and confirming that no quantity is modified until an authorized reconciliation adjustment is formally posted.

**Acceptance Scenarios**:

1. **Given** an inventory item where `stock_balances.quantity_on_hand` equals `SUM(ledger.quantity_in - ledger.quantity_out)`, **When** reconciliation runs, **Then** the item is marked `BALANCED` with zero variance.
2. **Given** a variance between balance on hand and the sum of ledger movements, **When** reconciliation runs, **Then** the system creates a reconciliation discrepancy record detailing expected quantity, actual balance quantity, variance delta, and timestamp—WITHOUT altering any stock balance.
3. **Given** an open reconciliation discrepancy, **When** an authorized manager reviews and approves the reconciliation adjustment, **Then** a formal `STOCK_RECONCILIATION` transaction is generated and posted through the standard posting engine to bring balances into verified alignment.
4. **Given** reconciliation execution across 10,000 inventory items, **When** executed, **Then** the reconciliation job completes efficiently using aggregated database queries without locking active operational tables.

---

### User Story 9 - Multi-Dimensional Physical Tracking Integration (Priority: P2)

As a Warehouse Storage Supervisor or Quality Control Inspector, I need stock balances and ledger movements to maintain granular physical dimensions—including Warehouse Storage Location (Bin/Shelf), Inventory Batch/Lot, Expiration Date, Serial Numbers, and Stock Status—so that high-value and perishable inventory is governed down to specific physical coordinates and lot identities.

**Why this priority**: Traceability, FEFO execution, and regulatory compliance. Physical warehouses store identical SKUs across different aisles and bins. Furthermore, pharmaceutical, chemical, and food products require lot and expiration differentiation to prevent issuing recalled or expired goods.

**Independent Test**: Can be fully tested by receiving Batch B1 (expiry 2027-01-01) at Location Bin-01 and Batch B2 (expiry 2026-06-01) at Location Bin-02 for the same item, verifying that two distinct stock balance rows exist with separate on-hand quantities, confirming FEFO picking recommends Batch B2 first, and verifying that moving stock from Bin-01 to Bin-02 updates location-specific balances while warehouse total remains unchanged.

**Acceptance Scenarios**:

1. **Given** an item configured with batch tracking, **When** stock is received with Batch B100 at Location L1, **Then** the balance is recorded uniquely under `(item_id, warehouse_id, location_id = L1, batch_id = B100, stock_status = AVAILABLE)`.
2. **Given** an internal bin relocation from Location L1 to Location L2 within the same warehouse, **When** posted, **Then** the engine atomically decrements L1 balance by quantity X and increments L2 balance by quantity X, leaving the total warehouse balance unchanged.
3. **Given** an attempt to post a movement for a serialized item, **When** processed, **Then** the posting engine verifies that exactly one valid, unique serial number is linked per unit quantity and transitions the serial number status consistently (`IN_STOCK`, `RESERVED`, `ISSUED`).
4. **Given** stock placed into `QUARANTINED` status due to a quality inspection hold, **When** store or sales availability is evaluated, **Then** this quarantined balance is excluded from available-to-sell stock while remaining visible in warehouse on-hand audits.

---

### User Story 10 - Role-Based Access Control, Facility Scoping & Zero-Trust RLS (Priority: P3)

As a Corporate Security Administrator or Compliance Auditor, I need all inventory balance queries, postings, reservations, and adjustments to strictly enforce dynamic RBAC permissions, branch/warehouse scope boundaries, and Supabase Row-Level Security (RLS), so that branch employees cannot view or manipulate inventory belonging to other branches or unauthorized warehouses.

**Why this priority**: Multi-tenant security, enterprise data isolation, and insider threat prevention. Users in Branch Alexandria must never view or modify stock in Branch Cairo unless explicitly assigned cross-branch scope.

**Independent Test**: Can be fully tested by authenticating as an employee scoped exclusively to Branch 1, verifying that API calls and database queries for Branch 2 warehouses return 0 rows or `403 FORBIDDEN`, attempting to post an adjustment against a Branch 2 warehouse (verifying rejection), and verifying that Super Admins with `COMPANY` scope retain seamless cross-facility visibility.

**Acceptance Scenarios**:

1. **Given** an employee assigned to Role `Warehouse Operator` with scope restricted to Warehouse W1, **When** querying stock balances via API or database, **Then** only balances belonging to Warehouse W1 are returned; records for Warehouse W2 are filtered out by RLS and backend scopes.
2. **Given** a user attempting to post an inventory transaction for Warehouse W2 without authorized scope, **When** submitted, **Then** the operation is rejected with `FORBIDDEN: Scope boundary violation`.
3. **Given** an attempt by an authenticated client to execute direct `UPDATE` or `INSERT` statements on `stock_balances` via Supabase client, **When** evaluated by database RLS, **Then** the operation is denied; balances can only be updated via trusted SECURITY DEFINER posting functions or server actions.
4. **Given** a user lacking `inventory.stock.view_cost` permission, **When** querying stock reports, **Then** unit costs and total valuation fields are omitted from the returned payload.

---

### User Story 11 - Stock Balance Dashboards, Operational Analytics & Multi-Format Reports (Priority: P3)

As an Executive Operations Director, Warehouse Manager, or Inventory Auditor, I need comprehensive stock dashboards and exportable reports (Stock Balance by Warehouse, Stock by Branch, Low Stock Alerts, Out-of-Stock, In-Transit, Stock Aging, and Reconciliation Variance), so that management can make data-driven procurement and replenishment decisions.

**Why this priority**: Strategic visibility and operational efficiency. Real-time dashboards enable rapid identification of stockouts, surplus inventory, and trapped capital across supply chain nodes.

**Independent Test**: Can be fully tested by loading the Stock Dashboard with authorized branch filter, verifying KPI cards (Total On Hand, Total Reserved, Total Available, Low Stock Count, Out of Stock Count) accurately aggregate underlying balances in under 1 second, and exporting a filtered Stock Balance report in CSV format matching on-screen data.

**Acceptance Scenarios**:

1. **Given** an authorized user with `inventory.stock.view`, **When** accessing the Stock Dashboard, **Then** the system displays real-time KPI cards for Total Items, Total On Hand, Total Reserved, Total Available, Low Stock, and Out of Stock, scoped strictly to the user's authorized facilities.
2. **Given** an inventory item whose Available stock falls at or below its configured Reorder Point, **When** the dashboard loads, **Then** the item appears in the Low Stock alert panel with replenishment recommendation.
3. **Given** a user with `inventory.stock.export` permission, **When** triggering export on the Stock Balances table with active filters (Warehouse = W1, Category = Beverages), **Then** the system streams a CSV report containing exact filtered rows and columns.
4. **Given** a user without `inventory.stock.export` permission, **When** viewing the UI, **Then** the export action button is hidden, and direct API export requests are rejected with a 403 status.

---

### Edge Cases

- **Concurrent Outbound Peak (Overselling Race Condition)**: Multiple POS cashiers or web shoppers attempt to buy the remaining 2 units of an item at the exact same millisecond. The engine enforces pessimistic row-level locking (`SELECT ... FOR UPDATE`) ordered deterministically by balance ID. Exactly one transaction captures the stock and commits; subsequent transactions encounter insufficient available quantity and fail gracefully without data corruption.
- **Negative Stock Restriction & Emergency Override**: If a business unit encounters an emergency where goods must physically leave the warehouse before a receiving document is posted, the transaction is strictly rejected by default. Only an authorized user holding `inventory.stock.override_negative` combined with an approved `ApprovalPolicy` can trigger an emergency negative-stock posting; the event is flagged with critical audit severity.
- **Store-to-Warehouse Split Allocation**: An order placed at Store A requires 15 units. Warehouse W1 has 10 units available; Warehouse W2 has 20 units available. The availability engine evaluates priority routing and splits the allocation into two reservation lines (10 units from W1, 5 units from W2) without duplicate allocation or cross-contamination.
- **Floating-Point Drift Elimination**: Stock quantities use `DECIMAL(18, 4)` across all database columns and calculations. Floating-point types (`FLOAT`, `DOUBLE PRECISION`) are strictly prohibited to ensure financial and inventory precision down to fractional UOMs (e.g., kilograms, liters).
- **PostgreSQL Composite Unique Constraint with Optional Dimensions**: Stock balance uniqueness spans `(company_id, inventory_item_id, warehouse_id, location_id, batch_id, stock_status)`. Because standard SQL treats `NULL != NULL`, PostgreSQL composite uniqueness is enforced via PostgreSQL 15+ `UNIQUE NULLS NOT DISTINCT` or a deterministic functional index `(company_id, inventory_item_id, warehouse_id, COALESCE(location_id, 0), COALESCE(batch_id, 0), stock_status)`.
- **Orphaned Reservation Prevention**: If an order is abandoned or cancelled without dispatch, reservations do not lock inventory permanently. Each reservation enforces an `expires_at` timestamp. A scheduled background worker automatically transitions expired reservations to `EXPIRED` and decrements `quantity_reserved`.
- **Reversal of Partial Shipments**: A sales order for 10 units had 6 units dispatched and 4 units remaining reserved. If the shipment is rejected at delivery and reversed, the reversal engine reverses only the 6 dispatched units back to On Hand, leaving the reservation state consistent with the updated order status.
- **Physical Relocation Within Same Warehouse**: Moving 20 units from Aisle 1 (Location A) to Aisle 4 (Location B) generates one internal transaction with two lines: Line 1 (`OUT`, 20 units, Location A) and Line 2 (`IN`, 20 units, Location B). The posting engine commits both lines atomically, verifying that total warehouse on hand remains net zero change while bin-level balances update accurately.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST maintain real-time inventory balances in a dedicated `stock_balances` table, tracking `quantity_on_hand` and `quantity_reserved` per item, warehouse, location, batch, and stock status.
- **FR-002**: System MUST compute Available stock dynamically as `Available = Eligible On Hand - Reserved`, where only eligible statuses (default: `AVAILABLE`) contribute to Available stock.
- **FR-003**: System MUST NOT store stock quantities inside retail store entities. Store inventory availability MUST be computed dynamically from active, approved store-to-warehouse assignments (`store_warehouses`).
- **FR-004**: System MUST NOT store inventory warehouse quantities inside `inventory_items` or product master tables.
- **FR-005**: System MUST prohibit direct INSERT, UPDATE, or DELETE operations on `stock_balances` via standard CRUD APIs or unprivileged database roles.
- **FR-006**: System MUST route ALL inventory-affecting operations through a centralized, atomic `StockPostingEngine`.
- **FR-007**: System MUST enforce pessimistic row-level locking (`SELECT ... FOR UPDATE`) ordered deterministically during balance deductions to prevent race conditions and overselling.
- **FR-008**: System MUST strictly reject transactions that would result in negative `quantity_on_hand` or negative `quantity_reserved`, unless explicit negative stock permissions and approval policies are satisfied.
- **FR-009**: System MUST record an immutable `inventory_ledger_entries` record for every posted transaction line, capturing `quantity_in`, `quantity_out`, `quantity_before`, and `quantity_after`.
- **FR-010**: System MUST enforce that `quantity_after = quantity_before + quantity_in - quantity_out` for every ledger entry and block database updates/deletions on ledger entries via triggers.
- **FR-011**: System MUST support a document-driven transaction model via `inventory_transactions` and `inventory_transaction_lines` with standard transaction types (Opening Balance, Purchase Receipt, Sales Issue, Sales Return, Purchase Return, Stock Adjustment, Transfer Dispatch, Transfer Receipt, Reversal, Reconciliation).
- **FR-012**: System MUST enforce idempotency on posting requests via unique `idempotency_key` and unique transaction document references to prevent duplicate postings.
- **FR-013**: System MUST manage stock allocations via `stock_reservations` and `stock_reservation_lines`, supporting partial reservation, partial fulfillment, and partial release.
- **FR-014**: System MUST enforce that reservation fulfillment decrements both `quantity_on_hand` and `quantity_reserved` atomically, while reservation release decrements only `quantity_reserved`.
- **FR-015**: System MUST automatically expire unfulfilled reservations when `expires_at` is reached and release reserved quantities back to Available stock.
- **FR-016**: System MUST support two-phase inter-warehouse transfers using dedicated in-transit stock accounting (Dispatch decrements origin on-hand and increments transit; Receipt decrements transit and increments destination on-hand).
- **FR-017**: System MUST record transit shortages and damages during transfer receipt as explicit, auditable adjustment records.
- **FR-018**: System MUST support transaction reversals via dedicated reversal transactions that create inverse ledger movements without modifying or deleting original posted records.
- **FR-019**: System MUST prevent duplicate reversals of the same transaction document.
- **FR-020**: System MUST provide an automated reconciliation engine that detects variances between cached `stock_balances` and the sum of historical `inventory_ledger_entries`.
- **FR-021**: System MUST require a formal, authorized `STOCK_RECONCILIATION` transaction with an audit trail to adjust verified reconciliation discrepancies, prohibiting silent automatic balance fixes.
- **FR-022**: System MUST validate that warehouse locations referenced in transactions belong strictly to the specified warehouse (`warehouse_locations.warehouse_id == warehouse_id`).
- **FR-023**: System MUST validate that batches referenced in transactions belong strictly to the specified inventory item (`inventory_batches.inventory_item_id == inventory_item_id`).
- **FR-024**: System MUST enforce company-wide uniqueness and lifecycle tracking for serialized items during stock issue and receipt.
- **FR-025**: System MUST maintain all inventory quantities using `DECIMAL(18, 4)` precision.
- **FR-026**: System MUST enforce Dynamic RBAC permissions across all stock operations (`inventory.stock.view`, `inventory.stock.adjust.create`, `inventory.stock.adjust.post`, `inventory.stock.reservation.create`, `inventory.stock.reconcile.execute`, etc.).
- **FR-027**: System MUST enforce facility scoping (Company, Branch, Warehouse) on all balance queries and transactions.
- **FR-028**: System MUST enforce Supabase Row-Level Security (RLS) on all stock balance, ledger, reservation, and transaction tables.
- **FR-029**: System MUST record security audit logs for all sensitive stock operations, policy overrides, and reconciliations in `security_audit_logs`.
- **FR-030**: System MUST provide interactive stock management screens: Stock Dashboard, Stock Balances, Stock Details, Inventory Ledger, Stock Reservations, Stock Reconciliation, and Stock Reports.

---

### Key Entities *(include if feature involves data)*

- **StockBalance (`stock_balances`)**: The authoritative real-time inventory quantity record for an item at a specific warehouse, location, batch, and stock status. Attributes: `id`, `company_id`, `inventory_item_id`, `warehouse_id`, `location_id` (nullable), `batch_id` (nullable), `stock_status` (`AVAILABLE`, `QUARANTINED`, `DAMAGED`, `EXPIRED`, `BLOCKED`), `quantity_on_hand`, `quantity_reserved`, `version`, `created_at`, `updated_at`.
- **InventoryTransaction (`inventory_transactions`)**: The business header document for any inventory-altering event. Attributes: `id`, `company_id`, `transaction_number`, `transaction_type` (`OPENING_BALANCE`, `PURCHASE_RECEIPT`, `SALES_ISSUE`, `SALES_RETURN`, `PURCHASE_RETURN`, `STOCK_ADJUSTMENT`, `TRANSFER_DISPATCH`, `TRANSFER_RECEIPT`, `INVENTORY_REVERSAL`, `STOCK_RECONCILIATION`), `transaction_date`, `status` (`DRAFT`, `SUBMITTED`, `APPROVED`, `POSTED`, `REVERSED`, `CANCELLED`), `reference_type`, `reference_id`, `notes`, `created_by_employee_id`, `approved_by_employee_id`, `posted_by_employee_id`, `posted_at`, `reversed_transaction_id`, `idempotency_key`, `created_at`, `updated_at`.
- **InventoryTransactionLine (`inventory_transaction_lines`)**: Individual item movement lines within a transaction document. Attributes: `id`, `transaction_id`, `inventory_item_id`, `warehouse_id`, `location_id` (nullable), `batch_id` (nullable), `stock_status`, `quantity`, `direction` (`IN`, `OUT`), `unit_cost` (nullable), `notes`.
- **InventoryLedgerEntry (`inventory_ledger_entries`)**: Permanent, immutable financial/operational book of record for inventory movements. Attributes: `id`, `company_id`, `transaction_line_id`, `inventory_item_id`, `warehouse_id`, `location_id` (nullable), `batch_id` (nullable), `stock_status`, `quantity_in`, `quantity_out`, `quantity_before`, `quantity_after`, `transaction_date`, `created_at`.
- **StockReservation (`stock_reservations`)**: Time-bounded inventory allocation holding stock for orders without physical deduction. Attributes: `id`, `company_id`, `reservation_number`, `reference_type` (`SALES_ORDER`, `POS_ORDER`, `TRANSFER_ORDER`), `reference_id`, `status` (`DRAFT`, `ACTIVE`, `PARTIALLY_FULFILLED`, `FULFILLED`, `PARTIALLY_RELEASED`, `RELEASED`, `EXPIRED`, `CANCELLED`), `expires_at`, `created_by_employee_id`, `created_at`, `updated_at`.
- **StockReservationLine (`stock_reservation_lines`)**: Item-level allocation details within a reservation document. Attributes: `id`, `reservation_id`, `inventory_item_id`, `warehouse_id`, `location_id` (nullable), `batch_id` (nullable), `quantity_requested`, `quantity_reserved`, `quantity_fulfilled`, `quantity_released`, `created_at`, `updated_at`.
- **StockReconciliation (`stock_reconciliations`)**: Formal cycle count or ledger audit run comparing physical/ledger balances. Attributes: `id`, `company_id`, `reconciliation_number`, `warehouse_id`, `reconciliation_date`, `status` (`IN_PROGRESS`, `BALANCED`, `DISCREPANCY_DETECTED`, `RESOLVED`, `CANCELLED`), `total_items_checked`, `discrepant_items_count`, `executed_by_employee_id`, `approved_by_employee_id`, `notes`, `created_at`, `updated_at`.
- **StockReconciliationLine (`stock_reconciliation_lines`)**: Item-level reconciliation results. Attributes: `id`, `reconciliation_id`, `inventory_item_id`, `location_id` (nullable), `batch_id` (nullable), `stock_status`, `balance_on_hand`, `ledger_calculated_on_hand`, `physical_counted_qty` (nullable), `variance_quantity`, `is_resolved`, `resolved_transaction_id` (nullable).

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of inventory movements generate immutable ledger entries with zero variance between `quantity_after` and `quantity_before + quantity_in - quantity_out`.
- **SC-002**: Zero occurrences of negative stock across all standard operational postings and concurrent POS transactions.
- **SC-003**: 100% of concurrent checkout attempts on limited inventory prevent overselling, with exactly one transaction securing available stock and all others failing cleanly.
- **SC-004**: Retail store availability queries across multi-warehouse assignments execute in under 50 milliseconds while maintaining zero artificial store balance records.
- **SC-005**: 100% of duplicate posting attempts carrying identical idempotency keys are detected and safely deduplicated without duplicate ledger records.
- **SC-006**: Reversal operations create 100% auditable inverse ledger entries while preserving original transactions completely unaltered.
- **SC-007**: Automated reconciliation accurately detects simulated balance variances across 10,000 inventory items in under 3 seconds.
- **SC-008**: Warehouse and branch operators are restricted to their authorized facility scopes with 100% isolation verified by automated security and RLS tests.
- **SC-009**: Unfulfilled reservations automatically expire within 60 seconds of expiration time, releasing 100% of reserved stock back to Available.
- **SC-010**: Stock balance reports and operational dashboards render first-page results in under 500 milliseconds for datasets exceeding 1,000,000 historical ledger movements.

---

## Assumptions

- **Master Catalog Foundation**: Product Variants, UOMs, and Inventory Item master records (`inventory_items`) are already established by Feature 006 and serve as immutable parents for stock balances.
- **Warehouse & Organization Architecture**: Warehouses (`warehouses`), Branches (`branches`), Companies (`companies`), and Locations (`warehouse_locations`) are reused directly from foundational schemas without duplicate master tables.
- **Store Inventory Governance**: Stores (`stores`) do not hold physical stock directly; store sellable inventory is derived dynamically from approved assignments in `store_warehouses` (`can_sell = true`, `is_active = true`, `approval_status = APPROVED`).
- **Authorization & Security**: The system strictly reuses Supabase Auth for identity (`auth.uid()`), the existing dynamic RBAC registry (`permissions`, `roles`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`), and existing PostgreSQL RLS helper functions (`current_employee_id()`, `has_branch_scope()`, `has_warehouse_scope()`, `has_permission()`).
- **Valuation Separation**: Inventory valuation and costing (FIFO cost layers, weighted average cost) are logically separated from physical quantity tracking. Unit cost is recorded on transaction lines for financial ledger integration, but physical balance management focuses strictly on quantity integrity.
- **No Direct Table Modification**: Application code and UI clients never issue direct SQL UPDATE/INSERT statements on `stock_balances`. All modifications occur through atomic server functions or database stored procedures.
- **Single Source of Truth**: PostgreSQL with ACID transactions and Row-Level Security serves as the sole source of truth for all inventory quantities, ledger records, and reservations. No secondary caching layer (Redis, etc.) acts as an authoritative inventory balance store.
