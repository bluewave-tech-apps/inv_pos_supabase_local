# Feature Specification: Fulfillment & Shipment Management Module

**Feature Branch**: `020-fulfillment-shipment-management`  
**Created**: 2026-11-19  
**Status**: Draft  
**Input**: User description: "Extend the existing Inventory & POS application with a complete Fulfillment & Shipment Management Module covering multi-warehouse allocation, stock reservation, picking, quality inspection, packing, shipment lifecycle management, Goods Issue coordination through the Inventory domain, POS shipping and pickup options, Proof of Delivery, optional Delivery Review, Fleetbase dispatch and tracking integration, scoped RBAC, configurable settings, and Notification Center integration."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fulfillment Creation, Multi-Warehouse Allocation, Partial Fulfillment & Backorder Management (Priority: P1)

As a Fulfillment Manager or Store Operations Coordinator, I need to create fulfillments from eligible sales orders across POS, online, phone, and direct sales channels, allocate quantities across one or multiple authorized warehouses using strict precedence and stock-count rules, reserve available stock through the Inventory domain, and manage partial allocations and backorders without modifying original sales order quantities, so that customer orders are accurately prepared from valid inventory without overselling.

**Why this priority**: Fulfillment creation, warehouse allocation, and concurrency-safe stock reservation form the operational foundation of order preparation. Without accurate allocation and reservation boundaries, downstream picking, packing, and shipping cannot proceed safely.

**Independent Test**: Can be fully tested by creating a confirmed sales order for two products where Warehouse A holds partial stock for Product 1 and Warehouse B (central warehouse) holds stock for Product 2, running allocation, and verifying that two distinct fulfillments (one per warehouse) are created, available quantities are reserved through the Inventory domain, any unfulfillable shortfall remains on backorder without changing the sales order's ordered quantity, and concurrent attempts to reserve the last unit succeed for only one order.

**Acceptance Scenarios**:

1. **Given** a confirmed sales order with remaining unfulfilled quantities, valid customer and delivery information, and an eligible warehouse free of blocking stock-count restrictions, **When** an authorized user creates a fulfillment, **Then** the system creates a fulfillment linked to the original sales order and sales order items without duplicating commercial pricing or exceeding remaining ordered quantities.
2. **Given** an order requiring warehouse assignment without an explicit override, **When** the system evaluates eligible warehouses, **Then** it selects in strict precedence: explicitly approved warehouse selection, POS or store default warehouse, branch-eligible warehouse, existing store-warehouse configuration, and eligible central warehouse, validating eligibility and available stock separately.
3. **Given** a sales order whose items can only be supplied across two separate warehouses, **When** allocation runs, **Then** the system creates separate fulfillments (one warehouse per fulfillment) linked to the same sales order, enforcing cross-branch approval whenever fulfillment crosses branch boundaries.
4. **Given** a requested quantity of 10 units where only 6 units are available (`On Hand - Reserved`), **When** stock is allocated and reserved under partial-fulfillment settings, **Then** only 6 units are reserved, the remaining 4 units remain outstanding as backordered or waiting for stock for future allocation without altering the original ordered quantity, and negative stock is strictly prevented.
5. **Given** an active strict stock-count freeze on Warehouse W1, **When** a user attempts to allocate or reserve stock from Warehouse W1, **Then** the system blocks the operation with a clear explanation of the active stock count.
6. **Given** a cancelled, closed, or fully fulfilled sales order, **When** a user attempts to create a new fulfillment, **Then** the system rejects the request before creating any fulfillment record.

---

### User Story 2 - Warehouse Picking Operations, Batch/Serial Capture & Shortage/Damage Handling (Priority: P1)

As a Warehouse Supervisor or Picker, I need to create, assign, reassign, start, and confirm picking tasks scoped strictly to the fulfillment's assigned warehouse—capturing unit-consistent quantities, batch numbers, and unique serial numbers while recording shortages or damaged items without altering physical stock balances—so that warehouse staff pick the exact authorized stock accurately and operational exceptions are surfaced immediately.

**Why this priority**: Picking translates reserved stock into physical warehouse work. Enforcing reservation prerequisites, batch/serial traceability, unit consistency, and zero direct stock deduction at picking prevents premature inventory loss and preserves inventory accuracy.

**Independent Test**: Can be tested by assigning a picking task for a reserved fulfillment containing both a batch-tracked item and a serial-tracked item, starting picking, confirming good picked units alongside a discovered shortage and damaged unit, and verifying that: (1) picked quantities do not exceed authorized reserved quantities, (2) batch and serial rules are enforced, (3) an operational exception is created for the shortage, (4) damaged units are excluded from accepted picked quantities and routed through the Inventory domain for condition adjustment, and (5) on-hand stock balances remain untouched during picking.

**Acceptance Scenarios**:

1. **Given** a fulfillment with an active stock reservation in Warehouse W1, **When** a supervisor creates and assigns a picking task to an eligible picker and the picker starts picking, **Then** the picking task transitions to in-progress within Warehouse W1 only, while unreserved fulfillments are blocked from starting picking.
2. **Given** a picking task for 10 units in a sales packaging unit equivalent to 20 base stock units, **When** the picker confirms picked quantities, **Then** the system validates all picked quantities using the approved unit conversion rules against authorized reserved quantities and rejects attempts to pick more than reserved without an approved reallocation.
3. **Given** batch-tracked or serial-tracked items during picking, **When** the picker confirms picked items, **Then** the system validates required batch selection, prevents expired or quarantined batches where restricted, enforces serial uniqueness and exact serial count matching, and records the batch and serial identifiers on the fulfillment.
4. **Given** 10 authorized units where the picker finds only 7 good units, 2 damaged units, and 1 missing unit, **When** picking is completed, **Then** only 7 units are accepted for downstream inspection or packing, the 1 missing unit generates a shortage exception, and the 2 damaged units are routed through the Inventory domain for condition reclassification rather than being directly deducted or packed.
5. **Given** a completed picking task, **When** inspecting warehouse on-hand stock balances, **Then** zero physical stock deduction or Goods Issue has occurred at the picking stage.

---

### User Story 3 - Configurable Quality Inspection & Multi-Package Packing Operations (Priority: P1)

As a Quality Controller or Packer, I need to perform policy-driven quality inspections on picked goods (supporting passed, partially passed, failed, and reinspection outcomes with manager-authorized overrides) and pack only quality-accepted quantities across one or more barcoded, weighed, and measured packages that lock after dispatch, so that defective products never reach customers and shipped parcels are accurately documented.

