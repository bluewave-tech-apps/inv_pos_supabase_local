# Phase 1 Data Model: Refund Management Module

**Feature**: `017-refund-management`  
**Date**: 2026-11-15  
**Precision Standard**: All monetary & quantity columns use `NUMERIC(18, 4)` (and `NUMERIC(18, 6)` for `exchange_rate`). Floating-point types (`FLOAT`, `DOUBLE PRECISION`, `REAL`) are strictly prohibited.  
**Deletion Policy**: Financial and historical references use `ON DELETE RESTRICT`. Completed refund requests, approvals, dispositions, payments, attempts, and status history are protected against physical deletion.  
**Documentation Policy**: Every new table and every new column MUST include `COMMENT ON TABLE` and `COMMENT ON COLUMN` in SQL migrations explaining what the field represents, why it exists, how it affects business operations, and validation/calculation rules.

---

## 1. Domain Enums

| Enum | Values |
|---|---|
| `RefundType` | `FULL_REFUND`, `PARTIAL_REFUND`, `QUANTITY_REFUND`, `EXCHANGE`, `REFUND_WITHOUT_RETURN`, `DEFECTIVE_RETURN`, `ORDER_CANCELLATION` |
| `RefundSource` | `POS`, `MANAGEMENT`, `ONLINE_CHANNEL`, `CUSTOMER_SERVICE`, `OTHER_SUPPORTED_CHANNEL` |
| `RefundStatus` | `DRAFT`, `REQUESTED`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `RECEIVED`, `INSPECTION_PENDING`, `INSPECTED`, `PROCESSING`, `PARTIALLY_COMPLETED`, `COMPLETED`, `CANCELLED`, `CLOSED` |
| `RefundPaymentStatus` | `NOT_STARTED`, `PENDING`, `PROCESSING`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `CANCELLED` |
| `RefundInventoryStatus` | `NOT_RECEIVED`, `RECEIVED`, `INSPECTION_PENDING`, `DISPOSITION_PENDING`, `PARTIALLY_PROCESSED`, `PROCESSED` |
| `RefundApprovalDecision` | `PENDING`, `APPROVED`, `REJECTED` |
| `RefundInspectionStatus` | `PENDING`, `IN_PROGRESS`, `PASSED`, `FAILED`, `PARTIAL` |
| `RefundDispositionType` | `RESTOCK`, `QUARANTINE`, `DAMAGED`, `SCRAP`, `RETURN_TO_SUPPLIER`, `HOLD` |
| `RefundAttachmentType` | `RECEIPT`, `PRODUCT_PHOTO`, `DAMAGE_PROOF`, `APPROVAL_DOC`, `OTHER` |

*(Reuses existing `ReturnProductCondition`, `PaymentMethod`, `PaymentTransactionStatus`, `OutboxStatus` where applicable.)*

---

## 2. Core Entities & Schema Specification

