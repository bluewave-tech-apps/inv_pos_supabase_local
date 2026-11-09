# Feature Specification: Purchase Order & Purchase Receive Management Module

**Feature Branch**: `008-purchase-order-receiving`  
**Created**: 2026-11-09  
**Status**: Draft  
**Input**: User description: "Purchase Order & Purchase Receive Management Module. Complete, production-ready procurement and receiving system integrating with existing inventory, warehouse, product catalog, supplier management, RBAC, and approval engine."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Multi-Line Purchase Order Creation & Commercial Commitment (Priority: P1)

As a Purchasing Officer or Procurement Specialist, I need to create and manage structured Purchase Orders for an active supplier destined for a single authorized branch and warehouse—selecting products/variants, specifying purchasing units of measurement (UOM) with conversion factors, applying negotiated prices, discounts, and taxes—so that the business establishes an authoritative commercial agreement before receiving inventory.

**Why this priority**: Foundational procurement entry point. All subsequent approval, receiving, inspection, price variance tracking, and inventory posting operations depend strictly on an existing, valid Purchase Order.

**Independent Test**: Can be fully tested by creating a draft Purchase Order for Supplier S1, Branch B1, and Warehouse W1 containing two lines (Product P1 with variant in Carton UOM, and Product P2 without variant in Piece UOM), applying item discounts and taxes, verifying backend calculation of subtotal, tax amount, discount amount, and grand total, and verifying that the PO remains in `DRAFT` status without affecting inventory or committed stock.

**Acceptance Scenarios**:

1. **Given** an authenticated user with `purchasing.po.create` permission assigned to Branch B1 and Warehouse W1, **When** they initiate a new Purchase Order, select an active supplier, and choose Branch B1 and Warehouse W1, **Then** the system creates a PO in `DRAFT` status and enforces that all lines added belong to this specific warehouse.
2. **Given** a draft PO, **When** the user adds a product with a pre-configured Purchase UOM (e.g., 1 Carton = 24 Pieces) and specifies 10 Cartons at 120.00 per Carton, **Then** the system calculates the base quantity as 240 Pieces, applies configured line discounts and tax rates, and computes line totals without altering inventory balances.
3. **Given** a draft PO, **When** the user edits quantities, modifies unit prices, adds or removes product lines, or updates expected delivery dates, **Then** the system recalculates financial summaries in real-time and persists the draft state.
4. **Given** a draft PO with at least one valid line item, **When** the authorized user clicks "Submit for Approval", **Then** the system validates all line constraints (positive quantities, non-negative prices, valid conversions) and transitions the document status to `PENDING_APPROVAL`.
5. **Given** a user attempting to add products to a PO without selecting a supplier, branch, or warehouse, or attempting to select a warehouse outside the selected branch, **Then** the system rejects the operation with an explicit validation error.

---

### User Story 2 - Configurable Multi-Tier Purchase Order Approval Workflow (Priority: P1)

As a Purchasing Manager or Designated Procurement Approver, I need to review submitted Purchase Orders with full commercial context—including supplier history, pricing snapshots, and total commitment value—and formally approve, reject, or return the order for correction, so that company financial and operational policies are enforced before inventory commitments take effect.

**Why this priority**: Operational compliance and financial control. Warehouses must never receive goods against unapproved or arbitrary commercial orders; approval acts as the gateway to receiving eligibility.

**Independent Test**: Can be fully tested by submitting a PO for approval, logging in as a designated approver, approving the PO, and verifying that its status transitions to `APPROVED`, an immutable approval audit log is created, and the PO becomes immediately visible and selectable in the Goods Receiving interface.

**Acceptance Scenarios**:

1. **Given** a Purchase Order in `PENDING_APPROVAL` status, **When** a user with `purchasing.po.approve` permission within the appropriate branch scope reviews the document and submits an Approval decision, **Then** the system records the approver identity, approval timestamp, and comments, and transitions the PO status to `APPROVED`.
2. **Given** a Purchase Order in `PENDING_APPROVAL` status, **When** an authorized approver rejects the order with mandatory rejection notes, **Then** the system records the rejection details, transitions the status to `REJECTED`, and prevents the PO from being selected for receiving.
3. **Given** a Purchase Order in `PENDING_APPROVAL` status, **When** an approver selects "Return for Correction" with specific feedback, **Then** the system returns the PO to `DRAFT` status, allowing the procurement officer to modify lines and re-submit.
4. **Given** a user without approval permissions or an approver whose assigned scope does not include the PO's branch or warehouse, **When** they attempt to approve or reject the PO, **Then** the system strictly blocks the operation with an authorization exception.

---

### User Story 3 - Purchase Receiving with Receiving UOM & Approved Conversion (Priority: P1)