**Why this priority**: Quality inspection and packing ensure physical integrity, accurate parcel manifests, and strict quantity reconciliation between warehouse preparation and customer shipment.

**Independent Test**: Can be tested by picking 10 units of an item requiring inspection, recording 8 passed and 2 failed in Quality Inspection, verifying that packing strictly caps packable quantity at 8 units across two distinct packages with package type, weight, dimensions, and barcode, confirming empty packages cannot be completed, and confirming packed contents become locked once dispatched.

**Acceptance Scenarios**:

1. **Given** company settings or product rules requiring quality inspection and a picked fulfillment of 10 units, **When** a Quality Controller records 8 passed and 2 failed units, **Then** the system enforces `Checked Quantity = Passed + Failed <= Picked`, transitions the fulfillment appropriately, and restricts packing strictly to the 8 passed units.
2. **Given** a failed or partially failed inspection where reinspection is enabled, **When** a Quality Controller performs a reinspection or a manager exercises an authorized quality override, **Then** all historical inspection rounds are preserved immutably and any quality override requires explicit permission and writes an audit record.
3. **Given** company settings where quality inspection is disabled globally and not required for the item, **When** picking completes, **Then** the accepted picked quantities proceed directly to packing without requiring a quality inspection step.
4. **Given** 8 quality-accepted units of Product A and 4 of Product B, **When** a Packer creates two packages—putting 5 of A and 2 of B in Package 1, and 3 of A and 2 of B in Package 2—and records package barcode, type, weight, and dimensions, **Then** the system reconciles packed totals (`8` and `4`) against accepted quantities, rejects completing empty packages, and blocks exceeding accepted quantities.
5. **Given** a completed package belonging to a dispatched shipment, **When** a user attempts to edit package contents directly, **Then** the system blocks direct modification and requires an auditable post-dispatch correction workflow.

---

### User Story 4 - Shipment Management, Immutable Address Snapshots, Goods Issue Orchestration & Customer Pickup (Priority: P1)

As a Dispatch Officer or Store Associate, I need to create a shipment per fulfillment with an immutable delivery address snapshot, post idempotent Goods Issue strictly through the Inventory domain (including partial dispatch), hand over parcels to couriers or drivers, and verify customer pickups before releasing stock, so that every physical movement of goods is reconciled with inventory and delivered to the exact destination captured at dispatch time.

**Why this priority**: Shipment creation and Goods Issue execution represent the single authoritative moment where inventory leaves physical custody. Preventing double deductions and locking historical address snapshots are vital for financial, inventory, and legal accuracy.

**Independent Test**: Can be tested by completing packing on a fulfillment, creating a shipment that snapshots the customer's current address, modifying the customer's master address afterward, posting Goods Issue through the Inventory domain, and verifying that: (1) the shipment retains the original address snapshot, (2) inventory balances decrease and ledger entries record once, (3) retrying Goods Issue is idempotent with zero duplicate stock deduction, and (4) a Customer Pickup shipment cannot be marked delivered until customer identity or pickup verification is confirmed and Goods Issue is posted.

**Acceptance Scenarios**:

1. **Given** a packed fulfillment for a delivery order, **When** a Shipment is created, **Then** the system creates one Shipment linked to the Fulfillment and captures an immutable snapshot of the delivery address, contact name, contact phone, and delivery instructions that remains unchanged even if the customer's saved address is later edited or archived.
2. **Given** a shipment ready for release (courier delivery, company/store delivery, or customer pickup) and no blocking stock-count freeze, **When** Goods Issue is posted through the Inventory domain, **Then** the Inventory domain atomically reduces on-hand stock, consumes the matching reservation, and creates immutable ledger entries referencing both the Fulfillment and Shipment, while never permitting the Fulfillment or Shipment module to alter stock balances directly.
3. **Given** a fulfillment authorized for partial dispatch, **When** a partial Goods Issue is posted for the first shipment and another Goods Issue is later posted for remaining quantities, **Then** each Goods Issue operation applies only its issued quantities idempotently without double-issuing previously dispatched quantities.
4. **Given** a Customer Pickup fulfillment packed and marked Ready for Pickup, **When** inspecting its status prior to customer arrival, **Then** it remains Ready for Pickup (never automatically Delivered or Issued) until an authorized employee verifies the customer's identity or pickup verification code, posts Goods Issue, and records pickup handover confirmation.
5. **Given** a shipment whose Goods Issue has already been posted and is Ready for Dispatch, **When** the Dispatch Officer records courier or driver handover, **Then** the shipment records the handover details, actor, and timestamp and transitions to Dispatched without posting a second Goods Issue.

---

### User Story 5 - POS Shipping, Pickup & Delivery Integration Without Double Inventory Deduction (Priority: P1)

As a POS Cashier or Store Manager, I need to select the fulfillment and delivery method directly inside the POS checkout workflow—choosing between Immediate Sale, Customer Pickup, Store Delivery, Company Delivery, External Courier (when configured), or Shipping Order / Prepare and Dispatch Later—capture customer and delivery details when required, and monitor fulfillment progress afterward without ever double-deducting inventory, so that in-store and delivery orders operate seamlessly from one POS screen.

**Why this priority**: The POS terminal is the primary point of sale for walk-in, phone-in, and store-delivered orders. Embedding delivery selection in POS while enforcing strict Goods Issue ownership prevents duplicate stock deduction and eliminates manual re-entry.

**Independent Test**: Can be tested by executing two POS sales for the same SKU: (1) an Immediate Sale / Take Away, verifying POS immediately deducts stock via the existing checkout flow without creating an unnecessary warehouse fulfillment; and (2) a Company Delivery POS order, verifying customer and shipping address validation, delivery instructions capture, order commit before fulfillment creation, reservation of stock without immediate physical stock deduction at POS checkout, creation of a pending Fulfillment record, and single physical stock deduction later when Fulfillment posts Goods Issue.

**Acceptance Scenarios**:

1. **Given** a cashier on the POS checkout screen, **When** creating an order, **Then** the cashier can select an authorized Fulfillment / Delivery Method (`Immediate Sale / Take Away`, `Customer Pickup`, `Store Delivery`, `Company Delivery`, `External Courier` if configured, or `Shipping Order / Prepare and Dispatch Later`) directly within the POS workflow without navigating to another module.
2. **Given** `Immediate Sale / Take Away` is selected at POS, **When** the sale is completed, **Then** POS uses the direct-sale checkout and Goods Issue behavior, deducting inventory once and creating no unnecessary warehouse preparation fulfillment unless company policy explicitly requires one.
3. **Given** `Store Delivery`, `Company Delivery`, or `External Courier` is selected at POS, **When** the cashier attempts checkout, **Then** the system requires a customer, validates contact details and a selected or newly added authorized delivery address, captures optional delivery instructions and supported delivery fees, and displays a clear indication that the order will be prepared by Fulfillment.
4. **Given** `Customer Pickup` or `Shipping Order / Prepare and Dispatch Later` is selected at POS, **When** the order transaction is committed, **Then** the system creates the Fulfillment idempotently after order commit, reserves stock rather than immediately deducting physical on-hand stock at checkout, and ensures physical inventory is deducted only once when Fulfillment posts Goods Issue.
5. **Given** a retried POS checkout submission with the same idempotency reference, **When** the system processes the retry, **Then** it returns the committed order and its single Fulfillment record without creating duplicate fulfillments or duplicate inventory deductions.
6. **Given** a completed POS order routed to Fulfillment, **When** a cashier views POS order history, **Then** they see live fulfillment status (`Pending Fulfillment`, `Allocated`, `Preparing`, `Packed`, `Ready for Pickup`, `Ready for Dispatch`, `Dispatched`, `Delivered`, `Failed`) while warehouse picking, packing, and dispatch controls remain hidden and blocked unless the user holds warehouse permissions.

---

### User Story 6 - Delivery Confirmation, Configurable Proof of Delivery, Optional Delivery Review & Exception Resolution (Priority: P1)

As a Dispatch Officer, Driver, or Delivery Reviewer, I need to record delivery confirmation or delivery failure outcomes, collect only the Proof of Delivery methods enabled by company settings, optionally complete a manager Delivery Review before closing the order, enforce strict post-dispatch cancellation rules, and resolve operational exceptions, so that every delivery outcome is verifiable, secure, and auditable.

**Why this priority**: Closing the fulfillment loop with configurable proof, optional review, and formal exception/cancellation controls protects against disputed deliveries, unrecorded failed deliveries, and unauthorized cancellation of already shipped inventory.

**Independent Test**: Can be tested by configuring Proof of Delivery to require recipient name and photo (disabling signature and OTP) and enabling Delivery Review, confirming delivery of a dispatched shipment with those two proofs, verifying signature/OTP are not forced, verifying the shipment enters awaiting-review status until a Delivery Reviewer approves or rejects with a reason, and verifying unauthorized users cannot view stored proof files or cancel a dispatched shipment.

**Acceptance Scenarios**:

1. **Given** company settings requiring `Recipient Name` and `Delivery Photo` for Proof of Delivery and disabling `Signature` and `OTP`, **When** a driver or authorized employee confirms delivery, **Then** the system enforces providing recipient name and photo without requiring signature or OTP, stores proof files in access-controlled private storage, and rejects delivery confirmation if required proofs are missing.
2. **Given** Delivery Review is enabled in company settings, **When** delivery is confirmed for a shipment, **Then** the shipment awaits manager review before final completion, allowing an authorized Delivery Reviewer to accept or reject (with a mandatory rejection reason) while recording an immutable review audit entry.
3. **Given** Delivery Review is disabled in company settings, **When** delivery is confirmed with valid Proof of Delivery, **Then** the shipment and corresponding fulfilled quantities complete without an extra review step.
4. **Given** a delivery attempt fails (e.g., customer unavailable or address unreachable), **When** failure is recorded, **Then** the shipment records the failure reason and attempt timestamp, updates status to `Delivery Failed` without creating any inventory deduction or duplicate Goods Issue, and alerts authorized coordinators according to failure-handling settings.
5. **Given** a shipment that has not posted irreversible Goods Issue or dispatch, **When** an authorized user cancels it, **Then** the cancellation releases remaining reservations and records the reason; **When** a user attempts to cancel a dispatched or delivered shipment, **Then** the system blocks direct cancellation and directs them to the supported returns/reversal workflow.

---

### User Story 7 - Fleet Platform (Fleetbase) Dispatch, Driver Assignment & Delivery Tracking Synchronization (Priority: P2)

As a Dispatch Officer or Delivery Manager, I need shipments to synchronize with the configured Fleetbase fleet platform only when operationally ready for dispatch—reusing customer and destination records from the shipment's immutable address snapshot, defaulting to manual dispatch unless configured otherwise, supporting company and external-style driver assignment with delivery-only location tracking, and processing verified delivery status updates idempotently—so that last-mile fleet dispatch stays aligned with warehouse reality without leaking secrets or corrupting inventory.

**Why this priority**: Real-world operations require warehouse preparation to finish before dispatching fleet drivers, and fleet platform updates must stay reliable, secure, and strictly isolated from inventory balances.

**Independent Test**: Can be tested by creating a sales order and advancing it through picking and packing, verifying zero Fleetbase order is created before the shipment is ready for dispatch, marking the shipment ready for dispatch so Fleetbase synchronization creates/reuses customer and destination mappings from the address snapshot in manual dispatch mode, sending a simulated verified Fleetbase status event twice, and verifying the shipment transitions once with idempotent deduplication and zero duplicate Goods Issue.

**Acceptance Scenarios**:

1. **Given** a newly created Sales Order or un-packed Fulfillment, **When** the order is received or undergoing picking/inspection, **Then** the system does not create a Fleetbase delivery order prematurely.
2. **Given** Fleetbase integration is enabled and a Shipment has completed packing, Goods Issue, and reached `Ready for Dispatch`, **When** synchronization runs, **Then** the system checks existing external mappings to reuse or synchronize the customer and delivery destination from the Shipment's immutable address snapshot and creates the Fleetbase order with manual dispatch enabled unless automatic dispatch is explicitly configured.
3. **Given** an outbound shipment synchronized with Fleetbase or assigned to an internal company/store driver, **When** a driver is assigned manually (or automatically where configured), **Then** the driver receives only authorized delivery execution details without access to unrelated customer directory records, and location tracking is captured and exposed strictly while the delivery is actively executing.
4. **Given** an authentic inbound delivery event from Fleetbase (such as driver assigned, dispatch started, in transit, delivery attempted, delivery failed, delivered, proof received, or order cancelled), **When** the system processes the event, **Then** it verifies authenticity, validates payload structure, prevents duplicate processing using the external event identifier, maps the external status through a controlled internal status mapper, and never creates a second Goods Issue or directly modifies stock balances.
5. **Given** an unverified, malformed, or duplicate inbound delivery event, or a temporary Fleetbase outage during outbound synchronization, **When** processed, **Then** invalid events are rejected or quarantined without exposing internal error details, duplicate events produce no duplicate state changes, and failed outbound synchronizations are queued for controlled retry and visible recovery.

