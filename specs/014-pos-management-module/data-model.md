# Database Design & Data Model: Point of Sale (POS) Management Module

**Feature**: `014-pos-management-module` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)

---

## 1. Entity-Relationship Diagram (POS Domain & ERP Integrations)

```mermaid
erDiagram
    Company ||--o{ Branch : owns
    Branch ||--o{ Store : contains
    Store ||--o{ StoreWarehouse : authorizes
    Warehouse ||--o{ StoreWarehouse : serves
    Warehouse ||--o{ WarehouseServiceBranch : services
    Branch ||--o{ WarehouseServiceBranch : served_by

    Store ||--o{ PosTerminal : hosts
    Warehouse ||--o{ PosTerminal : default_warehouse
    InvoiceTemplate ||--o{ PosTerminal : receipt_template
    PriceList ||--o{ PosTerminal : default_price_list
    Currency ||--o{ PosTerminal : default_currency

    PosTerminal ||--o{ PosTerminalWarehouse : allows_warehouses
    Warehouse ||--o{ PosTerminalWarehouse : mapped_to
    PosTerminal ||--o{ PosTerminalEmployee : assigns_staff
    Employee ||--o{ PosTerminalEmployee : assigned_to
    Employee ||--o| EmployeePosCredential : has_pin

    PosTerminal ||--o{ PosDevice : operates_devices
    PosTerminal ||--o{ PosTerminalPrinter : configures_printers
    PosTerminal ||--o{ PosTerminalPaymentMethod : enables_methods
    PosTerminal ||--o{ PosSetting : terminal_overrides

    Store ||--o{ PosCashRegister : owns_registers
    PosTerminal ||--o{ PosTerminalRegister : pairs_with
    PosCashRegister ||--o{ PosTerminalRegister : paired_to
    PosCashRegister ||--o{ PosRegisterSession : opens_sessions

    PosTerminal ||--o{ PosSession : runs_sessions
    PosDevice ||--o{ PosSession : device_session
    PosRegisterSession ||--o{ PosSession : linked_register_session
    PosRegisterSession ||--o{ PosSessionCashMovement : records_cash_movements

    PosTerminal ||--o{ PosEmployeeShift : tracks_shifts
    Employee ||--o{ PosEmployeeShift : works_shift

    PosTerminal ||--o{ PosSuspendedCart : parks_carts
    PosSuspendedCart ||--o{ PosSuspendedCartLine : contains_lines
    PosTerminal ||--o{ PosActionApproval : requests_approvals
    ApprovalPolicy ||--o{ PosActionApproval : governs
    PosTerminal ||--o{ PosOfflineOperation : queues_offline

    PosSession ||--o{ SalesInvoice : posts_invoices
    PosRegisterSession ||--o{ SalesInvoice : settles_cash
    PosEmployeeShift ||--o{ SalesInvoice : attributes_sales
    SalesInvoice ||--o{ SalesInvoiceLine : has_lines
    SalesInvoice ||--o{ PaymentAllocation : paid_by
    PaymentTransaction ||--o{ PaymentAllocation : allocates
    SalesInvoice ||--o{ SalesReturn : returned_via
```

---

## 2. New Enums & Extended Enums

