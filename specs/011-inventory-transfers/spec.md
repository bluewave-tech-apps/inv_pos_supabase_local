# Feature Specification: Inventory Balance Transfer Module - Enterprise ERP

**Feature Branch**: `011-inventory-transfers`  
**Created**: 2026-11-10  
**Status**: Draft  
**Input**: User description: "Inventory Balance Transfer Module – Enterprise ERP: Complete, production-ready Inventory Balance Transfer Module within the existing Inventory & POS Management System supporting warehouse-to-warehouse, branch-to-branch, central warehouse replenishment, three-step transfers (request/approval, picking/dispatch, receiving/reconciliation), virtual transit inventory, partial dispatches and receipts, damaged goods handling, shortage investigations, RBAC + ABAC data scoping, and full audit traceability."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Multi-Tier Transfer Request Creation & Approval (Priority: P1)

As a Branch Inventory Coordinator or Retail Store Manager, I need to create transfer requests specifying source and destination warehouses, select catalog products with real-time available stock verification, specify requested quantities and units of measure, set operational priorities and delivery targets, and submit the request into an automated multi-tier approval workflow so that replenishment or rebalancing needs are formally authorized before warehouse operations begin.

**Why this priority**: Foundational entry point of the transfer lifecycle. Without formal request creation, stock validation, and role-based approval gates, inventory cannot be securely planned, prioritized, or allocated without risking operational chaos and stock cannibalization.

**Independent Test**: Can be tested by creating a transfer request for 100 units from Central Warehouse to Branch Retail Warehouse, submitting it for approval, having an independent approver review and approve it, and verifying that: (1) request transitions through `DRAFT` -> `PENDING_APPROVAL` -> `APPROVED`; (2) stock availability is re-validated at approval time; (3) requester cannot self-approve when policy requires independent oversight; and (4) an approval history log is permanently recorded.

**Acceptance Scenarios**:

1. **Given** an authorized Inventory Requester assigned to Branch Store B1, **When** they draft a transfer request selecting Source Warehouse W1 (Central) and Destination Warehouse W2 (Branch), add Product P1 (100 units), and click submit, **Then** the system validates that W1 and W2 are active, non-identical warehouses belonging to the company, verifies that requested quantities are strictly positive, records expected dispatch/arrival dates, and changes the request status to `PENDING_APPROVAL`.
2. **Given** a submitted transfer request awaiting approval, **When** an authorized Approver reviews the request, verifies stock availability, and approves it, **Then** the system marks the request as `APPROVED`, logs the approver identity and timestamp, and notifies the source warehouse fulfillment team.
3. **Given** a submitted request, **When** an approver determines that the destination warehouse already has excessive stock or the requested volume is excessive, **Then** the approver can reject the request with mandatory justification comments or return it to the requester for quantity correction.
4. **Given** an enterprise policy requiring separation of duties, **When** a user creates a transfer request and attempts to approve their own submission, **Then** the system blocks the self-approval action and requires a distinct authorized supervisor or manager to sign off.
5. **Given** a transfer request exceeding value or quantity thresholds, **When** the first-level supervisor approves the request, **Then** the system transitions the request to second-level management approval rather than immediately marking it as fully approved.

---

### User Story 2 - Automated Stock Reservation on Approval & Safe Cancellation (Priority: P1)

As an Inventory Controller and Warehouse Manager, I need the system to automatically calculate available stock (`Available = On Hand - Reserved`) and reserve the approved quantity at the source warehouse immediately upon final approval, so that the approved stock cannot be sold at POS counters or allocated to other orders, while keeping physical `On Hand` unchanged until actual dispatch.

**Why this priority**: Guarantees inventory availability and prevents stock over-commitment and negative inventory across concurrent operations (POS sales, B2B sales orders, internal transfers).

**Independent Test**: Can be tested by having Warehouse W1 with 100 units on hand and 0 reserved (Available = 100), approving a transfer for 70 units, and verifying that: (1) `quantity_reserved` becomes 70; (2) `available` drops to 30; (3) POS or subsequent transfer requests can only access at most 30 units; and (4) cancelling the transfer prior to dispatch completely releases the 70 reserved units back to available stock.

**Acceptance Scenarios**:

1. **Given** a transfer request approved for 70 units where the source warehouse has 100 units on hand and 0 reserved, **When** approval is finalized, **Then** the system atomically creates an active transfer reservation for 70 units, increments `quantity_reserved` to 70, decreases available stock to 30, and leaves physical `quantity_on_hand` at 100.
2. **Given** a source warehouse with 50 units available, **When** two concurrent transfer requests (Request A for 40 units and Request B for 30 units) attempt approval simultaneously, **Then** the reservation engine executes atomic pessimistic locking: Request A succeeds, while Request B fails or requires partial approval because available stock (10 remaining) is insufficient.
3. **Given** an approved transfer with 70 units reserved, **When** an authorized user cancels the transfer before any warehouse picking or dispatch has taken place, **Then** the system cancels the transfer, releases the 70-unit reservation, restores available stock to 100, and logs the cancellation reason.
4. **Given** an approved transfer that is partially cancelled (e.g., approved for 100 units, but source warehouse can only fulfill 60 units), **When** the remaining 40 units are formally cancelled, **Then** the system releases the 40-unit reservation while keeping the 60-unit reservation active for dispatch.

---

### User Story 3 - Warehouse Picking with Barcode, Batch, and Serial Verification (Priority: P1)

