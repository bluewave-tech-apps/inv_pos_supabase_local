# Feature Specification: Supplier Management Module

**Feature Branch**: `009-supplier-management`  
**Created**: 2026-11-09  
**Status**: Draft  
**Input**: User description: "Phase 7 – Supplier Management Module. Complete, production-ready Supplier Management Module inside an existing Inventory Management, Purchasing, Warehouse, and POS system, supporting supplier registration, classification, contacts, addresses, financial & credit terms, bank accounts, supplier-product relationships, purchase UOMs, historical tiered pricing, document compliance & expiration tracking, approval workflows, performance evaluation (automatic & manual), PO & goods receipt integration, RBAC, and audit trail."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Supplier Registration, Classification & Status Lifecycle (Priority: P1)

As a Purchasing Officer or Vendor Manager, I need to register new suppliers (Company or Individual) with legal credentials, assign them to a category, and guide them through an authorized lifecycle (Draft → Pending Approval → Active → Inactive / Suspended / Blocked), so that only verified, legitimate commercial partners can participate in corporate procurement.

**Why this priority**: Foundational master data capability. No purchasing, pricing, receiving, or contracting can occur without an authorized supplier record with a unique identifier and verified operational status.

**Independent Test**: Can be fully tested by creating a draft supplier profile with unique supplier code, legal name, category, tax ID, and contact data, submitting it for approval, having an authorized manager approve it, and verifying that the supplier status transitions to `Active`, rendering the supplier immediately selectable in new Purchase Orders while blocking unapproved/draft suppliers.

**Acceptance Scenarios**:

1. **Given** an authorized user with supplier creation permissions, **When** they submit a new supplier profile with a unique supplier code, legal name, tax registration number, and business category, **Then** the system creates the supplier in `Draft` status and records an initial audit entry.
2. **Given** a supplier in `Draft` status, **When** the user clicks "Submit for Approval", **Then** the system validates that all mandatory legal and contact fields are populated and transitions the supplier to `Pending Approval`.
3. **Given** a supplier in `Pending Approval` status, **When** an authorized Procurement Approver approves the request, **Then** the supplier status becomes `Active`, an entry is recorded in the status audit log, and the supplier becomes selectable across the purchasing module.
4. **Given** an active supplier with historical Purchase Orders, **When** an administrator requests deactivation, **Then** the system transitions the status to `Inactive`, retains all historical procurement records intact, and prohibits physical record deletion.
5. **Given** an active supplier, **When** compliance violations occur and an authorized manager applies a `Suspended` or `Blocked` status with a mandatory justification, **Then** the system immediately prevents any new Purchase Orders from being initiated for this supplier.

---

### User Story 2 - Supplier Contacts & Multi-Address Directory (Priority: P1)

As a Procurement Specialist or Warehouse Dispatcher, I need to maintain multiple designated contacts (with department, title, email, phone) and categorized business addresses (Head Office, Billing, Delivery, Return) for each supplier, with exactly one primary contact and one primary address per address type, so that communication and physical logistics reach the correct individuals and facilities.

**Why this priority**: Procurement execution and receiving depend on accurate commercial contacts and precise delivery/return locations.

**Independent Test**: Can be fully tested by adding two contacts (assigning one as Primary) and two addresses (one Billing, one Delivery) to a supplier, modifying the primary contact to the second person, and verifying that the system automatically unsets the primary flag on the first contact while maintaining relational integrity.

**Acceptance Scenarios**:

1. **Given** an existing supplier, **When** a user adds a contact person designated as `Primary Contact`, **Then** the system marks that person as primary and unsets the primary status on any previously designated primary contact for that supplier.
2. **Given** a supplier with existing addresses, **When** a user registers a new address categorized as `Delivery Address` and designates it as default, **Then** the system maintains it as the primary delivery location while retaining existing Billing and Head Office addresses.
3. **Given** a contact associated with active purchase communications, **When** the contact is deactivated, **Then** the system marks them as inactive without breaking past message or purchase order reference history.

