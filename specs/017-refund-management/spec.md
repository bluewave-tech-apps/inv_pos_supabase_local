# Feature Specification: Refund Management Module

**Feature Branch**: `017-refund-management`  
**Created**: 2026-11-15  
**Status**: Draft  
**Input**: User description: "Enterprise Refund Management Module covering Management and POS refund workflows, approvals, physical return inspection and split inventory dispositions, financial refund payment processing and retries, role-based access control and data security, auditability, notifications, and reporting"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Search Eligible Sales and Create Accurate Refund Requests (Priority: P1)

As a Refund Officer in the Management portal or a Cashier at a POS terminal, I need to search for an original sales invoice or sales order, view eligible items with their original sold prices, discounts, promotions, taxes, and previously refunded quantities, select full or partial quantities with refund reasons, and submit a refund request, so that customers receive accurate refunds while original invoices remain unmodified and over-refunding is prevented.

**Why this priority**: Accurate lookup, historical snapshot calculation, and cumulative refundable-quantity protection form the foundation of all refund operations across both Management and POS entry points.

**Independent Test**: Can be fully tested by locating a completed invoice with multiple items, creating a partial refund request for a subset of items and quantities, verifying that calculated amounts match the original sale's unit price, allocated discounts, promotions, and taxes, and confirming that subsequent lookup shows reduced remaining refundable quantities.

**Acceptance Scenarios**:

1. **Given** an eligible completed sales invoice with multiple items, **When** an authorized employee searches by invoice number, receipt number, or customer information, **Then** the system displays the original invoice details, line items, original unit prices, discounts, taxes, previously refunded quantities, and remaining refundable quantities.
2. **Given** an original sales invoice where 2 of 5 units of an item were previously refunded, **When** an employee attempts to create a refund request for 4 units of that item, **Then** the system rejects the request with a clear validation message indicating only 3 units remain refundable.
3. **Given** an item whose current catalog selling price has increased or decreased since the original sale, **When** a refund request is calculated, **Then** the system calculates the refund strictly from the original sale's frozen price, discount, promotion allocation, tax, currency, and exchange rate snapshots.
4. **Given** an invoice containing items purchased under a multi-item promotion (such as Buy One Get One or a bundle discount) or an order-level discount, **When** one or more items are selected for partial refund, **Then** the system adjusts the refundable amount according to the original promotion allocation and company return policy rather than refunding an unadjusted standalone selling price.
5. **Given** two employees opening the same invoice simultaneously and attempting to refund the same remaining item quantity, **When** both submit their requests, **Then** only the valid remaining quantity is accepted and the conflicting request fails cleanly without exceeding the original sold quantity.

---

### User Story 2 - Configurable Policy Validation and Multi-Level Approval Workflow (Priority: P1)

As a Branch Manager or Finance Supervisor, I need refund requests that breach return-period rules, value thresholds, reason rules, or exception policies to automatically require authorized approval—including multi-level approval when configured—so that financial risk and policy exceptions are tightly controlled without blocking routine low-risk refunds.

**Why this priority**: Preventing unauthorized refunds, self-approvals, and silent policy overrides is critical for financial governance before any money or inventory moves.

**Independent Test**: Can be tested independently by configuring a refund policy with an auto-approval limit and self-approval restriction, submitting one refund below the threshold (auto-approved or eligible to proceed) and another above the threshold or outside the return window (routed to pending approval), and verifying that only an authorized different manager can approve or reject it with recorded decision history.

**Acceptance Scenarios**:

1. **Given** a company refund policy defining a maximum auto-approval refund amount and return window, **When** an employee submits a refund exceeding the threshold or return window, **Then** the system transitions the refund to an approval-pending state and prevents payment or restocking until approved.
2. **Given** a policy prohibiting self-approval, **When** the employee who created a refund request attempts to approve it—even if they hold approval permissions—**Then** the system blocks the approval action and records the restriction.
3. **Given** a refund request awaiting approval, **When** an authorized manager reviews the policy checks, calculated breakdown, and attachments, and approves or rejects the request with comments, **Then** the system records the approval level, decision, approver identity, timestamp, and updates the refund status accordingly.
4. **Given** a multi-level approval rule for high-value or exceptional refunds, **When** Level 1 approves the request, **Then** the refund advances to the next required approval level rather than becoming fully approved until all required levels approve.