As a Warehouse Picker, I need to access assigned picking orders for approved transfers, view designated source bin locations, scan product barcodes, select compliant batches (verifying expiration dates), record unique serial numbers, confirm picked quantities, and complete picking sessions so that the exact physical goods are staged for dispatch without altering balance ledger balances prematurely.

**Why this priority**: Critical warehouse operational fidelity. Prevents human picking errors, enforces FIFO/FEFO batch expiration rules, guarantees serial number traceability, and ensures dispatched goods match physical reality.

**Independent Test**: Can be tested by opening an approved transfer for 20 units of a serialized and batch-tracked item, scanning location bins, scanning barcodes, selecting valid batches, scanning 20 serial numbers, completing the picking session, and verifying that: (1) picked items and identifiers are recorded; (2) physical stock on hand is NOT yet deducted; (3) reservations remain active; and (4) picking document is marked `PICKED`.

**Acceptance Scenarios**:

1. **Given** an approved transfer, **When** the source warehouse manager generates a picking task, **Then** the system assigns the task to a designated picker, displays suggested storage locations, and sets status to `PICKING_IN_PROGRESS`.
2. **Given** a product requiring batch and expiry tracking, **When** the picker scans the product and selects a batch, **Then** the system verifies that the batch belongs to the source warehouse, is not expired, and contains sufficient quantity before allowing the line to be picked.
3. **Given** a product requiring individual serial tracking, **When** the picker confirms picked units, **Then** the system requires scanning unique serial numbers matching the exact picked quantity and rejects duplicate serials or serials not currently located in the source warehouse.
4. **Given** a picking session where only 15 out of 20 requested units can be located, **When** the picker completes partial picking, **Then** the system records 15 units picked, leaves 5 units unpicked, and allows either a secondary picking session or formal line reduction.
5. **Given** an active picking session, **When** picking is finalized, **Then** the transfer transitions to `READY_FOR_DISPATCH` without creating premature inventory ledger transactions or altering physical stock balances.

---

### User Story 4 - Dispatch Posting & Atomic Stock Relocation to Virtual Transit Warehouse (Priority: P1)

As a Dispatch Officer, I need to inspect picked goods, confirm dispatched quantities, record transportation details (carrier, driver name, vehicle registration number, dispatch manifest, and tracking references), and execute dispatch posting so that the system atomically deducts source warehouse physical stock, releases the corresponding reservation, and moves the goods into a company-wide Virtual Transit Warehouse with complete ledger and valuation traceability.

**Why this priority**: The core movement transition point. Changes legal and physical custody of inventory from source warehouse to in-transit status. Absolute transactional consistency is mandatory to prevent inventory duplication, disappearance, or valuation loss.

**Independent Test**: Can be tested by dispatching 50 units (unit cost $20) from Warehouse W1 to Transit Warehouse TW, and verifying that: (1) W1 `quantity_on_hand` decreases by 50; (2) W1 `quantity_reserved` decreases by 50; (3) TW `quantity_on_hand` increases by 50; (4) an immutable inventory ledger transaction is posted for W1 (outflow) and TW (inflow); (5) unit cost ($20) is strictly preserved; (6) a dispatch document with carrier details is generated; and (7) duplicate submissions with the same idempotency key are rejected.

**Acceptance Scenarios**:

1. **Given** a transfer in `READY_FOR_DISPATCH` state with 50 units picked and reserved in Warehouse W1, **When** the Dispatch Officer submits dispatch posting with carrier and vehicle details, **Then** the system executes an atomic transaction that: decreases W1 physical stock by 50, decreases W1 reserved stock by 50, increases Transit Warehouse physical stock by 50, preserves batch and serial bindings, writes immutable ledger records, and transitions the transfer to `IN_TRANSIT`.
2. **Given** goods located in the Virtual Transit Warehouse, **When** a retail cashier or commercial sales representative attempts to sell, reserve, or adjust those items, **Then** the system strictly blocks any transaction against the Transit Warehouse, reserving transit stock exclusively for receiving and reconciliation workflows.
3. **Given** a posted dispatch document, **When** any user attempts to edit, delete, or reverse the dispatch directly, **Then** the system prohibits modification or deletion of posted documents and requires formal receiving or authorized compensating workflows.
4. **Given** an approved transfer of 100 units where only 60 units are dispatched in Dispatch Note D1, **When** D1 is posted, **Then** the system releases 60 units of reservation, preserves 40 units of reservation in W1, records D1 in transit, and sets transfer status to `PARTIALLY_DISPATCHED`.
5. **Given** a dispatch posting attempt, **When** a network disconnection or timeout occurs and the client resubmits the request with the identical idempotency key, **Then** the system returns the existing posted dispatch confirmation without executing a secondary stock deduction.

---

### User Story 5 - Destination Receiving, Inspection & Stock Intake (Priority: P1)

As a Receiving Officer at the destination warehouse, I need to access incoming dispatches, inspect incoming packages, record delivered quantities, separate good condition units from damaged units, scan barcodes and verify batch/serial numbers against the dispatch manifest, attach receiving photos or documents, and post the Goods Receipt Note so that verified goods are immediately added to destination sellable stock and transit inventory is correspondingly relieved.

**Why this priority**: The final fulfillment gate that delivers operational value to the destination branch. Ensures only verified, undamaged inventory enters sellable stock while holding damaged stock in quarantine.

**Independent Test**: Can be tested by receiving a dispatch of 50 units at Destination Warehouse W2, confirming 48 good units and 2 damaged units, posting the receipt, and verifying that: (1) Transit Warehouse decreases by 50; (2) W2 sellable stock increases by 48; (3) W2 damaged/quarantine stock increases by 2; (4) batch and serial numbers match the physical intake; (5) ledger entries document the movements; and (6) the transfer is updated with received totals.