As a Warehouse Receiver or Store Receiving Associate, I need to initiate a Goods Receipt against an approved Purchase Order, view remaining unfulfilled line quantities, input actual received quantities using either the purchase unit or an alternative approved receiving unit, and validate conversion factors back to the product's base unit, so that physical deliveries are accurately recorded without over-receiving.

**Why this priority**: Core fulfillment mechanism. Suppliers frequently deliver in alternate packaging (e.g., loose pieces or pallets instead of cartons); accurate UOM normalization to Base UOM is necessary to ensure correct inventory ledger counts.

**Independent Test**: Can be fully tested by selecting an approved PO for 10 Cartons (Base UOM: Piece, 1 Carton = 24 Pieces; Total 240 Pieces), initiating a receipt in Piece UOM for 120 Pieces, verifying that the system calculates Received Base Quantity = 120, remaining base quantity = 120, remaining PO quantity = 5 Cartons, and allows saving the receipt in `DRAFT` status.

**Acceptance Scenarios**:

1. **Given** an approved PO with remaining unfulfilled quantities, **When** a warehouse receiver initiates a new receipt, **Then** the system populates only active, approved lines from that PO along with their ordered, previously received, and remaining quantities.
2. **Given** a receipt line, **When** the receiver inputs delivered goods in an approved alternative unit (e.g., Boxes instead of Cartons), **Then** the system verifies that an approved active conversion factor exists for the product/variant, calculates the exact Base UOM equivalent, and records the conversion snapshot.
3. **Given** a receipt line, **When** the receiver attempts to enter an unapproved UOM, an invalid conversion factor (<= 0), or a unit not linked to the product/variant, **Then** the system rejects the input with an explicit conversion error.
4. **Given** a receipt where entered quantity exceeds the remaining unfulfilled PO quantity, **When** the over-receiving policy is set to strict, **Then** the system prevents submission and flags the excess quantity.
5. **Given** an approved PO that is already `FULLY_RECEIVED`, `CLOSED`, or `CANCELLED`, **When** a user attempts to create a new receipt against it, **Then** the system blocks document creation.

---

### User Story 4 - Quality Inspection & Granular Goods Classification (Priority: P1)

As a Quality Assurance Inspector or Warehouse Receiver, I need to perform optional or mandatory quality inspections on delivered items and classify received quantities into Accepted, Damaged Stock, Damaged Rejected, Rejected, and Quarantine buckets with reason codes and notes, so that defective goods are isolated and non-sellable stock does not contaminate available inventory.

**Why this priority**: Inventory accuracy and loss prevention. Mixing damaged or uninspected goods into general available stock causes customer fulfillment failures, false availability, and financial write-offs.

**Independent Test**: Can be fully tested by receiving 100 units of an item requiring inspection, classifying 80 as Accepted, 10 as Damaged Stock, 5 as Damaged Rejected (returned to vendor), and 5 as Quarantine, verifying that `Total Received = 80 + 10 + 5 + 5 = 100`, and confirming that uninspected or quarantine goods cannot be posted to regular sellable stock until cleared.

**Acceptance Scenarios**:

1. **Given** a receipt line for a product configured with `inspection_required = true`, **When** the receipt is submitted, **Then** the system prevents inventory posting until a formal quality inspection record is completed by an authorized inspector.
2. **Given** a quality inspection record, **When** the inspector enters classified quantities, **Then** the system strictly enforces the reconciliation equation: `Received Quantity = Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine`.
3. **Given** goods classified as `Damaged Stock`, **When** the receipt is subsequently posted to inventory, **Then** the system routes these units to a designated non-sellable Damaged stock status/location, ensuring they are excluded from available-to-sell counts.
4. **Given** goods classified as `Damaged Rejected` or `Rejected` (supplier rejections), **When** posted, **Then** the system logs the vendor rejection for supplier delivery performance scoring and excludes these quantities completely from warehouse stock balances.
5. **Given** goods classified as `Quarantine`, **When** posted, **Then** the system places them into a restricted Quarantine stock status, holding them pending laboratory or secondary inspection clearance.

---

### User Story 5 - Atomic Inventory Posting & Purchase Order Fulfillment Recalculation (Priority: P1)

As a Warehouse Manager or Inventory Controller, I need to post an inspected, approved Goods Receipt through the central Inventory Stock Engine using database-level locking and atomic transactions, so that physical stock balances, immutable inventory ledger entries, and PO fulfillment progress are updated synchronously without race conditions or negative stock.

**Why this priority**: Non-negotiable core integrity requirement. Inventory updates must never occur via direct table manipulation or client-side calculation. All stock additions must pass through the central Inventory Stock Engine.

**Independent Test**: Can be fully tested by taking an approved receipt of 50 units (45 Accepted, 5 Damaged Stock), executing the posting operation, verifying that `quantity_on_hand` increases by 50 (45 in `AVAILABLE` status, 5 in `DAMAGED` status), two distinct immutable ledger entries are inserted with source document `PURCHASE_RECEIPT`, the PO's received quantity updates by 50, the PO status transitions to `PARTIALLY_RECEIVED`, and subsequent retries with the same idempotency key are rejected as duplicates.