---

### User Story 3 - Integrated POS Refund and Cash Register Session Workflow (Priority: P1)

As a Cashier or Senior Cashier operating an active POS terminal, I need a streamlined POS refund workflow powered by the same refund domain rules as the Management portal, so that I can process eligible counter returns quickly, trigger supervisor approval when required, record cash outflows accurately against my open cash register session, and print a localized refund receipt.

**Why this priority**: Counter returns are a high-frequency daily retail operation; unifying POS with the shared refund rules eliminates calculation drift and cash drawer discrepancies.

**Independent Test**: Can be tested independently by opening an authorized POS terminal and cash register session, looking up a completed POS invoice, processing an eligible cash refund within cashier limits, verifying that the cash register session records the cash outflow in closing calculations, and printing a localized refund receipt.

**Acceptance Scenarios**:

1. **Given** an authorized cashier with an open cash register session on an active POS terminal, **When** the cashier initiates a POS refund for an eligible invoice and selects cash as the refund method, **Then** the system validates the open session, processes the refund through the shared domain rules, records a cash-out movement linked to the refund and session, and updates expected closing cash totals.
2. **Given** a cashier whose POS cash register session is closed or assigned to a different terminal/employee, **When** the cashier attempts to process a cash refund, **Then** the system blocks the cash refund and requires an eligible open session.
3. **Given** a POS refund that exceeds the cashier's authorized refund limit or violates a return window, **When** the cashier submits the refund, **Then** the POS workflow prompts for authorized supervisor/manager approval rather than silently allowing an override.
4. **Given** a completed POS refund, **When** the refund finishes processing, **Then** the system generates a printable localized refund receipt referencing both the refund number and the original invoice number.

---

### User Story 4 - Physical Return Receiving, Inspection, and Split Inventory Dispositions (Priority: P2)

As an Inventory Officer or Warehouse Manager, I need to receive physically returned items at a designated warehouse, inspect their condition (including serial numbers, batches, and expiry dates), and split returned quantities across multiple inventory dispositions (such as restock, quarantine, damaged, scrap, return to supplier, or hold), so that unsaleable goods never re-enter available stock and every stock change flows exclusively through the official inventory movement ledger.

**Why this priority**: Separating physical return inspection from refund creation and payment ensures inventory accuracy and prevents damaged or uninspected goods from being resold.

**Independent Test**: Can be tested independently by taking an approved refund requiring physical return of 5 units, receiving the items at a designated returns warehouse, inspecting them, splitting the disposition into 3 restockable, 1 quarantine, and 1 damaged units, and verifying that three corresponding inventory movements are created with zero duplicate postings and only the 3 restockable units increase saleable stock.

**Acceptance Scenarios**:

1. **Given** an approved refund requiring physical return, **When** an Inventory Officer records receipt of the returned items at a selected receiving warehouse (store, branch, central, or returns warehouse), **Then** the return inventory status updates independently without immediately adding quantities to saleable stock.
2. **Given** 5 returned units of a product undergoing inspection, **When** the Inventory Officer records inspection notes, item conditions, and splits the quantity into 3 Restock, 1 Quarantine, and 1 Damaged across designated warehouse locations, **Then** the system validates that total disposed quantities do not exceed received quantities and triggers the corresponding official inventory movements.
3. **Given** a product tracked by serial number or batch/expiry, **When** the Inventory Officer records receipt and inspection, **Then** the system validates the returned serial numbers or batch/expiry records against the original sale/inventory tracking rules before allowing disposition posting.
4. **Given** an inventory disposition that has already posted its official inventory movement, **When** a duplicate posting request is submitted, **Then** the system prevents creating a second inventory movement for the same disposition.

---

### User Story 5 - Financial Refund Execution, Split Payments, Attempts, and Retries (Priority: P2)