**Acceptance Scenarios**:

1. **Given** an incoming dispatch of 50 units in transit, **When** the Receiving Officer inspects and confirms 50 units in `GOOD` condition at destination bin locations and posts receipt, **Then** the system atomically decreases Transit Warehouse stock by 50, increases Destination Warehouse stock by 50, writes corresponding inventory ledger entries, and updates the transfer to `RECEIVED` (or `COMPLETED`).
2. **Given** an incoming dispatch of 50 units, **When** the Receiving Officer records 45 units in `GOOD` condition and 5 units in `DAMAGED` condition, **Then** the system routes the 45 units to destination sellable stock, places the 5 damaged units into dedicated damaged/quarantine inventory status with preserved batch/serial records, and automatically logs an exception case.
3. **Given** a serialized item in transit, **When** the receiving officer scans a serial number that does not match the dispatch manifest or belongs to another warehouse, **Then** the system rejects the scanned serial and prompts for discrepancy reporting.
4. **Given** an incoming delivery, **When** the receiving officer attempts to receive a quantity greater than the outstanding dispatched transit quantity, **Then** the system rejects the over-receipt unless an authorized supervisor provides explicit override credentials and an overage exception is documented.
5. **Given** a delivery of 100 units dispatched across two shipments (Shipment A: 60 units, Shipment B: 40 units), **When** Shipment A arrives first, **Then** the receiving officer can post receipt specifically against Shipment A (60 units), relieving 60 units from transit while keeping Shipment B in transit.

---

### User Story 6 - Partial Dispatches & Cumulative Fulfillment Tracking (Priority: P2)

As a Warehouse Logistics Manager, I need the ability to fulfill an approved transfer across multiple dispatches (e.g., due to vehicle capacity limits or staggered staging), so that each dispatch is independently documented, manifested, and posted without canceling or invalidating remaining approved quantities.

**Why this priority**: Real-world operational necessity for large-volume warehouse transfers and fleet capacity constraints.

**Independent Test**: Can be tested by approving a 200-unit transfer, dispatching 80 units on Truck 1, dispatching 70 units on Truck 2, and verifying that: (1) 150 units are in transit across two distinct dispatch documents; (2) 50 units remain reserved at the source warehouse; (3) transfer status displays `PARTIALLY_DISPATCHED`; and (4) the remaining 50 units can be dispatched in a third shipment or formally closed.

**Acceptance Scenarios**:

1. **Given** an approved transfer for 200 units, **When** Dispatch 1 is posted for 80 units, **Then** the system creates Dispatch Document 1, relieves 80 units of reservation, moves 80 units to transit, and keeps 120 units reserved.
2. **Given** a transfer with 120 units remaining reserved, **When** Dispatch 2 is posted for 70 units, **Then** the system creates Dispatch Document 2, relieves 70 units of reservation, moves 70 units to transit (total in transit = 150), and leaves 50 units reserved.
3. **Given** a partially dispatched transfer where the remaining 50 units can no longer be fulfilled by the source warehouse, **When** the manager executes `Close Remaining Balance`, **Then** the system releases the 50-unit reservation, marks approved unfulfilled quantity as cancelled, and allows the transfer to progress towards completion based on in-transit and received quantities.

---

### User Story 7 - Partial Receipts & Multi-Shipment Staggered In-Transit Tracking (Priority: P2)

As a Destination Warehouse Manager, I need to receive deliveries that arrive in split truckloads or partial container drops, recording each receipt incrementally against its specific dispatch document, while keeping unreceived stock visibly tracked in Virtual Transit.

**Why this priority**: Matches physical freight logistics where deliveries split across multiple vehicles or arrive over consecutive days.

**Independent Test**: Can be tested by dispatching 100 units in a single shipment, receiving 60 units on Day 1, receiving 40 units on Day 2, and verifying that after Day 1: transit stock is 40, destination stock is 60, and after Day 2: transit stock is 0, destination stock is 100, and transfer completes.

**Acceptance Scenarios**:

1. **Given** a dispatch of 100 units in transit, **When** the receiving team processes a partial delivery of 60 units, **Then** the system posts Receipt Document 1, increments destination stock by 60, decrements transit stock by 60 (leaving 40 in transit), and marks the dispatch as `PARTIALLY_RECEIVED`.
2. **Given** an open dispatch with 40 units remaining in transit, **When** the second delivery arrives and 40 units are confirmed, **Then** the system posts Receipt Document 2, increments destination stock by 40, decrements transit stock to 0, and marks the dispatch as `FULLY_RECEIVED`.
3. **Given** a transfer where all dispatches have been fully received with zero discrepancies, **When** the final receipt is posted, **Then** the system automatically transitions the overall transfer status to `COMPLETED`.

---

### User Story 8 - Damaged Goods Segregation & Quarantine Routing (Priority: P2)

As a Quality Control Inspector and Receiving Officer, when goods arrive damaged, crushed, or degraded during transit, I need to record damaged quantities separately from good stock, capture photographic evidence and damage descriptions, assign damaged items to designated quarantine/damaged locations, and trigger a formal damage exception case so that sellable inventory is protected and insurance/carrier claims can be pursued.

**Why this priority**: Essential for inventory valuation accuracy and customer satisfaction. Prevents damaged or compromised goods from being sold to retail or wholesale customers.