---

### User Story 3 - Financial Configuration, Credit Management & Bank Account Protection (Priority: P1)

As a Finance Manager or Accounts Payable Specialist, I need to configure supplier payment modes (CASH, CREDIT, BOTH), credit limits, credit payment terms, and encrypted bank accounts, while strictly preventing unauthorized employees from viewing sensitive financial information or committing the company beyond approved credit limits.

**Why this priority**: Essential financial governance and risk mitigation. Exceeding credit limits or exposing confidential banking coordinates creates legal and fiscal liability.

**Independent Test**: Can be fully tested by configuring a supplier with `CREDIT` payment mode, a credit limit of 50,000 and 30-day payment terms, and verifying that warehouse or basic purchasing staff cannot see bank account numbers or credit limit fields, while attempting to create purchase commitments exceeding 50,000 triggers a mandatory financial authorization workflow.

**Acceptance Scenarios**:

1. **Given** a supplier configured with `CASH` payment mode, **When** a purchasing agent attempts to assign credit terms or a credit period, **Then** the system rejects the configuration and requires cash/immediate settlement terms.
2. **Given** a supplier with `CREDIT` payment mode, **When** a finance officer defines a credit limit of 100,000, **Then** the system ensures the credit limit is non-negative and monitors outstanding financial commitments against this limit.
3. **Given** a request to create a Purchase Order whose value causes total outstanding commitments to exceed the approved credit limit, **When** the order is submitted, **Then** the system displays a credit limit warning, flags the order as exceeding the approved credit limit, and routes the Purchase Order into an elevated financial approval workflow requiring sign-off by an authorized financial manager before issuance (or enforces a hard block if strict credit enforcement is enabled).
4. **Given** a user with general purchasing or warehouse permissions, **When** they view the supplier profile, **Then** the system hides bank account numbers, SWIFT/IBAN details, and financial credit limits from their view.
5. **Given** an authorized finance officer adding a supplier bank account, **When** they save the bank account details, **Then** the system protects the sensitive banking coordinates and requires formal secondary verification before the account can be used for automated disbursements.

---

### User Story 4 - Supplier-Product Catalog & Purchasing Units (UOM) Association (Priority: P1)

As a Purchasing Officer or Category Specialist, I need to link products and product variants from the central product catalog to qualified suppliers, specifying supplier-specific SKUs, barcodes, Minimum Order Quantities (MOQ), lead times, and preferred supplier designations, so that buyers know where to procure each item with accurate logistical parameters.

**Why this priority**: Connects the inventory master catalog to external vendor supply chains. Without this mapping, automated reordering, purchase UOM conversions, and supplier ranking are impossible.

**Independent Test**: Can be fully tested by mapping Product A (with Variant Red) to Supplier S1 using Purchase UOM "Box of 24" with MOQ of 5 Boxes and Lead Time of 7 days, designating S1 as Preferred Supplier, and verifying that another supplier S2 can also supply Product A with different UOM and lead times without conflict.

**Acceptance Scenarios**:

1. **Given** an existing product from the central Product Catalog, **When** an authorized user links it to a supplier, **Then** the system validates that the product exists and that any selected variant belongs to that product.
2. **Given** a product-supplier mapping, **When** the user assigns a purchasing unit of measure, **Then** the system validates that an approved conversion exists between the selected purchase unit and the product's base inventory unit.
3. **Given** multiple suppliers offering the same product, **When** a user designates Supplier S1 as the `Preferred Supplier`, **Then** the system assigns the preferred designation to S1 and ensures that purchasing suggestions automatically default to S1.
4. **Given** an attempt to link the exact same supplier, product, and variant combination a second time, **Then** the system rejects the duplicate mapping with an explanatory message.

---

### User Story 5 - Historical Supplier Pricing & Quantity-Based Price Breaks (Priority: P1)