As a Finance Officer or authorized POS operator, I need to execute financial refunds across supported payment methods (cash, card, wallet, bank transfer, store credit, or original payment method—including split refund payments), preserve an immutable log of every gateway attempt, safely retry failed payments without duplicate payouts, and create separate financial reversal/refund transactions, so that customer payouts are reliable, reconcilable, and auditable.

**Why this priority**: External payment gateways can fail or time out asynchronously; isolating payment execution with idempotency, attempt history, and safe retries prevents double refunds and unrecorded payouts.

**Independent Test**: Can be tested independently by processing an approved refund via card payment where the first provider attempt fails, verifying the refund payment status becomes Failed with Attempt #1 logged, triggering an authorized retry where Attempt #2 succeeds, and verifying that exactly one completed refund payment and corresponding financial transaction are recorded.

**Acceptance Scenarios**:

1. **Given** an approved refund eligible for financial settlement, **When** an authorized employee initiates refund payment matching or splitting across allowed payment methods, **Then** the system validates that total refund payments do not exceed the approved refund amount or eligible captured payment amount and links original payment references where applicable.
2. **Given** an external payment provider failure or timeout during refund execution, **When** the provider rejects or fails the request, **Then** the system preserves the failed attempt details (error code, message, timestamp), sets the payment status to Failed without reporting it as refunded, and keeps the refund eligible for an authorized retry.
3. **Given** a failed refund payment record, **When** a Finance Officer or authorized user triggers a payment retry, **Then** the system appends a new attempt record, executes safely without duplicating completed payouts, and upon confirmation updates payment status to Refunded, records the financial refund transaction, and advances the overall refund status.
4. **Given** repeated refund payment submission requests carrying the same idempotency identifier, **When** processed concurrently or sequentially, **Then** the system executes at most one refund payment operation and returns the consistent outcome.
5. **Given** a policy-permitted refund whose financial payment completes before physical return processing finishes (or vice versa), **When** payment succeeds while inventory disposition is still pending, **Then** the system displays independent payment (`Refunded`) and inventory (`Disposition Pending` / `Inspection Pending`) statuses and marks the overall refund `Partially Completed` until all required tracks finish.

---

### User Story 6 - Exchanges, Order Cancellations, and Authorized Policy Exceptions (Priority: P2)

As a Refund Officer, Branch Manager, or Cashier, I need to process product exchanges (by linking a refund workflow to a separate replacement sale), order cancellation refunds, refunds without physical return, and refunds without an original invoice when authorized, so that real-world customer service scenarios are handled seamlessly within policy and audit controls.

**Why this priority**: Retail and omnichannel operations frequently encounter damaged-in-transit claims, exchange requests, pre-fulfillment order cancellations, and lost receipts that require structured, auditable exception paths rather than ad-hoc manual adjustments.

**Independent Test**: Can be tested independently by (a) executing an exchange that creates a linked replacement sale and computes net payable/refundable difference without altering the original invoice, and (b) executing a refund without physical return requiring special manager approval and completing payment with zero inventory return movements generated.

**Acceptance Scenarios**:

1. **Given** a customer returning an eligible item in exchange for a replacement product, **When** an employee processes an Exchange refund, **Then** the original invoice remains unchanged, a refund record is created for the returned item, a separate replacement sale is created and linked, and only the net difference is collected from or refunded to the customer.
2. **Given** an eligible sales order cancelled before full fulfillment, **When** an Order Cancellation refund is initiated, **Then** the system calculates the applicable financial reversal for captured payments and processes the refund without generating erroneous physical return receipts for unshipped goods.
3. **Given** a defective or damaged-in-transit claim eligible for Refund Without Physical Return, **When** an authorized employee creates the request, **Then** the system enforces special approval requirements, completes financial settlement upon approval, generates zero inventory return movements, and flags the exception in audit logs.
4. **Given** a customer requesting a refund without an original invoice or receipt, **When** an employee holds the required exception permission and policy allows it, **Then** the system records the exception justification, enforces stricter approval/limit rules, and processes the refund with full audit visibility.

---

### User Story 7 - Role-Based Access Control, Scope Isolation, Notifications, and Auditability (Priority: P1)