**Independent Test**: Can be tested by receiving 30 units where 5 units are broken, posting 25 units as `GOOD` and 5 units as `DAMAGED`, and verifying that: (1) 25 units appear in sellable stock balances; (2) 5 units appear under `DAMAGED` stock status in quarantine bin; (3) zero damaged units are available for POS sales; (4) a damage exception case is opened with attached damage photos; and (5) ledger entries differentiate the stock states.

**Acceptance Scenarios**:

1. **Given** an incoming delivery of 30 units, **When** the receiving officer marks 5 units as damaged, specifies damage type (e.g., "Water damage in transit"), and uploads photos, **Then** the system records the receipt with 25 good and 5 damaged units.
2. **Given** a receipt with damaged items posted, **When** inventory balances are updated, **Then** the system credits destination physical stock, segregates the 5 units under non-sellable `DAMAGED`/`QUARANTINE` status, and creates an open `DAMAGE_EXCEPTION` linked to the transfer.
3. **Given** an open damage exception, **When** a quality inspector reviews the items, **Then** they can recommend resolution options: supplier return, vendor claim, carrier claim, write-off/scrap, or downgrade to refurbished/clearance status.

---

### User Story 9 - Transit Shortage Investigation & Discrepancy Resolution Workflow (Priority: P2)

As an Inventory Controller and Investigation Officer, when received quantities fall short of dispatched quantities (e.g., 100 units dispatched, only 90 units received, 10 units missing), I need the system to immediately create a formal Investigation Case, keep the missing units in Virtual Transit pending investigation, assign an investigator, gather evidence, and require multi-stakeholder resolution sign-off before closing or adjusting stock.

**Why this priority**: Prevents silent inventory loss, theft, and unexplained shrinkage. Enforces strict accountability between dispatching personnel, logistics carriers, and receiving personnel.

**Independent Test**: Can be tested by dispatching 100 units, receiving 90 units, verifying that an investigation case is automatically created for 10 missing units, having the investigation officer document carrier loss, and having the Inventory Controller approve a write-off adjustment, verifying that: (1) the 10 units are written off from Transit Warehouse via authorized ledger adjustment; (2) transfer completes; and (3) no stock was silently deleted.

**Acceptance Scenarios**:

1. **Given** a dispatch of 100 units, **When** the receiving dock confirms receipt of only 90 units and marks delivery complete, **Then** the system accepts the 90 units into destination stock, leaves the 10 missing units under `IN_TRANSIT_INVESTIGATION`, and automatically opens an Investigation Case with status `UNDER_INVESTIGATION`.
2. **Given** an active investigation case, **When** the assigned investigator reviews logistics records, carrier logs, and source packing slips, **Then** the investigator records investigation notes, uploads proof documents, and selects a proposed resolution (e.g., "Confirmed Transit Loss - Carrier Liable", "Late Delivery Located", or "Source Picking Miscount").
3. **Given** a proposed resolution of "Confirmed Transit Loss", **When** the authorized Inventory Controller reviews and approves the resolution, **Then** the system generates an authorized inventory adjustment against the Virtual Transit Warehouse, records the loss in the inventory ledger with investigation reference, reduces transit stock to 0, and closes the investigation.
4. **Given** an open investigation case on a transfer, **When** an operator attempts to mark the overall transfer as `COMPLETED`, **Then** the system strictly blocks transfer completion until all associated investigation cases are formally resolved and approved.
5. **Given** a proposed resolution where missing goods are subsequently found at the source warehouse (packing discrepancy), **When** approved, **Then** the system relieves the transit stock and adjusts the source warehouse stock balance with full ledger traceability.

---

### User Story 10 - Comprehensive Movement Auditing, In-Transit Aging & Reporting (Priority: P3)

As an Internal Auditor and Operations Director, I need real-time dashboards and detailed reports tracking all transfer activity, in-transit aging (identifying shipments delayed in transit beyond expected arrival dates), branch-to-branch movement analytics, warehouse throughput, exception rates, and complete document audit logs with immutable ledger references, so that inventory integrity and logistics efficiency can be comprehensively monitored.

**Why this priority**: Management visibility, regulatory compliance, operational bottleneck identification, and audit traceability across multiple branches and warehouses.

**Independent Test**: Can be tested by filtering transfers by date range, warehouse pair, status, and aging criteria, generating an In-Transit Aging report showing shipments exceeding 48 hours in transit, and verifying that every listed transfer links directly to immutable ledger entries and user audit logs.

**Acceptance Scenarios**:

1. **Given** an auditor reviewing inventory movements, **When** they access the In-Transit Report, **Then** the system displays all goods currently in the Virtual Transit Warehouse, grouped by source warehouse, destination warehouse, carrier, dispatch date, and days in transit, highlighting overdue shipments with visual SLA warnings.
2. **Given** an operational user inspecting a specific transfer, **When** they open the Transfer Timeline, **Then** the system displays the complete chronological audit log showing: Created, Submitted, Approved, Reserved, Picked, Dispatched, Received, Exceptions Reported, and Reconciled, including employee names, timestamps, and document links.
3. **Given** an auditor inspecting stock balance reconciliation, **When** they review an individual transfer item, **Then** the system displays cross-references to the exact immutable `inventory_ledger_entries` for both dispatch deduction and receipt intake.

---

### User Story 11 - Company-Wide Transit Warehouse & Transfer Policy Administration (Priority: P3)

As a System Administrator and Chief Supply Chain Officer, I need to configure the designated company-wide Virtual Transit Warehouse, configure operational tolerances (e.g., whether partial dispatches/receipts are allowed, whether over-receipt requires special authorization), establish approval thresholds, and assign warehouse operational scopes to employee roles, so that company transfer operations operate strictly under centralized corporate policy.