As a Procurement Negotiator or Purchasing Manager, I need to maintain effective-dated supplier pricing schedules with volume-based price tiers (e.g., 1-49 units @ $100, 50-99 units @ $95, 100+ units @ $90) for specific currencies, so that purchase orders automatically reflect valid negotiated contractual prices without altering historical orders or retail POS prices.

**Why this priority**: Core commercial pricing accuracy. Eliminates manual price entry errors on purchase orders and protects financial margins while preserving an immutable history of price agreements.

**Independent Test**: Can be fully tested by creating a price schedule for Product P1 from Supplier S1 effective from Jan 1 to Dec 31 with three quantity tiers, verifying that a draft PO for 60 units automatically applies $95, an order for 120 units applies $90, and modifying the price schedule today does not change past approved POs or retail selling prices in POS.

**Acceptance Scenarios**:

1. **Given** an active supplier-product relationship, **When** an authorized user inputs a pricing agreement with valid start and end dates and quantity tiers, **Then** the system verifies that unit prices are strictly positive and quantity tiers do not overlap.
2. **Given** an existing price agreement, **When** a user attempts to create a new price schedule that overlaps in date range and currency for the same supplier-product, **Then** the system detects the date collision and prevents saving until resolved.
3. **Given** an approved Purchase Order created under a previous price schedule, **When** a new supplier price is approved or an old price expires, **Then** the historical Purchase Order retains its original contracted unit price without modification.
4. **Given** an update to a supplier's purchase price, **When** the change is saved, **Then** the system leaves retail selling prices and POS price lists unaffected.
5. **Given** a user without price approval permissions, **When** they create a new price schedule, **Then** the schedule enters `Pending Approval` and cannot be applied to purchase orders until approved by an authorized manager.

---

### User Story 6 - Supplier Compliance Documents & Expiration Alerting (Priority: P2)

As a Vendor Compliance Officer or Procurement Auditor, I need to upload, categorize, verify, and monitor legal compliance documents (Commercial Registration, Tax Card, Quality Certificate, Import License, Contracts) with explicit expiration dates, receiving proactive alerts at 30, 7, and 1 day prior to expiration, so that business operations remain fully compliant with statutory and corporate standards.

**Why this priority**: Legal and operational risk mitigation. Operating with expired commercial licenses or missing tax cards exposes the enterprise to severe regulatory fines and halted shipments.

**Independent Test**: Can be fully tested by uploading a Tax Certificate with an expiration date 10 days in the future, verifying that the system generates a 7-day expiration alert, allows a compliance manager to review and mark the document as `Verified`, and flags missing mandatory documents on the supplier profile.

**Acceptance Scenarios**:

1. **Given** a supplier profile, **When** an authorized user uploads a required document (e.g., Commercial Registration) with an expiration date and document reference number, **Then** the system stores the file in secure private storage and records the document in `Pending Verification` status.
2. **Given** a pending document, **When** a Compliance Auditor verifies the legal certificate, **Then** the system records the verifier's identity, timestamp, and marks the document as `Verified`.
3. **Given** a verified document whose expiration date reaches 30 days, 7 days, and 1 day thresholds, **When** the daily compliance audit process runs, **Then** the system generates targeted notifications to procurement managers without duplicate alerts.
4. **Given** a mandatory compliance document that passes its expiration date without renewal, **When** the expiration occurs, **Then** the system automatically transitions the document status to `Expired`, flags the supplier's compliance status as `Non-Compliant`, generates urgent alerts to procurement managers, and blocks the creation or approval of new Purchase Orders for this supplier after any configured grace period expires while permitting in-flight warehouse receipts on existing approved orders.
5. **Given** an existing document, **When** a renewed version is uploaded, **Then** the system archives the previous document in the audit history rather than overwriting it.

---

### User Story 7 - Centralized Approval Workflow & Separation of Duties (Priority: P1)

As a Governance Controller or Operations Director, I need all critical supplier lifecycle events (new supplier activation, bank account modifications, credit limit adjustments, price schedule changes, supplier suspension, and manual evaluation sign-offs) to route through a formal approval workflow that strictly prevents users from approving their own submissions.