---

### User Story 8 - Fulfillment Settings, Scoped Role-Based Access Control & Operational Dashboards/Reports (Priority: P2)

As a System Administrator, Operations Director, or Auditor, I need dedicated, validated Fulfillment Settings across all operational stages, granular module/screen/action permissions with preconfigured business roles (without overwriting custom roles), strict system-enforced branch/warehouse/assignment scopes, and filtered operational dashboards and reports, so that company rules are configurable without custom overrides and every employee only sees and acts on authorized operations.

**Why this priority**: Enterprise adoption depends on configurability across different store/warehouse policies and airtight least-privilege governance so pickers cannot dispatch, packers cannot post Goods Issue, and drivers cannot access sensitive customer directories or unauthorized branches.

**Independent Test**: Can be tested by configuring settings (disabling quality check globally, enabling multi-package packing, setting Proof of Delivery rules), logging in as distinct preconfigured roles (Picker, Packer, Quality Controller, Dispatch Officer, Store Manager, Delivery Reviewer) scoped to specific branches/warehouses, verifying unauthorized routes/actions/buttons are blocked both visually and authoritatively while authorized dashboards show accurate scoped KPI counts and filter results.

**Acceptance Scenarios**:

1. **Given** an authorized administrator in Fulfillment Settings, **When** they configure General, Warehouse, Picking, Quality, Packing, Shipment, or Notification settings, **Then** all changes undergo authoritative system validation, require settings permissions, take effect dynamically across operational workflows, and write an audit entry.
2. **Given** the application's role-based access control initialization runs repeatedly on an environment containing custom administrator roles, **When** registration completes, **Then** the Fulfillment module, its screens, all required permissions, and predefined business roles (`Fulfillment Manager`, `Warehouse Supervisor`, `Picker`, `Quality Controller`, `Packer`, `Dispatch Officer`, `Store Manager`, `Inventory Manager`, `Delivery Reviewer`) exist idempotently without duplicating records or overwriting existing custom role permissions.
3. **Given** an employee assigned the `Picker` role scoped strictly to Warehouse W1, **When** they attempt to view Warehouse W2 fulfillments, post Goods Issue, dispatch a shipment, or change settings—whether via navigation or direct action invocation—**Then** the system denies the operation authoritatively and hides unauthorized actions in the interface.
4. **Given** an employee assigned to Warehouse W1 and Branch B1, **When** they open the Fulfillment Dashboard and Operational Reports, **Then** KPI summaries (`Pending Fulfillments`, `Waiting for Allocation`, `Waiting for Stock`, `Picking in Progress`, `Quality Inspection Pending`, `Packing in Progress`, `Ready for Dispatch`, `Ready for Pickup`, `In Transit`, `Delivery Failed`, `Awaiting Review`, `Open Exceptions`) and lists filter by date, branch, warehouse, fulfillment status, shipment status, employee, and delivery method while strictly enforcing user scope.

---

### User Story 9 - Operational Notifications & Reliable Event Processing (Priority: P2)

As a Fulfillment Coordinator, Warehouse Supervisor, Cashier, or Manager, I need real-time and Notification Center alerts for critical fulfillment, warehouse, shipment, and exception events—delivered reliably via the existing Notification Center and background retry mechanisms without exposing sensitive addresses or driver locations to unauthorized staff—so that teams respond quickly to shortages, failed deliveries, and stuck shipments.

**Why this priority**: Timely alerts prevent stalled orders and unaddressed shortages or delivery failures, while reliable background processing ensures external sync or notification glitches never silently lose operational events.

**Independent Test**: Can be tested by enabling notifications for picking shortages and delivery failures, triggering a shortage during picking and a failed delivery event, and verifying that authorized scoped recipients receive alerts in the existing Notification Center, unauthorized employees or drivers do not receive sensitive address/location payloads, and any transient delivery/sync failure retries cleanly with visible failure status if exhausted.

**Acceptance Scenarios**:

1. **Given** notification preferences enabled for fulfillment milestones and exceptions, **When** events occur (new fulfillment, warehouse allocation, picking assignment, picking shortage, quality inspection failure, packing completion, shipment ready, shipment dispatched, driver assigned, delivery failure, delivery confirmation, delivery review required, or operational exception), **Then** alerts are created in the existing Notification Center for configured, authorized recipients within the appropriate branch/warehouse scope.
2. **Given** a notification triggered for a warehouse shortage or delivery failure, **When** an employee without customer-address or driver-tracking privileges views their notifications, **Then** sensitive customer addresses and driver coordinates are omitted or masked according to access controls.
3. **Given** an asynchronous Fleetbase synchronization or notification task that encounters a transient failure, **When** background processing executes, **Then** state mutations and event staging commit atomically, retries execute idempotently with bounded attempts, and permanent failures surface in an operational monitoring/retry view for authorized resolution.

---

### Edge Cases