**Acceptance Scenarios**:

1. **Given** a completed, verified Purchase Receipt in `APPROVED` status, **When** an authorized user with `purchasing.receive.post` permission initiates posting, **Then** the system executes an atomic transaction that locks the receipt and parent PO lines, validates remaining balances, and delegates stock movement to the central Inventory Stock Engine.
2. **Given** a successful posting execution, **When** stock balances and ledger entries are created, **Then** the system records:
   - Positive ledger movements for Accepted quantities to the designated warehouse location in `AVAILABLE` status.
   - Positive ledger movements for Damaged Stock quantities to the damaged location in `DAMAGED` status.
   - Zero stock movements for supplier-rejected quantities.
   - The unique inventory transaction reference stamped on the Purchase Receipt.
3. **Given** a receipt posting that satisfies 100% of all PO line quantities, **When** the transaction commits, **Then** the PO fulfillment status automatically updates to `FULLY_RECEIVED`.
4. **Given** a receipt posting that fulfills only a portion of the PO line quantities, **When** the transaction commits, **Then** the PO fulfillment status updates to `PARTIALLY_RECEIVED`, and the remaining quantities reflect the unfulfilled balance.
5. **Given** two concurrent posting requests attempting to post receipts that together exceed the remaining PO quantity, **When** executed, **Then** row-level locking ensures the first completes successfully and the second fails with a remaining balance breach error, preventing over-fulfillment.
6. **Given** a posted Purchase Receipt, **When** any user attempts to edit line quantities, modify pricing, or delete the document, **Then** the system strictly rejects the operation, enforcing posted document immutability.

---

### User Story 6 - Actual Supplier Price Variance Tracking & Historical Price Intelligence (Priority: P2)

As a Purchasing Manager or Finance Specialist, I need the receiving workflow to capture the actual supplier invoice/delivery price when it differs from the PO price, calculate the variance, and record price history without automatically modifying the approved PO price or inventory unit cost, so that procurement can track vendor price fluctuations and prepare for financial reconciliation.

**Why this priority**: Commercial transparency and cost auditing. Purchase Orders reflect agreed contract prices; actual supplier delivery slips may exhibit price differences that must be auditable without destabilizing the approved commercial contract.

**Independent Test**: Can be fully tested by receiving a PO line ordered at 50.00 EGP per unit, recording an actual delivery price of 52.50 EGP per unit, verifying that the system calculates a variance of +2.50 EGP (+5%), records this in the Price Variance log with user and timestamp, preserves the original PO line price at 50.00 EGP, and uses 50.00 EGP for the initial inventory receiving valuation per policy.

**Acceptance Scenarios**:

1. **Given** a receipt line with PO unit price of 50.00, **When** the receiver enters an actual supplier price of 52.50, **Then** the system calculates variance = +2.50 (+5.00%), tags the line with a price variance flag, and persists the recorded variance.
2. **Given** a product received in a different UOM than the PO (e.g., Box of 10 vs Piece), **When** comparing PO price to actual price, **Then** the system normalizes both prices to Base UOM before calculating variance.
3. **Given** recorded price variances, **When** a procurement user generates the Purchase Price Variance Report, **Then** the report details PO price, actual price, unit variance, total variance amount, supplier name, and receipt date.
4. **Given** an approved Purchase Order, **When** actual prices differ during receiving, **Then** the system strictly retains the original PO line prices and does NOT alter the PO commercial terms.

---

### User Story 7 - Controlled Goods Receipt Reversal & Correction Workflow (Priority: P2)

As a Warehouse Manager or Internal Auditor, I need to perform controlled full or partial reversals of posted Purchase Receipts with mandatory reason codes and stock availability verification, so that receiving mistakes (wrong items, miscounted quantities) can be corrected without directly editing or deleting immutable posted transactions.

**Why this priority**: Accounting and inventory compliance. In an enterprise ERP, physical stock cannot simply be deleted or edited; corrections must generate compensating reverse ledger entries to maintain a 100% auditable paper trail.

**Independent Test**: Can be fully tested by posting a receipt of 50 units, initiating a partial reversal of 10 units with reason "Data entry miscount", verifying that current available stock is >= 10, posting the reversal, verifying that `quantity_on_hand` decreases by 10, an immutable ledger entry with `quantity_out = 10` and source `PURCHASE_RECEIPT_REVERSAL` is inserted, the PO remaining quantity increases by 10, and the PO status reverts from `FULLY_RECEIVED` to `PARTIALLY_RECEIVED`.

**Acceptance Scenarios**:

1. **Given** a posted Purchase Receipt, **When** an authorized user with `purchasing.receive.reverse` permission creates a reversal document, **Then** the system permits selecting specific lines and specifying reversal quantities up to the previously posted net quantity.
2. **Given** a reversal request, **When** the system evaluates warehouse stock, **Then** it validates that current available stock is greater than or equal to the reversal quantity, strictly preventing the reversal from driving stock balances negative.
3. **Given** goods that were received and subsequently sold, transferred, or consumed such that available stock is less than the requested reversal quantity, **When** reversal is attempted, **Then** the system aborts the operation with an `INSUFFICIENT_STOCK_FOR_REVERSAL` error and instructs the user to use an inventory adjustment or customer return workflow.
4. **Given** a valid reversal, **When** posted, **Then** the system atomically:
   - Decrements warehouse stock balances.
   - Inserts compensating inventory ledger entries.
   - Recalculates parent PO received quantities and fulfillment status.
   - Stamps the reversal document as `POSTED` with user, timestamp, and audit reason.

---

### User Story 8 - Batch Tracking & Serial Number Registration during Receiving (Priority: P2)

As a Warehouse Receiver or Inventory Specialist, I need to register batch numbers, manufacture dates, expiration dates, and individual unique serial numbers during goods receiving for tracked products, so that traceability is established from the moment inventory enters the facility.

**Why this priority**: Regulatory and operational traceability. Products with batch or serial tracking rules cannot be added to general stock without their specific identifiers, as warranty, expiry, and recall mechanisms depend on them.

**Independent Test**: Can be fully tested by receiving 5 units of a serial-tracked item and 50 units of a batch-tracked item, entering 5 unique serial numbers and 1 batch number with expiry date 2027-12-31, verifying that the sum of serial numbers equals 5 and batch quantity equals 50, and confirming that duplicate serial numbers within the company are rejected.

**Acceptance Scenarios**:

1. **Given** a receipt line for a product configured with `tracking_type = SERIAL`, **When** the receiver enters quantities, **Then** the system requires entering exactly one unique serial number per accepted unit.
2. **Given** a serial number entry, **When** the entered serial already exists in the company's active serial registry, **Then** the system rejects the duplicate with a uniqueness constraint violation.
3. **Given** a receipt line for a product configured with `tracking_type = BATCH`, **When** the receiver inputs receipt data, **Then** the system requires a batch number and a valid future expiration date.
4. **Given** a tracked item receipt, **When** the total registered tracking units (serials or batch quantities) do not equal the physical received quantity, **Then** the system prevents submission until all units are accounted for.

---

### User Story 9 - Purchase Order Revision & Controlled Modification Post-Approval (Priority: P3)

As a Procurement Specialist or Purchasing Manager, I need to create formal revisions of approved Purchase Orders when commercial terms change (e.g., supplier price adjustments, revised delivery dates, quantity modifications)—maintaining full revision history and re-triggering approval workflows for material changes—so that changes are tracked without losing the original baseline.

**Why this priority**: Real-world vendor negotiation support. Suppliers frequently update availability or delivery schedules; formal versioning preserves the historical contract while accommodating operational amendments.

**Independent Test**: Can be fully tested by taking an approved PO with no posted receipts, initiating a revision, changing ordered quantity from 100 to 120, verifying that the system creates Revision 2, archives Revision 1 as historical, sets Revision 2 status to `PENDING_APPROVAL`, and prevents receiving until Revision 2 is formally approved.

**Acceptance Scenarios**:

1. **Given** an approved PO with zero posted receipts, **When** an authorized user initiates a revision, **Then** the system increments the revision number, creates a snapshot of the prior state, and places the revision in `DRAFT`.
2. **Given** a PO with existing partial receipts, **When** a revision is initiated, **Then** the system prevents decreasing ordered quantities below the quantities already received.
3. **Given** a revised PO that modifies commercial terms (quantities, unit prices, supplier), **When** submitted, **Then** the system subjects the revision to the standard approval workflow before any further receipts can be posted against it.
4. **Given** an active revision in progress, **When** warehouse receivers attempt to post receipts against the PO, **Then** receiving is locked until the revision is either approved or discarded.

---

### User Story 10 - Purchasing Intelligence, Variance Analytics & Operational Reporting (Priority: P3)

As a Chief Procurement Officer, Warehouse General Manager, or Operations Auditor, I need comprehensive reporting dashboards covering purchase orders, pending receipts, supplier delivery performance, price variance analysis, damaged/rejected goods metrics, and warehouse receiving throughput, so that the organization can optimize vendor negotiations, monitor warehouse efficiency, and detect supply chain bottlenecks.

**Why this priority**: Strategic visibility and continuous improvement. Operational execution generates rich data; management requires aggregated reporting to evaluate supplier reliability and cost compliance.

**Independent Test**: Can be fully tested by generating the Supplier Delivery Performance Report and Purchase Price Variance Report for a specific date range, verifying that on-time delivery rates, damage percentages, supplier rejection totals, and net price variance amounts match the underlying posted transactions.

**Acceptance Scenarios**:

1. **Given** historical purchasing and receiving data, **When** an authorized manager opens the Purchasing Dashboard, **Then** the system displays live KPIs: Total POs, Pending Approvals, Overdue Deliveries, Receipts Today, Pending Inspections, and Total Spend.
2. **Given** the Supplier Delivery Performance Report, **When** filtered by date range and supplier, **Then** the system reports total orders, on-time delivery rate, fulfillment completion rate, total damaged quantity, and supplier rejection rate.
3. **Given** the Damaged & Rejected Goods Report, **When** generated, **Then** it breaks down all non-accepted goods by supplier, product, reason code, and classification type (Damaged Stock vs Supplier Rejection).
4. **Given** any standard purchasing report, **When** a user with export permissions selects CSV or PDF export, **Then** the system generates an export respecting the user's branch and warehouse data scope.

---

### Edge Cases

- **Over-Receiving Beyond Remaining Balance**: Attempting to receive more than the unfulfilled PO line quantity. The system enforces the configured company policy: by default, over-receiving is strictly blocked. If a tolerance threshold (e.g., +5%) is enabled in settings, receipts within tolerance are permitted and recorded, while receipts exceeding tolerance are blocked.
- **Unapproved or Inactive UOM Conversions**: A receiver attempts to receive goods in a unit that has no approved conversion factor to the product's base unit, or whose conversion factor has been deactivated. The system blocks the line item immediately.
- **Zero or Fractional Conversion Discrepancies**: Non-integer quantities entered for products that do not allow fractional units (e.g., 2.5 laptops). The system validates the UOM definition: if `allow_fractional = false`, fractional quantities are strictly rejected.
- **Simultaneous Concurrent Receipts**: Two receivers attempt to receive the exact same remaining PO quantity at the same instant from different terminals. Database row-level locking (`FOR UPDATE`) on the PO line ensures the first transaction locks, validates, and posts, while the second transaction fails validation due to exhausted remaining quantity.
- **Concurrent Receipt Posting and Reversal**: A user attempts to reverse a receipt while another user is posting an additional receipt against the same PO. Row-level locks on the parent PO prevent state corruption and recalculate fulfillment accurately in serial order.
- **Price Discrepancy Normalization**: Supplier delivers at 10.00 EUR per Box of 10, while the PO was agreed at 1.00 USD per Piece. Normalization converts both to Base UOM and base currency using exchange rates before evaluating variance.
- **Inspection Rejection of 100% of Goods**: A delivery where all 100 items are rejected at quality inspection. Physical stock is not increased, PO remaining quantity is NOT fulfilled (or remains open depending on vendor return agreement), and the supplier rejection is permanently logged.
- **Reversal of Consumed/Transferred Goods**: A user requests a receipt reversal for 20 units, but 15 units have already been sold via POS. The system checks `available_quantity` in the warehouse/location: since only 5 units are available, the system rejects the reversal to prevent negative inventory.
- **Supplier Deactivation In-Flight**: A supplier is deactivated after a PO is approved but before goods arrive. The system permits receiving existing approved POs to fulfill physical shipments already in transit, but prohibits creating new POs or revising existing ones.
- **Warehouse Assignment Scope Revocation**: A user whose warehouse scope is revoked while they have a draft receipt open. Server-side authorization checks on posting verify the user's active warehouse scope at execution time and reject the operation if unauthorized.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Purchase Orders
- **FR-001**: System MUST support creating Purchase Orders with unique, sequential, human-readable document numbers (e.g., `PO-YYYYMM-XXXXX`).
- **FR-002**: System MUST enforce that each Purchase Order belongs strictly to one company, one supplier, one branch, and one physical warehouse.
- **FR-003**: System MUST support product lines for catalog items with variants as well as catalog items without variants.
- **FR-004**: System MUST store the Purchase UOM, conversion factor to Base UOM, ordered quantity in Purchase UOM, and calculated ordered quantity in Base UOM on every PO line.
- **FR-005**: System MUST automatically retrieve and suggest pre-configured supplier product pricing where available, while permitting authorized users to input negotiated prices.
- **FR-006**: System MUST calculate line-level discounts (percentage or fixed amount), line-level taxes based on product/variant tax configuration, line totals, and document grand totals on the server.
- **FR-007**: System MUST support entering expected delivery dates, payment terms, external supplier reference numbers, and commercial notes.
- **FR-008**: System MUST implement a formal state machine for Purchase Orders: `DRAFT` → `PENDING_APPROVAL` → `APPROVED` / `REJECTED` → `PARTIALLY_RECEIVED` → `FULLY_RECEIVED` → `CLOSED` / `CANCELLED`.
- **FR-009**: System MUST allow editing, adding, and removing lines only while a PO is in `DRAFT` status.
- **FR-010**: System MUST support formal PO revisions post-approval, incrementing the revision number, preserving previous versions, and re-triggering approval for commercial modifications.
- **FR-011**: System MUST permit manual closure or cancellation of unfulfilled or partially fulfilled POs by authorized users, recording mandatory closure reasons.