**Why this priority**: Fundamental internal control and fraud prevention. Separation of duties ensures no single individual can unilaterally register a vendor, set bank accounts, and approve purchasing terms.

**Independent Test**: Can be fully tested by submitting a bank account change as Purchasing Officer User A, logging in as User A to attempt approving the request (verifying the system blocks the approval), then logging in as Finance Approver User B to approve the change, verifying that the change is applied only upon User B's approval.

**Acceptance Scenarios**:

1. **Given** any supplier action requiring authorization (e.g., bank account change or new supplier onboarding), **When** a user submits the request, **Then** the request enters the centralized approval queue with the requester's identity, timestamp, and request payload.
2. **Given** a pending approval request, **When** the person who created the request attempts to execute the approval action, **Then** the system blocks the action and enforces separation of duties.
3. **Given** an authorized approver reviewing a pending request, **When** they reject the request with a mandatory rejection explanation, **Then** the system updates the request status to `Rejected`, notifies the requester, and leaves the supplier's active master data unchanged.
4. **Given** an approved request, **When** the approver confirms, **Then** the system commits the requested data changes, logs the approver details and timestamp, and notifies relevant stakeholders.

---

### User Story 8 - Automated & Manual Supplier Performance Evaluation (Priority: P2)

As a Procurement Director or Vendor Performance Manager, I need to evaluate suppliers using both objective automated scorecards (derived from on-time delivery rates, quality acceptance rates from goods receipts, order fulfillment ratios, and price competitiveness) and subjective manual periodic evaluations, so that the enterprise continuously optimizes its vendor base.

**Why this priority**: Strategic procurement optimization. Identifying underperforming suppliers prevents production bottlenecks, inventory shortages, and excessive quality rejections.

**Independent Test**: Can be fully tested by generating an automatic scorecard for a supplier based on the last 10 goods receipts (e.g., 90% on-time, 95% quality accepted, 100% fulfillment), verifying the weighted composite score matches business formulas, and submitting a complementary manual evaluation with supporting review notes for approval.

**Acceptance Scenarios**:

1. **Given** a supplier with completed Purchase Orders and Goods Receipts, **When** an automated evaluation is calculated, **Then** the system measures:
   - On-Time Delivery = (On-time eligible deliveries / Total eligible deliveries) * 100 (30% weight)
   - Quality Rate = (Accepted quantity / Total received quantity) * 100 (30% weight)
   - Order Fulfillment = (Accepted quantity / Due ordered quantity) * 100 (20% weight)
   - Price Competitiveness = Normalized price comparison against market/alternate vendors (10% weight)
   - Lead Time Performance = Actual vs. agreed lead time delivery delta (10% weight)
2. **Given** orders that are cancelled or where delivery dates have not yet arrived, **When** the evaluation engine computes metrics, **Then** the system excludes these orders from fulfillment and on-time calculations.
3. **Given** an authorized manager conducting a periodic supplier review, **When** they fill out configured evaluation criteria, assign scores, add comments, and attach evaluation documents, **Then** the system creates a formal evaluation record and routes it for review.
4. **Given** an approved manual evaluation, **When** saved, **Then** the system stores the evaluation as an immutable historical snapshot, preventing any retro-active alterations.

---

### User Story 9 - Purchase Order & Goods Receipt Integration (Priority: P1)

As a Purchasing Officer or Warehouse Receiving Clerk, I need seamless bidirectional integration between the Supplier Module and procurement transactions, such that active suppliers automatically populate purchasing defaults, while receiving inspections and delivery timestamps feed directly into supplier history without allowing the supplier module to modify physical stock balances.

**Why this priority**: Operational continuity and data integrity. Purchasing and receiving are the primary operational touchpoints for suppliers; inventory balances must remain governed solely by the central stock engine.