### Extended Existing Enums
- **`PosSessionStatus`**: existing `OPEN`, `CLOSED`, `RECONCILED` + add **`FORCE_CLOSED`**.
- **`CashMovementType`**: existing `OPENING_FLOAT`, `CASH_SALE`, `CASH_REFUND`, `CASH_IN`, `CASH_OUT` + add **`ADJUSTMENT`**.
- **`PaymentMethod`**: existing `CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `STORE_CREDIT`, `OTHER` + add **`GIFT_CARD`**.

### New POS Enums
- **`PosTerminalType`**: `COUNTER`, `MOBILE`, `TABLET`, `SELF_SERVICE`
- **`PosTerminalStatus`**: `DRAFT`, `ACTIVE`, `INACTIVE`, `MAINTENANCE`, `SUSPENDED`, `DECOMMISSIONED`
- **`PosWarehousePolicy`**: `DEFAULT_ONLY`, `ALLOW_ALLOWED_LIST`, `REQUIRE_APPROVAL_NON_DEFAULT`
- **`PosAvailabilityPolicy`**: `BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`, `ALLOW_NEGATIVE`
- **`PosReturnWarehousePolicy`**: `DEFAULT_WAREHOUSE`, `ORIGINAL_SALE_WAREHOUSE`, `ANY_ALLOWED_WAREHOUSE`, `QUARANTINE_WAREHOUSE`
- **`PosDeviceType`**: `COUNTER_TERMINAL`, `TABLET`, `MOBILE_HANDHELD`, `SELF_SERVICE_KIOSK`, `BARCODE_SCANNER`, `CARD_READER`, `CUSTOMER_DISPLAY`
- **`PosDeviceStatus`**: `REGISTERED`, `ACTIVE`, `INACTIVE`, `MAINTENANCE`, `REVOKED`
- **`PosRegisterStatus`**: `ACTIVE`, `INACTIVE`, `MAINTENANCE`, `RETIRED`
- **`PosRegisterSessionStatus`**: `OPEN`, `CLOSING`, `CLOSED`, `PENDING_VARIANCE_APPROVAL`, `RECONCILED`, `FORCE_CLOSED`
- **`PosShiftStatus`**: `ACTIVE`, `HANDED_OVER`, `ENDED`, `FORCE_ENDED`
- **`PosSettingScope`**: `COMPANY`, `BRANCH`, `STORE`, `TERMINAL`
- **`PosSettingGroup`**: `GENERAL`, `CHECKOUT`, `PAYMENT`, `INVENTORY`, `REGISTER`, `RECEIPT`, `OFFLINE`
- **`PosSuspendedCartStatus`**: `SUSPENDED`, `RESUMED`, `COMPLETED`, `CANCELLED`, `EXPIRED`
- **`PosApprovalOperationType`**: `MANUAL_DISCOUNT`, `PRICE_OVERRIDE`, `STOCK_OVERRIDE`, `REFUND_OVERRIDE`, `PAYMENT_VOID`, `REGISTER_VARIANCE`, `FORCE_CLOSE_SESSION`, `FORCE_CLOSE_REGISTER`, `OFFLINE_CONFLICT`
- **`PosApprovalStatus`**: `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`, `CANCELLED`
- **`PosOfflineOperationStatus`**: `PENDING`, `SYNCING`, `SYNCED`, `CONFLICT`, `FAILED`, `RESOLVED`, `DISCARDED`

---

## 3. Extended Existing Tables (Zero Duplication)

### 3.1 `stores` (Constraint Extension)
- Add `@@unique([id, branchId])` so `pos_terminals` can enforce composite foreign key `(store_id, branch_id) REFERENCES stores(id, branch_id)` ensuring `pos_terminals.branch_id` can never diverge from `stores.branch_id`.

### 3.2 `pos_terminals` (Extended)
Retains all existing columns (`id`, `company_id`, `branch_id`, `store_id`, `assigned_warehouse_id`, `terminal_code`, `name`, `receipt_header`, `receipt_footer`, `ip_address`, `is_active`, `created_at`, `updated_at`) and adds:
- `terminal_type` (`PosTerminalType`, default `COUNTER`)
- `status` (`PosTerminalStatus`, default `ACTIVE` for existing rows via backfill, `DRAFT` for newly created rows)
- `sales_channel` (`VARCHAR(30)`, default `'POS'`)
- `default_price_list_id` (`BIGINT?`, FK $\to$ `price_lists.id`, `ON DELETE SET NULL`)
- `default_currency_id` (`SMALLINT?`, FK $\to$ `currencies.id`, `ON DELETE RESTRICT`)
- `receipt_template_id` (`BIGINT?`, FK $\to$ `invoice_templates.id`, `ON DELETE SET NULL`)
- `allow_cash_sales` (`BOOLEAN`, default `true`)
- `allow_card_sales` (`BOOLEAN`, default `true`)
- `allow_returns` (`BOOLEAN`, default `true`)
- `allow_discounts` (`BOOLEAN`, default `true`)
- `allow_offline_sales` (`BOOLEAN`, default `false`)
- `warehouse_selection_policy` (`PosWarehousePolicy`, default `DEFAULT_ONLY`)
- `inventory_availability_policy` (`PosAvailabilityPolicy`, default `BLOCK`)
- `return_warehouse_policy` (`PosReturnWarehousePolicy`, default `DEFAULT_WAREHOUSE`)
- `alternative_warehouse_policy` (`PosWarehousePolicy`, default `ALLOW_ALLOWED_LIST`)
- `created_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE SET NULL`)
- `updated_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE SET NULL`)
- `deleted_at` (`TIMESTAMPTZ?`)
- **Integrity Rules**:
  - Composite FK `(store_id, branch_id) -> stores(id, branch_id)` + `BEFORE INSERT OR UPDATE` trigger verifying `branch_id = store.branch_id` and `is_active = (status = 'ACTIVE')` sync.
  - `CHECK` constraint: `allow_offline_sales` / operational flags valid; `deleted_at IS NULL` partial uniqueness on `(store_id, terminal_code)` or `(company_id, terminal_code)`.
  - `pos_terminals` deletion rule: hard delete disallowed once any `pos_sessions`, `sales_invoices`, `pos_employee_shifts`, or `pos_terminal_employees` history exists (`ON DELETE RESTRICT`); unused `DRAFT`/`INACTIVE` terminals may soft-delete (`deleted_at`).

### 3.3 `pos_sessions` (Operating Session Evolution)
Retains existing columns for backward compatibility (`id`, `company_id`, `terminal_id`, `cashier_employee_id`, `opened_at`, `closed_at`, `status`, `opening_float`, `expected_cash`, `actual_cash`, `cash_variance`, `total_sales`, `total_returns`, `closing_notes`, `reconciled_by_employee_id`, `reconciled_at`, `created_at`, `updated_at`) and adds:
- `device_id` (`UUID?`, FK $\to$ `pos_devices.id`, `ON DELETE SET NULL`)
- `register_session_id` (`BIGINT?`, FK $\to$ `pos_register_sessions.id`, `ON DELETE SET NULL`)
- `started_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE RESTRICT`)
- `ended_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE SET NULL`)
- `force_closed_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE SET NULL`)
- `force_close_reason` (`TEXT?`)
- `last_activity_at` (`TIMESTAMPTZ`, default `now()`)
- **Constraint**: Partial unique index `uq_pos_sessions_open_terminal` on `(terminal_id) WHERE status = 'OPEN'`.

### 3.4 `pos_session_cash_movements` (Extended)
Retains existing columns and adds:
- `register_session_id` (`BIGINT?`, FK $\to$ `pos_register_sessions.id`, `ON DELETE RESTRICT`)
- `performed_by_employee_id` (`BIGINT?`, FK $\to$ `employees.id`, `ON DELETE RESTRICT`)
- `reference_type` (`VARCHAR(50)?`)
- `reference_id` (`VARCHAR(100)?`)
- `pos_session_id` made nullable (`BIGINT?`) for movements executed directly on a register session; **CHECK**: `(register_session_id IS NOT NULL OR pos_session_id IS NOT NULL)` and `amount > 0`.
- **Immutability Trigger**: `BEFORE UPDATE OR DELETE` trigger prevents silent modification/deletion of committed cash movements.

### 3.5 `sales_invoices` (Attribution Links)
Adds nullable FKs for clean normalized attribution without duplicating sales/invoice tables:
- `register_session_id` (`BIGINT?`, FK $\to$ `pos_register_sessions.id`, `ON DELETE SET NULL`)
- `employee_shift_id` (`BIGINT?`, FK $\to$ `pos_employee_shifts.id`, `ON DELETE SET NULL`)
- `pos_device_id` (`UUID?`, FK $\to$ `pos_devices.id`, `ON DELETE SET NULL`)
*(Note: `sales_invoice_lines.warehouse_id` already records the exact fulfillment warehouse per line.)*

---

## 4. New POS Tables (Normalized Relational Design)

Every new table includes `created_at`, `updated_at` (where mutable), explicit PKs, FKs (`ON DELETE RESTRICT` for financial/historical references), `CHECK` constraints, indexes, SQL `COMMENT ON TABLE`, and RLS policies.

| Table Name | Purpose & Justification (Why Necessary) | Key Columns & Constraints |
| :--- | :--- | :--- |
| **`pos_terminal_warehouses`** | Normalized N:M allowlist of authorized fulfillment/return warehouses per POS terminal (supports `DEFAULT` vs `ALLOWED` selection & priority). | `id` (UUID PK), `company_id`, `pos_terminal_id` (FK), `warehouse_id` (FK), `is_default` (BOOL), `can_sell` (BOOL), `can_return` (BOOL), `priority` (SMALLINT), `is_active` (BOOL), `assigned_by_employee_id`, `created_at`, `updated_at`. **Unique**: `(pos_terminal_id, warehouse_id)`. **Partial Unique**: `(pos_terminal_id) WHERE is_default = true AND is_active = true` (guarantees max 1 active default warehouse per terminal). Trigger validates warehouse belongs to store's `StoreWarehouse` (approved & active) or `WarehouseServiceBranch` for terminal's branch. |
| **`pos_terminal_employees`** | Time-bounded N:M authorization assigning employees to POS terminals with history preservation. | `id` (UUID PK), `company_id`, `pos_terminal_id` (FK), `employee_id` (FK), `assigned_by_employee_id` (FK), `assigned_at`, `valid_from`, `valid_until`, `is_primary` (BOOL), `is_active` (BOOL), `revoked_by_employee_id`, `revoked_at`, `notes`, `created_at`, `updated_at`. **Check**: `valid_until IS NULL OR valid_until > valid_from`. **Partial Unique**: `(pos_terminal_id, employee_id) WHERE is_active = true` (prevents duplicate active assignments). |
| **`employee_pos_credentials`** | Isolates irreversible salted `scrypt` PIN hashes and brute-force lockout counters from general employee profile queries. | `id` (UUID PK), `company_id`, `employee_id` (UNIQUE FK $\to$ `employees.id`), `pin_hash` (TEXT — never exposed in client DTOs), `pin_length` (SMALLINT, `CHECK pin_length BETWEEN 4 AND 12`), `failed_attempts` (INT, `>= 0`), `locked_until` (TIMESTAMPTZ?), `last_failed_at` (TIMESTAMPTZ?), `last_verified_at` (TIMESTAMPTZ?), `pin_updated_at` (TIMESTAMPTZ), `updated_by_employee_id`, `created_at`, `updated_at`. |
| **`pos_devices`** | Registers physical POS devices/hardware separately from logical terminals, tracking unique hardware IDs, status, heartbeat, and revocation. | `id` (UUID PK), `company_id`, `branch_id` (FK), `store_id` (FK), `pos_terminal_id` (FK?), `device_code` (VARCHAR(50)), `device_name` (VARCHAR(150)), `device_type` (`PosDeviceType`), `serial_number` (VARCHAR(100)?), `hardware_fingerprint` (VARCHAR(150)?), `ip_address` (VARCHAR(45)?), `app_version` (VARCHAR(40)?), `status` (`PosDeviceStatus`), `last_seen_at` (TIMESTAMPTZ?), `registered_by_employee_id`, `revoked_by_employee_id`, `revoked_at`, `revocation_reason`, `created_at`, `updated_at`. **Unique**: `(company_id, device_code)`, partial unique on `serial_number` and `hardware_fingerprint` where non-null and status != `REVOKED`. |
| **`pos_terminal_printers`** | Dedicated printer & receipt peripheral config per terminal/device (paper size, thermal/A4 profile, auto-print). | `id` (UUID PK), `company_id`, `pos_terminal_id` (FK), `pos_device_id` (FK?), `printer_name` (VARCHAR(100)), `connection_type` (`USB`/`NETWORK`/`BLUETOOTH`/`BROWSER`), `ip_address` (VARCHAR(45)?), `port` (INT?), `paper_size` (`DocumentLayoutFormat`), `is_default` (BOOL), `auto_print_receipt` (BOOL), `is_active` (BOOL), `created_at`, `updated_at`. **Partial Unique**: `(pos_terminal_id) WHERE is_default = true AND is_active = true`. |
| **`pos_cash_registers`** | Dedicated cash drawer/management entity at Store level, separate from logical terminals and devices. | `id` (UUID PK), `company_id`, `branch_id` (FK), `store_id` (FK), `register_code` (VARCHAR(50)), `name` (VARCHAR(100)), `currency_id` (SMALLINT FK), `status` (`PosRegisterStatus`), `is_active` (BOOL), `created_by_employee_id`, `created_at`, `updated_at`. **Composite FK**: `(store_id, branch_id) -> stores(id, branch_id)`. **Unique**: `(store_id, register_code)`. |
| **`pos_terminal_registers`** | Flexible pairing between POS terminals and Store Cash Registers (Clarification Q1 Option B: 1:1 typical, shared or none allowed). | `id` (UUID PK), `company_id`, `pos_terminal_id` (FK), `cash_register_id` (FK), `is_default` (BOOL), `is_active` (BOOL), `assigned_by_employee_id`, `created_at`, `updated_at`. **Unique**: `(pos_terminal_id, cash_register_id)`. **Partial Unique**: `(pos_terminal_id) WHERE is_default = true AND is_active = true`. |
| **`pos_register_sessions`** | Financial cash session lifecycle independent of employee shifts, enforcing 1 active session per register and concurrency-safe reconciliation. | `id` (BIGINT PK), `company_id`, `branch_id` (FK), `store_id` (FK), `cash_register_id` (FK), `pos_terminal_id` (FK?), `opened_by_employee_id` (FK), `closed_by_employee_id` (FK?), `reconciled_by_employee_id` (FK?), `force_closed_by_employee_id` (FK?), `opened_at`, `closed_at`, `reconciled_at`, `status` (`PosRegisterSessionStatus`), `opening_balance` (`DECIMAL(18,4) >= 0`), `cash_sales_total` (`DECIMAL(18,4) >= 0`), `cash_refunds_total` (`DECIMAL(18,4) >= 0`), `cash_in_total` (`DECIMAL(18,4) >= 0`), `cash_out_total` (`DECIMAL(18,4) >= 0`), `adjustment_total` (`DECIMAL(18,4)`), `expected_cash` (`DECIMAL(18,4)`), `actual_cash` (`DECIMAL(18,4)?`), `cash_variance` (`DECIMAL(18,4)?`), `closing_notes`, `force_close_reason`, `variance_approved` (BOOL?), `created_at`, `updated_at`. **Partial Unique**: `(cash_register_id) WHERE status IN ('OPEN', 'CLOSING')`. |
| **`pos_employee_shifts`** | Tracks cashier/operator working shifts and handovers independently from financial register sessions. | `id` (BIGINT PK), `company_id`, `branch_id` (FK), `store_id` (FK), `pos_terminal_id` (FK), `pos_session_id` (FK?), `register_session_id` (FK?), `employee_id` (FK), `handed_over_from_shift_id` (FK?), `handed_over_to_employee_id` (FK?), `status` (`PosShiftStatus`), `started_at`, `ended_at`, `sales_count` (INT), `sales_total` (`DECIMAL(18,4)`), `returns_total` (`DECIMAL(18,4)`), `notes`, `created_at`, `updated_at`. **Partial Unique**: `(pos_terminal_id, employee_id) WHERE status = 'ACTIVE'`. |
| **`pos_terminal_payment_methods`** | Terminal-level configuration of enabled payment methods, limits, and gateway/reference rules. | `id` (UUID PK), `company_id`, `pos_terminal_id` (FK), `payment_method` (`PaymentMethod`), `is_enabled` (BOOL), `requires_reference` (BOOL), `allow_refund` (BOOL), `min_amount` (`DECIMAL(18,4)?`), `max_amount` (`DECIMAL(18,4)?`), `gateway_provider` (VARCHAR(60)?), `gateway_config` (JSONB? — non-secret provider metadata only), `display_order` (SMALLINT), `updated_by_employee_id`, `created_at`, `updated_at`. **Unique**: `(pos_terminal_id, payment_method)`. |
| **`pos_settings`** | Hierarchical settings across `COMPANY`, `BRANCH`, `STORE`, and `TERMINAL` scopes for all 7 setting groups (`GENERAL`, `CHECKOUT`, `PAYMENT`, `INVENTORY`, `REGISTER`, `RECEIPT`, `OFFLINE`). | `id` (UUID PK), `company_id`, `scope_type` (`PosSettingScope`), `branch_id` (FK?), `store_id` (FK?), `pos_terminal_id` (FK?), `setting_group` (`PosSettingGroup`), `setting_key` (VARCHAR(100)), `setting_value` (JSONB — typed/validated per key via Zod), `updated_by_employee_id`, `created_at`, `updated_at`. **Check**: Scope column matches `scope_type` strictly. **Unique**: `(company_id, scope_type, COALESCE(branch_id,0), COALESCE(store_id,''), COALESCE(pos_terminal_id,''), setting_group, setting_key)` via expression unique index. |
| **`pos_suspended_carts`** & **`pos_suspended_cart_lines`** | Normalized parked/suspended carts with line-level items, UOM, customer, coupon codes, and operator attribution (zero JSONB replacement for cart lines). | Header: `id` (UUID PK), `company_id`, `branch_id`, `store_id`, `pos_terminal_id` (FK), `pos_session_id` (FK?), `customer_id` (FK?), `created_by_employee_id` (FK), `resumed_by_employee_id` (FK?), `cart_reference` (VARCHAR(50)), `status` (`PosSuspendedCartStatus`), `coupon_codes` (TEXT[]), `notes`, `expires_at`, `resumed_at`, `created_at`, `updated_at`. Lines: `id` (BIGINT PK), `suspended_cart_id` (FK CASCADE), `inventory_item_id` (FK), `warehouse_id` (FK), `unit_of_measure_id` (FK), `quantity` (`DECIMAL(18,4) > 0`), `manual_unit_price` (`DECIMAL(18,4)?`), `manual_discount_amount` (`DECIMAL(18,4)`), `notes`. |
| **`pos_action_approvals`** | POS-specific approval request records linked to `ApprovalPolicy` / `ApprovalAction`, supporting inline PIN override and async manager queue. | `id` (UUID PK), `company_id`, `branch_id`, `store_id`, `pos_terminal_id` (FK), `pos_session_id` (FK?), `register_session_id` (FK?), `approval_policy_id` (UUID? FK $\to$ `approval_policies.id`), `operation_type` (`PosApprovalOperationType`), `reference_entity_type` (VARCHAR(60)), `reference_entity_id` (VARCHAR(100)), `requested_by_employee_id` (FK), `approver_employee_id` (FK?), `status` (`PosApprovalStatus`), `requested_amount` (`DECIMAL(18,4)?`), `requested_percent` (`DECIMAL(5,2)?`), `reason` (TEXT), `decision_notes` (TEXT?), `metadata` (JSONB?), `requested_at`, `decided_at`, `expires_at`. |
| **`pos_offline_operations`** | Idempotent offline synchronization queue tracking local transaction identifiers, payload snapshot, sync attempts, and stock/price conflicts. | `id` (UUID PK), `company_id`, `branch_id`, `store_id`, `pos_terminal_id` (FK), `pos_device_id` (UUID? FK), `cashier_employee_id` (FK), `local_operation_id` (VARCHAR(128)), `idempotency_key` (VARCHAR(128)), `operation_type` (`CHECKOUT` \| `CASH_MOVEMENT`), `offline_created_at` (TIMESTAMPTZ), `status` (`PosOfflineOperationStatus`), `synced_invoice_id` (BIGINT? FK $\to$ `sales_invoices.id`), `conflict_type` (VARCHAR(50)?), `conflict_details` (JSONB?), `payload` (JSONB), `error_message` (TEXT?), `resolved_by_employee_id` (FK?), `resolved_at` (TIMESTAMPTZ?), `synced_at` (TIMESTAMPTZ?), `created_at`, `updated_at`. **Unique**: `(company_id, idempotency_key)`, `(pos_terminal_id, local_operation_id)`. |

---

## 5. Indexing Strategy

- **Hot Checkout & Barcode Lookup**: Leverage existing `product_barcodes(barcode)` and `stock_balances(company_id, warehouse_id, inventory_item_id)` + add covering index on `pos_terminals(company_id, store_id, status) WHERE deleted_at IS NULL`.
- **Assignment & Authorization Checks**: Composite index `pos_terminal_employees(employee_id, pos_terminal_id, is_active, valid_from, valid_until)` for single-lookup ABAC validation.
- **Session & Register Concurrency**: Partial unique indexes `uq_pos_register_sessions_open_register` and `uq_pos_sessions_open_terminal` prevent duplicate active sessions at PostgreSQL engine level even under concurrent races.
- **Reporting & Audit Queries**: Composite indexes on `pos_register_sessions(company_id, branch_id, opened_at DESC)`, `pos_employee_shifts(company_id, employee_id, started_at DESC)`, `pos_action_approvals(company_id, branch_id, status, requested_at DESC)`, `pos_offline_operations(company_id, pos_terminal_id, status, offline_created_at DESC)`, and `sales_invoices(company_id, pos_terminal_id, register_session_id, posted_at DESC)`.

---

## 6. Supabase RLS & PostgreSQL Security Helpers

### Non-Recursive `SECURITY DEFINER` Helper
Create `public.has_pos_terminal_access(p_terminal_id TEXT)` (`STABLE SECURITY DEFINER SET search_path = public, auth, pg_temp`):
1. Resolves `v_employee_id := public.current_employee_id()` (which requires `employees.status = 'ACTIVE'`). Returns `FALSE` if `NULL`.
2. Reads `pos_terminals` (`company_id`, `branch_id`, `assigned_warehouse_id`, `status`, `deleted_at`) once.
3. Evaluates:
   - `company_id = public.current_company_id()` AND `deleted_at IS NULL`.
   - User either holds an active `pos.view` / `pos.terminal.view` / `pos.reports.view` permission with `public.has_branch_scope(branch_id)` (admin/manager/auditor oversight) **OR** has an active, non-expired `pos_terminal_employees` row (`is_active = TRUE AND CURRENT_TIMESTAMP >= valid_from AND (valid_until IS NULL OR CURRENT_TIMESTAMP <= valid_until)`).
4. Never queries the table calling it (no recursive RLS).

### Table Policy Matrix
- **`service_role`**: Full access (`USING (TRUE) WITH CHECK (TRUE)`) for Prisma server-side transactional services (`createServerFn` + `prisma.$transaction`).
- **`authenticated`**:
  - **`employee_pos_credentials`**: **DENY `SELECT`/`INSERT`/`UPDATE`/`DELETE` directly to `authenticated`** (`USING (FALSE)`). All PIN creation/verification runs strictly server-side via Prisma/service role or `SECURITY DEFINER` RPC so `pin_hash` can never be queried by client SDKs.
  - **`pos_terminals`, `pos_terminal_warehouses`, `pos_terminal_payment_methods`, `pos_terminal_printers`, `pos_devices`, `pos_cash_registers`, `pos_terminal_registers`**: `SELECT` requires `company_id = current_company_id()` and (`has_pos_terminal_access(pos_terminal_id)` or `has_branch_scope(branch_id)` + `has_permission(...)`). Writes require matching `pos.*` permission (`pos.create`, `pos.update`, `pos.assign_warehouse`, `pos.device.manage`, etc.) + branch scope.
  - **`pos_terminal_employees`**: `SELECT` allowed for own `employee_id = current_employee_id()` or managers with `pos.employee.view` + branch scope; writes require `pos.employee.assign` / `pos.employee.unassign` + branch scope.
  - **`pos_register_sessions`, `pos_sessions`, `pos_employee_shifts`, `pos_suspended_carts`, `pos_action_approvals`, `pos_offline_operations`**: `SELECT` gated by `company_id = current_company_id()`, `has_branch_scope(branch_id)`, and terminal access/oversight permission; mutations gated by corresponding granular permission (`pos.cash.open`, `pos.cash.close`, `pos.session.start`, `pos.checkout.suspend`, etc.).
  - **`pos_settings`**: `SELECT` requires `company_id = current_company_id()` + authenticated employee within scope; `INSERT`/`UPDATE` requires `pos.manage_settings` + corresponding scope (`COMPANY`/`BRANCH`/`STORE`/`TERMINAL`).