As a Security Administrator or Compliance Auditor, I need every refund screen, action, approval, inventory disposition, payment execution, and report to enforce granular role permissions, user-level grant/deny overrides, and branch/warehouse/terminal scope boundaries—while emitting lifecycle notifications and immutable audit records—so that sensitive financial and stock operations cannot be bypassed or erased.

**Why this priority**: Financial refunds are a primary fraud and shrinkage vector; backend and database-level enforcement cannot be deferred to later releases.

**Independent Test**: Can be tested independently by authenticating employees across different roles (Cashier, Branch Manager, Inventory Officer, Finance Officer) and branches/warehouses, verifying that direct requests to access or act on another branch's refunds, override limits without permission, or delete completed refunds are denied, while authorized actions trigger expected notifications and immutable audit entries.

**Acceptance Scenarios**:

1. **Given** an employee assigned a role scoped to Branch A, **When** the employee attempts to view, approve, or process refunds belonging to Branch B (unless granted cross-branch or company-wide permission), **Then** the system denies access at both application and data-access layers.
2. **Given** an employee whose role normally grants refund approval permission, **When** a user-level DENY override is applied for refund approval, **Then** the employee is immediately blocked from approving refunds without waiting for re-login.
3. **Given** any refund status change, policy override, approval decision, inspection, inventory disposition, or payment attempt/retry, **When** the operation completes, **Then** an immutable audit and status history record captures the actor, timestamp, previous state, new state, and justification, and completed refund records cannot be deleted.
4. **Given** key refund lifecycle events (new request requiring approval, approval/rejection, returned items awaiting inspection, failed payment, refund completed), **When** the event is committed, **Then** targeted notifications are delivered reliably to the relevant authorized roles via the system notification center.

---

### User Story 8 - Refund Dashboard, Scoped Reporting, Configuration, and Bilingual Experience (Priority: P3)

As a Branch Manager, Finance Officer, or Super Admin, I need a Refund Dashboard, comprehensive scoped operational and financial reports, administrative screens for refund policies and reasons, and full Arabic/English (RTL/LTR) localization, so that leadership can monitor refund trends, identify defective products or payment failures, tune policies without code changes, and operate seamlessly in local languages and currencies.

**Why this priority**: Operational visibility, self-service policy tuning, and bilingual support elevate the core engine into a complete enterprise management experience.

**Independent Test**: Can be tested independently by configuring a new refund reason and policy rule, executing several refunds across branches and payment methods, viewing the Refund Dashboard and scoped reports (verifying financial totals match settled financial transactions), and switching the interface between English (LTR) and Arabic (RTL) including localized receipt output.

**Acceptance Scenarios**:

1. **Given** a Super Admin with configuration permissions, **When** they create or deactivate refund reasons, update return periods, set approval limits, or configure channel/category/method eligibility rules, **Then** subsequent refund requests immediately enforce the updated configuration while preserving historical snapshots on existing refunds.
2. **Given** a Branch Manager or Finance Officer opening the Refund Dashboard or Reports, **When** they filter by date range, branch, store, sales channel, status, payment status, employee, or refund type, **Then** all KPIs and reports reflect only records within their authorized scope and reconcile financial totals against settled payment/transaction records.
3. **Given** an employee operating the Management or POS interface in Arabic or English, **When** creating, inspecting, paying, or printing receipts for a refund, **Then** all labels, statuses, currency amounts, dates, times, and printed refund receipts render accurately in the active locale and layout direction (RTL for Arabic, LTR for English).

---

### Edge Cases

