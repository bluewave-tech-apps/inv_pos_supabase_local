# Feature Specification: Sales Management Module

**Feature Branch**: `016-sales-management`  
**Created**: 2026-11-14  
**Status**: Draft  
**Input**: User description: "Sales Management Module: commercial sales orders, fulfillment, goods issue, invoicing, credit management, and POS integration"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Standard Commercial Sales Order Lifecycle (Priority: P1)

As a Sales Representative or Account Executive, I need to create, configure, price, and submit commercial sales orders for customers across authorized sales channels, so that customers can purchase products with accurate pricing, discounts, promotions, and tax calculations, leading to order confirmation and inventory reservation.

**Why this priority**: Core revenue-generating engine. Without standard sales order capture, validation, pricing calculation, and status progression, commercial business operations cannot function.

**Independent Test**: Can be fully tested by creating a draft sales order for an active customer, adding multi-item lines, verifying pricing/discounts/taxes calculation, submitting for confirmation, and validating that stock reservations are locked and status becomes CONFIRMED.

**Acceptance Scenarios**:

1. **Given** an authorized sales representative and an active customer, **When** the representative drafts a sales order with product lines, quantities, and sales units, **Then** the system validates customer eligibility, resolves valid price lists, calculates item totals with applied discounts and taxes, and saves the order in `DRAFT` status with a unique order number.
2. **Given** a draft sales order with valid quantities, **When** the order is submitted for confirmation, **Then** the system validates inventory availability (`Available = On Hand - Reserved`), places an active stock reservation for the ordered lines, and transitions the order status to `CONFIRMED`.
3. **Given** an order line with a restricted manual discount exceeding the user's permitted threshold, **When** the order is submitted, **Then** the system transitions the order to `PENDING_APPROVAL` and disallows confirmation until an authorized supervisor approves the exception.

---

### User Story 2 - Point of Sale (POS) Seamless Operational Checkout (Priority: P1)

As a Cashier operating an open POS terminal register, I need to scan items, select customers, apply channel-specific pricing/promotions, collect payment, and immediately complete checkout, so that the customer receives their goods and receipt instantly while backend systems record a linked Sales Order, Inventory Goods Issue, Sales Invoice, and POS Session payment.

**Why this priority**: Retail and counter operations require sub-second checkout where sales ordering, fulfillment dispatch, invoice generation, and payment registration occur in an atomic, policy-compliant workflow without manual back-office steps.

**Independent Test**: Can be tested independently by opening a POS register session, adding products to the POS cart, processing cash/card payment, and verifying that a linked `SalesOrder` (`status: COMPLETED`), `SalesInvoice` (`status: ISSUED`, `paymentStatus: PAID`), `InventoryTransaction` (`type: GOODS_ISSUE`), and `PaymentTransaction` are generated and reconciled in the POS session totals.

**Acceptance Scenarios**:

1. **Given** an active cashier session on an authorized POS terminal, **When** the cashier scans products and collects full payment via cash, card, or mixed methods, **Then** the system validates immediate stock availability, completes the transaction, posts the goods issue stock deduction, creates an issued sales invoice, and links all document references to the POS transaction.
2. **Given** a POS point configured with a designated warehouse, **When** a checkout is finalized, **Then** physical stock is deducted from the POS point's assigned warehouse only, and cashier session cash/card totals are updated accordingly.

---

### User Story 3 - Multi-Warehouse Split Fulfillment & Backorders (Priority: P2)

As a Warehouse Coordinator or Sales Operations Specialist, I need to fulfill confirmed sales orders across multiple physical warehouses or in split fulfillment stages (partial picking, packing, and dispatch), so that orders can be fulfilled based on regional stock availability, and unfulfilled quantities are tracked as backorders.

**Why this priority**: Essential for multi-branch and multi-warehouse operations where single orders exceed single-warehouse stock or require staged shipping.

**Independent Test**: Can be tested independently by taking a confirmed sales order for 50 units of an item, creating Fulfillment #1 for 30 units from Warehouse A and Fulfillment #2 for 20 units from Warehouse B, executing picking, packing, and dispatch on each independently, and verifying the order status transitions from `PARTIALLY_FULFILLED` to `FULFILLED`.

**Acceptance Scenarios**:

1. **Given** a confirmed sales order with 50 units ordered, **When** a fulfillment task is initiated for 30 units from Warehouse A, **Then** a fulfillment document is created with requested quantity 30, and the remaining 20 units remain allocated or marked as backordered.
2. **Given** an active fulfillment task, **When** warehouse staff complete picking and packing verification, **Then** picked and packed quantities are logged, and the fulfillment transitions to `PACKED` readiness.
3. **Given** a packed fulfillment task, **When** dispatch is authorized and executed, **Then** the system triggers an official Inventory Goods Issue, stock ledger entries are posted, reserved quantities are consumed, dispatched quantities are updated, and the sales order status updates to `PARTIALLY_FULFILLED` (or `FULFILLED` if complete).

---

### User Story 4 - Flexible & Controlled Invoicing Governance (Priority: P2)

As a Billing Specialist or Accountant, I need to generate, issue, and manage commercial sales invoices linked to sales orders—supporting single invoices, partial invoices per fulfillment, or milestone invoicing—while ensuring that total invoiced quantities never exceed billable order quantities.

**Why this priority**: Revenue recognition and commercial billing require strict financial compliance, preventing double invoicing and preserving frozen tax/discount/pricing snapshots.

**Independent Test**: Can be tested independently by creating an order for 100 units, issuing Invoice #1 for 40 units, issuing Invoice #2 for 60 units, and attempting to issue an Invoice #3 for any additional quantity, verifying that the system strictly rejects over-invoicing and locks issued invoices against direct modification.

**Acceptance Scenarios**:

1. **Given** a confirmed sales order with unbilled lines, **When** an authorized billing officer creates an invoice for eligible quantities, **Then** the system generates a draft invoice with line-level tax, pricing, and discount breakdowns reflecting the order's frozen terms.
2. **Given** an issued sales invoice, **When** any user attempts to directly alter quantities, prices, or line items, **Then** the system rejects the operation and requires approved corrective documents (such as credit notes or void workflows).
3. **Given** an order with configured invoice policy "Invoice on Goods Dispatch", **When** a fulfillment dispatch is successfully completed, **Then** the system automatically generates an invoice corresponding exactly to the dispatched items and quantities.

---

### User Story 5 - Customer Credit Limit & Exposure Management (Priority: P2)

As a Credit Manager or Sales Representative, I need to evaluate customer credit eligibility, credit limits, payment terms, and total outstanding exposure before confirming B2B or credit sales orders, so that the company mitigates bad debt risk while allowing authorized overrides when approved.

**Why this priority**: High-risk financial control for B2B wholesale and direct sales. Over-extending credit without exposure tracking creates significant financial liabilities.

**Independent Test**: Can be tested independently by configuring a customer credit profile with a 50,000 credit limit, placing orders that accumulate outstanding exposure to 48,000, attempting to place an additional 5,000 order, verifying that the system blocks confirmation due to credit limit breach, and confirming the order only after an authorized manager submits a credit override approval.

**Acceptance Scenarios**:

1. **Given** a customer with a configured credit limit and active credit status, **When** a new credit order is drafted, **Then** the system calculates real-time credit exposure (`Outstanding Invoices Balance + Committed Uninvoiced Orders`) and displays remaining available credit.
2. **Given** a customer whose new order value exceeds available credit, **When** confirmation is attempted, **Then** the order is flagged with a `CREDIT_HOLD` status and confirmation is blocked.
3. **Given** an order on credit hold, **When** a Credit Manager with override authorization approves the exception with a mandatory business justification, **Then** the credit override is recorded in the audit trail and the order proceeds to confirmation.

---

### User Story 6 - Partial Payments & Multi-Invoice Allocation (Priority: P3)

As an Accounts Receivable Clerk or Cashier, I need to record payments received against customer accounts and allocate payment amounts across one or more open sales invoices, so that customer balances and invoice payment statuses reflect accurate real-time figures.

**Why this priority**: Real-world commercial transactions often involve staged deposits, split payments across methods, or single lump-sum payments settling multiple deliveries.

**Independent Test**: Can be tested independently by issuing an invoice for 10,000, recording a payment of 4,000 (status updates to `PARTIALLY_PAID`, balance remaining 6,000), recording a second payment of 6,000 (status updates to `PAID`, balance remaining 0), and verifying that payment allocations strictly equal total payments.

