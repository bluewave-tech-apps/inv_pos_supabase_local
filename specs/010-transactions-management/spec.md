# Feature Specification: Enterprise Transactions Management System

**Feature Branch**: `010-transactions-management`  
**Created**: 2026-11-09  
**Status**: Draft  
**Input**: User description: "Phase 10 — Enterprise Transactions Management System: Inventory, POS, Sales, Purchasing, Returns, Payments, Invoices & Document Printing. Complete, production-ready Transactions Management Module integrating Point of Sale (POS) transactions, internal sales transactions, sales invoices, purchase transactions, purchase invoices, purchase receipts, purchase returns, sales returns, refunds, product exchanges, stock transfers, inventory adjustments, inventory ledger movements, customer payments, supplier payments, customer balances, supplier balances, invoice generation and printing, payment receipts, transaction history, transaction audit logs, and financial and inventory reconciliation."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Point of Sale (POS) Checkout & Atomic Stock Deduction (Priority: P1)

As a POS Cashier operating an assigned retail terminal, I need to scan or search items, verify sellable stock availability in my assigned warehouse, apply customer-specific pricing and authorized discounts, accept multiple payment methods (cash, card, wallet, store credit), and post the transaction in a single atomic operation that generates a sales invoice, records payment transactions, deducts stock balances, produces immutable ledger entries, and prints a thermal receipt.

**Why this priority**: Core revenue-generating engine of the enterprise. Every retail sale relies directly on the speed, accuracy, and atomic consistency of POS checkout.

**Independent Test**: Can be fully tested by opening a POS terminal session, adding two products to the cart, selecting split payment (Cash + Card), confirming the sale, and verifying that: (1) a Sales Invoice and Payment Records are created; (2) warehouse `quantity_on_hand` decreases; (3) an immutable `inventory_ledger_entries` record is written; (4) a receipt is rendered with unique sequence numbering; and (5) any duplicate network submission with the same idempotency key returns the existing transaction without double deduction.

**Acceptance Scenarios**:

1. **Given** an authorized cashier with an active POS session assigned to Store S1 and Warehouse W1, **When** they add Product A to the cart and confirm checkout with valid payment, **Then** the system atomically verifies that available quantity >= requested quantity, locks the balance row via pessimistic locking, creates the Sales Invoice, registers the payment, decrements `quantity_on_hand` in W1, writes an immutable ledger entry, and marks the invoice as `POSTED` and `PAID`.
2. **Given** an item with 1 unit on hand, **When** Cashier A and Cashier B simultaneously submit checkout for that item, **Then** the first transaction locks the record and succeeds, while the second transaction fails immediately with a descriptive "Insufficient stock available" message and creates no partial records.
3. **Given** a customer assigned to wholesale price group, **When** the cashier changes the customer from Walk-in to Wholesale Customer, **Then** the system prompts the cashier for price recalculation confirmation and updates line prices according to the customer's prioritized price list.
4. **Given** a line discount exceeding the cashier's authorized limit (e.g., > 10%), **When** the cashier attempts to finalize checkout, **Then** the system blocks completion until an authorized Store Manager provides approval credentials.
5. **Given** a completed sale, **When** a network hiccup causes the client to retry the checkout request with the same idempotency key, **Then** the engine detects the existing posted transaction and returns the original invoice without re-executing inventory deduction.

---

### User Story 2 - Internal Sales Orders, Split Warehouse Fulfillment & Invoicing (Priority: P1)

As a Sales Representative or Commercial Order Manager, I need to create Sales Quotations, convert them into Sales Orders, reserve inventory without premature stock deduction, configure split warehouse fulfillment (where different lines or quantities are fulfilled from different branch or central warehouses), generate Sales Invoices matching fulfilled quantities, and post stock deductions upon actual dispatch.

**Why this priority**: Essential enterprise B2B sales workflow. B2B commerce requires multi-warehouse sourcing, reservations, partial fulfillment, and flexible invoicing policies without corrupting physical stock levels.

**Independent Test**: Can be fully tested by creating a Sales Order for 50 units of Item X, allocating 30 units to Warehouse W1 and 20 units to Central Warehouse CW, confirming the order to create reservations, dispatching the 30 units from W1 to generate an invoice and ledger deduction, and verifying that CW's 20 units remain reserved until fulfilled.

**Acceptance Scenarios**:

1. **Given** a confirmed Sales Order, **When** the order is saved, **Then** the system increments `quantity_reserved` on affected stock balances without altering `quantity_on_hand`.
2. **Given** a Sales Order requiring split fulfillment, **When** Warehouse W1 dispatches its allocated portion, **Then** the system creates a fulfillment transaction, decrements W1's `quantity_on_hand` and `quantity_reserved`, records ledger entries, and generates a Sales Invoice covering only the dispatched items.
3. **Given** an unfulfilled Sales Order, **When** the customer cancels the order, **Then** the system releases the reserved quantities, transitions the order status to `CANCELLED`, and prevents any subsequent invoicing.
4. **Given** a business policy prohibiting invoicing before delivery, **When** a user attempts to generate an invoice for unfulfilled order quantities, **Then** the system rejects the operation unless an authorized advance-billing policy applies.

---

### User Story 3 - POS Cash Drawer Sessions & Daily Reconciliation (Priority: P1)

As a POS Cashier and Store Manager, I need to open a cash drawer session with an initial float, track all cash in, cash out, cash sales, card sales, and cash refunds during the shift, close the session by submitting actual counted cash, calculate cash variances (overage/shortage), and submit the session for manager reconciliation and approval.

**Why this priority**: Financial control and cashier accountability. Prevents internal cash leakage and ensures POS cash balances reconcile with physical drawer counts.

**Independent Test**: Can be fully tested by opening a session with $100 float, executing a $50 cash sale and a $20 cash out (paid-out expense), closing the session with $125 counted cash, verifying that the system calculates a -$5 cash shortage, logs the variance, and requires Store Manager sign-off before closing.

**Acceptance Scenarios**:

1. **Given** an authorized cashier, **When** they open a terminal session, **Then** the system records the opening cash float, assigns the terminal and warehouse, and marks the session as `OPEN`.
2. **Given** an open session, **When** cash sales, cash refunds, petty cash deposits, or cash withdrawals occur, **Then** the system records a linked `PosSessionCashMovement` for each event with running expected cash totals.
3. **Given** shift completion, **When** the cashier performs closing, **Then** they enter actual cash counts by denomination, and the system computes `Cash Variance = Actual Cash - Expected Cash`.
4. **Given** a session with cash variance exceeding the allowed tolerance, **When** closing is submitted, **Then** the system flags the discrepancy, requires an explanation note, and routes the session to Store Manager for formal reconciliation sign-off.
5. **Given** an active session, **When** an unauthorized cashier attempts to execute sales on the same terminal, **Then** the system prevents access until the active session is properly closed or transferred.

---

### User Story 4 - Sales Returns, Multi-Condition Inspection & Restocking Control (Priority: P1)

As a Customer Service Representative or POS Cashier, I need to look up original sales invoices, verify return eligibility and returnable quantities, inspect returned goods, categorize their condition (Good, Damaged, Defective, Quarantine, Expired), assign appropriate dispositions (Restock Sellable, Restock Damaged, Quarantine, Scrap), compute refunds using original historical prices/discounts/taxes, and generate credit notes or refund disbursements.

**Why this priority**: Protects profit margins, inventory valuation, and customer satisfaction while strictly preventing damaged items from contaminating sellable stock.

**Independent Test**: Can be fully tested by retrieving Invoice INV-001 containing 5 units of Product P at $20 (with 10% discount and 8% tax), returning 2 units with condition `DAMAGED` and disposition `RESTOCK_DAMAGED`, confirming that: (1) returnable qty on INV-001 decreases to 3; (2) returned value is computed exactly from historical unit net price; (3) 2 units are added to `DAMAGED` stock balance in the warehouse; (4) zero units enter `AVAILABLE` sellable stock; and (5) a Credit Note is generated.

**Acceptance Scenarios**:

1. **Given** a valid historical sales invoice, **When** a return is initiated, **Then** the system calculates `Returnable Quantity = Sold Quantity - Previously Returned Quantity` and prohibits returns exceeding this limit.
2. **Given** an item returned in `GOOD` condition with disposition `RESTOCK_SELLABLE`, **When** the return is posted, **Then** the central posting engine increases sellable `quantity_on_hand` and creates a ledger entry of type `SALES_RETURN`.
3. **Given** an item returned in `DAMAGED` or `DEFECTIVE` condition, **When** the return is posted, **Then** the system places the inventory into a dedicated `DAMAGED` or `QUARANTINE` stock status and strictly prohibits sellable availability.
4. **Given** a return request submitted past the company's authorized return window (e.g., 30 days), **When** submitted, **Then** the system flags the expiration and requires authorized Manager override before proceeding.
5. **Given** a return posting, **When** calculating refund amounts, **Then** the system snapshots the original line's unit price, pro-rated discounts, and taxes rather than current catalog prices.

---

### User Story 5 - Product Exchanges with Differential Payment or Refund (Priority: P1)

As a Store Cashier or Sales Representative, I need to process customer product exchanges as a linked pair of business operations (Sales Return + Replacement Sales Invoice), calculate the net monetary difference, collect additional payment or issue a customer refund, and update inventory movements for both items atomically.

**Why this priority**: Frequent customer retail requirement. Managing exchanges as linked documents preserves auditability, tax compliance, and inventory integrity.

**Independent Test**: Can be fully tested by initiating an exchange for a returned $100 item against a replacement $140 item, collecting the $40 difference via card, and verifying that the return and new invoice are permanently cross-referenced with both inventory balances updated accurately.

**Acceptance Scenarios**:

1. **Given** a customer requesting an exchange, **When** the returned item ($100) and new item ($150) are selected, **Then** the system creates a linked `SalesExchange` record calculating `Net Payable = $50`.
2. **Given** an exchange where the replacement item is lower in value ($80) than the returned item ($100), **When** confirmed, **Then** the system creates a customer refund or store credit for the $20 difference.
3. **Given** an even-value exchange ($100 returned for $100 replacement), **When** posted, **Then** the system executes both inventory movements without requiring monetary payment, while preserving full ledger traceability.

---

### User Story 6 - Purchase Receipts & Purchase Returns with Variance Tracking (Priority: P1)

As a Warehouse Receiving Clerk and Purchasing Manager, I need to receive goods against approved Purchase Orders, inspect incoming items for damage, record actual received quantities and purchase price variances, post inventory increases through the central engine, and execute purchase returns back to suppliers using historical purchase costs with linked supplier credit notes.

**Why this priority**: Core procurement supply chain loop. Governs vendor liabilities, inventory valuation, and supplier accountability for defective shipments.

**Independent Test**: Can be fully tested by receiving a PO of 100 units where 90 are accepted and 10 are rejected as damaged, posting the receipt to update inventory, creating a Purchase Return for the 10 damaged units back to the supplier, and verifying that a Supplier Credit Note is recorded with matching stock deductions.

**Acceptance Scenarios**:

1. **Given** an approved Purchase Order targeting Warehouse W1, **When** goods arrive and pass quality inspection, **Then** posting the Goods Receipt increases W1 stock balances and writes immutable ledger entries linked to the PO.
2. **Given** an over-receipt attempt exceeding the PO's approved quantity plus tolerance, **When** entered, **Then** the system blocks the receipt until formal procurement manager approval is granted.
3. **Given** defective goods identified after receipt, **When** a Purchase Return is created, **Then** the system validates that returned quantity <= eligible received quantity minus prior returns, uses historical purchase cost, decrements warehouse stock, and logs a supplier credit note.
4. **Given** an invoice from a supplier with price variance against the PO, **When** recorded, **Then** the system logs the price variance in `purchase_price_variances` without distorting physical warehouse quantities.

---

### User Story 7 - Multi-Stage Stock Transfers with In-Transit Accountability (Priority: P1)

As a Logistics Coordinator and Warehouse Supervisor, I need to execute stock transfers between warehouses using a three-stage workflow (Request/Approval → Dispatch → Receipt), where dispatched stock moves to company-owned "In-Transit" status, shortages or transit damages trigger investigation records, and accepted items increment destination warehouse balances upon receipt.

**Why this priority**: Eliminates stock shrinkage and phantom inventory between central warehouses and branch stores.