- **Concurrent Refund Attempts**: Two employees simultaneously attempt to refund the remaining 2 units of an invoice line; concurrency locking ensures only 2 units total can be refunded and the second request receives an informative conflict/validation error.
- **Partial Fulfillment & Unpaid/Credit Invoices**: A customer returns items from an invoice that was only partially paid or issued on credit; refundable financial payout cannot exceed eligible captured/settled amounts unless policy routes credit reversal to customer balance/store credit.
- **Multi-Item Promotions & Free Gifts**: Returning a paid qualifying item from a "Buy X Get Y Free / Discounted" promotion adjusts the refund for unreturned promotional benefits/gifts according to the original promotion rules and company policy.
- **Split Dispositions on Single Return Line**: Returning 5 units of one invoice line split into 3 Restock, 1 Quarantine, and 1 Damaged creates separate warehouse/location disposition entries whose sum equals the received quantity (5) and posts distinct inventory movements.
- **POS Cash Session Mismatch or Insufficient Cash**: Attempting a cash refund when no cash register session is open, when the session belongs to another terminal/cashier, or when cash drawer rules disallow negative balance blocks execution or routes to an allowed alternate method.
- **Asynchronous Gateway Timeout / Partial Completion**: Payment execution succeeds after approval while physical inspection is still pending (for policy-allowed advance refunds), or physical inspection completes while external card payment fails; each track maintains its accurate independent status (`Refunded` vs `Failed`, `Processed` vs `Inspection Pending`).
- **Serial & Batch Validation Failures**: Returning a serialized item whose serial number does not match the original sale, was already returned, or belongs to a different product/variant is rejected before disposition posting.
- **Completed Refund Correction**: Attempting to delete, edit, or silently cancel a completed refund is blocked; corrections require an explicit, auditable reversal or compensating transaction with appropriate exception permission.
- **Self-Approval & Scope Bypass**: Direct requests attempting to change refund status directly, approve one's own refund when prohibited, or act on an unauthorized branch/warehouse/terminal are rejected by backend validation and data-access policies.
- **Idempotent Retries**: Retrying a failed payment or re-submitting a timed-out request with the same idempotency key never creates duplicate refund payment records or duplicate inventory movements.

## Requirements *(mandatory)*

### Functional Requirements

#### Core Lifecycle & Separation of Concerns

- **FR-001**: The system MUST implement the Refund Management Module as an independent business domain that separates three independently trackable concerns: (1) refund request and approval, (2) physical return receiving, inspection, and inventory disposition, and (3) financial refund and payment execution.
- **FR-002**: Both the Management Refund interface and the POS Refund interface MUST share the exact same refund domain validation, calculation, policy evaluation, authorization, inventory integration, and financial transaction rules without duplicating business logic.
- **FR-003**: The system MUST maintain independent status lifecycles for the overall refund (`DRAFT`, `REQUESTED`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `RECEIVED`, `INSPECTION_PENDING`, `INSPECTED`, `PROCESSING`, `PARTIALLY_COMPLETED`, `COMPLETED`, `CANCELLED`, `CLOSED`), payment status (`NOT_STARTED`, `PENDING`, `PROCESSING`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `CANCELLED`), and inventory return status (`NOT_RECEIVED`, `RECEIVED`, `INSPECTION_PENDING`, `DISPOSITION_PENDING`, `PARTIALLY_PROCESSED`, `PROCESSED`).
- **FR-004**: All status transitions MUST be validated and executed exclusively by controlled backend business rules; direct arbitrary status overrides from client interfaces MUST be rejected.

#### Supported Refund Types & Sources

- **FR-005**: The system MUST support seven refund types: `FULL_REFUND`, `PARTIAL_REFUND`, `QUANTITY_REFUND`, `EXCHANGE`, `REFUND_WITHOUT_RETURN`, `DEFECTIVE_RETURN`, and `ORDER_CANCELLATION`.
- **FR-006**: Every refund request MUST record its originating source (`POS`, `MANAGEMENT`, `ONLINE_CHANNEL`, `CUSTOMER_SERVICE`, or `OTHER_SUPPORTED_CHANNEL`) for authorization, reporting, and auditing.
- **FR-007**: Every refund request MUST be assigned a unique, human-readable refund reference number within the company context.

#### Original Sale Eligibility, Calculations & Concurrency