- **Concurrent Last-Unit Reservation**: When two employees or sales channels simultaneously attempt to reserve the last 1 available unit in a warehouse, serializing stock reservation locks guarantees only one reservation succeeds while the second receives an insufficient-stock / partial-allocation / backorder outcome and available stock never drops below zero.
- **Retried POS Submission / Duplicate Fulfillment Creation**: If a POS terminal retries a checkout or fulfillment request after a network timeout with the same idempotency reference, the system detects the existing Sales Order and Fulfillment and returns them without creating a duplicate Fulfillment or second stock deduction.
- **Double Inventory Deduction Guard**: If a Sales Order is flagged for Fulfillment or already has an active/dispatched Fulfillment, direct-sale POS checkout and direct invoice stock-deduction workflows must refuse to post a second physical inventory deduction for the same line quantities; conversely, Immediate Sale / Take Away POS orders completed with direct Goods Issue cannot spawn duplicate stock-deducting Fulfillments.
- **Active Stock Count Operational Locks**: When a warehouse or item has an active strict Stock Count freeze (`HARD_FREEZE`), allocation, reservation, picking confirmation, and Goods Issue for that warehouse/location/item scope are blocked with a clear stock-count explanation; under a `SOFT_LOCK`, execution requires an authorized supervisor override with audit logging; under a `SNAPSHOT_COUNT`, operations continue normally; unrelated warehouses remain completely unblocked.
- **Multi-Unit Conversion Consistency**: When a product is stocked in base units (e.g., Pieces) and sold or ordered in packaging units (e.g., Cases of 12 Pieces), every reservation, picking cap, inspection check, packing count, and Goods Issue quantity reconciles through approved unit conversions so quantities from different units are never compared raw.
- **Damaged Stock Discovered During Picking**: When a picker encounters damaged inventory in a bin during picking, damaged units are excluded from accepted picked quantities, a shortage/damage exception is recorded, and physical condition reclassification from `Available` to `Damaged`/`Quarantined` is routed exclusively through the Inventory domain while releasing or reallocating the unpicked reservation.
- **Partial Quality Inspection Rejection & Reinspection**: If 10 units are picked, 7 pass inspection, and 3 fail, only 7 may be packed immediately; if 2 of the failed units pass a later reinspection (or manager-approved override), the packable ceiling increases from 7 to 9 while preserving the full history of Round 1 and Round 2 inspections.
- **Partial Dispatch Followed by Order Cancellation**: When 4 of 10 ordered units are packed and issued in Shipment 1 (`Dispatched`) and the remaining 6 units are still `Pending` or `Reserved` in Fulfillment 2, cancelling the remaining order or Fulfillment 2 cancels only the un-dispatched 6 units and releases strictly the remaining 6 unfulfilled reserved units—never touching the 4 already issued units and never double-releasing their reservation.
- **Customer Address Edited After Shipment Creation**: When a customer updates or archives their saved shipping address after a Shipment has been created, the Shipment's immutable address snapshot preserves the exact address, recipient, phone, coordinates, and instructions captured at shipment creation.
- **Duplicate, Out-of-Order, or Invalid Fleetbase Delivery Events**: If Fleetbase delivers the same external event ID twice, sends an earlier status (`In Transit`) after `Delivered`, or sends an unverified signature or malformed message, duplicates are silently acknowledged idempotently, regressive out-of-order statuses do not roll back terminal shipment states (though logged for audit), and invalid messages are rejected or quarantined without altering internal state or exposing internal diagnostics.
- **Fleetbase Outage During Dispatch Readiness**: If Fleetbase is unreachable when a Shipment becomes `Ready for Dispatch`, the local Shipment and Goods Issue remain safely committed, the failed synchronization is recorded with retry status, and operators can recover cleanly once Fleetbase returns without re-creating duplicate external orders or re-issuing inventory.
- **Shipment Cancellation After Goods Issue or Dispatch**: Attempting to directly cancel a Shipment after Goods Issue has been posted or after courier handover is blocked unless an authorized reversal/return workflow is executed through the Inventory and Returns domains.
- **Unauthorized Cross-Branch Allocation**: Attempting to fulfill a Branch A order from a Branch B warehouse without a valid cross-branch configuration and explicit cross-branch approval (when required by settings) is authoritatively rejected by the system.
- **Driver Data Privacy & Location Retention**: A driver assigned to a shipment sees only the recipient name, phone, delivery address snapshot, and package summary for their active assigned shipments—never the customer's full customer directory profile, credit balance, or other customers' orders—and driver location telemetry is only collected during active delivery execution and pruned or restricted per retention and access rules.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Domain Boundaries & Integration Reuse
- **FR-001**: System MUST preserve strict domain boundaries such that Sales owns commercial orders/pricing, Inventory solely owns stock balances, reservations, ledger entries, condition adjustments, and Goods Issue, Fulfillment owns operational preparation (allocation, splitting, picking, quality inspection, packing, operational exceptions), Shipment owns physical parcels, address snapshots, handovers, delivery confirmation, Proof of Delivery, and Delivery Review, and the Fleetbase Integration domain owns external fleet communication.
- **FR-002**: System MUST reuse existing company, branch, department, warehouse, zone, bin location, product, variant, unit-of-measure, unit conversion, customer, customer address, employee, sales order, sales invoice, inventory balance, inventory reservation, inventory transaction/ledger, stock count lock, document sequence, RBAC, settings, storage, and notification structures rather than duplicating any of those entities.
- **FR-003**: Fulfillment, Shipment, and Fleetbase components MUST NEVER directly modify on-hand balances, reserved balances, or inventory ledger rows; every stock reservation, release, condition adjustment, and Goods Issue MUST execute through the Inventory domain.

#### Fulfillment Creation, Allocation & Stock Reservation
- **FR-004**: System MUST allow creating one or multiple Fulfillments from an eligible Sales Order originating from POS, online sales, phone orders, or other supported sales channels, provided Fulfillment is enabled and the Sales Order is not cancelled, closed, or devoid of remaining unfulfilled quantities.
- **FR-005**: Before creating a Fulfillment, the system MUST validate user permissions and scope, item validity, required customer information, required delivery address (when delivery is selected and required by policy), warehouse eligibility, and absence of blocking stock-count restrictions.
- **FR-006**: System MUST ensure cumulative Fulfillment quantities across all active Fulfillments for a Sales Order item never exceed the Sales Order item's remaining unfulfilled quantity, and MUST reference original Sales Order and Sales Order items without altering ordered quantities without an authorized Sales Order amendment.
- **FR-007**: System MUST assign concurrency-safe, unique, company-scoped business document numbers using the existing document numbering sequence system for Fulfillments, Picking Tasks, and Shipments (and packages where configured).
- **FR-008**: System MUST enforce each Fulfillment belongs to exactly one warehouse; when an order requires supply from multiple warehouses, the system MUST split allocation into multiple Fulfillments linked to the same Sales Order.
- **FR-009**: Automatic or suggested warehouse selection MUST follow the precedence: (1) explicitly approved warehouse selection, (2) POS or store default warehouse, (3) warehouse eligible for the requested branch, (4) active approved store-warehouse mapping, and (5) eligible central warehouse, validating warehouse eligibility and available stock independently and requiring explicit cross-branch approval whenever cross-branch allocation is governed by policy.
- **FR-010**: System MUST calculate available stock per unit-normalized stock balance as `max(0, On Hand Quantity - Reserved Quantity)` for sellable stock only, prohibit negative stock, and serialize concurrent stock reservation updates to prevent two orders from reserving the same available unit.
- **FR-011**: When requested quantity exceeds available stock and company/order policies allow partial fulfillment or backorders, the system MUST reserve only available stock, mark the Fulfillment as `Waiting Stock` or partially allocated, keep unreserved quantities outstanding for later allocation when stock becomes available, and track partial/backordered statuses without duplicating the Sales Order.
- **FR-012**: System MUST normalize and convert quantities between order/fulfillment units of measure and inventory base stock units using approved product/unit conversion factors before comparing availability, reserving stock, confirming picks, inspecting, packing, or posting Goods Issue.
- **FR-013**: System MUST check active Stock Count operational locks for the affected warehouse, bin location, and item before allocation, reservation, picking confirmation, and Goods Issue; strict freeze locks MUST block the operation with a clear explanation, soft locks MUST require an authorized supervisor override with audit logging, and snapshot counts MUST permit operations while respecting unaffected warehouses.