**Independent Test**: Can be fully tested by creating a Purchase Order for an active supplier, verifying that default currency, payment terms, and negotiated supplier UOM prices auto-populate, receiving goods at the warehouse, and confirming that the supplier profile's transaction history updates automatically while stock balance updates remain strictly controlled by the goods receipt posting engine.

**Acceptance Scenarios**:

1. **Given** a user initiating a Purchase Order, **When** they search for suppliers, **Then** the system displays only suppliers in `Active` status and automatically populates default currency, payment terms, and preferred contact info.
2. **Given** a supplier whose status transitions to `Suspended` or `Blocked`, **When** the transition is confirmed, **Then** for `Suspended` suppliers, new Purchase Order creation is blocked and pending draft orders are placed on hold while existing approved orders may still be received at warehouse docks; for `Blocked` suppliers, new Purchase Order creation is blocked, open orders are frozen on blocked hold, and warehouse goods receiving is strictly prohibited without executive override.
3. **Given** physical goods received and inspected at a warehouse, **When** the Goods Receipt is posted to inventory, **Then** the system records the delivery timeliness and accepted/rejected quantities into the supplier's operational history without the supplier module executing any direct inventory ledger entries.
4. **Given** a user with global supplier viewing permissions but restricted to Branch B1, **When** they view a supplier profile, **Then** they can view the supplier's global master data, but transaction tabs (Purchase Orders, Receipts) display only records within their authorized branch/warehouse scope.

---

### User Story 10 - Comprehensive Supplier Reporting, Analytics & Data Export (Priority: P3)

As a Procurement Analyst or Executive Auditor, I need access to supplier performance reports, spend analysis, document compliance matrices, and historical audit trails with export capabilities (Excel, CSV, PDF), so that corporate leadership has complete transparency over supply chain reliability and regulatory compliance.

**Why this priority**: Business intelligence, vendor negotiations, and statutory audit readiness.

**Independent Test**: Can be fully tested by generating a Supplier Spend and Performance report filtering by date range, category, and minimum score, verifying that summary statistics accurately reflect transactional records, and exporting the dataset to a downloadable spreadsheet.

**Acceptance Scenarios**:

1. **Given** a user with reporting permissions, **When** they access the Supplier Analytics dashboard, **Then** the system displays key performance indicators: total spend, active vs. inactive suppliers, expiring document counts, average evaluation scores, and top-performing vendors.
2. **Given** a generated supplier report, **When** the user applies filters for category, payment mode, or status and clicks "Export", **Then** the system exports the exact filtered dataset in accordance with export permissions.
3. **Given** any modification to supplier master data, financial terms, or status, **When** an auditor inspects the Activity History tab, **Then** the system displays an immutable audit trail showing the user, timestamp, prior value, new value, and change justification.

---

### Edge Cases

- **Duplicate Supplier Identification**: When a user attempts to register a supplier with a tax number or commercial registration number that already exists for another supplier in the company, the system flags the collision and requires explicit administrative confirmation or blocks creation to prevent duplicate vendor accounts.
- **Supplier Code Re-use**: Supplier codes must remain permanently unique; a deleted or archived supplier code can never be assigned to a new vendor.
- **Concurrent Price Agreement Updates**: If two procurement officers attempt to update pricing for the same supplier-product simultaneously, the system uses optimistic locking to reject the second update with a conflict notification, prompting a reload.
- **Zero-Order Supplier Scorecards**: When an automatic performance evaluation is requested for a newly active supplier with fewer orders than the configured minimum threshold (`suppliers.evaluation_min_orders`), the system indicates "Insufficient Transaction History" rather than displaying a false zero score.
- **Foreign Currency Price Fluctuation**: When a supplier offers pricing in a foreign currency, purchase order calculations preserve the original supplier currency and convert to the company base currency using the active exchange rate at the time of order creation without altering the supplier's contracted foreign price.
- **Physical Document Deletion Prevention**: When a compliance document is replaced or revoked, the uploaded file and verification record are retained in secure storage for legal auditability; physical deletion is prohibited for audited records.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Supplier Core & Lifecycle Management
- **FR-01**: The system MUST support registering suppliers with unique supplier code, commercial name, legal name, supplier type (Company or Individual), category, tax registration number, commercial registration number, country, website, email, phone, default currency, default payment terms, and operational notes.
- **FR-02**: The system MUST enforce the supplier lifecycle: `Draft` → `Pending Approval` → `Active` → `Inactive` / `Suspended` / `Blocked`.
- **FR-03**: The system MUST ensure that only suppliers in `Active` status can be selected when creating new Purchase Orders.
- **FR-04**: The system MUST record every status transition in an immutable status history containing the actor, timestamp, prior status, new status, and mandatory transition reason.
- **FR-05**: The system MUST prohibit the physical deletion of any supplier record that has associated transactional history (Purchase Orders, Goods Receipts, Price Agreements, or Inventory movements).
- **FR-06**: The system MUST provide comprehensive search, multi-parameter filtering (by status, category, supplier type, payment mode, currency), sorting, and server-side pagination for the supplier catalog.