#### Approvals & Authorization
- **FR-012**: System MUST integrate with the centralized Approval Engine, supporting multi-step approval policies based on PO total value, branch, and warehouse scope.
- **FR-013**: System MUST enforce that users can only view, create, approve, or post documents within their assigned Branch and Warehouse operational scopes.
- **FR-014**: System MUST enforce that approvals, rejections, and returns for correction record the approver user ID, decision timestamp, and decision notes.
- **FR-015**: System MUST enforce granular RBAC permissions for all purchasing actions (`purchasing.po.*`, `purchasing.receive.*`, `purchasing.price.*`, `purchasing.reports.*`, `purchasing.settings.*`).

#### Goods Receiving & UOM Handling
- **FR-016**: System MUST support creating Purchase Receipts referencing an `APPROVED` Purchase Order.
- **FR-017**: System MUST allow multiple partial receipts against a single Purchase Order until all line quantities are fully received or closed.
- **FR-018**: System MUST display ordered quantities, previously received quantities, and remaining unfulfilled quantities for every PO line during receipt creation.
- **FR-019**: System MUST allow the receiver to select an approved Receiving UOM that differs from the Purchase UOM, validating that an active product unit conversion exists.
- **FR-020**: System MUST snapshot the exact conversion factor used at the time of receiving, ensuring historical calculations remain immutable.
- **FR-021**: System MUST calculate all fulfillment tracking and remaining quantities in the product's Base UOM to prevent cross-unit comparison errors.
- **FR-022**: System MUST enforce company over-receiving policies, rejecting receipts exceeding remaining PO quantities unless explicitly authorized within configured tolerance thresholds.

#### Quality Inspection & Classification
- **FR-023**: System MUST identify products requiring mandatory quality inspection based on product catalog configuration and prevent inventory posting until inspection is completed.
- **FR-024**: System MUST allow classifying delivered quantities into:
  - **Accepted**: Eligible for addition to standard sellable inventory.
  - **Damaged Stock**: Physically kept in warehouse but routed to non-sellable Damaged stock status.
  - **Damaged Rejected**: Defective goods rejected back to supplier; zero inventory impact.
  - **Rejected**: Non-compliant goods rejected back to supplier; zero inventory impact.
  - **Quarantine**: Goods held in restricted Quarantine status pending inspection clearance.
- **FR-025**: System MUST enforce the quantity reconciliation constraint on every receipt line: `Received Qty = Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine`.
- **FR-026**: System MUST capture inspection metadata including inspector ID, inspection date, inspection status, reason codes, notes, and document attachments.

#### Batch & Serial Tracking
- **FR-027**: System MUST require capturing batch numbers, manufacture dates, and expiration dates during receiving for items configured with batch tracking.
- **FR-028**: System MUST require registering individual unique serial numbers during receiving for items configured with serial number tracking.
- **FR-029**: System MUST enforce company-wide serial number uniqueness, rejecting duplicate serials across all branches and warehouses.

#### Pricing & Variance
- **FR-030**: System MUST capture the actual supplier delivery price per unit during receiving when it differs from the PO price.
- **FR-031**: System MUST calculate and store price variance (amount and percentage) normalized to Base UOM and base currency.
- **FR-032**: System MUST preserve original PO line prices without automatic modification when supplier price variances occur.
- **FR-033**: System MUST record historical purchase prices by supplier, product, variant, UOM, and date for procurement intelligence.

#### Inventory Engine Integration & Immutability
- **FR-034**: System MUST delegate all inventory balance and ledger modifications to the central Inventory Stock Engine via atomic database transactions.
- **FR-035**: System MUST create positive stock balance and immutable inventory ledger entries for Accepted and Damaged Stock quantities upon receipt posting.
- **FR-036**: System MUST strictly exclude supplier-rejected quantities from stock balances and ledger movements.
- **FR-037**: System MUST use the approved PO unit cost for initial inventory receiving valuation in accordance with the existing Weighted Average Cost policy.
- **FR-038**: System MUST prohibit negative inventory stock balances under all circumstances.
- **FR-039**: System MUST ensure idempotency in receipt posting, preventing duplicate postings from network retries or concurrent submissions.
- **FR-040**: System MUST enforce that posted Purchase Receipts and posted inventory transactions are immutable and cannot be edited or deleted.

#### Reversals & Corrections
- **FR-041**: System MUST support controlled full and partial receipt reversals with mandatory reversal reasons.
- **FR-042**: System MUST validate warehouse stock availability prior to posting a reversal, rejecting any reversal that would cause available or on-hand stock to become negative.
- **FR-043**: System MUST generate compensating negative inventory ledger movements and decrement stock balances upon posting a reversal.
- **FR-044**: System MUST adjust parent PO received quantities and recalculate fulfillment status upon posting a reversal.