#### Warehouse Operations (Picking, Quality Inspection, Packing)
- **FR-014**: System MUST support creating, assigning, reassigning, starting, confirming, and completing Picking Tasks scoped strictly to the Fulfillment's warehouse, and MUST block picking start unless a valid stock reservation exists for the Fulfillment.
- **FR-015**: During picking confirmation, the system MUST prevent picked quantities from exceeding authorized reserved quantities (without an approved reallocation), validate required batch numbers (and active/non-expired batch eligibility), validate serial numbers (uniqueness, ownership, exact count match), and prohibit any stock balance reduction or Goods Issue during picking.
- **FR-016**: System MUST allow pickers to record shortages (automatically creating a Fulfillment Exception and alerting authorized supervisors) and damaged items (excluding damaged units from accepted picked quantities and routing physical condition reclassification to `Damaged`/`Quarantined` strictly through the Inventory domain while reconciling reservations).
- **FR-017**: System MUST support configurable Quality Inspection controlled by global company settings and product/category inspection rules, tracking `Passed`, `Partially Passed`, `Failed`, and `Pending Reinspection` outcomes with invariant `Checked Quantity = Passed Quantity + Failed Quantity <= Picked Quantity`.
- **FR-018**: System MUST block failed inspection quantities from proceeding to packing, preserve full multi-round inspection history across reinspections, and require explicit override permission plus mandatory audit logging for any quality failure override.
- **FR-019**: System MUST support Packing Operations where only quality-accepted quantities (`Accepted = Picked` when QC is bypassed, or `Passed + Authorized Override` when QC is active) can be packed into one or multiple packages, allowing multiple products per package and one product split across multiple packages, while capturing package barcode/reference, package type, weight, dimensions, packer, and timestamp per configured settings.
- **FR-020**: System MUST prevent completing empty packages, prevent packed quantities from exceeding accepted quantities, reconcile package item totals with fulfillment item quantities, and lock package contents once the associated Shipment is dispatched (requiring an auditable post-dispatch correction workflow for any subsequent adjustment).

#### Quantities, State Machines & Audit History
- **FR-021**: For every Fulfillment Line Item, the system MUST maintain consistent unit-normalized operational quantities—`Requested`, `Reserved`, `Picked`, `Accepted`, `Packed`, `Issued`, and `Cancelled`—enforcing non-negativity and `Picked <= Reserved/Authorized`, `Accepted <= Picked`, `Packed <= Accepted`, `Issued <= Packed` (or `Accepted` when packing is disabled), and `Cancelled <= Remaining Unissued Authorized`.
- **FR-022**: System MUST enforce explicit, validated state machines for Fulfillment (`draft`, `pending_allocation`, `allocated`, `waiting_stock`, `reserved`, `picking`, `picked`, `quality_check`, `quality_failed`, `quality_passed`, `packing`, `packed`, `ready_for_dispatch`, `ready_for_pickup`, `dispatched`, `partially_fulfilled`, `completed`, `cancelled`) and Shipment (`draft`, `ready`, `pending_provider`, `dispatched`, `in_transit`, `delivery_failed`, `delivered`, `returned`, `cancelled`), blocking direct manual status edits and recording an immutable status history entry (previous status, new status, actor, timestamp, reason, related operation, external event reference) on every transition.

#### Shipments, Goods Issue, Pickup, POD & Delivery Review
- **FR-023**: System MUST create one Shipment per Fulfillment by default (unless a future explicitly enabled consolidation mode applies), supporting `Courier Delivery`, `Company/Store Delivery`, `Customer Pickup`, and `Internal Transfer Delivery` (when supported by transfer workflow), with an extensible carrier/provider abstraction.
- **FR-024**: At Shipment creation, the system MUST store an immutable Shipment Address Snapshot (country, region, city, district, street, building/floor/apartment, postal code, coordinates, recipient contact name, contact phone, and delivery instructions) decoupled from future edits or deletions of customer master addresses.
- **FR-025**: System MUST post Goods Issue exclusively through the Inventory domain upon operational release (shipment readiness for delivery, or verified customer handover for pickup), atomically consuming the exact matching reservation (including location, batch, and serial tracking), creating ledger history, supporting partial dispatch with multiple idempotent Goods Issue operations per Fulfillment when enabled, and preventing the same quantity from ever being issued twice.
- **FR-026**: For `Customer Pickup` orders, the system MUST hold the shipment at `Ready for Pickup` without posting Goods Issue or marking delivered until an authorized employee verifies the customer's identity or pickup verification code, posts Goods Issue, and records handover confirmation.
- **FR-027**: System MUST record courier or driver handover details (driver/carrier reference, handover actor, timestamp) and block dispatch prior to required packing completion and required Goods Issue posting.
- **FR-028**: System MUST support configurable Proof of Delivery (POD) controlled by company settings—enabling any combination of `Recipient Signature`, `Delivery Photo`, `Recipient Name`, `OTP / Verification Code`, and `Manual Employee Confirmation`—enforcing only enabled methods, storing uploaded proof media in access-controlled private storage, and restricting proof access by permission and scope.
- **FR-029**: System MUST support optional manager Delivery Review controlled by company settings; when enabled, delivered shipments await review until an authorized Delivery Reviewer records an audited `Accept` or `Reject` (with mandatory rejection reason) decision before final fulfillment completion.
- **FR-030**: System MUST prevent direct cancellation of a Shipment or Fulfillment after irreversible Goods Issue or dispatch unless executed through an authorized reversal/return workflow, and MUST release remaining unfulfilled stock reservations cleanly when pre-dispatch cancellations occur.