**Acceptance Scenarios**:

1. **Given** an issued sales invoice with an outstanding balance, **When** a payment is recorded via the centralized Payments module, **Then** the system creates a payment allocation against the invoice, updates the remaining invoice balance, and sets payment status to `PARTIALLY_PAID` or `PAID`.
2. **Given** a customer payment transaction exceeding a single invoice balance, **When** the clerk allocates amounts across multiple open invoices, **Then** the system validates that the sum of allocated amounts does not exceed the payment amount and updates each invoice's status accordingly.

---

### User Story 7 - Order Cancellation & Inventory De-Allocation (Priority: P3)

As a Sales Supervisor or Customer Support Agent, I need to cancel unfulfilled or partially fulfilled sales orders when requested by customers or due to fulfillment impossibility, ensuring all remaining reserved stock is released immediately without corrupting already dispatched stock or posted financial documents.

**Why this priority**: Operational flexibility with strict auditability. Improper cancellation can cause ghost inventory reservations or orphaned financial records.

**Independent Test**: Can be tested independently by confirming an order with reserved items, cancelling the order, verifying that stock reservations are completely released (`quantity_reserved` decremented, `status: CANCELLED`), already dispatched fulfillment lines remain untouched, and the order status is updated to `CANCELLED`.

**Acceptance Scenarios**:

1. **Given** a confirmed sales order with active reservations and no dispatches, **When** an authorized supervisor cancels the order with a mandatory cancellation reason, **Then** the system releases all associated stock reservations, marks the order `CANCELLED`, and logs the cancellation in the audit trail.
2. **Given** a partially fulfilled sales order where 20 units have been dispatched and 30 units remain reserved, **When** the order is cancelled, **Then** only the remaining 30 unfulfilled units are de-allocated and released, while already dispatched goods issue movements and issued invoices remain permanently preserved.

---

### User Story 8 - Commercial Sales Returns & Restocking Reconciliation (Priority: P3)

As a Returns Coordinator or Cashier, I need to initiate and process customer returns against original sales invoices or orders, linking to inspection workflows so that sellable goods return to inventory, damaged goods are routed appropriately, and customer refund or credit balances are updated without duplicate restocking.

**Why this priority**: Completes the post-sale customer journey while safeguarding inventory valuation and preventing unauthorized refunds.

**Independent Test**: Can be tested independently by initiating a return for 5 units against an invoice of 20 units, routing through inspection where 3 units are approved as sellable and 2 as damaged, verifying that sellable stock is returned to warehouse inventory via an inventory return transaction, and the sales invoice returned quantity is updated to 5.

**Acceptance Scenarios**:

1. **Given** an issued sales invoice, **When** a return request is submitted, **Then** the system verifies that requested return quantities do not exceed originally invoiced quantities minus previously returned quantities.
2. **Given** an approved return inspection, **When** the return is finalized, **Then** restocking movements are executed through the Inventory module, financial refunds or credits are processed through the Payments/Refunds module, and commercial return summaries are updated.

---

### Edge Cases