**Why this priority**: Enterprise governance and administrative control. Ensures system policies enforce corporate operating rules and prevent unauthorized warehouse configurations.

**Independent Test**: Can be tested by configuring the designated Virtual Transit Warehouse, toggling multi-tier approval thresholds, setting warehouse role scopes, and verifying that: (1) only the designated transit warehouse is used for transfers; and (2) policy rules are strictly enforced by backend validation engines.

**Acceptance Scenarios**:

1. **Given** a system setup, **When** the administrator configures the transit warehouse setting, **Then** the system validates that exactly one active virtual transit warehouse is designated for the company and ensures it is tagged as non-sellable for POS and purchasing operations.
2. **Given** an employee assigned to Branch Warehouse A, **When** they log into the system, **Then** they can only create transfers, pick, or dispatch for warehouses within their assigned scope, and cannot perform actions for unassigned Branch Warehouse B.
3. **Given** a corporate policy prohibiting over-receipt, **When** an incoming delivery has extra unmanifested items, **Then** the system blocks intake until an authorized administrative policy override or overage exception is approved.

---

### Edge Cases

- **Stock Depletion Prior to Approval**: A transfer is submitted for 50 units when 50 units are available. Before the approver reviews the request, POS sales reduce available stock to 20 units. When the approver attempts to approve the transfer, the system must detect the stock shortage, reject full approval, and offer options: approve partial quantity (20 units), wait for replenishment, or reject the request.
- **Concurrent Approval Race Condition**: Two transfer requests (Request 1 for 40 units, Request 2 for 40 units) are submitted against a warehouse with 50 units available. Both approvers click "Approve" at the exact same millisecond. The system must execute pessimistic row-level locking on the stock balance; the first transaction successfully reserves 40 units (leaving 10 available), and the second transaction immediately fails with an error indicating insufficient available stock.
- **Network Retry / Duplicate Dispatch Submission**: A dispatch officer clicks "Post Dispatch" during a network lag and re-clicks or the client retries the API request. The system must utilize an idempotency key to detect the duplicate request, commit the movement exactly once, and return the posted dispatch document without executing double deduction.
- **Physical Damage Discovered During Picking**: While picking 20 units, the picker finds that 4 units in the designated bin have damaged packaging. The picker must be able to log a picking discrepancy, pick only the 16 undamaged units, and either pick 4 units from an alternate bin or update the picked quantity to 16, leaving unpicked quantities for reallocation.
- **Serial Number Mismatch at Receiving**: A dispatch document specifies Serial Numbers SN-001 through SN-010. The receiving clerk physically receives SN-001 through SN-009, but the 10th box contains SN-999 (wrong unit shipped). The system must allow receiving the 9 matching serials, flag SN-999 as an unexpected serial number, and open a "Wrong Serial Number" exception case.
- **Complete Loss in Transit (Vehicle Fire/Accident)**: An entire truck carrying 150 units is destroyed in an accident. No goods can be received at the destination warehouse. The destination officer or logistics manager reports a total transit loss; an investigation case is opened, evidence (police/carrier report) is attached, and the Inventory Controller approves a complete transit write-off. Transit inventory is reduced to 0, cost is recorded as transit loss, and the transfer completes as reconciled with total loss.
- **Transfer Cancellation after Partial Dispatch**: A transfer of 100 units has 60 units already dispatched and in transit. The requester decides to cancel the transfer. The system must prohibit general cancellation of the transfer. The system allows cancelling only the remaining *unfulfilled* 40 units (releasing their reservation), while the 60 units in transit MUST proceed through the standard receiving workflow (or an authorized return-to-source transfer).
- **Attempted POS Sale of In-Transit Inventory**: A cashier searches for Product P1 at Branch B. Although 50 units of P1 are currently in transit on a truck to Branch B, the POS checkout engine must strictly report available sellable stock as 0, preventing any customer sale until the receiving dock has physically inspected and posted the goods receipt.
- **Post-Dispatch Ledger Immutability**: A user accidentally enters the wrong carrier name or wrong dispatch quantity on a posted dispatch. The system must strictly prohibit `UPDATE` or `DELETE` on the posted dispatch record or its inventory ledger entries. Any operational correction must be performed via documented discrepancy logging and formal receiving or compensating transfers.
- **Cross-Company Transfer Attempt**: In an enterprise database containing distinct organizational legal entities, an operator attempts to transfer stock from Company 1's warehouse to Company 2's warehouse. The system must validate company ownership and reject the transfer, enforcing that balance transfers occur strictly between warehouses belonging to the same legal company entity.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Transfer Request & Lifecycle Management
- **FR-001**: The system MUST allow authorized users to create transfer requests by specifying a source warehouse, destination warehouse, transfer priority (`LOW`, `NORMAL`, `HIGH`, `URGENT`), expected dispatch date, expected receipt date, and business reason.
- **FR-002**: The system MUST validate that source and destination warehouses are active, non-identical, and belong to the same company legal entity.
- **FR-003**: The system MUST allow users to add catalog products and product variants, search via SKU, barcode, or name, display current real-time available stock at the source warehouse, and input requested quantities with validated units of measure (UOM).
- **FR-004**: The system MUST validate that all requested quantities are positive numbers greater than zero (`numeric > 0`) and prevent or consolidate duplicate line items for the same product variant.
- **FR-005**: The system MUST support saving transfer requests in `DRAFT` status, permitting full modification and deletion of draft records only by the creator or authorized managers.
- **FR-006**: The system MUST allow draft requests to be submitted for approval, transitioning status to `PENDING_APPROVAL` and locking draft editing fields.
- **FR-007**: The system MUST allow the creator or an authorized manager to cancel a submitted transfer request prior to approval, transitioning status to `CANCELLED`.