#### POS Shipping & Delivery Integration
- **FR-031**: System MUST provide an in-workflow `Fulfillment / Delivery Method` selection directly inside the POS checkout screen supporting `Immediate Sale / Take Away`, `Customer Pickup`, `Store Delivery`, `Company Delivery`, `External Courier` (when configured), and `Shipping Order / Prepare and Dispatch Later`, governed by store/terminal/company configuration.
- **FR-032**: When `Immediate Sale / Take Away` is selected at POS, the system MUST retain existing direct POS sale and immediate Goods Issue behavior; when `Customer Pickup`, `Store Delivery`, `Company Delivery`, `External Courier`, or `Shipping Order / Prepare and Dispatch Later` is selected, POS MUST capture/validate required customer, contact, delivery address (including authorized inline address addition), delivery instructions, allowed warehouse selection (if permitted), and optional delivery fee (when supported), create the Fulfillment idempotently strictly after Sales Order commit, reserve stock rather than deducting on-hand stock at checkout, and enforce Goods Issue ownership so POS and Fulfillment NEVER both deduct inventory for the same order item.
- **FR-033**: POS MUST display live Fulfillment and Shipment progress (`Pending Fulfillment`, `Allocated`, `Preparing`, `Packed`, `Ready for Pickup`, `Ready for Dispatch`, `Dispatched`, `Delivered`, `Failed`) for orders created at POS while keeping warehouse picking, packing, and dispatch actions hidden and authoritatively blocked for users without warehouse permissions.

#### Fleetbase Integration
- **FR-034**: System MUST reuse and extend the application's configured Fleetbase integration—never creating a duplicate integration client or exposing integration credentials or secrets to client interfaces—and MUST create Fleetbase delivery orders ONLY when a Shipment is operationally ready for dispatch (never upon initial Sales Order receipt), defaulting to manual dispatch mode unless automatic dispatch is explicitly enabled in company settings.
- **FR-035**: Prior to creating a Fleetbase order, the system MUST look up and reuse existing external customer and destination mappings, synchronizing missing customer or destination entities from the Shipment's immutable address snapshot and persisting external identifiers for reuse.
- **FR-036**: System MUST support company/store driver and Fleetbase driver assignment (manual by default, automatic only if configured), enforce active-delivery-only location tracking with privacy/retention controls, and limit driver views strictly to assigned shipment recipient/address snapshots without customer directory access.
- **FR-037**: System MUST expose authenticated, signature-verified inbound event ingestion for Fleetbase events (`Order Created`, `Order Accepted`, `Driver Assigned`, `Dispatch Started`, `Driver Location Updated`, `In Transit`, `Delivery Attempted`, `Delivery Failed`, `Delivered`, `Proof of Delivery Received`, `Order Cancelled`), retain original event messages and external event IDs for audit and deduplication, translate external statuses via an explicit mapping layer without copying raw vendor strings into internal statuses, process events idempotently, quarantine or reject invalid events without exposing internal error details, and guarantee inbound events never modify stock balances or create a duplicate Goods Issue.

#### Settings, Role-Based Access Control, Operational Screens, Notifications & Reliability
- **FR-038**: System MUST provide a validated, audited, permission-protected Fulfillment Settings section within the existing Settings structure covering General, Warehouse, Picking, Quality, Packing, Shipment, and Notification configurations, reusing existing Store-Warehouse and Warehouse-Service-Branch relationships.
- **FR-039**: System MUST register the `Fulfillment & Shipment Management` module (`fulfillment_delivery`), its screens, and all granular permissions across General, Allocation, Picking, Quality, Packing, Shipment, Goods Issue / Inventory Override, Delivery, Exceptions, Settings, and Fleetbase Integration in the existing access control catalog, and provide idempotent, non-destructive role seeding for `Fulfillment Manager`, `Warehouse Supervisor`, `Picker`, `Quality Controller`, `Packer`, `Dispatch Officer`, `Store Manager`, `Inventory Manager`, and `Delivery Reviewer` without altering administrator-customized roles or granting broad cross-branch access by default.
- **FR-040**: Every screen, action control, operational workflow, inbound integration channel, and data access check MUST independently enforce user authentication, permission checks, explicit grant/deny overrides, branch scope, warehouse scope, assigned-employee restrictions (where applicable), and approval rules authoritatively regardless of interface visibility.
- **FR-041**: System MUST provide the authorized sidebar navigation and Fulfillment operational screens (Dashboard, Orders Awaiting Fulfillment, Fulfillment Orders, Fulfillment Details, Warehouse Allocation, Picking Tasks, Quality Inspection, Packing Operations, Shipments, Dispatch Center, Delivery Tracking, Customer Pickup, Delivery Review, Fulfillment Exceptions, Fulfillment Reports, and Fulfillment Settings) with scoped KPI counts, filtering, and paginated operational lists.
- **FR-042**: System MUST integrate with the existing Notification Center to alert authorized, scope-filtered recipients on configured lifecycle milestones and operational exceptions without broadcasting customer addresses or driver coordinates to unauthorized users.
- **FR-043**: System MUST stage internal lifecycle events atomically alongside business commits using reliable event staging and execute idempotent asynchronous processing with controlled retries, visible failure and dead-letter monitoring, and reconciliation recovery for Fleetbase outages and overdue reservations.
- **FR-044**: System MUST capture immutable security and operational audit records for all allocations, reallocations, picks, quality overrides, post-dispatch package corrections, Goods Issue postings, handovers, POD uploads, delivery reviews, cancellations, exceptions, and settings updates.
- **FR-045**: All user-facing screens, status badges, notifications, and validation messages MUST support complete English and Arabic localization.

### Key Entities *(include if feature involves data)*