**Independent Test**: Can be fully tested by dispatching 100 units from Warehouse A, verifying that Warehouse A On Hand decreases by 100 while company In-Transit increases by 100, receiving 95 units at Warehouse B, and verifying that Warehouse B receives 95, In-Transit decreases to 0, and a 5-unit shortage investigation record is generated.

**Acceptance Scenarios**:

1. **Given** an approved transfer request, **When** Warehouse A dispatches the goods, **Then** Warehouse A sellable `quantity_on_hand` decreases, and an `IN_TRANSIT` balance belonging to the company is created.
2. **Given** dispatched in-transit stock, **When** looking up available stock at either the source or destination warehouse, **Then** the in-transit quantity is excluded from sellable availability.
3. **Given** goods arriving at Warehouse B, **When** the clerk confirms receipt of all dispatched quantities, **Then** the in-transit balance is cleared, and Warehouse B sellable stock increases accordingly.
4. **Given** an in-transit shipment arriving with missing units, **When** partial receipt is posted, **Then** the system records accepted quantities into destination stock, writes a shortage log, and assigns the discrepancy for investigation.

---

### User Story 8 - Centralized Payment Processing & Balance Reconciliation (Priority: P1)

As an Accounts Receivable/Payable Accountant, I need to record customer and supplier payments, allocate payments across single or multiple invoices, manage advance customer deposits, process refunds against verified credit notes, and maintain reliable real-time customer and supplier balances derived from transactional ledgers.

**Why this priority**: Enterprise financial integrity. Ensures invoices match payments, refunds are strictly governed, and customer/supplier aging balances are 100% auditable.

**Independent Test**: Can be fully tested by recording a $500 customer payment, allocating $300 to Invoice A and $200 to Invoice B, verifying both invoices update to `PAID`, customer outstanding balance decrements by $500, and all allocations are recorded in immutable payment tables.

**Acceptance Scenarios**:

1. **Given** an outstanding sales invoice, **When** a customer payment is recorded with valid payment method (Cash, Card, Transfer), **Then** the system creates a `PaymentTransaction`, updates invoice `paid_amount`, and sets status to `PARTIALLY_PAID` or `PAID`.
2. **Given** a single lump-sum customer payment, **When** an accountant allocates amounts across three separate open invoices, **Then** the system creates distinct `PaymentAllocation` records ensuring total allocations equal the payment amount.
3. **Given** a refund request, **When** processed, **Then** the system verifies that the refund amount does not exceed the refundable credit balance, registers a `RefundTransaction`, and deducts customer credit.
4. **Given** a payment reversal request for an erroneous entry, **When** approved by a Finance Manager, **Then** the system reverses the allocation, re-opens the original invoice balance, logs the reversal audit, and maintains the historical payment record.

---

### User Story 9 - Concurrency-Safe Document Numbering & Multi-Format Invoice Printing (Priority: P2)

As a System Administrator and Cashier, I need concurrency-safe sequential document numbering (with branch/terminal prefixes and annual reset options) and a versatile document generation and printing subsystem supporting A4 invoices, A5 delivery notes, and 80mm/58mm thermal receipts with complete print logs and reprint copy watermarks.

**Why this priority**: Statutory compliance, operational branding, and auditability. Document numbers must never collide or skip, and reprinting must be strictly tracked to prevent fraud.

**Independent Test**: Can be fully tested by generating two simultaneous invoices at Branch B1 and confirming they receive consecutive sequence numbers (e.g., `INV-B1-2026-0001` and `INV-B1-2026-0002`), printing the first receipt, reprinting it, and confirming the reprint displays a "COPY / DUPLICATE" watermark while logging the reprint event.

**Acceptance Scenarios**:

1. **Given** simultaneous invoice creations, **When** document numbers are generated, **Then** the system utilizes an atomic sequence counter per sequence definition to prevent duplicates or race conditions.
2. **Given** a posted invoice, **When** the user clicks "Print Receipt", **Then** the system renders the configured template (80mm thermal or A4 PDF) with company logo, tax registration, QR code, itemized taxes, and cashier info.
3. **Given** a document printed for the second time, **When** rendered, **Then** the system adds a distinct "COPY" watermark, increments the print counter, and records a `DocumentPrintLog` with user, timestamp, and printer name.
4. **Given** template customization by an administrator, **When** header/footer texts or return policies are updated, **Then** previously printed historical document data snapshots remain unchanged.

---

### User Story 10 - Enterprise Transactions Dashboard, Audit Trails & Reversals (Priority: P2)

As an Operations Manager or Corporate Auditor, I need a unified Transactions Dashboard to search, filter, and inspect all enterprise transactions across all modules, trace the full chronological lifecycle of any document (Order → Invoice → Payment → Return → Refund), and execute authorized transaction reversals with automated counter-entries.

**Why this priority**: Full traceability and regulatory transparency. Eliminates "black box" operational changes and provides root-cause analysis for discrepancies.

**Independent Test**: Can be fully tested by querying the dashboard with multi-criteria filters (Branch, Date Range, Transaction Type), selecting a transaction to view its visual lineage tree, and executing an authorized reversal that produces equal and opposite ledger counter-entries.

**Acceptance Scenarios**:

1. **Given** the Transactions Dashboard, **When** a user filters by Branch B1, Type `SALES_INVOICE`, and Date Range, **Then** the system returns paginated results in under 500ms with summary totals.
2. **Given** any transaction detail page, **When** viewed, **Then** the system renders the complete document lineage graph showing all related orders, receipts, payments, ledger movements, and audit log entries.
3. **Given** a posted inventory adjustment containing errors, **When** an authorized manager requests a reversal with mandatory justification, **Then** the system creates a linked counter-transaction of type `INVENTORY_REVERSAL`, posts opposite ledger entries, and marks the original transaction as `REVERSED`.
4. **Given** an auditor reviewing transaction history, **When** inspecting an entry, **Then** the system displays immutable snapshots of user ID, IP address, timestamp, prior values, and approval signatures.

---

### User Story 11 - Transaction Financial & Inventory Reconciliation Reporting (Priority: P3)