- **Race Condition on Last Available Item**: Two concurrent sales orders attempt to confirm the final unit of stock in a warehouse. The database concurrency controls (row-level locking `FOR UPDATE` on stock balance) must ensure that exactly one reservation succeeds and the other receives an "insufficient stock" notification without negative stock balances.
- **Price or Tax Rate Change Mid-Flight**: An administrator updates a product's base price or tax rate while an order is in `CONFIRMED` or `PROCESSING` status. All existing order lines and future invoices derived from this order must retain the frozen price snapshot and tax snapshot established at order creation.
- **Over-Invoicing Prevention**: Multiple billing clerks simultaneously attempt to create invoices for the same sales order line. Transactional locks and billable quantity validation (`sum(invoiced_qty) + new_qty <= ordered_qty`) must strictly prevent over-billing.
- **Over-Dispatch Prevention**: Warehouse staff accidentally attempt to dispatch a quantity greater than the picked quantity, or pick more than the requested fulfillment quantity. The system must enforce `Dispatched <= Picked <= Requested`.
- **Cashier Register Crash During Checkout**: Network or hardware failure occurs during POS checkout after payment is captured but before receipt printing. Idempotency keys must allow safe replay of the checkout request without creating duplicate sales orders, invoices, or inventory deductions.
- **Credit Limit Breach via Concurrent Orders**: Two sales reps submit large credit orders for the same customer simultaneously. Real-time credit calculation with row-level locking on customer credit profile must ensure the customer's credit limit cannot be breached without an approved override.
- **Voiding an Issued Invoice**: An issued invoice contains an error. Rather than deleting or mutating the invoice record, the system requires issuing an approved Credit Note or Void document, preserving complete audit trails and updating accounting sub-ledgers.
- **Expired Reservations**: An order remains confirmed without fulfillment beyond the configured reservation expiration window. Scheduled background routines or fulfillment validation must detect expired reservations and prompt release or renewal according to channel inventory policies.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide full Sales Order lifecycle management supporting `DRAFT`, `PENDING_APPROVAL`, `CONFIRMED`, `PROCESSING`, `PARTIALLY_FULFILLED`, `FULFILLED`, `COMPLETED`, and `CANCELLED` statuses with strictly validated transition rules.
- **FR-002**: System MUST capture immutable line snapshots for every sales order item, including product variant, SKU, description, sales unit of measure, base inventory unit, conversion factor, unit price, applied price list version, discounts, taxes, and line totals.
- **FR-003**: System MUST calculate line and document financial totals using exact fixed-point arithmetic (`NUMERIC`/`Decimal`), preventing floating-point rounding discrepancies.
- **FR-004**: System MUST recalculate and validate all commercial figures (prices, tiered pricing, volume discounts, coupons, promotions, and taxes) on the server side, never trusting client-submitted calculations.
- **FR-005**: System MUST support configurable Sales Channels (e.g., POS, Online Store, B2B, Wholesale, Direct Sales, Mobile App) with independent channel-level operational policies.
- **FR-006**: System MUST support configurable Sales Types (e.g., Cash Sale, Prepaid Sale, Credit Sale, COD Sale, Wholesale Sale) and resolve policy precedence (Channel > Type > Company).
- **FR-007**: System MUST support configurable Invoice Policies, including "Invoice on Confirmation", "Invoice on Payment", "Invoice on Dispatch", "Invoice on Delivery", and "Manual Issuance".
- **FR-008**: System MUST support configurable Inventory Policies for stock availability, including "Reject if Insufficient", "Accept Available Only", "Backorder Insufficient", and "Split Across Warehouses".
- **FR-009**: System MUST interface with the Inventory module for stock availability checks using the strict invariant: `Available Quantity = On Hand Quantity - Reserved Quantity`.
- **FR-010**: System MUST NOT directly modify physical stock balances from the Sales module; physical inventory deductions MUST occur exclusively through official Inventory Goods Issue postings.
- **FR-011**: System MUST create traceable stock reservations in `stock_reservations` and `stock_reservation_lines` upon order confirmation, respecting configurable reservation expiration times.
- **FR-012**: System MUST support multi-fulfillment per sales order, allowing line items and quantities to be fulfilled across different physical warehouses and split into multiple shipments.
- **FR-013**: System MUST track fulfillment execution through distinct stages: Requested, Picked, Packed, Dispatched, and Delivered.
- **FR-014**: System MUST enforce the fulfillment physical invariant: `Dispatched Quantity <= Picked Quantity <= Requested Quantity <= Order Quantity`.
- **FR-015**: System MUST record serial numbers and batch/lot numbers at picking/packing for tracked inventory items, validating them against warehouse stock before dispatch.
- **FR-016**: System MUST support multiple sales invoices per sales order and partial invoicing based on fulfilled, dispatched, or ordered milestones.
- **FR-017**: System MUST enforce the commercial billing invariant: `Total Invoiced Quantity <= Total Billable Quantity` across all invoices linked to an order.
- **FR-018**: System MUST treat issued sales invoices as immutable legal and financial documents, disallowing direct update or deletion.
- **FR-019**: System MUST support invoice voiding and corrections through approved Credit Notes and financial reversal workflows.
- **FR-020**: System MUST integrate with the centralized Payments module to record payments, track invoice payment statuses (`UNPAID`, `PARTIALLY_PAID`, `PAID`, `REFUNDED`), and allocate payment amounts across invoices.
- **FR-021**: System MUST support multiple payment methods for a single sales order or invoice (e.g., mixed cash, card, and customer credit).
- **FR-022**: System MUST maintain Customer Credit Profiles, tracking credit limit, payment terms, overdue day thresholds, credit holds, and real-time credit exposure.
- **FR-023**: System MUST calculate credit exposure consistently as: `Total Unpaid Invoices Balance + Committed Uninvoiced Order Values`, preventing double-counting between orders and invoices.
- **FR-024**: System MUST automatically place credit-breaching orders on `CREDIT_HOLD` and require an authorized Credit Override with documented justification to proceed.
- **FR-025**: System MUST integrate POS checkout workflows seamlessly as a sales channel, creating linked Sales Order, Fulfillment, Goods Issue, Sales Invoice, and Payment records in a single coordinated, idempotent operation.
- **FR-026**: System MUST validate active POS session status, cashier assignments, and branch/warehouse scopes for all POS-originated sales operations.
- **FR-027**: System MUST integrate with the Returns module to track returned item quantities against original invoices and orders, preventing return quantities from exceeding invoiced quantities.
- **FR-028**: System MUST support Delivery Management integration, allowing shipment creation, carrier assignment, tracking number generation, and delivery status updates upon dispatch.
- **FR-029**: System MUST emit domain events for all significant sales lifecycle transitions (e.g., `sales.order.created`, `sales.order.confirmed`, `sales.fulfillment.dispatched`, `sales.invoice.issued`, `sales.payment.allocated`) using a Transactional Outbox pattern.
- **FR-030**: System MUST enforce centralized RBAC permissions adhering to the standard catalog convention: `sales.<resource>.<action>` (e.g., `sales.orders.create`, `sales.invoices.issue`, `sales.credit.override`).
- **FR-031**: System MUST enforce multi-level Scope-Based Authorization restricting employee access by Company, Branch, Warehouse, and POS Terminal.
- **FR-032**: System MUST implement database Row-Level Security (RLS) on all Sales tables, verifying user authentication, permissions, and organizational scopes.
- **FR-033**: System MUST support configurable Approval Workflows independent of RBAC for sensitive operations (price overrides, discount threshold exceptions, credit limit overrides, order cancellations).
- **FR-034**: System MUST maintain an immutable, tamper-evident audit trail recording actor, timestamp, action type, previous state, new state, and IP/context for all commercial operations.
- **FR-035**: System MUST provide comprehensive sales reporting and analytics (order volume, revenue, gross profit margin, channel performance, outstanding receivables, fulfillment cycle time) respecting the viewing user's RBAC scope.