#### Reporting & Analytics
- **FR-045**: System MUST provide an interactive Purchasing Dashboard tracking order statuses, pending approvals, overdue deliveries, and receiving throughput.
- **FR-046**: System MUST provide dedicated operational reports: PO Summary, Purchase Receiving Progress, Supplier Delivery Performance, Price Variance Analysis, Damaged & Rejected Goods, and Historical Purchase Pricing.
- **FR-047**: System MUST enforce branch and warehouse data scoping on all dashboard KPIs and report exports.

---

### Key Entities

- **Purchase Order (`purchase_orders`)**:
  - *Represents*: Commercial agreement and commitment to purchase goods from an external supplier.
  - *Key Attributes*: ID, document number, company ID, supplier ID, branch ID, warehouse ID, status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CLOSED`, `CANCELLED`), order date, expected delivery date, currency, exchange rate, subtotal, discount amount, tax amount, grand total, payment terms, reference number, notes, revision number, created by, approved by, approved at, timestamps.
  - *Relationships*: Belongs to Supplier, Branch, Warehouse, Company; has many PO Lines, Approvals, Revisions, Receipts.

- **Purchase Order Line (`purchase_order_lines`)**:
  - *Represents*: Individual product/variant commercial line item within a Purchase Order.
  - *Key Attributes*: ID, PO ID, line number, product ID, variant ID (optional), inventory item ID (optional), purchase UOM ID, conversion factor, ordered quantity (Purchase UOM), ordered base quantity (Base UOM), received base quantity, remaining base quantity, unit price, discount type, discount value, discount amount, tax rate snapshot, tax amount, line total, inspection required flag, status.
  - *Relationships*: Belongs to Purchase Order, Product, Variant, Inventory Item, UOM.

- **Purchase Order Revision (`purchase_order_revisions`)**:
  - *Represents*: Historical version snapshot of a Purchase Order when modified post-approval.
  - *Key Attributes*: ID, PO ID, revision number, snapshot data (full document state), revision reason, created by, created at.
  - *Relationships*: Belongs to Purchase Order.

- **Purchase Receipt (`purchase_receipts`)**:
  - *Represents*: Physical receiving document recording arrival of goods at a warehouse against an approved PO.
  - *Key Attributes*: ID, receipt number, PO ID, supplier ID, branch ID, warehouse ID, status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `POSTED`, `REJECTED`, `CANCELLED`, `REVERSED`), delivery note number, received date, posted date, received by, posted by, inventory transaction reference, total items count, notes, idempotency key, timestamps.
  - *Relationships*: Belongs to Purchase Order, Supplier, Branch, Warehouse; has many Receipt Lines, Inspections, Tracking Items, Reversals.

- **Purchase Receipt Line (`purchase_receipt_lines`)**:
  - *Represents*: Received quantity and classification for a specific PO line.
  - *Key Attributes*: ID, receipt ID, PO line ID, product ID, variant ID (optional), inventory item ID (optional), receiving UOM ID, conversion factor snapshot, received quantity (Receiving UOM), received base quantity (Base UOM), accepted base quantity, damaged stock base quantity, damaged rejected base quantity, rejected base quantity, quarantine base quantity, po unit price, actual supplier price, price variance amount, price variance percentage, destination location ID, damaged location ID, status.
  - *Relationships*: Belongs to Purchase Receipt, PO Line, Product, Variant, Location.

- **Purchase Receipt Inspection (`purchase_receipt_inspections`)**:
  - *Represents*: Quality inspection audit record for a receipt line.
  - *Key Attributes*: ID, receipt line ID, inspector ID, inspection date, inspection status (`PENDING`, `PASSED`, `FAILED`, `CONDITIONALLY_PASSED`), inspected quantity, accepted quantity, rejected quantity, damaged quantity, quarantine quantity, reason code, notes, attachment URLs, timestamps.
  - *Relationships*: Belongs to Purchase Receipt Line.

- **Purchase Receipt Tracking Item (`purchase_receipt_tracking_items`)**:
  - *Represents*: Granular batch or serial tracking details for received inventory items.
  - *Key Attributes*: ID, receipt line ID, inventory item ID, tracking type (`BATCH`, `SERIAL`), serial number, batch number, manufacture date, expiration date, quantity, location ID.
  - *Relationships*: Belongs to Purchase Receipt Line, Inventory Item.

- **Purchase Receipt Reversal (`purchase_receipt_reversals`)**:
  - *Represents*: Formal reversal transaction compensating a previously posted receipt.
  - *Key Attributes*: ID, reversal number, original receipt ID, PO ID, warehouse ID, status (`DRAFT`, `POSTED`), reversal date, reversed by, inventory transaction reference, reversal reason, timestamps.
  - *Relationships*: Belongs to Purchase Receipt, Purchase Order, Warehouse; has many Reversal Lines.

- **Purchase Receipt Reversal Line (`purchase_receipt_reversal_lines`)**:
  - *Represents*: Specific line item quantity reversed.
  - *Key Attributes*: ID, reversal ID, receipt line ID, product ID, variant ID, reversed base quantity, location ID, notes.
  - *Relationships*: Belongs to Purchase Receipt Reversal, Purchase Receipt Line.

- **Purchase Price Variance (`purchase_price_variances`)**:
  - *Represents*: Audit record of discrepancies between PO agreed price and actual supplier delivery price.
  - *Key Attributes*: ID, receipt line ID, PO line ID, supplier ID, product ID, variant ID, po price (base UOM), actual price (base UOM), variance amount, variance percentage, recorded by, recorded at.
  - *Relationships*: Belongs to Supplier, Product, Receipt Line, PO Line.

- **Purchasing Settings (`purchasing_settings`)**:
  - *Represents*: Company-level purchasing configuration rules and tolerances.
  - *Key Attributes*: ID, company ID, po number prefix, receipt number prefix, allow_partial_receiving, over_receiving_policy (`STRICT_PROHIBIT`, `ALLOW_WITHIN_TOLERANCE`), over_receiving_tolerance_percent, default_payment_terms, require_receipt_approval, timestamps.
  - *Relationships*: Belongs to Company.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **Procurement Cycle Velocity**: Authorized users can create, configure lines, and submit a 20-line Purchase Order in under 3 minutes.
- **SC-002**: **Single-Warehouse Integrity**: 100% of Purchase Orders and Receipts strictly enforce single-warehouse allocation, preventing cross-warehouse data pollution.
- **SC-003**: **Zero-Discrepancy Quantity Reconciliation**: 100% of Goods Receipt lines satisfy the mathematical reconciliation identity (`Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine = Total Received`) with 0 unclassified quantity leaks.
- **SC-004**: **Inventory Balance Alignment**: 100% of posted Goods Receipts reflect exact matching increases in `quantity_on_hand` and corresponding immutable ledger records through the central Inventory Stock Engine.
- **SC-005**: **Negative Stock Elimination**: Zero instances of negative stock balances resulting from goods receipts, partial receipts, or receipt reversals.
- **SC-006**: **Zero Duplicate Postings under Concurrency**: Under simulated stress tests with simultaneous duplicate posting requests, exactly 1 posting succeeds and 100% of duplicate attempts are safely rejected by idempotency and row-level locks.
- **SC-007**: **Commercial Price Preservation**: 100% of actual supplier price variances during receiving are recorded without altering baseline approved PO line prices.
- **SC-008**: **Audit Trail Completeness**: 100% of approval decisions, quality inspection classifications, posting events, and receipt reversals capture user identity, timestamps, before/after values, and operational reason codes.
- **SC-009**: **Receiving Throughput**: High-volume receiving screens load PO lines and compute remaining unfulfilled quantities in under 500 milliseconds for orders containing up to 100 line items.
- **SC-010**: **Reversal Stock Safety**: 100% of receipt reversal attempts check real-time stock availability, preventing reversal execution whenever remaining warehouse stock is insufficient.

---

## Assumptions

- **Single-Company ERP Scope**: The application operates in a single-company model (non-multi-tenant); all suppliers, branches, and warehouses belong to this enterprise entity.
- **Company-Wide Suppliers**: Suppliers and supplier catalogs are enterprise-wide master data and are not siloed by branch.
- **Single-Warehouse PO Rule**: Each Purchase Order is strictly bound to exactly one receiving warehouse within one branch; multi-destination procurement requires separate POs.
- **Base UOM as Ground Truth**: All fulfillment calculations, remaining quantity tracking, and stock ledger entries operate strictly in the product's Base Unit of Measurement.
- **Pre-Approved UOM Conversions**: Alternative receiving units must have an existing, active conversion factor configured in the Product Catalog; ad-hoc on-the-fly conversion factors created by warehouse receivers are disallowed.
- **Damaged Stock vs. Supplier Rejection**:
  - `Damaged Stock` is accepted into physical warehouse possession but placed in a dedicated `DAMAGED` non-sellable stock status.
  - `Supplier Rejection` is physically rejected at the loading dock, never enters warehouse inventory, and is logged purely for supplier scorecarding.
- **Inventory Valuation Stability**: The approved Purchase Order unit price is used as the initial inventory receipt cost under the Weighted Average Cost model; supplier price variances are tracked separately for financial audit and future AP invoice matching.
- **Future Accounts Payable Integration**: Supplier Invoices and 3-way matching will be implemented in a subsequent financial module; this purchasing module guarantees immutable foreign keys, stable document numbers, and precise receipt line references for future matching.
- **Strict Role and Scope Authorization**: User operations are restricted by both functional RBAC permissions and physical Branch/Warehouse scope assignments, enforced at both application API and database security layers.
