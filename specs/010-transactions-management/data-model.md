# Enterprise Data Model: Transactions Management System (Phase 10)

**Branch**: `010-transactions-management`  
**Date**: 2026-11-09  
**Feature Spec**: [`specs/010-transactions-management/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    Company ||--o{ Branch : operates
    Company ||--o{ TransactionType : registers
    Company ||--o{ DocumentSequence : configures
    Company ||--o{ InvoiceTemplate : defines
    Branch ||--o{ Store : contains
    Branch ||--o{ Warehouse : contains
    Store ||--o{ PosTerminal : equips
    PosTerminal ||--o{ PosSession : conducts
    PosSession ||--o{ PosSessionCashMovement : logs
    PosSession ||--o{ SalesInvoice : generates

    Customer ||--o{ SalesOrder : places
    Customer ||--o{ SalesInvoice : receives
    Customer ||--o{ SalesReturn : requests
    Customer ||--o{ PaymentTransaction : submits
    Customer ||--o{ CustomerCredit : holds

    SalesOrder ||--o{ SalesOrderLine : contains
    SalesOrder ||--o{ SalesInvoice : fulfills

    SalesInvoice ||--o{ SalesInvoiceLine : itemizes
    SalesInvoice ||--o{ SalesInvoiceTax : details
    SalesInvoice ||--o{ SalesInvoiceDiscount : applies
    SalesInvoice ||--o{ PaymentAllocation : settles
    SalesInvoice ||--o{ DocumentPrintLog : tracks_prints
    SalesInvoice ||--|| InventoryTransaction : posts_stock

    SalesReturn ||--o{ SalesReturnLine : itemizes
    SalesReturn ||--o{ SalesReturnInspection : inspects
    SalesReturn ||--|| SalesExchange : links_exchange
    SalesReturn ||--|| InventoryTransaction : restocks_stock

    SalesExchange ||--|| SalesInvoice : replacement_invoice

    Supplier ||--o{ PurchaseOrder : receives
    PurchaseOrder ||--o{ PurchaseReceipt : receives_goods
    PurchaseReceipt ||--o{ PurchaseReturn : returns_items
    PurchaseReturn ||--o{ PurchaseReturnLine : itemizes
    PurchaseReturn ||--|| InventoryTransaction : deducts_stock

    PaymentTransaction ||--o{ PaymentAllocation : distributes
    PaymentTransaction ||--o{ RefundTransaction : disburses

    InventoryTransaction ||--o{ InventoryTransactionLine : details
    InventoryTransaction ||--o{ InventoryLedgerEntry : writes_immutable
    InventoryTransactionLine ||--o{ StockBalance : updates_balances
```

---

## 2. Enumerations

```prisma
enum TransactionCategory {
  SALES
  PURCHASING
  INVENTORY
  FINANCIAL
  RETURN
  TRANSFER
}

enum FinancialImpact {
  DEBIT
  CREDIT
  NONE
}

enum PosSessionStatus {
  OPEN
  CLOSED
  RECONCILED
}

enum CashMovementType {
  OPENING_FLOAT
  CASH_SALE
  CASH_REFUND
  CASH_IN
  CASH_OUT
}

enum SalesOrderStatus {
  DRAFT
  CONFIRMED
  PARTIALLY_FULFILLED
  FULFILLED
  CANCELLED
}

enum SalesInvoiceStatus {
  DRAFT
  POSTED
  CANCELLED
  REVERSED
}

enum InvoicePaymentStatus {
  UNPAID
  PARTIALLY_PAID
  PAID
  REFUNDED
}

enum SalesReturnStatus {
  DRAFT
  SUBMITTED
  APPROVED
  POSTED
  REJECTED
}

enum ReturnProductCondition {
  GOOD
  DAMAGED
  DEFECTIVE
  QUARANTINE
  EXPIRED
  MISSING_PARTS
}

enum ReturnDisposition {
  RESTOCK_SELLABLE
  RESTOCK_DAMAGED
  MOVE_TO_QUARANTINE
  RETURN_TO_SUPPLIER
  WRITE_OFF_PENDING
  SCRAP_AFTER_APPROVAL
}

enum PurchaseReturnStatus {
  DRAFT
  SUBMITTED
  APPROVED
  POSTED
  CANCELLED
}

enum PaymentMethod {
  CASH
  CARD
  BANK_TRANSFER
  MOBILE_WALLET
  STORE_CREDIT
  OTHER
}

enum PaymentTransactionType {
  CUSTOMER_PAYMENT
  SUPPLIER_PAYMENT
  CUSTOMER_REFUND
  SUPPLIER_REFUND
}

enum PaymentTransactionStatus {
  PENDING
  COMPLETED
  FAILED
  REVERSED
}

enum DocumentLayoutFormat {
  A4
  A5
  THERMAL_80MM
  THERMAL_58MM
}

enum PrintType {
  ORIGINAL
  REPRINT
}
```

---

## 3. Core Relational Entities

### 3.1. Transaction Core & Numbering

#### `transaction_types`
Central registry of all transaction types.
- `id`: `Int` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `code`: `VarChar(50)` (Unique per company, e.g. `POS_SALE`, `INTERNAL_SALE`, `SALES_INVOICE`, `SALES_RETURN`, `SALES_EXCHANGE`, `PURCHASE_RECEIPT`, `PURCHASE_RETURN`, `TRANSFER_DISPATCH`, `TRANSFER_RECEIPT`, `CUSTOMER_PAYMENT`, `SUPPLIER_PAYMENT`)
- `name`: `VarChar(100)`
- `category`: `TransactionCategory`
- `source_module`: `VarChar(50)`
- `inventory_impact`: `TransactionDirection` (`IN`, `OUT`, `NONE`)
- `financial_impact`: `FinancialImpact` (`DEBIT`, `CREDIT`, `NONE`)
- `requires_approval`: `Boolean` (default `false`)
- `approval_threshold`: `Decimal(18, 4)?`
- `supports_reversal`: `Boolean` (default `true`)
- `is_active`: `Boolean` (default `true`)
- `created_at`, `updated_at`: `Timestamptz`

#### `document_sequences`
Concurrency-safe sequential number generator.
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt?` (FK -> `branches.id`)
- `terminal_id`: `String?` (FK -> `pos_terminals.id`)
- `document_type`: `VarChar(50)` (e.g. `SALES_INVOICE`, `RECEIPT`, `RETURN`, `ORDER`)
- `prefix`: `VarChar(20)` (e.g. `INV-BR01-`)
- `suffix`: `VarChar(20)?`
- `current_val`: `BigInt` (default `0`)
- `padding_length`: `Int` (default `6`)
- `yearly_reset`: `Boolean` (default `true`)
- `last_reset_year`: `Int?`
- `created_at`, `updated_at`: `Timestamptz`
- **Constraints**: `UNIQUE(company_id, branch_id, terminal_id, document_type)`

---

### 3.2. Customer Master & Customer Groups

#### `customer_groups`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `code`: `VarChar(50)` (Unique per company)
- `name`: `VarChar(100)`
- `discount_percent`: `Decimal(5, 2)` (default `0.00`)
- `priority`: `Int` (default `1`)
- `is_active`: `Boolean` (default `true`)
- `created_at`, `updated_at`: `Timestamptz`

#### `customers`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `customer_group_id`: `BigInt?` (FK -> `customer_groups.id`)
- `customer_code`: `VarChar(50)` (Unique per company)
- `name`: `VarChar(150)`
- `tax_id`: `VarChar(50)?`
- `phone`: `VarChar(30)?`
- `email`: `VarChar(150)?`
- `payment_terms`: `VarChar(100)?`
- `credit_limit`: `Decimal(18, 4)` (default `0.0000`)
- `current_balance`: `Decimal(18, 4)` (default `0.0000`)
- `allow_credit_sales`: `Boolean` (default `false`)
- `is_active`: `Boolean` (default `true`)
- `created_at`, `updated_at`: `Timestamptz`
- **Indexes**: `INDEX(company_id, is_active)`, `INDEX(phone)`, `INDEX(email)`

#### `customer_credits`
Ledger of store credits and customer deposits.
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `customer_id`: `BigInt` (FK -> `customers.id`)
- `source_document_type`: `VarChar(50)` (e.g. `SALES_RETURN`, `ADVANCE_DEPOSIT`)
- `source_document_id`: `BigInt`
- `original_amount`: `Decimal(18, 4)`
- `remaining_amount`: `Decimal(18, 4)`
- `expiry_date`: `Date?`
- `status`: `VarChar(30)` (`ACTIVE`, `EXHAUSTED`, `EXPIRED`)
- `created_at`, `updated_at`: `Timestamptz`

---

### 3.3. POS Terminals & Drawer Sessions

#### `pos_terminals`
- `id`: `String` (PK, UUID)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `store_id`: `String` (FK -> `stores.id`)
- `assigned_warehouse_id`: `BigInt` (FK -> `warehouses.id`)
- `terminal_code`: `VarChar(50)` (Unique per store)
- `name`: `VarChar(100)`
- `receipt_header`: `Text?`
- `receipt_footer`: `Text?`
- `ip_address`: `VarChar(45)?`
- `is_active`: `Boolean` (default `true`)
- `created_at`, `updated_at`: `Timestamptz`

#### `pos_sessions`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `terminal_id`: `String` (FK -> `pos_terminals.id`)
- `cashier_employee_id`: `BigInt` (FK -> `employees.id`)
- `opened_at`: `Timestamptz` (default `now()`)
- `closed_at`: `Timestamptz?`
- `status`: `PosSessionStatus` (default `OPEN`)
- `opening_float`: `Decimal(18, 4)` (default `0.0000`)
- `expected_cash`: `Decimal(18, 4)` (default `0.0000`)
- `actual_cash`: `Decimal(18, 4)?`
- `cash_variance`: `Decimal(18, 4)?`
- `total_sales`: `Decimal(18, 4)` (default `0.0000`)
- `total_returns`: `Decimal(18, 4)` (default `0.0000`)
- `closing_notes`: `Text?`
- `reconciled_by_employee_id`: `BigInt?` (FK -> `employees.id`)
- `reconciled_at`: `Timestamptz?`
- `created_at`, `updated_at`: `Timestamptz`
- **Indexes**: `INDEX(terminal_id, status)`, `INDEX(cashier_employee_id, opened_at)`

#### `pos_session_cash_movements`
- `id`: `BigInt` (PK, autoincrement)
- `pos_session_id`: `BigInt` (FK -> `pos_sessions.id`, onDelete Cascade)
- `movement_type`: `CashMovementType`
- `amount`: `Decimal(18, 4)`
- `payment_transaction_id`: `BigInt?` (FK -> `payment_transactions.id`)
- `reason`: `Text?`
- `authorized_by_employee_id`: `BigInt?` (FK -> `employees.id`)
- `created_at`: `Timestamptz` (default `now()`)

---

### 3.4. Sales Orders & Invoices

#### `sales_orders`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `customer_id`: `BigInt` (FK -> `customers.id`)
- `order_number`: `VarChar(50)` (Unique per company)
- `order_date`: `Date`
- `delivery_date`: `Date?`
- `status`: `SalesOrderStatus` (default `DRAFT`)
- `currency_id`: `Int` (FK -> `currencies.id`)
- `exchange_rate`: `Decimal(18, 6)` (default `1.000000`)
- `subtotal`: `Decimal(18, 4)`
- `discount_total`: `Decimal(18, 4)` (default `0.0000`)
- `tax_total`: `Decimal(18, 4)` (default `0.0000`)
- `grand_total`: `Decimal(18, 4)`
- `notes`: `Text?`
- `created_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `created_at`, `updated_at`: `Timestamptz`

#### `sales_order_lines`
- `id`: `BigInt` (PK, autoincrement)
- `sales_order_id`: `BigInt` (FK -> `sales_orders.id`, onDelete Cascade)
- `inventory_item_id`: `BigInt` (FK -> `inventory_items.id`)
- `warehouse_id`: `BigInt` (FK -> `warehouses.id`) - *Fulfilling warehouse for split orders*
- `ordered_quantity`: `Decimal(18, 4)`
- `fulfilled_quantity`: `Decimal(18, 4)` (default `0.0000`)
- `reserved_quantity`: `Decimal(18, 4)` (default `0.0000`)
- `unit_price`: `Decimal(18, 4)`
- `discount_percent`: `Decimal(5, 2)` (default `0.00`)
- `tax_rate`: `Decimal(5, 2)` (default `0.00`)
- `line_total`: `Decimal(18, 4)`

#### `sales_invoices`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `store_id`: `String?` (FK -> `stores.id`)
- `warehouse_id`: `BigInt` (FK -> `warehouses.id`)
- `pos_terminal_id`: `String?` (FK -> `pos_terminals.id`)
- `pos_session_id`: `BigInt?` (FK -> `pos_sessions.id`)
- `sales_order_id`: `BigInt?` (FK -> `sales_orders.id`)
- `customer_id`: `BigInt` (FK -> `customers.id`)
- `invoice_number`: `VarChar(50)` (Unique per company)
- `invoice_date`: `Date`
- `status`: `SalesInvoiceStatus` (default `DRAFT`)
- `payment_status`: `InvoicePaymentStatus` (default `UNPAID`)
- `currency_id`: `Int` (FK -> `currencies.id`)
- `exchange_rate`: `Decimal(18, 6)` (default `1.000000`)
- `subtotal`: `Decimal(18, 4)`
- `discount_amount`: `Decimal(18, 4)` (default `0.0000`)
- `tax_amount`: `Decimal(18, 4)` (default `0.0000`)
- `grand_total`: `Decimal(18, 4)`
- `paid_amount`: `Decimal(18, 4)` (default `0.0000`)
- `outstanding_amount`: `Decimal(18, 4)`
- `idempotency_key`: `VarChar(128)?` (Unique)
- `inventory_transaction_id`: `BigInt?` (Unique, FK -> `inventory_transactions.id`)
- `cashier_employee_id`: `BigInt` (FK -> `employees.id`)
- `notes`: `Text?`
- `posted_at`: `Timestamptz?`
- `created_at`, `updated_at`: `Timestamptz`
- **Indexes**: `INDEX(company_id, branch_id, invoice_date)`, `INDEX(customer_id, payment_status)`, `INDEX(pos_session_id)`

#### `sales_invoice_lines`
- `id`: `BigInt` (PK, autoincrement)
- `sales_invoice_id`: `BigInt` (FK -> `sales_invoices.id`, onDelete Cascade)
- `inventory_item_id`: `BigInt` (FK -> `inventory_items.id`)
- `warehouse_id`: `BigInt` (FK -> `warehouses.id`)
- `location_id`: `BigInt?` (FK -> `warehouse_locations.id`)
- `batch_id`: `BigInt?` (FK -> `inventory_batches.id`)
- `quantity`: `Decimal(18, 4)`
- `unit_of_measure_id`: `Int` (FK -> `units_of_measure.id`)
- `unit_price`: `Decimal(18, 4)`
- `unit_cost_snapshot`: `Decimal(18, 4)` - *Historical cost for COGS and margin analysis*
- `discount_amount`: `Decimal(18, 4)` (default `0.0000`)
- `tax_amount`: `Decimal(18, 4)` (default `0.0000`)
- `line_total`: `Decimal(18, 4)`
- `returned_quantity`: `Decimal(18, 4)` (default `0.0000`) - *Cumulative returns guardrail*

---

### 3.5. Returns & Product Exchanges

#### `sales_returns`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `original_sales_invoice_id`: `BigInt` (FK -> `sales_invoices.id`)
- `customer_id`: `BigInt` (FK -> `customers.id`)
- `return_number`: `VarChar(50)` (Unique per company)
- `return_date`: `Date`
- `status`: `SalesReturnStatus` (default `DRAFT`)
- `total_refund_amount`: `Decimal(18, 4)`
- `is_refunded`: `Boolean` (default `false`)
- `inventory_transaction_id`: `BigInt?` (Unique, FK -> `inventory_transactions.id`)
- `created_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `approved_by_employee_id`: `BigInt?` (FK -> `employees.id`)
- `approved_at`: `Timestamptz?`
- `rejection_reason`: `Text?`
- `created_at`, `updated_at`: `Timestamptz`

#### `sales_return_lines`
- `id`: `BigInt` (PK, autoincrement)
- `sales_return_id`: `BigInt` (FK -> `sales_returns.id`, onDelete Cascade)
- `sales_invoice_line_id`: `BigInt` (FK -> `sales_invoice_lines.id`)
- `inventory_item_id`: `BigInt` (FK -> `inventory_items.id`)
- `quantity`: `Decimal(18, 4)`
- `condition`: `ReturnProductCondition`
- `disposition`: `ReturnDisposition`
- `destination_warehouse_id`: `BigInt` (FK -> `warehouses.id`)
- `destination_location_id`: `BigInt?` (FK -> `warehouse_locations.id`)
- `original_unit_price`: `Decimal(18, 4)` - *Snapshot from original invoice line*
- `refund_tax_amount`: `Decimal(18, 4)`
- `refund_line_total`: `Decimal(18, 4)`

#### `sales_exchanges`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `sales_return_id`: `BigInt` (Unique, FK -> `sales_returns.id`)
- `replacement_invoice_id`: `BigInt` (Unique, FK -> `sales_invoices.id`)
- `return_credit_amount`: `Decimal(18, 4)`
- `replacement_total_amount`: `Decimal(18, 4)`
- `net_difference`: `Decimal(18, 4)` - *Positive: customer pays; Negative: customer refunded*
- `created_at`: `Timestamptz` (default `now()`)

#### `purchase_returns`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `purchase_order_id`: `BigInt?` (FK -> `purchase_orders.id`)
- `purchase_receipt_id`: `BigInt` (FK -> `purchase_receipts.id`)
- `supplier_id`: `BigInt` (FK -> `suppliers.id`)
- `return_number`: `VarChar(50)` (Unique per company)
- `return_date`: `Date`
- `status`: `PurchaseReturnStatus` (default `DRAFT`)
- `total_cost`: `Decimal(18, 4)`
- `supplier_credit_note_ref`: `VarChar(100)?`
- `inventory_transaction_id`: `BigInt?` (Unique, FK -> `inventory_transactions.id`)
- `created_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `approved_by_employee_id`: `BigInt?` (FK -> `employees.id`)
- `created_at`, `updated_at`: `Timestamptz`

#### `purchase_return_lines`
- `id`: `BigInt` (PK, autoincrement)
- `purchase_return_id`: `BigInt` (FK -> `purchase_returns.id`, onDelete Cascade)
- `purchase_receipt_line_id`: `BigInt` (FK -> `purchase_receipt_lines.id`)
- `inventory_item_id`: `BigInt` (FK -> `inventory_items.id`)
- `warehouse_id`: `BigInt` (FK -> `warehouses.id`)
- `quantity`: `Decimal(18, 4)`
- `unit_cost`: `Decimal(18, 4)`
- `line_total`: `Decimal(18, 4)`
- `reason`: `Text?`

---

### 3.6. Payments, Allocations & Balances

#### `payment_transactions`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `branch_id`: `BigInt` (FK -> `branches.id`)
- `payment_number`: `VarChar(50)` (Unique per company)
- `payment_type`: `PaymentTransactionType`
- `payment_method`: `PaymentMethod`
- `customer_id`: `BigInt?` (FK -> `customers.id`)
- `supplier_id`: `BigInt?` (FK -> `suppliers.id`)
- `pos_session_id`: `BigInt?` (FK -> `pos_sessions.id`)
- `amount`: `Decimal(18, 4)`
- `currency_id`: `Int` (FK -> `currencies.id`)
- `exchange_rate`: `Decimal(18, 6)` (default `1.000000`)
- `payment_reference`: `VarChar(100)?` (e.g. Card Authorization Code, Bank Transfer Reference)
- `status`: `PaymentTransactionStatus` (default `COMPLETED`)
- `idempotency_key`: `VarChar(128)?` (Unique)
- `reversed_payment_id`: `BigInt?` (Unique, FK -> `payment_transactions.id`)
- `received_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `created_at`, `updated_at`: `Timestamptz`

#### `payment_allocations`
- `id`: `BigInt` (PK, autoincrement)
- `payment_transaction_id`: `BigInt` (FK -> `payment_transactions.id`, onDelete Cascade)
- `sales_invoice_id`: `BigInt?` (FK -> `sales_invoices.id`)
- `purchase_return_id`: `BigInt?` (FK -> `purchase_returns.id`)
- `allocated_amount`: `Decimal(18, 4)`
- `allocated_at`: `Timestamptz` (default `now()`)

#### `refund_transactions`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `payment_transaction_id`: `BigInt` (Unique, FK -> `payment_transactions.id`)
- `sales_return_id`: `BigInt?` (FK -> `sales_returns.id`)
- `refund_reason`: `Text?`
- `approved_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `approved_at`: `Timestamptz`

---

### 3.7. Document Printing Subsystem

#### `invoice_templates`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `template_name`: `VarChar(100)`
- `document_type`: `VarChar(50)` (e.g. `SALES_INVOICE`, `POS_RECEIPT`, `CREDIT_NOTE`)
- `layout_format`: `DocumentLayoutFormat`
- `logo_url`: `VarChar(255)?`
- `header_text`: `Text?`
- `footer_text`: `Text?`
- `return_policy_text`: `Text?`
- `show_tax_breakdown`: `Boolean` (default `true`)
- `show_qr_code`: `Boolean` (default `true`)
- `is_default`: `Boolean` (default `false`)
- `created_at`, `updated_at`: `Timestamptz`

#### `document_print_logs`
- `id`: `BigInt` (PK, autoincrement)
- `company_id`: `BigInt` (FK -> `companies.id`)
- `document_type`: `VarChar(50)`
- `document_id`: `BigInt`
- `template_id`: `BigInt?` (FK -> `invoice_templates.id`)
- `print_type`: `PrintType` (`ORIGINAL`, `REPRINT`)
- `copy_count`: `Int` (default `1`)
- `printer_name`: `VarChar(100)?`
- `printed_by_employee_id`: `BigInt` (FK -> `employees.id`)
- `printed_at`: `Timestamptz` (default `now()`)
- `print_status`: `VarChar(30)` (`SUCCESS`, `FAILED`)
- **Indexes**: `INDEX(document_type, document_id)`, `INDEX(printed_at)`

---

## 4. State Machines & Status Transitions

### 4.1. Sales Invoice Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Draft
    DRAFT --> POSTED : Post & Deduct Stock
    DRAFT --> CANCELLED : Discard Draft
    POSTED --> REVERSED : Formal Reversal (Manager Approved)
    CANCELLED --> [*]
    REVERSED --> [*]
```

### 4.2. Invoice Payment Lifecycle
```mermaid
stateDiagram-v2
    [*] --> UNPAID : Invoice Created
    UNPAID --> PARTIALLY_PAID : Partial Payment Received
    UNPAID --> PAID : Full Payment Received
    PARTIALLY_PAID --> PAID : Remainder Received
    PAID --> REFUNDED : Returned & Refunded
```

### 4.3. Sales Return Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT : Look up Invoice & Items
    DRAFT --> SUBMITTED : Submit for Inspection/Approval
    SUBMITTED --> APPROVED : Manager Approves
    SUBMITTED --> REJECTED : Policy Violation
    APPROVED --> POSTED : Restock Stock & Generate Credit Note
    REJECTED --> [*]
    POSTED --> [*]
```

### 4.4. POS Drawer Session Lifecycle
```mermaid
stateDiagram-v2
    [*] --> OPEN : Cashier Enters Opening Float
    OPEN --> CLOSED : Cashier Enters Actual Counts
    CLOSED --> RECONCILED : Manager Approves Variances
    RECONCILED --> [*]
```