---

### Key Entities *(include if feature involves data)*

- **SalesOrder**: Represents the commercial purchase contract between customer and company. Attributes: order number, company, branch, customer, sales channel, sales type, order date, delivery date, commercial status, fulfillment status, payment status, currency, exchange rate, subtotal, discount totals, tax total, grand total, notes, created by employee.
- **SalesOrderLine**: Represents individual line items within a sales order. Attributes: sales order reference, product variant, inventory item reference, designated warehouse, ordered quantity, sales unit, conversion factor, base inventory quantity, unit price, applied price list version, line discount amount, line tax amount, line total, fulfilled quantity, invoiced quantity, returned quantity, pricing snapshot, tax snapshot.
- **SalesChannel**: Represents an operational point of intake (POS, E-Commerce, B2B Portal, Wholesale, Direct). Attributes: channel code, channel name, channel type, active status, default price list, default sales type, configuration policies.
- **SalesPolicySet**: Represents the resolved operational rules governing a channel and sales type combination. Attributes: stock reservation policy, invoice timing policy, payment terms policy, credit check policy, fulfillment method policy, allow partial fulfillment, allow multi-invoice.
- **SalesFulfillment**: Represents a warehouse fulfillment task or shipment. Attributes: fulfillment number, sales order reference, warehouse, fulfillment status (`PENDING`, `PICKING`, `PACKED`, `DISPATCHED`, `DELIVERED`, `CANCELLED`), inventory goods issue reference, delivery shipment reference, tracking number, dispatched timestamp.
- **SalesFulfillmentLine**: Represents specific item quantities allocated for fulfillment. Attributes: fulfillment reference, sales order line reference, inventory item, requested quantity, picked quantity, packed quantity, dispatched quantity, assigned batch/lot reference, assigned serial numbers.
- **SalesInvoice**: Represents an official commercial/tax billing document. Attributes: invoice number, sales order reference, customer, company, branch, warehouse, pos session (if POS), invoice date, due date, invoice status (`DRAFT`, `ISSUED`, `VOIDED`), payment status (`UNPAID`, `PARTIALLY_PAID`, `PAID`), subtotal, discounts, taxes, total, outstanding balance, frozen customer snapshot, issued timestamp.
- **SalesInvoiceLine**: Represents billed item quantities on an invoice. Attributes: invoice reference, sales order line reference, inventory item, quantity, unit price, unit cost snapshot, discount amount, tax amount, line total, returned quantity.
- **CustomerCreditProfile**: Represents credit terms and limits for a customer. Attributes: customer reference, credit limit, available credit, payment term days, grace period days, overdue balance, credit hold status, credit hold reason, last reviewed timestamp.
- **CustomerCreditHold**: Tracks specific credit freeze events and authorizations. Attributes: customer reference, sales order reference, hold reason, trigger amount, override requested by, approved by employee, approval status, justification notes.
- **SalesApprovalRequest**: Tracks sensitive exception authorizations. Attributes: approval type (`DISCOUNT_OVERRIDE`, `PRICE_OVERRIDE`, `CREDIT_OVERRIDE`, `ORDER_CANCELLATION`), sales order reference, requester employee, approver employee, status (`PENDING`, `APPROVED`, `REJECTED`), threshold values, justification notes.
- **SalesAuditLog**: Immutable event record for compliance and auditing. Attributes: entity name, entity id, action (`CREATE`, `UPDATE`, `CONFIRM`, `DISPATCH`, `ISSUE`, `VOID`, `CANCEL`), performed by employee, payload snapshot, previous state, timestamp.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can create, calculate, and submit standard commercial sales orders (up to 50 line items) with total server-side calculation response time under 500 milliseconds.
- **SC-002**: Zero instances of negative stock balance or double-allocation under concurrent order confirmation and inventory reservation workloads.
- **SC-003**: 100% of issued commercial documents (sales orders, goods issue dispatches, and sales invoices) permanently retain immutable historical pricing, discount, tax, and item snapshots regardless of subsequent master data edits.
- **SC-004**: System guarantees 100% adherence to physical and financial invariants: total dispatched quantities never exceed picked quantities, and total invoiced quantities never exceed billable order quantities.
- **SC-005**: 100% of sensitive commercial exceptions (discounts exceeding authorization limits, price overrides, credit limit breaches, order cancellations after fulfillment starts) require and record authorized approval before proceeding.
- **SC-006**: POS checkout transactions complete end-to-end processing (order creation, payment capture, inventory deduction, invoice generation, and receipt data preparation) in under 2 seconds.
- **SC-007**: 100% of sales queries and operations enforce branch, warehouse, and POS terminal organizational scopes, completely preventing unauthorized cross-branch or cross-warehouse data access.