#### Contact & Address Management
- **FR-07**: The system MUST allow multiple contact persons per supplier, capturing full name, job title, department, email, telephone, mobile, and active status.
- **FR-08**: The system MUST enforce that exactly one active contact per supplier is designated as the `Primary Contact`.
- **FR-09**: The system MUST support multiple addresses per supplier categorized into `Head Office`, `Billing Address`, `Delivery Address`, and `Return Address`.
- **FR-10**: The system MUST enforce that exactly one address per address type can be designated as the default address.

#### Financial & Banking Management
- **FR-11**: The system MUST support three distinct payment modes: `CASH`, `CREDIT`, and `BOTH`.
- **FR-12**: The system MUST prohibit the assignment of credit payment terms or credit periods to suppliers configured with `CASH` payment mode.
- **FR-13**: The system MUST enforce that credit limits and credit periods are non-negative numeric values.
- **FR-14**: The system MUST calculate current credit exposure based on actual unpaid financial commitments (approved purchase orders and unbilled receipts) rather than simple document counts.
- **FR-15**: When a proposed Purchase Order causes the supplier's credit limit to be exceeded, the system MUST display a credit limit warning, require explicit justification, and route the order to an elevated financial approval workflow requiring sign-off by an authorized financial manager (or enforce a strict hard block if configured in company settings).
- **FR-16**: The system MUST support multiple bank accounts per supplier, capturing bank name, account holder, account number, IBAN, SWIFT code, currency, and verification status.
- **FR-17**: The system MUST protect sensitive bank account coordinates and restrict visibility solely to users with explicit financial/banking permissions.

#### Supplier Products & Pricing Management
- **FR-18**: The system MUST maintain a many-to-many relationship between suppliers and products/variants from the central product catalog, capturing supplier SKU, supplier barcode, purchase UOM, Minimum Order Quantity (MOQ), and standard lead time in days.
- **FR-19**: The system MUST ensure that purchasing units of measure belong to the central unit management system and possess a valid conversion factor to the product's base inventory unit.
- **FR-20**: The system MUST allow defining one `Preferred Supplier` per product or product variant.
- **FR-21**: The system MUST maintain historical pricing schedules with effective date ranges (`Valid From` and `Valid To`), currency, active status, and audit timestamps.
- **FR-22**: The system MUST prevent overlapping effective date ranges for the same supplier, product, variant, and currency.
- **FR-23**: The system MUST support quantity-based price breaks (tiered pricing) with contiguous, non-overlapping minimum and maximum quantity ranges.
- **FR-24**: The system MUST ensure that changes to supplier purchasing prices never modify historical, approved Purchase Orders, nor automatically adjust POS selling prices or retail price lists.