#### Approval Engine & Policy Enforcement
- **FR-008**: The system MUST provide an approval management engine supporting single-level or multi-level approval workflows based on configurable rules, transfer quantity, or total inventory value thresholds.
- **FR-009**: The system MUST enforce separation of duties such that the requester cannot approve their own transfer request when an independent approval policy is active for the warehouse or company.
- **FR-010**: The system MUST allow authorized approvers to `APPROVE`, `REJECT` (with mandatory reason), or `RETURN_FOR_CORRECTION` (with feedback comments) any pending transfer within their authorized warehouse scope.
- **FR-011**: The system MUST re-validate source warehouse available stock (`Available = On Hand - Reserved`) at the exact moment of approval, rejecting or preventing approval if available stock is insufficient to satisfy the approved quantity.
- **FR-012**: The system MUST maintain an immutable approval history log recording the decision, decision maker, timestamp, comments, and approved quantities for every approval step.

#### Stock Reservation Management
- **FR-013**: The system MUST automatically reserve the approved quantity at the source warehouse upon final approval using the enterprise stock reservation engine.
- **FR-014**: The system MUST prevent physical stock deduction (`quantity_on_hand`) at the time of reservation; reservation MUST increment `quantity_reserved` and decrement `available` stock only.
- **FR-015**: The system MUST utilize atomic database transactions and pessimistic row locking on stock balances during reservation to eliminate concurrent over-reservation race conditions.
- **FR-016**: The system MUST maintain active reservations proportionally for all approved quantities that have not yet been posted for dispatch.
- **FR-017**: The system MUST immediately release active stock reservations when an approved transfer is cancelled or when unfulfilled approved lines are formally closed.

#### Picking & Physical Staging
- **FR-018**: The system MUST generate picking tasks for approved transfers, allowing warehouse supervisors to assign tasks to specific pickers.
- **FR-019**: The system MUST provide pickers with picking lists indicating recommended warehouse storage locations, product identity, requested quantities, and UOM.
- **FR-020**: The system MUST require barcode scanning of items to verify product and variant identity during picking.
- **FR-021**: For batch-tracked products, the picking workflow MUST require the picker to select valid, unexpired batches located at the source warehouse following FIFO/FEFO rules.
- **FR-022**: For serial-tracked products, the picking workflow MUST require scanning unique serial numbers matching the exact picked quantity, validating that each serial number is currently active and uncommitted at the source warehouse.
- **FR-023**: The system MUST support partial picking sessions and multiple picking sessions per transfer, maintaining picked versus unpicked quantities without altering balance ledger balances or premature stock deduction.

#### Dispatch Posting & Transit Stock Relocation
- **FR-024**: The system MUST allow authorized dispatch officers to create dispatch documents based on verified picked quantities.
- **FR-025**: The system MUST capture transportation metadata on dispatch documents, including carrier name, driver name, vehicle registration/plate number, transport manifest number, tracking references, and dispatch notes.
- **FR-026**: When dispatch posting is executed, the system MUST execute an atomic transaction that: (1) locks the transfer and stock balance records; (2) validates approvals and picked quantities; (3) releases the reservation for the dispatched quantity; (4) decreases physical `quantity_on_hand` at the source warehouse; (5) increases physical `quantity_on_hand` at the designated Virtual Transit Warehouse; (6) posts corresponding immutable inventory ledger records; and (7) updates transfer operational totals.
- **FR-027**: The system MUST support partial dispatch and multiple dispatches per transfer, ensuring remaining approved quantities remain reserved at the source warehouse until dispatched or cancelled.
- **FR-028**: The system MUST require idempotency keys for dispatch posting operations to prevent duplicate stock movements resulting from network retries.
- **FR-029**: The system MUST prohibit direct modification, deletion, or cancellation of posted dispatch documents.

#### Virtual Transit Warehouse Isolation
- **FR-030**: The system MUST configure exactly one designated company-wide Virtual Transit Warehouse.
- **FR-031**: The system MUST strictly prohibit ordinary POS sales, commercial B2B sales orders, purchase order receipts, and standard inventory reservations against inventory residing in the Virtual Transit Warehouse.
- **FR-032**: The system MUST track in-transit stock with full product, variant, batch, and serial number granularity.
- **FR-033**: The system MUST calculate remaining in-transit stock dynamically as: `Remaining In-Transit = Total Dispatched - Total Received - Reconciled Discrepancies`.

#### Receiving, Inspection & Stock Intake
- **FR-034**: The system MUST allow authorized receiving officers at the destination warehouse to view pending incoming dispatches and initiate goods receipt.
- **FR-035**: The system MUST allow receiving officers to record delivered quantities, explicitly categorizing units into `GOOD` condition and `DAMAGED` condition.
- **FR-036**: The system MUST verify scanned barcodes, batch numbers, and serial numbers against the dispatch manifest during the receiving workflow.
- **FR-037**: The system MUST allow uploading proof-of-delivery documents, delivery notes, and damage inspection photographs before receipt posting.
- **FR-038**: When receipt posting is executed, the system MUST execute an atomic transaction that: (1) decreases transit stock by the total received quantity; (2) increases destination warehouse physical stock for good units in sellable storage locations; (3) places damaged units into quarantine/damaged inventory status; (4) posts corresponding immutable inventory ledger entries; and (5) updates transfer fulfillment metrics.
- **FR-039**: The system MUST support partial receipts and multiple receipts per dispatch, keeping unreceived goods tracked in transit until fully received or reconciled.
- **FR-040**: The system MUST prevent receiving more than the outstanding dispatched transit quantity unless an authorized supervisor provides explicit override credentials and an overage exception is documented.