- **FR-008**: Original completed sales invoices and their line items MUST remain immutable; refunds MUST NEVER modify or delete original sales invoices, invoice items, or original sales financial transactions.
- **FR-009**: Before creating or submitting a refund tied to an original sale, the system MUST validate that the original invoice or order exists, belongs to the company context, has an eligible financial/fulfillment status (not voided or cancelled unless permitted by policy), and that each selected item belongs to that original invoice.
- **FR-010**: For every original sales item, the system MUST compute refundable quantity as `Original Sold Quantity - Previously Refunded Quantity` using authoritative refund records, and MUST enforce concurrency-safe locking during creation/submission so simultaneous requests cannot cause cumulative refunded quantities to exceed original sold quantities.
- **FR-011**: All monetary calculations MUST use fixed-point decimal precision (never floating-point arithmetic) and MUST compute refund amounts exclusively from the original sale's frozen snapshots (unit price, line discount, allocated order-level discount, promotion rules/clawbacks, tax amount, currency, and exchange rate), never current catalog prices or current tax rates.
- **FR-012**: Promotion-linked returns (e.g., Buy One Get One, bundle discounts, promotional gifts) MUST apply the original sale's promotion allocation and configurable return adjustment policy so partial returns cannot exploit standalone prices.

#### Refund Policies, Reasons & Approvals

- **FR-013**: The system MUST support configurable refund reasons (such as Customer Changed Mind, Wrong Product, Damaged Product, Defective Product, Incorrect Order, Delivery Issue, Other) with active/inactive flags and optional reason-specific approval requirements.
- **FR-014**: The system MUST support configurable company-level refund policies and rules governing: maximum return period, maximum refund amount without approval, eligibility for refund without original invoice, eligibility for refund without physical return, allowed refund payment methods, eligibility by sales channel and product category, multi-level approval rules, self-approval restrictions, and return inspection requirements.
- **FR-015**: Approval evaluations MUST record every approval level, requester, approver, decision, comments, and timestamp in an immutable approval history, and MUST block self-approval whenever prohibited by company policy.
- **FR-016**: Draft refund requests MAY be edited or cancelled according to permissions; submitted requests MAY be cancelled only in eligible pre-completion states; completed refunds MUST NEVER be physically deleted or silently cancelled, requiring an auditable compensating reversal if correction is needed.

#### POS Refund Integration

- **FR-017**: The POS interface MUST provide a compact refund workflow enabling authorized staff to look up invoices by invoice number, receipt number, or customer information, inspect refundable quantities, select items/reasons, see real-time calculated totals, request manager approval when required, execute allowed refund payments, and print localized refund receipts.
- **FR-018**: When a POS refund uses Cash as a payment method, the system MUST require an eligible open cash register session belonging to the active POS terminal and operator context, record a cash-out movement linked to the refund, include it in session closing totals, and reject cash refunds against closed or unrelated sessions.
- **FR-019**: Management-created refunds MUST NOT create cash movements against closed or unrelated POS cash register sessions.

#### Physical Return Receiving, Inspection & Inventory Integration

- **FR-020**: The Refund Module MUST NEVER directly mutate stock balance quantities; all inventory changes MUST pass through the existing inventory movement service and inventory ledger, storing resulting movement references on each refund disposition.
- **FR-021**: Returned products MUST support receiving at flexible destinations (POS store warehouse, branch warehouse, central warehouse, designated returns warehouse, or quarantine location) rather than assuming return to the original selling warehouse.
- **FR-022**: When inspection is required, returned items MUST undergo receiving and inspection (recording inspector, condition, inspection notes, and attachments/images where supported) before any returned quantity becomes available for resale.
- **FR-023**: Each returned line item MUST support splitting its returned quantity across multiple inventory dispositions (`RESTOCK`, `QUARANTINE`, `DAMAGED`, `SCRAP`, `RETURN_TO_SUPPLIER`, `HOLD`), validating that total disposed quantities match eligible received quantities and supporting serial number, batch, lot, and expiry validation where products require tracking.
- **FR-024**: Each inventory disposition MUST be protected against duplicate inventory movement posting, and `RETURN_TO_SUPPLIER` dispositions MUST link to or initiate a separate supplier return workflow rather than conflating customer and supplier returns.

#### Financial Refund Payments, Transactions & Reliability