As an ERP Accountant and Inventory Controller, I need automated reconciliation tools that compare physical stock ledger entries with live `stock_balances` to detect drift, and cross-reference payment receipts with bank deposits and invoice settlements to identify unallocated funds or cash discrepancies.

**Why this priority**: Periodic compliance, financial closing, and discrepancy prevention. Guarantees that internal system balances remain 100% mathematically consistent.

**Independent Test**: Can be fully tested by running the Inventory Ledger Reconciliation for Warehouse W1, verifying that sum of all ledger movements matches current `quantity_on_hand` for all items, and generating a discrepancy report if any manual data corruption is simulated.

**Acceptance Scenarios**:

1. **Given** a warehouse reconciliation request, **When** executed, **Then** the engine verifies `Sum(Ledger In) - Sum(Ledger Out) == Current Stock Balance` for every inventory item, highlighting any discrepancies.
2. **Given** end-of-month financial closing, **When** running payment reconciliation, **Then** the system verifies that `Total Invoice Amount == Paid Amount + Outstanding Amount` across all open and closed invoices.
3. **Given** any detected reconciliation variance, **When** flagged, **Then** the system generates an audit alert and prevents closing the financial period until an authorized adjustment or explanation is registered.

---

### Edge Cases

- **Concurrent Checkout of Last Item**: When two cashiers simultaneously attempt to sell the single remaining unit of an item, the database row-level lock (`SELECT ... FOR UPDATE` on `stock_balances`) ensures exactly one transaction succeeds while the other is rejected with zero partial writes.
- **Cascading Returns Prevention**: When a customer returns 2 units of an item from an invoice of 5, and subsequently returns another 3 units, any third return attempt is blocked because `Cumulative Returned Quantity (5) == Sold Quantity (5)`.
- **Historical Price Drift on Returns**: When an item's catalog price has increased from $10 to $15 since the original sale, a sales return MUST compute refund value at the original sold price ($10) minus original discounts plus original taxes, completely ignoring current catalog pricing.
- **Negative Stock Lockout**: If an inventory adjustment or sales posting would cause `quantity_on_hand` to drop below zero, the posting engine immediately throws an `InsufficientStockException` and rolls back the database transaction.
- **Split Payment Failure**: If a customer pays $50 Cash and attempts to charge $50 on Card, and the card terminal declines, the entire checkout transaction is cancelled, returning the cart to editable state without recording orphaned cash receipts or inventory deductions.
- **In-Transit Shortage During Transfer**: If 10 units are dispatched from Warehouse A but only 8 arrive at Warehouse B, the destination receipt confirms 8 into Warehouse B sellable stock, clears 10 from in-transit stock, and automatically creates a 2-unit `TRANSFER_SHORTAGE` investigation record requiring formal write-off or supplier claim.
- **Network Timeout & Idempotent Replay**: If a POS terminal sends a checkout request and drops offline before receiving the response, resending the request with the same `idempotency_key` returns the already-created invoice and print payload without duplicating stock deduction or payment records.
- **Customer Change in Mid-Cart**: If a cashier switches the customer from Retail Walk-in to a VIP Customer after adding 10 items, the system prompts for confirmation, re-evaluates applicable price lists and volume tiers, and updates all line items before payment can be initiated.
- **Damaged Return Restocking Hazard**: Returned goods flagged as `DAMAGED` or `DEFECTIVE` are strictly prohibited from entering `AVAILABLE` sellable stock; they must route to `DAMAGED` or `QUARANTINE` stock status until authorized disposition.
- **Reversal of Paid Invoice**: An attempt to reverse a sales invoice that already has linked payments or partial returns is blocked; payments must first be formally refunded or unallocated before invoice cancellation/reversal can proceed.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Central Transaction Engine & Idempotency
- **FR-001**: The system MUST implement a centralized `TransactionEngine` through which all business operations that affect inventory or financial records are processed atomically.
- **FR-002**: Direct manipulation of `stock_balances`, `inventory_ledger_entries`, or financial balance records from frontend components, UI routes, or unvalidated endpoints MUST be strictly prohibited.
- **FR-003**: The engine MUST enforce idempotency for all critical operations (sales invoices, payments, refunds, goods receipts, transfer dispatches/receipts) via unique idempotency keys, returning existing records upon duplicate submissions.
- **FR-004**: All inventory posting operations MUST execute within an ACID database transaction utilizing pessimistic row-level locking (`SELECT ... FOR UPDATE`) sorted deterministically by warehouse, item, location, batch, and stock status to eliminate deadlocks.
- **FR-005**: The system MUST maintain a centralized `TransactionTypesRegistry` defining transaction codes, display names, categories, inventory impacts, financial impacts, default directions, approval requirements, and reversal capabilities.
- **FR-006**: Every posted transaction MUST produce corresponding immutable entries in `inventory_ledger_entries` recording transaction ID, line ID, item ID, warehouse ID, location ID, batch ID, direction, quantity, unit cost, and total value.
- **FR-007**: Posted inventory transactions and ledger entries MUST be immutable; modifications require authorized reversal transactions that produce equal and opposite counter-entries.
- **FR-008**: The system MUST strictly prohibit negative stock balances across all warehouses and stores (`quantity_on_hand >= 0`), throwing an immediate rollback error if any operation results in negative stock.

#### Point of Sale (POS) Integration & Sales Execution
- **FR-009**: The system MUST integrate the POS interface directly with the centralized Transaction Engine, validating terminal assignment, store assignment, branch scope, and active session status.
- **FR-010**: POS sales MUST deduct stock exclusively from the warehouse assigned to the active POS terminal; cashiers MUST NOT be permitted to select arbitrary or unauthorized warehouses.
- **FR-011**: Real-time sellable stock availability (`Available = On Hand - Reserved` in sellable status) MUST be validated both when items are added to the cart and again at the exact moment of payment posting under database locks.
- **FR-012**: POS checkout MUST support multiple simultaneous payment methods (Cash, Credit/Debit Card, Mobile Wallet, Store Credit, Customer Account).
- **FR-013**: The system MUST support partial payments only when the selected customer has an approved credit policy and sufficient credit limit.
- **FR-014**: Manual price overrides and line discounts exceeding configured cashier thresholds MUST require real-time elevation and approval by an authorized Store Manager.
- **FR-015**: When the customer is changed in an active POS cart, the system MUST require cashier confirmation and automatically recalculate prices based on the new customer's assigned price list and group.
- **FR-016**: Upon successful POS checkout, the system MUST atomically generate the `SalesInvoice`, record `PaymentTransaction` records, execute inventory deduction, and return the printable receipt payload.
- **FR-017**: Failed POS posting (e.g., payment decline or stock exhaustion) MUST roll back all database operations, leaving zero partial inventory or payment records.