#### Exception Management & Shortage Investigation
- **FR-041**: The system MUST automatically create an Exception Case whenever a delivery discrepancy occurs, including: Shortages (`Received < Dispatched`), Overages (`Received > Dispatched`), Damaged Goods, Wrong Product Variant, Wrong Batch, or Unrecognized Serial Numbers.
- **FR-042**: The system MUST prevent automatic or silent inventory balance adjustments when discrepancies occur; all shortages MUST remain held in transit status pending formal investigation.
- **FR-043**: The system MUST allow warehouse supervisors to assign an Investigation Officer to open exception cases.
- **FR-044**: The system MUST allow the investigator to record investigation findings, attach carrier correspondence, police reports, or warehouse logs, and propose a documented resolution (`CONFIRMED_CARRIER_LOSS`, `CONFIRMED_TRANSIT_THEFT`, `LATE_DELIVERY_LOCATED`, `RETURN_TO_SOURCE`, `RECEIVING_COUNT_ERROR`, or `INVENTORY_WRITE_OFF`).
- **FR-045**: The system MUST require an authorized Inventory Controller or Finance Approver (independent from the investigator) to approve or reject the proposed resolution.
- **FR-046**: Upon approved resolution, the system MUST execute the required compensating inventory adjustments against the Virtual Transit Warehouse with complete ledger entries, reference IDs, and audit records.

#### Transfer Completion & Document Closure
- **FR-047**: The system MUST automatically mark a transfer as `COMPLETED` if and only if: (1) all approved quantities have been dispatched or cancelled; (2) all dispatched quantities have been received or formally reconciled; (3) all exception cases are closed with approved resolutions; (4) all compensating adjustments have posted; and (5) zero active reservations remain.
- **FR-048**: The system MUST allow closing out remaining unfulfilled lines on partially dispatched transfers, releasing remaining reservations without invalidating completed movements.

#### Valuation & Inventory Accounting
- **FR-049**: The system MUST preserve source inventory valuation and unit cost layers across transfer dispatches, transit storage, and destination receiving, strictly preventing arbitrary cost resets during internal movements.
- **FR-050**: The system MUST post balanced, auditable double-sided inventory ledger entries for every dispatch (Source Credit, Transit Debit) and receipt (Transit Credit, Destination Debit).

#### Authorization, Data Scoping (RBAC + ABAC) & Auditability
- **FR-051**: The system MUST enforce granular permissions across all transfer operations (`transfers.create`, `transfers.approve`, `transfers.pick`, `transfers.dispatch`, `transfers.receive`, `transfers.investigate`, `transfers.resolve`, `transfers.audit`, `transfers.cost.view`, and `transfers.settings.manage`).
- **FR-052**: The system MUST enforce warehouse-level and branch-level data scoping (ABAC) so that warehouse personnel can only execute operations (picking, dispatching, receiving) for warehouses explicitly assigned to their employee profile.
- **FR-053**: The system MUST restrict visibility of inventory monetary costs and valuations to users with explicit cost viewing permissions (`transfers.cost.view`).
- **FR-054**: The system MUST generate an immutable, chronological audit trail recording all state transitions, user IDs, timestamps, quantities, and related transaction references across the entire transfer lifecycle.

#### Event Notification & Outbox Integration
- **FR-055**: The system MUST publish domain events for critical transfer milestones (`created`, `approved`, `rejected`, `reserved`, `picked`, `dispatched`, `received`, `shortage_reported`, `exception_resolved`, `completed`, and `cancelled`) using the transactional outbox pattern, guaranteeing that events are committed atomically with database state changes.
- **FR-056**: The system MUST dispatch targeted in-app and email notifications to designated stakeholders (requesters, approvers, source dispatchers, destination receivers, and investigation controllers) based on transfer milestones.

---

### Key Entities *(include if feature involves data)*