- **FR-025**: Financial refunds MUST create separate refund/reversal financial transaction records via the existing Transactions and Payments architecture, linked to original payments where applicable, without altering original sales transactions.
- **FR-026**: The system MUST support all available project payment methods (cash, card, wallet, bank transfer, store credit, and original payment method where supported), allow split refund payments when policy permits, and validate that refunded amounts do not exceed eligible captured amounts.
- **FR-027**: Every refund payment execution MUST enforce idempotency keys to prevent duplicate payouts, record every gateway or payment processing attempt in an immutable attempt history without overwriting failed attempts, and support safe authorized retries for failed payments and payment reconciliation.
- **FR-028**: External payment provider calls MUST NOT hold open transactional locks; local state changes and corresponding domain event records MUST commit atomically before asynchronous payment execution and status updates.

#### Exchanges & Authorized Exceptions

- **FR-029**: `EXCHANGE` refunds MUST NOT modify the original invoice; they MUST execute as a refund workflow linked to a separate newly created replacement sale, settling only the net financial difference.
- **FR-030**: `REFUND_WITHOUT_RETURN` MUST skip physical receiving/inspection/inventory movements while requiring explicit policy eligibility, special authorization/approval, and audit logging.
- **FR-031**: Refund without original invoice/receipt MUST be blocked by default and permitted only when enabled by policy and executed/approved by users holding explicit exception permissions.

#### Security, Authorization, Events, Notifications & Reporting

- **FR-032**: The system MUST enforce granular role-based permissions across every refund capability (viewing, creating, editing, submitting, approving, rejecting, overriding policies, receiving, inspecting, disposing inventory, processing/retrying/reconciling payments, performing reversals, reporting, and configuring policies) at both application and data-access layers, honoring multi-role assignments, branch/warehouse/terminal scope boundaries, user-level GRANT and DENY overrides, and immediate permission revocation.
- **FR-033**: Every sensitive action—creation, submission, approval/rejection, policy override, cancellation, receiving, inspection, inventory disposition, payment initiation, payment retry, and reversal—MUST be recorded with actor identity, timestamp, and reason in immutable status history and audit logs.
- **FR-034**: The system MUST reliably emit domain events for key refund lifecycle milestones (such as requested, submitted, approved, rejected, cancelled, items received, inspection completed, inventory disposition processed, payment requested, payment succeeded, payment failed, partially completed, completed) without exposing sensitive payment credentials, and deliver role-appropriate notifications through the existing notification center.
- **FR-035**: The system MUST provide a Refund Dashboard and 15 scoped operational and financial reports (by date, branch, POS terminal, employee, sales channel, payment method, refund reasons, refund rate vs total sales, returned quantities by product/variant, damaged/defective products, pending physical returns, pending approvals, failed payments, refunds without physical return, and refunds by original invoice) reconciling financial figures against authoritative payment/transaction records.
- **FR-036**: All Management and POS refund interfaces, notifications, statuses, currency/date/time formatting, and printed refund receipts MUST support English (LTR) and Arabic (RTL) localization.

### Key Entities *(include if feature involves data)*