#### Document Compliance & Expiration Alerts
- **FR-25**: The system MUST support uploading, storing, and tracking compliance documents across configurable document types (Commercial Registration, Tax Card, Tax Certificate, Import License, Quality Certificate, Contracts, Bank Certificates).
- **FR-26**: The system MUST track document issue dates, expiration dates, and verification statuses (`Pending Verification`, `Verified`, `Rejected`, `Expired`).
- **FR-27**: The system MUST generate automated alerts for expiring documents at 30 days, 7 days, 1 day prior to expiration, and upon expiration, ensuring idempotent delivery without duplicate spam.
- **FR-28**: When a mandatory compliance document expires, the system MUST automatically transition the document to `Expired`, mark the supplier's compliance status as `Non-Compliant`, dispatch advance and expiration alerts, and block the creation and approval of new Purchase Orders for this supplier after any configured grace period expires while permitting warehouse receipts on previously approved orders.

#### Approval Workflow & Separation of Duties
- **FR-29**: The system MUST route critical supplier operations (New Supplier Onboarding, Status Reactivation, Bank Account Changes, Credit Limit Adjustments, Price Schedule Approvals, and Suspensions) through the centralized approval system.
- **FR-30**: The system MUST enforce separation of duties such that the user who creates or requests a supplier change is prohibited from approving their own request.
- **FR-31**: The system MUST maintain a complete approval log recording the requester, approver, request payload, approval/rejection decision, decision notes, and exact timestamps.

#### Performance Evaluation & Scorecards
- **FR-32**: The system MUST calculate automated performance scorecards based on goods receiving history, computing: On-Time Delivery (30%), Quality Rate (30%), Order Fulfillment (20%), Price Competitiveness (10%), and Lead Time Performance (10%).
- **FR-33**: The automated evaluation MUST exclude cancelled orders and orders whose agreed delivery dates have not yet matured.
- **FR-34**: The system MUST support structured manual evaluations, allowing authorized evaluators to score configured qualitative criteria, record evaluator commentary, attach evidence, and submit for management sign-off.
- **FR-35**: Completed manual and automated evaluations MUST be preserved as immutable historical records.

#### Purchasing & Inventory Integration Safety
- **FR-36**: The Supplier Module MUST NOT directly manipulate warehouse stock balances or write directly to the inventory ledger; all stock movements must flow strictly through the central Inventory Stock Engine upon Goods Receipt posting.
- **FR-37**: When a supplier is marked `Suspended` or `Blocked`, the system MUST enforce the policy: for `Suspended` suppliers, new PO creation is blocked and draft orders are placed on hold while existing approved POs permit warehouse receiving; for `Blocked` suppliers, new PO creation is blocked, open POs are frozen on blocked hold, and warehouse receiving is strictly prohibited without executive override.

#### RBAC, Scope & Auditability
- **FR-38**: Access to supplier resources MUST be governed strictly by granular permissions under the `suppliers.<resource>.<action>` taxonomy, enforcing that explicit Deny overrides Grant.
- **FR-39**: Suppliers MUST be scoped globally at the company level, while transactional views (Purchase Orders, Receipts) must respect the active user's assigned branch and warehouse permissions.
- **FR-40**: Every create, update, status change, and approval action MUST generate an immutable audit log entry capturing actor, timestamp, changed attributes, and change reason.

---

### Key Entities *(include if feature involves data)*