#### POS Sessions & Cash Drawer Management
- **FR-018**: Cashiers MUST open an authorized POS session with a verified opening cash float before executing any sales transactions on a terminal.
- **FR-019**: Exactly one active session MUST be permitted per POS terminal at any given time.
- **FR-020**: The system MUST track all session cash movements, categorizing them into `OPENING_FLOAT`, `CASH_SALE`, `CASH_REFUND`, `CASH_IN` (deposit), and `CASH_OUT` (withdrawal/paid-out).
- **FR-021**: The system MUST calculate real-time expected drawer cash: `Expected Cash = Opening Float + Cash Sales + Cash In - Cash Refunds - Cash Out`.
- **FR-022**: Upon session closing, the cashier MUST declare actual counted cash by denomination, and the system MUST compute `Cash Variance = Actual Cash - Expected Cash`.
- **FR-023**: Sessions exhibiting cash variances exceeding company threshold MUST require mandatory discrepancy justification notes and formal approval by a Store Manager.
- **FR-024**: The system MUST maintain complete session summary reports detailing sales by payment method, total tax collected, discounts granted, voided lines, and cash discrepancies.

#### Internal Sales Management & Split Fulfillment
- **FR-025**: The system MUST support standard enterprise B2B sales workflows: Sales Quotation → Sales Order → Inventory Reservation → Fulfillment / Dispatch → Sales Invoice.
- **FR-026**: Sales Quotations and Sales Orders MUST NOT deduct physical `quantity_on_hand`.
- **FR-027**: Order confirmation MUST place stock into `quantity_reserved` for the specified warehouse, preventing those units from being sold to other orders or POS sales.
- **FR-028**: The system MUST support split warehouse fulfillment, allowing different lines or partial line quantities of a single Sales Order to be fulfilled from different warehouses.
- **FR-029**: Each fulfillment dispatch MUST generate a traceable fulfillment record, decrement `quantity_on_hand` and `quantity_reserved` at the fulfilling warehouse, and produce matching ledger entries.
- **FR-030**: Invoicing policies MUST support invoicing per fulfillment dispatch, full order invoicing upon complete fulfillment, or advance invoicing where permitted by corporate policy.
- **FR-031**: Invoicing quantities greater than eligible fulfilled quantities MUST be blocked unless explicitly authorized under an advance-billing rule.
- **FR-032**: Cancellation of an unfulfilled Sales Order MUST release all associated reservations back to sellable available inventory.

#### Sales Returns & Product Condition Inspection
- **FR-033**: The system MUST support processing sales returns from both the POS terminal interface and a dedicated Sales Returns management screen using the same centralized return engine.
- **FR-034**: Returns MUST validate against the original sales invoice, verifying that `Returnable Quantity = Sold Quantity - Previously Returned Quantity` is greater than zero.
- **FR-035**: Every return line MUST capture mandatory return reason, product condition (`GOOD`, `DAMAGED`, `DEFECTIVE`, `QUARANTINE`, `EXPIRED`, `MISSING_PARTS`), and destination warehouse.
- **FR-036**: The system MUST support multi-disposition routing: `RESTOCK_SELLABLE`, `RESTOCK_DAMAGED`, `MOVE_TO_QUARANTINE`, `RETURN_TO_SUPPLIER`, `WRITE_OFF_PENDING`, or `SCRAP_AFTER_APPROVAL`.
- **FR-037**: Returned products in `GOOD` condition routed to `RESTOCK_SELLABLE` MUST increment sellable stock balances; items with non-good conditions MUST NOT enter sellable availability.
- **FR-038**: Return monetary valuations MUST be calculated strictly using the original invoice's historical unit price, line discounts, and taxes; current product prices MUST NEVER be used.
- **FR-039**: Returns submitted beyond the authorized return period (e.g., 30 days) MUST require elevated managerial approval before posting.
- **FR-040**: Serial-tracked items returned MUST be validated against the exact serial numbers recorded on the original invoice; returned serials cannot be returned twice.
- **FR-041**: The return engine MUST generate an official Credit Note or Return Receipt upon posting.
- **FR-042**: Cumulative return amounts across partial returns MUST NEVER exceed the original invoice's refundable balance.

#### Product Exchanges
- **FR-043**: The system MUST implement product exchanges as two linked operations: a `SalesReturn` and a new replacement `SalesInvoice`, connected via a `SalesExchange` relationship record.
- **FR-044**: The exchange engine MUST calculate `Net Amount = Replacement Invoice Total - Returned Item Credit Value`.
- **FR-045**: If Net Amount > 0, the system MUST require payment collection for the difference before finalizing the exchange.
- **FR-046**: If Net Amount < 0, the system MUST issue a customer refund or store credit for the surplus difference.
- **FR-047**: Both inventory movements (restocking the returned item and deducting the replacement item) MUST be posted atomically to guarantee inventory consistency.

#### Purchasing Integration & Purchase Returns
- **FR-048**: The system MUST integrate the centralized Transaction Engine with the existing purchasing module, generating inventory movements upon Goods Receipt posting.
- **FR-049**: Goods Receipts MUST target a single approved warehouse and update stock balances only after formal quality inspection and posting.
- **FR-050**: Partial receipts and multiple receipts against a single Purchase Order MUST be fully supported, tracking remaining order quantities.
- **FR-051**: Actual purchase price differences between Purchase Orders and Supplier Invoices MUST be recorded in `purchase_price_variances` without distorting inventory ledger costs.
- **FR-052**: The system MUST support Purchase Returns against posted Goods Receipts or verified Supplier Invoices.
- **FR-053**: Purchase Returns MUST validate that returned quantity does not exceed `Received Quantity - Previously Returned Quantity`.
- **FR-054**: Purchase Returns MUST utilize historical purchase costs and decrement warehouse inventory balances upon posting.
- **FR-055**: A Purchase Return MUST generate a corresponding `SupplierCreditNote` or reduce outstanding supplier accounts payable balances.