---

## Assumptions

- **Master Data Availability**: Customers, Products, Variants, Inventory Items, Warehouses, Branches, Currencies, and Unit Conversions are managed by their respective foundational modules and are available for validation.
- **Single Source of Truth for Inventory**: Physical inventory balances, ledger entries, and movement postings are exclusively owned by the Inventory module; Sales creates reservations and requests Goods Issue, but never updates `stock_balances` directly.
- **Payments Domain Boundaries**: Payment processing, terminal integrations, and payment reversal/refund mechanics are governed by the centralized Payments and Refunds modules; Sales maintains commercial balances and payment allocations.
- **Single-Company Architecture**: The system operates on a single-company model with multiple branches and warehouses; multi-tenant organization isolation is out of scope.
- **Credit Sales Scope**: Credit policies and credit exposure management apply specifically to registered, vetted B2B/account customers; walk-in counter retail customers operate under immediate full-payment policies.
- **Tax Calculation Engine**: Tax rates and tax category configurations are provided by the centralized Tax module; Sales queries and snapshots these configurations during calculation.
- **Electronic Invoicing Compliance**: Local e-invoicing formats (e.g., ZATCA, UBL 2.1, or local tax authority schemas) will utilize the immutable invoice data structures and snapshots provided by this module via dedicated export adapters.