- **Refund Request**: Central header representing a customer refund/return case, linking to the original sales invoice (and optional sales order), customer, branch, optional store/POS terminal/cash session, refund source, refund type, independent overall/payment/inventory statuses, currency and exchange rate snapshots, financial totals (subtotal, discount, tax, total, approved, refunded), primary reason, notes, and lifecycle timestamps/actors.
- **Refund Item**: Line-level record referencing an original sales invoice line, product/variant, and unit, preserving historical unit price, discount, promotion allocation, tax, requested/approved quantities, item condition, reason, and serial/batch references.
- **Refund Reason**: Configurable catalog entry defining return/refund reasons, active status, and whether selecting the reason triggers mandatory approval.
- **Refund Approval**: Immutable workflow decision record capturing approval level, requester, approver, decision (approved/rejected), comments, and timestamp.
- **Refund Inspection**: Physical inspection record for a returned item capturing inspector, inspection status, observed product condition, inspection notes, and inspection timestamp.
- **Refund Item Disposition**: Allocation of inspected returned quantities to a specific disposition type (`RESTOCK`, `QUARANTINE`, `DAMAGED`, `SCRAP`, `RETURN_TO_SUPPLIER`, `HOLD`), destination warehouse and warehouse location, responsible employee, and a unique reference to the posted official inventory movement.
- **Refund Payment**: Financial payout instruction linked to a refund request (and optionally an original payment), capturing payment method, amount, currency, independent payment status, external provider reference, idempotency key, processor, and processing timestamp.
- **Refund Payment Attempt**: Immutable log of each individual payment gateway or settlement attempt under a refund payment, preserving attempt number, outcome status, provider reference, error code/message, and attempt metadata.
- **Refund Policy & Policy Rules**: Company-level configuration and rule set governing return periods, approval thresholds, self-approval restrictions, allowed payment methods, channel/category restrictions, inspection rules, and exception permissions (no-receipt, no-return).
- **Refund Attachment**: Supporting evidence (documents or return condition images) attached to a refund request or inspection.
- **Refund Status History**: Immutable audit trail of every refund status transition, capturing previous status, new status, actor, change reason, and timestamp.
- **Linked Existing Domain Entities**: Original Sales Invoice & Invoice Lines, Sales Order, Sales Exchange & Replacement Invoice, Customer, Branch/Store/Warehouse/Warehouse Location, POS Terminal & Cash Register Session, Inventory Movement/Ledger, Payment Transaction & Financial Transaction, Domain Event, Notification, and Audit Log.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authorized cashiers can look up an eligible invoice, select return items, validate rules, process an eligible cash refund, and generate a localized receipt at a POS terminal in under 60 seconds.
- **SC-002**: 100% of original sales invoices, invoice lines, and original sales financial transactions remain unmodified after any partial, full, exchange, or reversal refund operation.
- **SC-003**: Under concurrent refund requests targeting the same invoice item, 0% of requests result in cumulative refunded quantities exceeding the original sold quantity.
- **SC-004**: Under duplicate or retried payment submissions sharing an idempotency identifier, 0% of operations create duplicate refund payouts or duplicate financial refund transactions.
- **SC-005**: 100% of returned inventory quantities requiring inspection remain unavailable for sale until inspection and an approved `RESTOCK` disposition are completed, and 0% of dispositions generate duplicate inventory movements.
- **SC-006**: 100% of unauthorized cross-branch, cross-warehouse, self-approval, policy-override, or direct status-mutation attempts are blocked and logged in the audit trail.
- **SC-007**: Financial totals reported across the Refund Dashboard and all 15 refund reports reconcile 100% with settled financial transaction and payment records within the user's authorized scope.
- **SC-008**: 100% of failed external payment attempts preserve their failure records and can be retried to completion without losing attempt history or creating orphan records.
- **SC-009**: All Management and POS refund workflows, dashboards, and printed refund receipts operate cleanly in both English (LTR) and Arabic (RTL) with accurate currency and regional date/time formatting.

## Assumptions

- **Single-Company Architecture**: The system operates for a single company with multiple branches, stores, warehouses, warehouse locations, and POS terminals; isolation is enforced by branch, warehouse, terminal, and employee permissions rather than multi-tenant SaaS partitioning.
- **Reuse & Unification with Existing Modules**: Existing sales return, exchange, payment transaction, cash register session, inventory ledger, financial transaction, notification, and RBAC override capabilities in the application will be unified, extended, or adapted rather than creating parallel inventory ledgers, parallel payment tables, or isolated cash movement ledgers.
- **Master Data Availability**: Branches, stores, warehouses, warehouse locations, POS terminals, products/variants, units/conversions, customers, employees, currencies, payment methods, and promotions are already managed by existing modules and are available as authoritative references.
- **Authentication & Immediate Permission Enforcement**: Users authenticate through the existing authentication system, and role assignments plus user-level GRANT/DENY overrides are evaluated on every backend operation.
- **External Payment Provider Capabilities**: Not all external payment providers support automated programmatic refunds; where automated refunds are unsupported or disabled, the payment workflow supports manual/offline settlement methods (such as cash, bank transfer, or store credit) under appropriate permissions and reconciliation tracking.
- **Accounting Journal Abstraction**: Financial refund transactions follow the existing Transactions and Accounting integration model without embedding accounting journal rules inside POS or Management UI components.