#### Stock Transfers Integration
- **FR-056**: The system MUST preserve the approved three-stage stock transfer workflow: (1) Request & Approval, (2) Dispatch, (3) Receipt.
- **FR-057**: At dispatch, the system MUST decrement source warehouse sellable `quantity_on_hand` and increment company-owned `IN_TRANSIT` stock.
- **FR-058**: In-transit stock MUST NOT be counted as sellable availability at either the source or destination warehouse.
- **FR-059**: At receipt, the destination warehouse clerk MUST record actual accepted quantities, decrementing `IN_TRANSIT` stock and incrementing destination warehouse stock.
- **FR-060**: In the event of transit shortages or transit damages, the system MUST record accepted quantities, log a `TRANSFER_SHORTAGE` discrepancy, and clear the remaining in-transit balance.
- **FR-061**: Partial transfer receipts MUST be supported, maintaining the remaining unreceived balance in transit until final receipt or shortage investigation closure.
- **FR-062**: Transfer cancellations MUST be permitted only prior to dispatch; once dispatched, reversals MUST follow formal reversal posting rules.

#### Payments, Refunds & Customer/Supplier Balances
- **FR-063**: The system MUST maintain independent `PaymentTransaction` records supporting payment methods: `CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`, and `OTHER`.
- **FR-064**: Payment transactions MUST support allocation across one or multiple outstanding invoices, with `Total Allocated <= Payment Amount`.
- **FR-065**: The system MUST support Customer Advance Payments (deposits), maintaining an unallocated balance that can be applied to future invoices.
- **FR-066**: Customer refunds MUST require a valid credit balance or approved Credit Note and MUST NOT exceed the eligible refundable amount.
- **FR-067**: Failed or pending external payment attempts MUST NOT be marked as successful or update invoice payment status.
- **FR-068**: Payment reversals MUST be authorized, re-open affected invoice balances, log reversal details, and preserve the historical payment record.
- **FR-069**: Supplier payments MUST support partial payment, multi-invoice settlement, advance deposits, and supplier credit note offsets.
- **FR-070**: Customer and supplier balances MUST be calculated dynamically from posted invoices, credit notes, payments, and refunds rather than arbitrary manual field overwrites.
- **FR-071**: All monetary transactions MUST record the transaction currency, company base currency, and active exchange rate.
- **FR-072**: Financial records MUST be structured with accounting account classifications (Asset, COGS, Revenue, Accounts Receivable, Accounts Payable, Tax Payable) to facilitate future General Ledger integration.

#### Document Sequences, Templating & Printing Subsystem
- **FR-073**: The system MUST implement concurrency-safe document sequences supporting customizable prefixes, branch codes, terminal codes, year/month tokens, and padding lengths.
- **FR-074**: Document numbers MUST be unique within their sequence scope; once issued, document numbers MUST NEVER be reused or re-assigned.
- **FR-075**: The printing engine MUST support document templates for Sales Invoices, POS Receipts, Payment Receipts, Return Receipts, Credit Notes, Purchase Receipts, and Transfer Documents.
- **FR-076**: Configurable template formats MUST include Standard A4, A5, Thermal 80mm, and Thermal 58mm.
- **FR-077**: Invoice and receipt printouts MUST include company name, tax registration number, branch details, invoice number, date, cashier, itemized lines, discounts, tax breakdowns, totals, payment details, and QR verification codes.
- **FR-078**: The system MUST distinguish between original prints and reprints; reprints MUST prominently display a "COPY / REPRINT" watermark.
- **FR-079**: Every document print and reprint event MUST create an immutable `DocumentPrintLog` recording document ID, document type, user ID, timestamp, printer name, print type, and copy count.
- **FR-080**: Document generation and printing MUST be decoupled from posting; print failures MUST NOT roll back or invalidate a successfully posted transaction.
- **FR-081**: Template modifications MUST NOT alter historical invoice line data, historical tax snapshots, or past document copies.
- **FR-082**: The POS interface MUST support automatic printing upon successful checkout as well as manual reprinting.

#### RBAC, Scope & Separation of Duties
- **FR-083**: Access to all transaction operations MUST be governed by granular permissions following the `module.resource.action` convention (e.g., `pos.accept_payment`, `return.approve_high_value`).
- **FR-084**: Explicit `DENY` permission overrides MUST take precedence over `GRANT` overrides and assigned role permissions.
- **FR-085**: The system MUST enforce strict branch and warehouse scope assignments; users cannot view or transact on branches or warehouses outside their assigned scope.
- **FR-086**: POS operations MUST strictly restrict cashiers to their assigned POS terminal and associated store/warehouse.
- **FR-087**: The system MUST enforce Separation of Duties: users are prohibited from approving transactions, returns, refunds, or adjustments they created themselves.
- **FR-088**: Configurable approval policies MUST govern transaction thresholds (e.g., discounts > 10%, refunds > $100, adjustments > $500).
- **FR-089**: All sensitive database operations MUST be protected by PostgreSQL Row Level Security (RLS) enforcing active employee assignment and scope.
- **FR-090**: Supabase service-role credentials MUST NEVER be exposed to frontend clients; posting operations must execute through authenticated backend services.

#### Audit Trail, Reversals & Reconciliation
- **FR-091**: The system MUST maintain a unified Transactions Dashboard providing search, multi-criteria filtering, sorting, server-side pagination, and data export.
- **FR-092**: Every transaction detail view MUST render the complete document lineage graph linking all related parent and child documents.
- **FR-093**: Every creation, status change, approval, posting, printing, and reversal event MUST generate an immutable audit log entry.
- **FR-094**: Reversals MUST require formal manager approval with mandatory justification notes and MUST generate linked counter-transactions.
- **FR-095**: The system MUST provide an Inventory Reconciliation tool that verifies mathematical consistency between `inventory_ledger_entries` and live `stock_balances`.
- **FR-096**: The system MUST provide a Financial Reconciliation tool that verifies invoice totals against cumulative payment allocations and credit balances.
- **FR-097**: End-of-day POS reconciliation MUST cross-reference session cash totals with registered cash sales and logged cash movements.
- **FR-098**: Business events (e.g., `sales.invoice.posted`, `inventory.stock.decreased`, `payment.completed`) MUST be published reliably to the transactional outbox (`EventOutbox`) after transaction commit.