- **Fulfillment**: Operational warehouse preparation unit linked to exactly one Sales Order and one Warehouse (and owning Branch), tracking priority, fulfillment state, source channel/POS context, and lifecycle milestones (`Requested` through `Completed`/`Cancelled`).
- **Fulfillment Line Item**: Line linking a Fulfillment to a specific Sales Order Item, Inventory Item, and Unit of Measure, tracking unit-normalized operational quantities (`Requested`, `Reserved`, `Picked`, `Accepted`, `Packed`, `Issued`, `Cancelled`) and linked Inventory Reservations.
- **Picking Task & Picking Task Item**: Warehouse work assignment assigning an employee (picker) to collect reserved quantities from warehouse bin locations, capturing batch and serial selections, shortages, and damaged item discoveries without modifying stock balances.
- **Quality Inspection Record**: Policy-triggered inspection round tied to a Fulfillment or Picking outcome recording inspector, `Checked`, `Passed`, and `Failed` quantities, failure reasons, reinspection round history, and manager override approvals.
- **Package & Package Item**: Physical shipping container packed with quality-accepted Fulfillment items, recording package barcode/reference, package type, weight, dimensions, packer, completion status, and post-dispatch immutability state.
- **Fulfillment Status History**: Immutable audit trail recording every Fulfillment status transition with prior status, new status, actor, timestamp, operation, and reason.
- **Fulfillment Exception**: Operational discrepancy record (picking shortage, damaged stock, quality failure, reservation conflict, delivery failure, Fleetbase sync failure) tracking severity, assignee, resolution notes, and closure state.
- **Shipment & Shipment Item**: Physical outbound delivery or customer pickup record linked to a Fulfillment, tracking shipment number, shipment type (`Courier Delivery`, `Company/Store Delivery`, `Customer Pickup`, `Internal Transfer Delivery`), delivery method, status, carrier/driver reference, tracking reference, dispatch/delivery timestamps, and issued quantities.
- **Shipment Address Snapshot**: Immutable point-in-time copy of recipient contact details, structured address fields, geolocation coordinates, and delivery instructions captured when a Shipment is created.
- **Shipment Handover**: Formal transfer-of-custody record capturing courier, driver, or verified customer pickup confirmation, verification code validation, actor, and timestamp.
- **Proof of Delivery**: Configurable delivery evidence record capturing enabled proof elements (recipient name, signature asset, delivery photo asset, OTP verification status, manual confirmation) under private access control.
- **Delivery Review**: Optional manager governance record capturing reviewer decision (`Approved` / `Rejected`), mandatory rejection reason, notes, and timestamp.
- **Shipment Status History**: Immutable audit trail recording internal and mapped external Shipment status transitions, actor/source, external event reference, and timestamp.
- **External Delivery Mapping**: Normalized cross-reference mapping internal entities (Customers, Destination Addresses, Shipments) to Fleetbase external identifiers to ensure reuse without duplicate external records.
- **External Delivery Event**: Deduplicated inbox record storing inbound Fleetbase event identifiers, verification status, raw payload, processing state, mapped internal status, and quarantine/error details.
- **Fulfillment Configuration**: Validated, audited company/branch/warehouse settings controlling General, Warehouse, Picking, Quality, Packing, Shipment, Proof of Delivery, Fleetbase, and Notification policies.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **Zero Double Inventory Deductions**: 100% of orders across POS (`Immediate Sale`, `Customer Pickup`, `Delivery`, `Prepare Later`) and Sales channels result in at most one physical Goods Issue deduction per dispatched unit.
- **SC-002**: **Zero Overselling Under Concurrency**: Under concurrent reservation attempts for scarce inventory, 0% of transactions produce negative stock balances or exceed `On Hand - Reserved` available stock.
- **SC-003**: **100% Immutable Shipment Addresses**: 100% of Shipments preserve their exact destination address and recipient snapshot regardless of subsequent edits or archiving on customer master records.
- **SC-004**: **POS Delivery Checkout Efficiency**: Cashiers can select a delivery or pickup method, attach or create a validated customer address, and commit a POS delivery order in under 2 minutes without leaving the POS screen.
- **SC-005**: **Warehouse Preparation Isolation**: 100% of picking, quality inspection, and packing operations produce zero direct changes to physical on-hand balances; balances change solely when Goods Issue or inventory condition adjustments are executed through the Inventory domain.
- **SC-006**: **100% Idempotent Retry Safety**: Retried POS checkout submissions, retried Goods Issue posts, and duplicate Fleetbase delivery events produce zero duplicate Fulfillments, zero duplicate inventory ledger entries, and zero duplicate Shipment state transitions.
- **SC-007**: **100% Authorization & Scope Enforcement**: 100% of unauthorized attempts (cross-branch access, cross-warehouse access, pickers posting Goods Issue, packers dispatching shipments, drivers browsing customer directories, unprivileged settings edits) are blocked authoritatively by the system regardless of client interface state.
- **SC-008**: **100% Stock Count Lock Compliance**: 100% of allocation, reservation, picking, and Goods Issue actions targeting a warehouse/location/item under an active strict Stock Count freeze are blocked before execution, while unaffected warehouses continue with 0% disruption.
- **SC-009**: **Controlled Fleetbase Readiness**: 0% of orders trigger premature Fleetbase delivery orders prior to packing and dispatch readiness; 100% of synchronized shipments respect the configured manual/automatic dispatch setting and update status via verified, deduplicated events.
- **SC-010**: **Privacy & Access Control**: 0 unauthorized disclosures of customer addresses, Proof of Delivery attachments, or driver live location telemetry outside active delivery and authorized roles.
- **SC-011**: **Full Audit Traceability**: 100% of Fulfillment and Shipment status transitions, quality overrides, post-dispatch package corrections, delivery reviews, cancellations, and settings changes preserve immutable actor, timestamp, and reason trails.
- **SC-012**: **Full Bilingual Readiness**: 100% of user-facing screens, statuses, error messages, and notifications maintain complete English and Arabic translation parity.

---

## Assumptions

- **Single-Company Multi-Branch/Warehouse Scope**: The module operates within the existing single-company, multi-branch, multi-store, multi-warehouse architecture and inherits existing Store-Warehouse and Warehouse-Service-Branch authorization rules.
- **Consolidation of Existing Sales Fulfillment**: Existing sales fulfillment functionality will be unified and extended into this Fulfillment & Shipment module rather than maintaining two disconnected fulfillment subsystems.
- **Inventory Domain Authority**: The existing central Inventory Engine remains the single authoritative processor for stock balances, reservations, Goods Issue, ledger entries, and stock condition adjustments (`Available` vs `Damaged`/`Quarantined`).
- **External Couriers Out of Initial Scope**: Direct integrations with third-party commercial shipping carriers (e.g., Aramex, DHL, FedEx) are out of scope for v1, though shipment types and provider abstractions will support adding external carriers later.
- **Fleetbase Operational Defaults**: Fleetbase integration defaults to manual dispatch (`dispatch` disabled on creation) unless automatic dispatch is explicitly enabled in company settings, and driver location tracking runs strictly during active delivery execution.
- **POS Delivery Fee Support**: POS checkout will support capturing an optional delivery fee when the underlying Sales Order and Sales Invoice models support shipping/delivery charges (defaulting to zero / optional where not configured).
- **Existing Infrastructure Reuse**: The module reuses the existing application persistence, authentication, private file storage, Notification Center, reliable background event delivery, and role-based access governance without introducing unapproved external queues or duplicating core master entities.