- **Transfer Request (`inventory_transfers`)**: Represents the central business document governing an inventory movement. Attributes include document number (e.g., `TRF-YYYYMM-XXXXX`), company identity, source warehouse, destination warehouse, transfer priority, status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_DISPATCHED`, `IN_TRANSIT`, `PARTIALLY_RECEIVED`, `RECEIVED`, `UNDER_INVESTIGATION`, `COMPLETED`, `CANCELLED`, `REJECTED`), expected dispatch date, expected receipt date, creator identity, and total line count.
- **Transfer Line Item (`inventory_transfer_items`)**: Represents a specific product variant requested for transfer. Attributes include transfer document reference, product variant reference, requested quantity, approved quantity, picked quantity, dispatched quantity, received good quantity, received damaged quantity, reconciled loss quantity, cancelled quantity, unit of measure (UOM), and source unit valuation.
- **Transfer Approval Record (`inventory_transfer_approvals`)**: Represents an approval gate decision. Attributes include transfer reference, approval level/tier, approver user identity, action decision (`APPROVED`, `REJECTED`, `RETURNED`), decision notes/reasons, approved line quantities, and timestamp.
- **Transfer Stock Reservation (`transfer_reservations`)**: Represents stock committed at the source warehouse. Attributes include transfer reference, transfer line reference, warehouse reference, product variant reference, reserved quantity, reservation status (`ACTIVE`, `RELEASED_DISPATCHED`, `RELEASED_CANCELLED`), and expiration/release timestamps.
- **Transfer Picking Task & Picked Items (`transfer_pickings` & `transfer_picking_items`)**: Represents physical warehouse picking sessions. Attributes include picking document number, transfer reference, assigned picker identity, picking status (`ASSIGNED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`), warehouse storage location reference, product variant, picked batch number, picked serial number, picked quantity, and verification timestamp.
- **Transfer Dispatch Note & Dispatched Items (`transfer_dispatches` & `transfer_dispatch_items`)**: Represents the outbound logistics movement. Attributes include dispatch document number (e.g., `DSP-YYYYMM-XXXXX`), transfer reference, carrier name, driver name, vehicle registration/plate number, shipping manifest number, tracking URL, dispatch notes, dispatched line items with batch and serial bindings, dispatched quantities, posting timestamp, and dispatcher user identity.
- **Virtual Transit Balance (`transit_inventory_balances`)**: Represents inventory currently physically or legally in transit between facilities. Attributes include virtual transit warehouse reference, transfer reference, dispatch reference, product variant reference, batch number, serial number, in-transit quantity, and unit cost.
- **Goods Receipt Note & Received Items (`transfer_receipts` & `transfer_receipt_items`)**: Represents inbound receiving at destination. Attributes include receipt document number (e.g., `GRN-YYYYMM-XXXXX`), transfer reference, dispatch reference, receiving warehouse reference, receiving officer identity, received line items with batch and serial numbers, accepted good quantity, damaged quantity, destination bin storage locations, delivery notes, photographic attachments, and posting timestamp.
- **Transfer Exception & Investigation Case (`transfer_exceptions` & `transfer_investigations`)**: Represents discrepancies, shortages, damages, or anomalies. Attributes include exception case number (e.g., `EXP-YYYYMM-XXXXX`), transfer reference, dispatch reference, receipt reference, exception category (`SHORTAGE`, `OVERAGE`, `DAMAGED_GOODS`, `WRONG_PRODUCT`, `WRONG_BATCH`, `WRONG_SERIAL`), expected quantity, actual quantity, variance quantity, assigned investigator identity, investigation notes, evidentiary document attachments, proposed resolution, resolution approver identity, approval status, and resolution timestamp.
- **Transfer Status Timeline & Audit Log (`transfer_status_history`)**: Represents the complete, immutable chronological operational trail. Attributes include transfer reference, previous status, new status, triggering action, actor user identity, client IP/agent context, related transaction/document references, notes, and timestamp.
- **Transfer Configuration & Policies (`transfer_settings`)**: Represents corporate transfer rules. Attributes include designated virtual transit warehouse reference, multi-tier approval policy thresholds, over-receipt policy flag, default aging SLA thresholds, and mandatory document requirements.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of inventory transfer movements maintain unbroken audit traceability from initial request through final receiving and reconciliation, linking every balance alteration to immutable inventory ledger records.
- **SC-002**: Zero instances of negative stock or unreserved over-allocation occur across concurrent transfer requests, POS sales, and commercial orders.
- **SC-003**: 100% of dispatched stock is accounted for at all times in either the Virtual Transit Warehouse or verified destination warehouse stock (`Total Dispatched = In-Transit + Received + Reconciled Losses`).
- **SC-004**: Warehouse pickers can complete picking and barcode verification for a standard 20-line transfer request in under 5 minutes.
- **SC-005**: Receiving dock personnel can inspect, categorize good versus damaged items, scan serials/batches, and complete goods receipt intake in under 3 minutes per delivery.
- **SC-006**: Transfer approval decisions and stock reservation computations execute in under 2 seconds during peak operational periods without database deadlocks.
- **SC-007**: 100% of transit delivery discrepancies (shortages, overages, and damages) automatically generate tracked investigation cases without requiring manual data entry or external spreadsheets.
- **SC-008**: 100% of unauthorized attempts by employees to initiate transfers, dispatch stock, or receive goods outside their assigned branch or warehouse scope are blocked.
- **SC-009**: 100% preservation of source inventory unit valuation and cost layers across all internal transfer stages, with zero arbitrary cost adjustments.
- **SC-010**: Less than 1% of transfer requests experience processing discrepancies due to system or data sync errors.
- **SC-011**: 95% of routine transfer requests complete the entire three-step cycle (Request -> Dispatch -> Receipt) within their target scheduled SLA timeframes.

---

## Assumptions

- **Single Company Scope**: The system operates for a single commercial corporate enterprise with multiple physical operating branches, retail stores, and warehouse facilities; multi-tenant database partitioning is explicitly out of scope.
- **Virtual Transit Warehouse**: Exactly one designated company-wide Virtual Transit Warehouse entity exists or will be initialized to hold inventory during transit between physical sites.
- **Physical Connectivity & Hardware**: Warehouse and retail receiving docks have internet-connected workstations, tablets, or barcode scanners capable of scanning standard product barcodes and displaying web-based ERP interfaces.
- **Batch & Serial Uniqueness**: Products marked for batch and serial tracking carry manufacturer or warehouse-assigned identifiers that are unique within their product catalog definitions.
- **Accounting & Costing Consistency**: The existing inventory valuation model (e.g., Moving Average or FIFO) governs stock costing; balance transfers preserve existing unit acquisition costs without generating internal unrealized profit or loss during transit.
- **Separation of Duties Configuration**: Enterprise business policy can configure whether transfer requesters are strictly barred from approving their own transfers, depending on branch staffing size and managerial roles.
- **Shared Inventory Engine Integration**: The transfer module directly leverages the existing enterprise stock reservation engine, inventory ledger, and transactional outbox infrastructure, without duplicating balance tables or event buses.