---

### Key Entities *(include if feature involves data)*

- **TransactionType**: System registry defining all valid transaction codes (`POS_SALE`, `INTERNAL_SALE`, `SALES_INVOICE`, `SALES_RETURN`, `SALES_EXCHANGE`, `PURCHASE_RECEIPT`, `PURCHASE_RETURN`, `TRANSFER_DISPATCH`, `TRANSFER_RECEIPT`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `CUSTOMER_PAYMENT`, `SUPPLIER_PAYMENT`, etc.), category, inventory impact, financial impact, approval rules, and reversal capabilities.
- **Customer**: Master entity representing retail and commercial clients. Holds customer code, name, category, tax ID, phone, email, assigned price list, customer group, payment terms, credit limit, current balance, and active status.
- **CustomerGroup**: Segmentation entity for pricing rules and discount policies (e.g., Retail, Wholesale, VIP, Corporate).
- **PosTerminal**: Hardware/workstation terminal registered to a specific Store and Branch, with assigned default Warehouse, cash drawer hardware settings, and active status.
- **PosSession**: Cash drawer work session for a terminal. Holds cashier employee ID, opening float, opening timestamp, closing timestamp, closing cash counts, expected cash, actual cash, variance amount, status (`OPEN`, `CLOSED`, `RECONCILED`), and supervisor approval reference.
- **PosSessionCashMovement**: Granular drawer cash movements. Holds session ID, movement type (`OPENING_FLOAT`, `CASH_SALE`, `CASH_REFUND`, `CASH_IN`, `CASH_OUT`), amount, reason, authorized by employee ID, and timestamp.
- **SalesOrder**: Commercial B2B order header. Holds order number, customer ID, branch ID, order date, delivery date, status (`DRAFT`, `CONFIRMED`, `PARTIALLY_FULFILLED`, `FULFILLED`, `CANCELLED`), currency, subtotal, discount, tax, grand total, and payment terms.
- **SalesOrderLine**: Item line within a sales order. Holds inventory item ID, ordered quantity, fulfilled quantity, reserved quantity, unit price, discount percentage, tax rate, and allocated fulfilling warehouse.
- **SalesInvoice**: Official sales billing document generated from POS or internal sales. Holds invoice number, order reference, customer ID, branch ID, store ID, warehouse ID, pos session ID, cashier ID, invoice date, due date, status (`DRAFT`, `POSTED`, `CANCELLED`, `REVERSED`), payment status (`UNPAID`, `PARTIALLY_PAID`, `PAID`, `REFUNDED`), subtotal, tax amount, discount amount, grand total, paid amount, outstanding amount, currency, and idempotency key.
- **SalesInvoiceLine**: Itemized product line on a sales invoice. Holds inventory item ID, quantity, unit of measure, unit price, historical cost, line discount, line tax, subtotal, batch ID, serial numbers, and fulfilling warehouse ID.
- **SalesInvoiceTax**: Tax breakdown item for an invoice line or invoice header. Holds tax ID, tax rate, taxable amount, and calculated tax amount.
- **SalesReturn**: Return document header. Holds return number, original invoice ID, customer ID, branch ID, warehouse ID, return date, status (`DRAFT`, `SUBMITTED`, `APPROVED`, `POSTED`, `REJECTED`), return reason ID, total return amount, refund status, and approving employee ID.
- **SalesReturnLine**: Item line on a return. Holds original invoice line ID, inventory item ID, returned quantity, product condition, disposition, historical unit price, line tax refund, line discount reversal, net refund amount, and restocked warehouse/location ID.
- **SalesReturnInspection**: Quality inspection record for returned merchandise. Holds return line ID, inspector employee ID, inspection date, condition verdict, test notes, and recommended disposition.
- **SalesExchange**: Association linking a `SalesReturn` to a replacement `SalesInvoice`. Holds return ID, replacement invoice ID, return credit amount, replacement total amount, net difference amount, settlement status, and cashier ID.
- **PurchaseReturn**: Return document for supplier items. Holds purchase return number, purchase receipt ID, purchase order ID, supplier ID, warehouse ID, return date, status, total cost, reason, and supplier credit note reference.
- **PurchaseReturnLine**: Item line on a purchase return. Holds purchase receipt line ID, inventory item ID, returned quantity, unit cost, line subtotal, batch ID, and serial numbers.
- **PaymentTransaction**: Financial payment movement. Holds payment number, payment type (`CUSTOMER_PAYMENT`, `SUPPLIER_PAYMENT`, `CUSTOMER_REFUND`, `SUPPLIER_REFUND`), customer ID, supplier ID, branch ID, payment method (`CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`), amount, currency, exchange rate, payment reference/transaction ID, pos session ID, status (`PENDING`, `COMPLETED`, `FAILED`, `REVERSED`), idempotency key, and received by employee ID.
- **PaymentAllocation**: Detail entity allocating payment sums across specific documents. Holds payment transaction ID, sales invoice ID, supplier invoice ID, allocated amount, and allocation timestamp.
- **RefundTransaction**: Disbursement record representing cash/card payout or store credit issuance against an approved return.
- **CustomerCredit**: Account ledger tracking customer credit notes, store credits, deposits, and their ongoing redemption.
- **DocumentSequence**: Concurrency-safe numbering configuration. Holds sequence code, branch ID, terminal ID, document type, prefix, suffix, current value, padding length, yearly reset flag, and active status.
- **InvoiceTemplate**: Visual template definition for document printing. Holds template name, document type, layout format (`A4`, `A5`, `THERMAL_80MM`, `THERMAL_58MM`), header config, footer config, logo settings, barcode/QR rules, tax display rules, and language.
- **DocumentPrintLog**: Immutable print history log. Holds document type, document ID, template ID, printed by employee ID, printed at timestamp, printer name, print type (`ORIGINAL`, `REPRINT`), copy count, and print status.
- **InventoryTransaction**: Central inventory document (existing model extended with Phase 10 transaction types).
- **InventoryTransactionLine**: Line item for inventory movements (existing model).
- **InventoryLedgerEntry**: Immutable accounting record of physical stock movement (existing model).
- **StockBalance**: Live physical inventory balances by item, warehouse, location, batch, and status (existing model).

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: POS checkout execution latency remains under 1,500 milliseconds from payment confirmation to transaction commit, ledger generation, and print payload rendering.
- **SC-002**: 100% prevention of duplicate invoice generation or duplicate stock deduction under network retries or repeated submissions through idempotent API design.
- **SC-003**: Exactly 0 occurrences of negative stock balances across all warehouse and store inventories (`quantity_on_hand >= 0` universally enforced).
- **SC-004**: 100% of sales returns accurately apply original historical invoice prices, discounts, and taxes rather than contemporary catalog prices.
- **SC-005**: 100% enforcement of Separation of Duties with zero allowance for self-approval of transactions, discounts, returns, or refunds.
- **SC-006**: 100% mathematical reconciliation between `inventory_ledger_entries` movements and live `stock_balances` across all warehouses.
- **SC-007**: Document sequence generation guarantees zero duplicate numbers and zero race collisions under concurrent multi-terminal workloads of at least 50 simultaneous transactions per branch.
- **SC-008**: Chronological transaction audit lineage trees (Order → Invoice → Payment → Return → Refund) load and display completely in under 1,000 milliseconds.
- **SC-009**: 100% of document reprints are clearly identified and stamped with a "COPY / REPRINT" watermark and registered in `DocumentPrintLog`.
- **SC-010**: All unit, integration, and end-to-end tests across the 38 mandatory test scenarios pass with zero regression in existing inventory, purchasing, or auth modules.