- **Supplier**: Central master record representing an external vendor or partner. Holds company ID, unique code, legal and commercial names, supplier type, category, tax/commercial registration numbers, default currency, default payment terms, payment mode, credit limit, credit period, lifecycle status, overall rating, and administrative notes.
- **Supplier Category**: Classification entity for grouping suppliers by industry or commodity (e.g., Raw Materials, Packaging, Logistics, IT Equipment).
- **Supplier Contact**: Representative associated with a supplier. Holds name, job title, department, email, direct phone, mobile, primary designation, and active flag.
- **Supplier Address**: Physical or billing location associated with a supplier. Categorized into Head Office, Billing, Delivery, or Return, with address lines, postal code, city, country, and default designation.
- **Supplier Financial Settings**: Extended financial parameters governing credit limits, credit terms, partial payment permissions, credit rating, and financial exposure status.
- **Supplier Bank Account**: Encrypted banking details including bank name, account holder, account number, IBAN, SWIFT code, currency, primary status, and verification state.
- **Supplier Product**: Association linking a supplier to a product and optional variant from the central catalog. Defines supplier SKU, barcode, purchase UOM, Minimum Order Quantity (MOQ), standard lead time, and preferred supplier status.
- **Supplier Product Price**: Effective-dated pricing agreement for a supplier-product relationship. Defines start and end dates, currency, active status, approval state, and creator/approver references.
- **Supplier Price Break**: Quantity-tier pricing line associated with a price agreement. Specifies minimum quantity, maximum quantity, and discounted unit price.
- **Supplier Document**: Compliance certificate or legal contract file. Captures document type, document number, secure storage location, issue date, expiration date, verification status, verifier details, and reminder schedule.
- **Supplier Document Alert**: Tracking entity for scheduled and delivered expiration notifications, recording target alert dates, delivery timestamps, delivery status, and retry attempts.
- **Supplier Evaluation**: Performance review record (automated or manual). Holds evaluation period, overall score, grade, evaluator reference, approval state, and evaluation notes.
- **Supplier Evaluation Item**: Individual scoring line within an evaluation linked to a specific criterion (e.g., On-Time Delivery, Quality, Communication) with weight and awarded score.
- **Supplier Status History**: Immutable audit log of all lifecycle transitions. Captures supplier ID, old status, new status, reason, actor, and transition timestamp.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authorized procurement officers can complete and submit a new supplier profile with contact and legal information in under 3 minutes.
- **SC-002**: 100% of newly registered suppliers, bank account modifications, and price changes require authorized approval before taking operational effect in purchasing.
- **SC-003**: The system prevents 100% of attempts by unauthorized non-financial personnel to view sensitive banking coordinates or financial credit limits.
- **SC-004**: During Purchase Order creation, valid supplier contract prices and volume tiers are resolved and auto-populated in under 500 milliseconds.
- **SC-005**: 100% of expiring compliance documents generate automated advance notifications at the 30-day, 7-day, and 1-day thresholds with zero duplicate alert deliveries.
- **SC-006**: Automated supplier scorecard calculations accurately process goods receiving and inspection history in under 2 seconds for suppliers with over 500 annual transactions.
- **SC-007**: Separation of duties is strictly enforced with 0% allowance for self-approval of supplier onboarding, banking details, or pricing submissions.
- **SC-008**: 0% regression or modification to historical Purchase Orders, retail POS prices, or direct inventory ledger balances when supplier prices or master data change.

---

## Assumptions

1. **Single-Company Architecture**: The system operates for a single enterprise; suppliers are global across all company branches and do not require multi-tenant isolation.
2. **Centralized Master Data**: Product catalogs, product variants, units of measurement, unit conversions, currencies, and payment terms already exist and are strictly referenced without duplicate entity creation.
3. **Inventory Isolation**: Physical stock balances and inventory ledgers are updated exclusively by the central Inventory Stock Engine upon Goods Receipt posting; the Supplier Module contains zero direct inventory write operations.
4. **Separation of Duties Default**: By default, corporate policy prohibits users from approving their own supplier onboarding, price revisions, or bank account requests.
5. **Private Document Storage**: Document attachments are stored in secure private object storage and accessed only via short-lived authorized URLs; no public URLs are exposed.
6. **Notification System**: Expiration notifications will leverage the existing background job scheduler and notification system rather than relying on client-side browser timers.
7. **Exchange Rates**: Currency conversions for supplier price comparisons or foreign currency purchase orders utilize the central currency exchange rate table active on the transaction date.
8. **UI Consistency**: Supplier screens will adhere to the existing web application UI guidelines (responsive layout, tabbed profiles, searchable tables, shadcn/ui components, and Lucide icons).