### 2.1 `refund_reasons`
Configurable catalog of return/refund reasons.
- `id` (`BIGSERIAL PK`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `code` (`VARCHAR(50) NOT NULL`) — unique per company
- `name_en` (`VARCHAR(120) NOT NULL`)
- `name_ar` (`VARCHAR(120) NOT NULL`)
- `description` (`TEXT`)
- `requires_approval` (`BOOLEAN NOT NULL DEFAULT false`) — forces approval workflow even below monetary limit
- `requires_physical_return` (`BOOLEAN NOT NULL DEFAULT true`)
- `requires_inspection` (`BOOLEAN NOT NULL DEFAULT true`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `sort_order` (`SMALLINT NOT NULL DEFAULT 0`)
- `created_at`, `updated_at` (`TIMESTAMPTZ NOT NULL`)
- **Constraints**: `UNIQUE (company_id, code)`

### 2.2 `refund_policies` & `refund_policy_rules`
Company-level refund configuration and fine-grained rule matrix.

**`refund_policies`**:
- `id` (`UUID PK DEFAULT gen_random_uuid()`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `policy_code` (`VARCHAR(60) NOT NULL`)
- `name_en` (`VARCHAR(150) NOT NULL`)
- `name_ar` (`VARCHAR(150) NOT NULL`)
- `description` (`TEXT`)
- `is_default` (`BOOLEAN NOT NULL DEFAULT false`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `effective_from` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- `effective_to` (`TIMESTAMPTZ`)
- `created_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `created_at`, `updated_at` (`TIMESTAMPTZ NOT NULL`)
- **Constraints**: `UNIQUE (company_id, policy_code)`

**`refund_policy_rules`**:
- `id` (`UUID PK DEFAULT gen_random_uuid()`)
- `policy_id` (`UUID NOT NULL FK -> refund_policies.id ON DELETE CASCADE`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `branch_id` (`BIGINT FK -> branches.id ON DELETE RESTRICT`) — optional branch override
- `sales_channel_id` (`UUID FK -> sales_channels.id ON DELETE RESTRICT`) — optional channel scope
- `product_category_id` (`BIGINT FK -> product_categories.id ON DELETE RESTRICT`) — optional category scope
- `refund_type` (`RefundType`) — optional specific refund type rule
- `max_return_days` (`INT NOT NULL DEFAULT 14 CHECK (max_return_days >= 0)`)
- `max_amount_without_approval` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (max_amount_without_approval >= 0)`)
- `approval_levels_required` (`SMALLINT NOT NULL DEFAULT 1 CHECK (approval_levels_required >= 0)`)
- `allow_self_approval` (`BOOLEAN NOT NULL DEFAULT false`)
- `allow_refund_without_invoice` (`BOOLEAN NOT NULL DEFAULT false`)
- `allow_refund_without_return` (`BOOLEAN NOT NULL DEFAULT false`)
- `require_return_inspection` (`BOOLEAN NOT NULL DEFAULT true`)
- `allow_split_refund_payments` (`BOOLEAN NOT NULL DEFAULT true`)
- `allowed_payment_methods` (`JSONB NOT NULL DEFAULT '["CASH","CARD","STORE_CREDIT"]'`)
- `promotion_clawback_mode` (`VARCHAR(40) NOT NULL DEFAULT 'PROPORTIONAL_ALLOCATION'`) — governs BOGO/bundle return adjustments
- `priority` (`INT NOT NULL DEFAULT 100`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `created_at`, `updated_at` (`TIMESTAMPTZ NOT NULL`)
- **Indexes**: `(company_id, is_active, priority)`, `(policy_id, branch_id, sales_channel_id, product_category_id)`

### 2.3 `refund_requests`
Central header representing a refund/return case.
- `id` (`BIGSERIAL PK`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `refund_number` (`VARCHAR(50) NOT NULL`) — unique per company (`REF-YYYYMM-XXXXXX`)
- `sales_invoice_id` (`BIGINT FK -> sales_invoices.id ON DELETE RESTRICT`) — nullable ONLY when `refund_without_invoice` exception is authorized
- `sales_order_id` (`BIGINT FK -> sales_orders.id ON DELETE RESTRICT`)
- `customer_id` (`BIGINT FK -> customers.id ON DELETE RESTRICT`)
- `branch_id` (`BIGINT NOT NULL FK -> branches.id ON DELETE RESTRICT`)
- `store_id` (`TEXT FK -> stores.id ON DELETE RESTRICT`)
- `pos_terminal_id` (`TEXT FK -> pos_terminals.id ON DELETE RESTRICT`)
- `cash_session_id` (`BIGINT FK -> pos_sessions.id ON DELETE RESTRICT`)
- `register_session_id` (`BIGINT FK -> pos_register_sessions.id ON DELETE RESTRICT`)
- `sales_channel_id` (`UUID FK -> sales_channels.id ON DELETE RESTRICT`)
- `sales_return_id` (`BIGINT UNIQUE FK -> sales_returns.id ON DELETE RESTRICT`) — optional bridge to legacy return record
- `exchange_id` (`BIGINT UNIQUE FK -> sales_exchanges.id ON DELETE RESTRICT`) — populated for `EXCHANGE`
- `replacement_invoice_id` (`BIGINT FK -> sales_invoices.id ON DELETE RESTRICT`) — populated for `EXCHANGE`
- `refund_source` (`RefundSource NOT NULL`)
- `refund_type` (`RefundType NOT NULL`)
- `status` (`RefundStatus NOT NULL DEFAULT 'DRAFT'`)
- `payment_status` (`RefundPaymentStatus NOT NULL DEFAULT 'NOT_STARTED'`)
- `inventory_status` (`RefundInventoryStatus NOT NULL DEFAULT 'NOT_RECEIVED'`)
- `requires_physical_return` (`BOOLEAN NOT NULL DEFAULT true`)
- `requires_inspection` (`BOOLEAN NOT NULL DEFAULT true`)
- `is_without_invoice` (`BOOLEAN NOT NULL DEFAULT false`)
- `policy_override_applied` (`BOOLEAN NOT NULL DEFAULT false`)
- `policy_override_reason` (`TEXT`)
- `currency_id` (`SMALLINT NOT NULL FK -> currencies.id ON DELETE RESTRICT`)
- `exchange_rate` (`NUMERIC(18,6) NOT NULL DEFAULT 1.000000 CHECK (exchange_rate > 0)`)
- `subtotal` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (subtotal >= 0)`)
- `discount_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (discount_amount >= 0)`)
- `promotion_clawback_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (promotion_clawback_amount >= 0)`)
- `tax_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (tax_amount >= 0)`)
- `total_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (total_amount >= 0)`)
- `approved_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (approved_amount >= 0)`)
- `refunded_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (refunded_amount >= 0)`)
- `reason_id` (`BIGINT FK -> refund_reasons.id ON DELETE RESTRICT`)
- `notes` (`TEXT`)
- `idempotency_key` (`VARCHAR(128) UNIQUE`)
- `created_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `submitted_at` (`TIMESTAMPTZ`)
- `approved_by` (`BIGINT FK -> employees.id ON DELETE RESTRICT`)
- `approved_at` (`TIMESTAMPTZ`)
- `completed_at` (`TIMESTAMPTZ`)
- `cancelled_at` (`TIMESTAMPTZ`)
- `closed_at` (`TIMESTAMPTZ`)
- `created_at`, `updated_at` (`TIMESTAMPTZ NOT NULL`)
- **Constraints & Indexes**:
  - `UNIQUE (company_id, refund_number)`
  - `CHECK (approved_amount <= total_amount)`
  - `CHECK (refunded_amount <= total_amount)`
  - `CHECK (is_without_invoice = true OR sales_invoice_id IS NOT NULL OR refund_type = 'ORDER_CANCELLATION')`
  - Indexes: `(company_id, branch_id, status, created_at DESC)`, `(sales_invoice_id)`, `(sales_order_id)`, `(customer_id)`, `(payment_status)`, `(inventory_status)`, `(created_by, created_at DESC)`

### 2.4 `refund_items`
Line-level items and frozen historical calculation snapshots.
- `id` (`BIGSERIAL PK`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `sales_item_id` (`BIGINT FK -> sales_invoice_lines.id ON DELETE RESTRICT`) — nullable only when `is_without_invoice = true` or pre-invoice `ORDER_CANCELLATION`
- `sales_order_line_id` (`BIGINT FK -> sales_order_lines.id ON DELETE RESTRICT`)
- `product_id` (`BIGINT NOT NULL FK -> products.id ON DELETE RESTRICT`)
- `variant_id` (`BIGINT FK -> product_variants.id ON DELETE RESTRICT`)
- `inventory_item_id` (`BIGINT NOT NULL FK -> inventory_items.id ON DELETE RESTRICT`)
- `unit_id` (`BIGINT NOT NULL FK -> unit_of_measures.id ON DELETE RESTRICT`)
- `quantity` (`NUMERIC(18,4) NOT NULL CHECK (quantity > 0)`)
- `received_quantity` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (received_quantity >= 0 AND received_quantity <= quantity)`)
- `disposed_quantity` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (disposed_quantity >= 0 AND disposed_quantity <= received_quantity)`)
- `unit_price` (`NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0)`) — snapshot from original sale line
- `discount_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (discount_amount >= 0)`) — line + allocated order discount
- `promotion_clawback_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (promotion_clawback_amount >= 0)`)
- `tax_amount` (`NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (tax_amount >= 0)`)
- `refund_amount` (`NUMERIC(18,4) NOT NULL CHECK (refund_amount >= 0)`)
- `reason_id` (`BIGINT FK -> refund_reasons.id ON DELETE RESTRICT`)
- `condition` (`ReturnProductCondition NOT NULL DEFAULT 'GOOD'`)
- `batch_id` (`BIGINT FK -> inventory_batches.id ON DELETE RESTRICT`)
- `serial_numbers` (`JSONB`) — optional array of validated serial numbers
- `notes` (`TEXT`)
- `created_at` (`TIMESTAMPTZ NOT NULL`)
- **Indexes**: `(refund_id)`, `(sales_item_id)`, `(product_id, variant_id)`

### 2.5 `refund_approvals`
Multi-level approval workflow history.
- `id` (`BIGSERIAL PK`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `approval_level` (`SMALLINT NOT NULL DEFAULT 1 CHECK (approval_level >= 1)`)
- `policy_rule_id` (`UUID FK -> refund_policy_rules.id ON DELETE SET NULL`)
- `requested_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `approved_by` (`BIGINT FK -> employees.id ON DELETE RESTRICT`)
- `decision` (`RefundApprovalDecision NOT NULL DEFAULT 'PENDING'`)
- `comments` (`TEXT`)
- `decided_at` (`TIMESTAMPTZ`)
- `created_at` (`TIMESTAMPTZ NOT NULL`)
- **Indexes**: `(refund_id, approval_level)`, `(decision, created_at)`

### 2.6 `refund_inspections`
Physical return inspection records per refund item.
- `id` (`BIGSERIAL PK`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `refund_item_id` (`BIGINT NOT NULL FK -> refund_items.id ON DELETE RESTRICT`)
- `warehouse_id` (`BIGINT NOT NULL FK -> warehouses.id ON DELETE RESTRICT`)
- `inspected_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `inspection_status` (`RefundInspectionStatus NOT NULL`)
- `product_condition` (`ReturnProductCondition NOT NULL`)
- `inspected_quantity` (`NUMERIC(18,4) NOT NULL CHECK (inspected_quantity > 0)`)
- `verified_serial_numbers` (`JSONB`)
- `verified_batch_id` (`BIGINT FK -> inventory_batches.id ON DELETE RESTRICT`)
- `inspection_notes` (`TEXT`)
- `inspected_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- **Indexes**: `(refund_item_id)`, `(refund_id, warehouse_id)`

### 2.7 `refund_item_dispositions`
Multi-disposition split allocations per returned item.
- `id` (`BIGSERIAL PK`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `refund_item_id` (`BIGINT NOT NULL FK -> refund_items.id ON DELETE RESTRICT`)
- `warehouse_id` (`BIGINT NOT NULL FK -> warehouses.id ON DELETE RESTRICT`)
- `warehouse_location_id` (`BIGINT FK -> warehouse_locations.id ON DELETE RESTRICT`)
- `disposition_type` (`RefundDispositionType NOT NULL`)
- `quantity` (`NUMERIC(18,4) NOT NULL CHECK (quantity > 0)`)
- `batch_id` (`BIGINT FK -> inventory_batches.id ON DELETE RESTRICT`)
- `serial_numbers` (`JSONB`)
- `inventory_movement_id` (`BIGINT UNIQUE FK -> inventory_transactions.id ON DELETE RESTRICT`) — nullable until posted; `UNIQUE` guarantees single posting per disposition
- `purchase_return_id` (`BIGINT FK -> purchase_returns.id ON DELETE RESTRICT`) — optional link for `RETURN_TO_SUPPLIER`
- `processed_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `processed_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- `notes` (`TEXT`)
- **Indexes**: `(refund_item_id)`, `(warehouse_id, disposition_type)`

### 2.8 `refund_payments` & `refund_payment_attempts`
Financial refund payment instructions and immutable attempt history.

**`refund_payments`**:
- `id` (`BIGSERIAL PK`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `original_payment_id` (`BIGINT FK -> payment_transactions.id ON DELETE RESTRICT`)
- `payment_transaction_id` (`BIGINT UNIQUE FK -> payment_transactions.id ON DELETE RESTRICT`) — settled payment record
- `refund_transaction_id` (`BIGINT UNIQUE FK -> refund_transactions.id ON DELETE RESTRICT`) — settled financial refund header
- `cash_movement_id` (`BIGINT UNIQUE FK -> pos_session_cash_movements.id ON DELETE RESTRICT`) — POS cash drawer link
- `payment_method_id` (`UUID FK -> payment_methods_catalog.id ON DELETE RESTRICT`)
- `payment_method` (`PaymentMethod NOT NULL`)
- `amount` (`NUMERIC(18,4) NOT NULL CHECK (amount > 0)`)
- `currency_id` (`SMALLINT NOT NULL FK -> currencies.id ON DELETE RESTRICT`)
- `status` (`RefundPaymentStatus NOT NULL DEFAULT 'PENDING'`)
- `external_reference` (`VARCHAR(120)`)
- `idempotency_key` (`VARCHAR(128) NOT NULL UNIQUE`)
- `is_reconciled` (`BOOLEAN NOT NULL DEFAULT false`)
- `reconciled_by` (`BIGINT FK -> employees.id ON DELETE RESTRICT`)
- `reconciled_at` (`TIMESTAMPTZ`)
- `processed_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `processed_at` (`TIMESTAMPTZ`)
- `created_at`, `updated_at` (`TIMESTAMPTZ NOT NULL`)
- **Indexes**: `(refund_id, status)`, `(company_id, status, created_at)`

**`refund_payment_attempts`**:
- `id` (`BIGSERIAL PK`)
- `refund_payment_id` (`BIGINT NOT NULL FK -> refund_payments.id ON DELETE RESTRICT`)
- `attempt_number` (`INT NOT NULL CHECK (attempt_number >= 1)`)
- `status` (`VARCHAR(30) NOT NULL`) — `PENDING`, `SUCCEEDED`, `FAILED`
- `provider_name` (`VARCHAR(80) NOT NULL`)
- `provider_reference` (`VARCHAR(120)`)
- `error_code` (`VARCHAR(80)`)
- `error_message` (`TEXT`)
- `request_metadata` (`JSONB`) — sanitized (no PAN/CVV/secrets)
- `response_metadata` (`JSONB`) — sanitized
- `attempted_by` (`BIGINT FK -> employees.id ON DELETE RESTRICT`)
- `attempted_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- **Constraints**: `UNIQUE (refund_payment_id, attempt_number)`

### 2.9 `refund_attachments` & `refund_status_history`
Evidence attachments and immutable status transition history.

**`refund_attachments`**:
- `id` (`UUID PK DEFAULT gen_random_uuid()`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `refund_item_id` (`BIGINT FK -> refund_items.id ON DELETE RESTRICT`)
- `attachment_type` (`RefundAttachmentType NOT NULL`)
- `file_name` (`VARCHAR(255) NOT NULL`)
- `storage_path` (`VARCHAR(500) NOT NULL`)
- `mime_type` (`VARCHAR(100) NOT NULL`)
- `file_size_bytes` (`INT NOT NULL CHECK (file_size_bytes > 0)`)
- `uploaded_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)

**`refund_status_history`**:
- `id` (`BIGSERIAL PK`)
- `refund_id` (`BIGINT NOT NULL FK -> refund_requests.id ON DELETE RESTRICT`)
- `previous_status` (`RefundStatus`)
- `new_status` (`RefundStatus NOT NULL`)
- `changed_by` (`BIGINT NOT NULL FK -> employees.id ON DELETE RESTRICT`)
- `change_reason` (`TEXT`)
- `metadata` (`JSONB`)
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- **Indexes**: `(refund_id, created_at DESC)`

### 2.10 `app_notifications` (Shared Navbar Notification Center)
Lightweight company/branch/employee-targeted notification inbox populated by `EventOutbox` handlers.
- `id` (`UUID PK DEFAULT gen_random_uuid()`)
- `company_id` (`BIGINT NOT NULL FK -> companies.id ON DELETE RESTRICT`)
- `branch_id` (`BIGINT FK -> branches.id ON DELETE RESTRICT`)
- `recipient_employee_id` (`BIGINT FK -> employees.id ON DELETE CASCADE`) — or role/permission-targeted broadcast if null
- `target_permission_key` (`VARCHAR(100)`)
- `event_type` (`VARCHAR(80) NOT NULL`)
- `entity_type` (`VARCHAR(60) NOT NULL`)
- `entity_id` (`VARCHAR(100) NOT NULL`)
- `title_en`, `title_ar` (`VARCHAR(200) NOT NULL`)
- `body_en`, `body_ar` (`TEXT NOT NULL`)
- `action_url` (`VARCHAR(255)`)
- `is_read` (`BOOLEAN NOT NULL DEFAULT false`)
- `read_at` (`TIMESTAMPTZ`)
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
- **Indexes**: `(recipient_employee_id, is_read, created_at DESC)`, `(company_id, branch_id, created_at DESC)`

---

## 3. State Machines & Concurrency Guarantees

### 3.1 Overall Refund Status (`RefundStatus`)
- `DRAFT` → `REQUESTED` | `CANCELLED`
- `REQUESTED` → `PENDING_APPROVAL` | `APPROVED` | `CANCELLED`
- `PENDING_APPROVAL` → `APPROVED` | `REJECTED` | `CANCELLED`
- `APPROVED` → `RECEIVED` | `INSPECTION_PENDING` | `PROCESSING` | `PARTIALLY_COMPLETED` | `COMPLETED` | `CANCELLED`
- `RECEIVED` → `INSPECTION_PENDING` | `INSPECTED` | `PROCESSING`
- `INSPECTION_PENDING` → `INSPECTED`
- `INSPECTED` → `PROCESSING` | `PARTIALLY_COMPLETED` | `COMPLETED`
- `PROCESSING` → `PARTIALLY_COMPLETED` | `COMPLETED`
- `PARTIALLY_COMPLETED` → `COMPLETED`
- `COMPLETED` → `CLOSED` (immutable; corrections only via compensating reversal)
- `REJECTED`, `CANCELLED`, `CLOSED` → Terminal states.

### 3.2 Payment Status (`RefundPaymentStatus`)
- `NOT_STARTED` → `PENDING` | `CANCELLED`
- `PENDING` → `PROCESSING` | `FAILED` | `PARTIALLY_REFUNDED` | `REFUNDED` | `CANCELLED`
- `PROCESSING` → `PARTIALLY_REFUNDED` | `REFUNDED` | `FAILED`
- `FAILED` → `PENDING` | `PROCESSING` (via authorized retry only)
- `PARTIALLY_REFUNDED` → `PROCESSING` | `REFUNDED` | `FAILED`

### 3.3 Inventory Return Status (`RefundInventoryStatus`)
- `NOT_RECEIVED` → `RECEIVED` | `PROCESSED` *(only when `requires_physical_return = false`)*
- `RECEIVED` → `INSPECTION_PENDING` | `DISPOSITION_PENDING`
- `INSPECTION_PENDING` → `DISPOSITION_PENDING`
- `DISPOSITION_PENDING` → `PARTIALLY_PROCESSED` | `PROCESSED`
- `PARTIALLY_PROCESSED` → `PROCESSED`

### 3.4 Concurrency & Immutability Mechanisms
1. **Refundable Quantity Lock**: Creation/submission locks target `sales_invoice_lines` rows with `SELECT ... FOR UPDATE`, computes `quantity - returned_quantity`, validates requested quantities, and increments `returned_quantity` atomically; rejection or cancellation of a pre-completion request decrements `returned_quantity` back inside a `FOR UPDATE` transaction.
2. **Duplicate Inventory Movement Prevention**: `refund_item_dispositions.inventory_movement_id` is `UNIQUE` and updated atomically via `UPDATE ... WHERE id = $1 AND inventory_movement_id IS NULL`.
3. **Duplicate Payment Prevention**: `refund_payments.idempotency_key` is `UNIQUE`; payment execution locks the `refund_payments` row `FOR UPDATE`, verifies `SUM(succeeded amounts) + amount <= approved_amount`, and commits pending + `event_outbox` before calling external gateways.
4. **Immutability DB Trigger**: PostgreSQL `BEFORE UPDATE OR DELETE` trigger prevents deleting rows from `refund_requests`, `refund_items`, `refund_approvals`, `refund_payment_attempts`, and `refund_status_history` (and blocks updating financial amounts on `COMPLETED`/`CLOSED` refunds).