---

## Assumptions

1. **Single-Company Multi-Branch Architecture**: The application operates for a single corporate enterprise with multiple branches, independent warehouses, central storage, and retail stores; multi-tenancy (`tenant_id`) is strictly excluded.
2. **Supabase Auth & Employee Assignment**: Authentication is handled via Supabase Auth UUIDs mapped to `Employee` records (`auth_user_id`); no secondary authentication tables will be created.
3. **Core Stock Posting Engine Reuse**: The centralized inventory posting engine in `src/modules/stock-balance/services/stock-posting-engine.service.ts` will serve as the underlying executor for physical inventory deduction, row locking, and immutable ledger generation.
4. **Accounting Modularity**: Full double-entry general ledger is out of scope for Phase 10; however, all transaction and payment records are stamped with standard financial classifications (Revenue, Asset, COGS, Accounts Receivable, Accounts Payable, Tax) to ensure seamless future GL integration.
5. **Hardware & Printing Architecture**: Thermal and A4 printing will be driven by browser print standards and headless PDF generation services; physical ESC/POS hardware bridges will be supported via raw receipt markup and standard web-print dialogs.
6. **No Client-Side Inventory Manipulation**: Client web and POS applications submit intentions to backend API endpoints; no client-side code possesses permission to directly modify stock balance tables or ledger records.
7. **Exchange Rate Snapshots**: Multi-currency transactions snapshot the active exchange rate from the central `CurrencyRate` table at the moment of posting and persist the converted value in the company's base currency.
8. **UI Framework Consistency**: All frontend screens will be constructed using the repository's established UI standards (React, TanStack Router, TanStack Query, shadcn/ui components, Tailwind CSS, Lucide icons, and React Hook Form with Zod schemas).

---

## Clarifications Needed

The following key architectural parameters have reasonable enterprise defaults but can be refined before planning:

### Question 1: POS Offline Capability vs. Strict Real-Time Locking

**Context**: Section 7 and FR-008 dictate that negative stock is strictly prohibited and POS checkout requires atomic inventory deduction with pessimistic row locking. In retail environments, network disruptions can occur.

**What we need to know**: Should POS checkout require continuous online connectivity with real-time stock balance verification, or should an offline queuing mode be supported with local buffer quotas?

**Suggested Answers**:

| Option | Answer | Implications |
|--------|--------|--------------|
| A (Recommended) | **Online-Only with Real-Time Locking** | Guarantees zero negative stock, absolute inventory accuracy, and instant payment reconciliation. Terminal halts checkout if server connectivity drops. |
| B | **Offline Queued Mode with Reconciliation** | Cashier can complete offline cash sales using local storage queue; transactions sync upon reconnection. Requires handling stock shortages as post-sync exceptions. |
| C | **Allocated Buffer Quotas** | A pre-allocated stock buffer is assigned to the terminal; offline sales deduct only from the local buffer. Prevents negative central stock but limits offline item quantities. |

---

### Question 2: Customer Credit & Advance Payment Auto-Application

**Context**: Section 14 and FR-065 cover Customer Advance Payments and Store Credits. When an eligible customer checks out at POS or on an internal sales order, should existing credit balances be automatically suggested/applied?

**What we need to know**: How should customer credit balances be integrated during POS and Sales checkout?

**Suggested Answers**:

| Option | Answer | Implications |
|--------|--------|--------------|
| A (Recommended) | **Explicit Selection with Balance Notification** | Cashier is notified of available credit balance; applying credit requires explicit selection and cashier confirmation with customer approval. |
| B | **Automatic Credit Offset** | System automatically applies available customer credit first, reducing the remaining payable balance to cash/card. |
| C | **Manager-Authorized Credit Application** | Applying store credit or customer account balance requires entering a supervisor PIN or manager override code. |

---

### Question 3: Multi-Level Approval Workflow Routing

**Context**: Section 19 and FR-088 define configurable approval policies for refunds, discounts, and high-value write-offs.

**What we need to know**: Should approval thresholds follow single-tier threshold routing or sequential multi-level escalation?

**Suggested Answers**:

| Option | Answer | Implications |
|--------|--------|--------------|
| A (Recommended) | **Tiered Single-Role Routing** | Transactions route directly to the single authority tier required by their magnitude (e.g., Refund <= $200 -> Store Manager; Refund > $200 -> Finance Manager). Fastest checkout resolution. |
| B | **Sequential Multi-Level Escalation** | High-value transactions must be approved sequentially by all tiers (e.g., first Store Manager, then Finance Manager). Maximum control but increases approval turnaround time. |
| C | **Parallel Quorum Approval** | High-value transactions require approvals from any two managers within authorized departments. |
