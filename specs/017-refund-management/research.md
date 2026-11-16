# Phase 0 Research & Existing System Analysis: Refund Management Module

**Feature**: `017-refund-management`  
**Date**: 2026-11-15  
**Status**: Complete

---

## 1. Mandatory Existing System Analysis

Before designing new database tables or services, the repository (`prisma/schema.prisma`, `prisma/migrations/*`, `src/modules/*`, `src/routes/*`, `src/lib/*`) was inspected.

### 1.1 Existing Relevant Database Tables

Verified in [prisma/schema.prisma](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/prisma/schema.prisma):

| Domain | Existing Tables | Key Reusable Columns / Capabilities |
|---|---|---|
| **Org & Locations** | `companies`, `branches`, `stores`, `warehouses`, `warehouse_zones`, `warehouse_locations`, `store_warehouses`, `warehouse_service_branches` | Single-company (`company_id`), branch/store/warehouse hierarchy, location & zone validation |
| **Catalog & Units** | `products`, `product_variants`, `product_categories`, `unit_of_measures`, `unit_conversions`, `inventory_items`, `inventory_item_tracking_policies`, `inventory_batches`, `inventory_serial_numbers` | Product/variant/unit references, base-unit conversion, batch/expiry and serial tracking policies |
| **Customers & Staff** | `customers`, `employees`, `currencies`, `exchange_rates` | Customer linkage, employee actor/approver FKs, currency & precision exchange rates |
| **Sales & Invoices** | `sales_orders`, `sales_order_lines`, `sales_invoices`, `sales_invoice_lines`, `sales_fulfillments`, `sales_fulfillment_lines`, `sales_fulfillment_serials`, `sales_fulfillment_batches`, `sales_types`, `sales_policies`, `sales_order_approvals`, `sales_audit_logs` | Frozen unit price/discount/tax snapshots, `returned_quantity` on `sales_invoice_lines`, `pricing_snapshot`, `is_gift_line`, `source_promotion_id`, `promotion_discount_amount`, `manual_discount_amount` |
| **Sales Channels** | `sales_channels`, `sales_channel_settings`, `sales_channel_payment_methods` | Channel-level `allow_returns` toggle and channel metadata |
| **Promotions & Coupons** | `promotions`, `promotion_versions`, `promotion_applications`, `promotion_application_lines`, `promotion_return_adjustments`, `coupon_redemptions` | Original promotion applications per invoice and `promotion_return_adjustments` clawback audit table |
| **Existing Returns (010)** | `sales_returns`, `sales_return_lines`, `sales_return_inspections`, `sales_exchanges` | Legacy/initial return headers (`DRAFT/SUBMITTED/APPROVED/POSTED/REJECTED`), single-disposition return lines, basic inspection rows, and `SalesExchange` (`sales_return_id` -> `replacement_invoice_id`) |
| **POS & Cash Sessions** | `pos_terminals`, `pos_terminal_warehouses`, `pos_terminal_employees`, `pos_terminal_payment_methods`, `pos_sessions`, `pos_register_sessions`, `pos_session_cash_movements`, `pos_employee_shifts`, `pos_action_approvals`, `pos_settings` | Terminal return policy flags (`allow_returns`, `allow_refunds`), open cash register sessions, cash movements (`CASH_OUT` / `REFUND`), PIN/supervisor approval queue |
| **Inventory & Stock** | `inventory_transactions`, `inventory_transaction_lines`, `inventory_transaction_line_serials`, `inventory_ledger_entries`, `stock_balances`, `purchase_returns`, `purchase_return_lines` | Atomic inventory ledger, `StockStatus` (`AVAILABLE`, `QUARANTINE`, `DAMAGED`, `EXPIRED`), `postSalesReturnStock`, and supplier return (`PurchaseReturn`) |
| **Payments & Finance** | `payment_transactions`, `payment_allocations`, `refund_transactions`, `payment_methods_catalog`, `customer_credits`, `customer_balance_ledger`, `document_sequences` | `CUSTOMER_REFUND` payment type, `PaymentAllocation`, `RefundTransaction` header, customer credit balances, sequential document numbering |
| **Events, RBAC & Audit** | `event_outbox`, `permissions`, `roles`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `approval_actions`, `security_audit_logs` | Transactional `EventOutbox`, RBAC + branch/warehouse scopes, `GRANT`/`DENY` overrides, `SecurityAuditLog`, RLS helper functions (`current_company_id`, `current_employee_id`, `has_permission`, `has_branch_scope`, `has_warehouse_scope`) |

### 1.2 Existing Services & APIs Reusable Without Duplication

- **Historical Math & Promotion Clawbacks**:
  - `calculateHistoricalReturnLineRefund`, `toDecimal`, `formatDecimal4` in `src/modules/transactions/utils/currency-math.ts`
  - `promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx` in `src/modules/promotions/services/promotion-return-evaluator.service.ts`
- **Inventory Posting & Stock Status Resolution**:
  - `transactionPostingEngine.postSalesReturnStock` & `resolveReturnStockStatus` in `src/modules/transactions/services/transaction-posting-engine.service.ts`
  - `stockPostingEngine` in `src/modules/stock-balance/services/stock-posting-engine.service.ts`
- **Payments, Store Credit & Allocations**:
  - `paymentService` (`src/modules/payments/services/payment.service.ts`), `paymentAllocationService`, `balanceLedgerService`
- **Document Numbering & Transactions Audit**:
  - `documentSequenceService` (`src/modules/documents/services/document-sequence.service.ts`)
  - `transactionAuditService` & `transactionEventsService` (`src/modules/transactions/services/`)
- **POS Sessions, Cash Movements & Supervisor PIN**:
  - `posSessionService`, `posRegisterService`, `posApprovalService`, `posPinService`, `posAuthorizationService` (`src/modules/pos/services/`)
- **RBAC & Outbox**:
  - `authorizationServer` & `operationAuthorizer` (`src/modules/rbac/services/`)
  - `event_outbox` + `SalesOutboxWorkerService` (`FOR UPDATE SKIP LOCKED` exponential backoff worker pattern in `src/modules/sales/services/sales-outbox-worker.service.ts`)

### 1.3 Existing Relationships & Constraints

- Financial columns consistently use `DECIMAL(18, 4)` (or `DECIMAL(18, 6)` for `exchange_rate`) and `decimal.js` in TypeScript.
- Multi-branch/multi-warehouse isolation relies on `public.has_permission(key, branch_id, warehouse_id)` + `public.has_branch_scope(branch_id)` + `public.has_warehouse_scope(warehouse_id)` inside Supabase RLS policies (`SECURITY DEFINER`, `SET search_path = public, auth, pg_temp`).
- `sales_invoices` and `sales_invoice_lines` are guarded by immutability triggers in `20261114000003_sales_immutability_triggers` (`POSTED` invoices cannot have prices/quantities altered).
- `sales_invoice_lines.returned_quantity` tracks cumulative returned quantities and is locked with `SELECT ... FOR UPDATE` inside `SalesReturnService`.

### 1.4 Missing Functionality (Gaps vs. Requirements)

1. **Separated 3-Track Lifecycle**: Existing `sales_returns` uses one enum (`DRAFT/SUBMITTED/APPROVED/POSTED/REJECTED`) and one boolean (`is_refunded`). It cannot track independent **Refund Status** (13 states), **Payment Status** (7 states), and **Inventory Return Status** (6 states), nor partial completion.
2. **All 7 Refund Types & 5 Sources**: Missing explicit `refund_type` (`FULL_REFUND`, `PARTIAL_REFUND`, `QUANTITY_REFUND`, `EXCHANGE`, `REFUND_WITHOUT_RETURN`, `DEFECTIVE_RETURN`, `ORDER_CANCELLATION`) and `refund_source` (`POS`, `MANAGEMENT`, `ONLINE_CHANNEL`, `CUSTOMER_SERVICE`, `OTHER_SUPPORTED_CHANNEL`).
3. **Configurable Reasons & Policy Rules**: Missing `refund_reasons`, `refund_policies`, and `refund_policy_rules` (return window, approval thresholds, self-approval ban, no-receipt rules, no-return rules, channel/category/method eligibility).
4. **Multi-Level Approval Workflow**: `SalesReturnService.createSalesReturn` currently sets `status: 'APPROVED'` and `approvedByEmployeeId: creatorEmpId` (self-approval!). Missing `refund_approvals` table, policy evaluation, and self-approval enforcement.
5. **Split Dispositions per Return Line**: `sales_return_lines` currently has a single `condition`, `disposition`, and `destination_warehouse_id` per line. It cannot split 5 returned units into `3 RESTOCK + 1 QUARANTINE + 1 DAMAGED` with per-disposition `inventory_movement_id` and duplicate-posting protection.
6. **Payment Execution, Split Payments, Attempt History & Retries**: `refund_transactions` only records a single already-completed refund payment. Missing `refund_payments`, immutable `refund_payment_attempts` log, provider adapters, async outbox payment processing without holding open DB transactions, failed-payment retries, and reconciliation.
7. **Attachments & Status History**: Missing `refund_attachments` and `refund_status_history`.
8. **Shared Notification Center**: No generic `app_notifications` table or navbar notification bell feed exists in `AppNavbar.tsx` yet (only `sonner` toasts and `EventOutbox`).
9. **Granular RBAC `refunds.*` Catalog & RLS**: Existing permissions (`return.sales.*`, `pos.return.*`, `payment.refund.approve`) cover basic returns but lack the full `refunds.*` catalog (40+ permissions), role matrix across 8 business roles, and RLS policies on refund tables.
10. **Management UI, POS Unified Workflow, 15 Reports & Bilingual AR/EN Receipts**: Missing dedicated Management Refund screens (Dashboard, List, Create, Details, Approval, Inspection, Payment, Config), 15 scoped reports, and `ar/refunds.json` + `en/refunds.json` localization.

### 1.5 Proposed Refund Module Boundaries

- **Refund Module (`src/modules/refunds/`)**: Owns refund lifecycle, policy evaluation, refund calculation orchestration, multi-level approval workflow, inspection & split disposition orchestration, payment instruction & retry orchestration, status history, domain events, and refund reports.
- **POS Module (`src/modules/pos/`)**: Owns POS terminal UI, terminal/session/shift/register context, cash drawer UI, and thermal receipt printing; delegates all refund validation, calculation, creation, approval, and execution to the shared Refund Domain Service.
- **Inventory & Transactions Modules (`src/modules/transactions/`, `src/modules/stock-balance/`)**: Own `InventoryTransaction`, `InventoryLedgerEntry`, `StockBalance`, serial/batch tracking; invoked via `transactionPostingEngine.postSalesReturnStock` from `RefundInventoryService`.
- **Payments Module (`src/modules/payments/`)**: Owns `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`, `CustomerCredit`; invoked via `RefundPaymentService` + provider adapters.
- **Notifications (`src/modules/notifications/`)**: Shared lightweight notification feed (`app_notifications` + `AppNavbar` bell) consuming `EventOutbox` refund lifecycle events.

### 1.6 Potential Conflicts with Existing Business Logic

1. **Legacy `SalesReturnService` & `PosReturnsService` Bypassing Approval / Split Dispositions**:
   - *Conflict*: If `/returns` or `/api/pos/returns` keeps calling legacy `SalesReturnService.createSalesReturn` directly, it auto-approves (`APPROVED`), skips `refund_policies`, and mutates `sales_invoice_lines.returned_quantity` outside the new `refund_requests` flow.
   - *Resolution*: Make `RefundService` the single authoritative engine updating `sales_invoice_lines.returned_quantity` (with `FOR UPDATE` locking). Refactor `PosReturnsService` and `/returns` routes to delegate to `RefundService` (and optionally populate/link `sales_returns` as a synchronized compatibility record where needed for legacy `SalesExchange` / `PromotionReturnAdjustment` FKs, or add `refund_id` to `sales_exchanges` / `promotion_return_adjustments` / `refund_transactions`).
2. **Existing `return.sales.*` & `pos.return.*` Permissions vs. New `refunds.*` Permissions**:
   - *Conflict*: Existing POS and sales tests check `pos.return.create` or `return.sales.view`.
   - *Resolution*: Seed the full `refunds.*` permission catalog in `permissions.catalog.ts` and `default-roles.ts`, and support backward-compatible alias mapping in `pos-request-guard.server.ts` / `RefundAuthorizationService` while enforcing `refunds.*` on all new endpoints and RLS policies.
3. **Immutability Triggers on `sales_invoices` & `sales_invoice_lines`**:
   - *Conflict*: `20261114000003_sales_immutability_triggers` blocks arbitrary updates to `POSTED` `sales_invoices`. Let's verify during Phase 1 implementation that updating `sales_invoice_lines.returned_quantity` and `sales_invoices.payment_status` (if needed) is permitted by existing triggers (as `SalesReturnService` already updates `returned_quantity`).

### 1.7 Required Migrations & Modifications to Existing Modules

- **New Prisma Migrations** (sequentially timestamped following `20261115...`):
  1. `refund_core_tables`: `refund_reasons`, `refund_policies`, `refund_policy_rules`, `refund_requests`, `refund_items`, `refund_approvals`, `refund_status_history`, `refund_attachments` + FK links on `sales_exchanges`, `promotion_return_adjustments`.
  2. `refund_inspection_disposition_payment_tables`: `refund_inspections`, `refund_item_dispositions`, `refund_payments`, `refund_payment_attempts`, `app_notifications` + FK links to `inventory_transactions`, `purchase_returns`, `payment_transactions`, `refund_transactions`, `pos_session_cash_movements`.
  3. `refund_rls_comments_and_rbac_seed`: `COMMENT ON TABLE/COLUMN` for every new table/column, `ENABLE ROW LEVEL SECURITY` + `service_role` & scoped `authenticated` policies, immutability triggers preventing deletion/mutation of completed refunds & attempts/history, and `refunds.*` permissions/role defaults.
- **Modifications to Existing Modules**:
  - `src/modules/pos/` (`pos-returns.service.ts`, `PosReturnExchangeWorkbench.tsx`, `/api/pos/returns/*`): Delegate to `RefundService` / `RefundPaymentService` / `RefundInventoryService`.
  - `src/modules/returns/` & `src/modules/sales/services/sales-return-reconciliation.service.ts`: Route through `RefundService` so there is one source of truth.
  - `src/modules/rbac/registry/`: Register `refunds` module, screens, `refunds.*` permissions, and 8 business role grants.
  - `src/lib/events/domain-events.ts` & outbox worker: Add typed `refund.*` events and outbox worker handler for async payment execution + notification creation.
  - `src/components/layout/AppNavbar.tsx` & `AppSidebar.tsx`: Add Refunds navigation entry and shared notification bell backed by `app_notifications`.

---

## 2. Phase 0 Technical & Architectural Decisions

### Decision 1: Unifying `refund_requests` with `sales_invoice_lines.returned_quantity` & Existing Tables
- **Decision**: Create the full normalized `refund_*` schema (`refund_requests`, `refund_items`, `refund_reasons`, `refund_approvals`, `refund_inspections`, `refund_item_dispositions`, `refund_payments`, `refund_payment_attempts`, `refund_policies`, `refund_policy_rules`, `refund_attachments`, `refund_status_history`) as the authoritative Refund Management domain, while bridging optional FKs (`sales_return_id`, `exchange_id`, `replacement_invoice_id`, `payment_transaction_id`, `refund_transaction_id`, `inventory_transaction_id`, `purchase_return_id`, `cash_movement_id`) to existing tables and preserving `sales_invoice_lines.returned_quantity` under `SELECT ... FOR UPDATE` row locking.
- **Rationale**: Existing `sales_returns` lacks 3-track statuses, split dispositions, multi-level approvals, configurable policy rules, payment attempts, and attachments. Extending `sales_returns` alone would overload legacy enums and break existing `010-transactions-management` tests, whereas unifying at the domain service layer and linking FKs prevents any duplicate inventory ledger, payment ledger, or cash movement table.
- **Alternatives Considered**: (a) Mutating `sales_returns` directly (rejected: risks breaking existing `010`/`014`/`016` migration history and mixes single-line disposition with split-disposition schema); (b) Building completely separate return tables ignoring `sales_invoice_lines.returned_quantity` (rejected: causes over-refunding across legacy and new modules).

### Decision 2: Concurrency-Safe Refundable Quantity Calculation
- **Decision**: Calculate `Refundable Quantity = Original Sold Quantity - Previously Refunded Quantity` inside a PostgreSQL transaction using `SELECT ... FOR UPDATE` on `sales_invoice_lines` (and aggregating non-cancelled/non-rejected active `refund_items` quantities when calculating committed reservations). Increment/reserve refundable quantity upon active request creation/submission and release it cleanly if the request is `REJECTED` or `CANCELLED`.
- **Rationale**: Prevents two concurrent cashiers or refund officers from claiming the same remaining quantity simultaneously, even before a refund finishes payment or inspection.
- **Alternatives Considered**: Optimistic locking only via version column (rejected: requires manual retries for normal concurrent lines and doesn't protect multi-line invoice totals cleanly).

### Decision 3: Asynchronous Outbox Payment Execution & Provider Adapter Pattern
- **Decision**: Separate local DB state transitions from external payment gateway calls. Inside a short DB transaction, validate refund & authorization, create `refund_payments` (`PENDING`) + `EventOutbox` row (`refund.payment_requested`), and commit. A payment processor / worker claims the outbox event via `FOR UPDATE SKIP LOCKED`, invokes the `RefundPaymentProviderAdapter` (Cash, Card, Mobile Wallet, Bank Transfer, Store Credit, Gift Card), appends an immutable `refund_payment_attempts` row, and commits status updates + `PaymentTransaction` + `RefundTransaction` + `PosSessionCashMovement` (for POS cash) + `refund.payment_succeeded` / `refund.payment_failed` event. For synchronous POS counter cash/store-credit settlements, the adapter executes immediately post-commit of the pending instruction or within a controlled non-gateway local transaction, still recording `refund_payments` + `refund_payment_attempts` + `idempotency_key` identically.
- **Rationale**: Satisfies Section 10.3 ("Do not keep a database transaction open while waiting for an external payment gateway") and guarantees zero duplicate payouts on timeout/retry.
- **Alternatives Considered**: Calling external payment HTTP APIs inside `prisma.$transaction(...)` (rejected: holds DB locks/connections open across network timeouts and violates Section 10.3).

### Decision 4: Multi-Disposition Inventory Processing Without Direct Stock Balance Mutation
- **Decision**: `RefundInventoryService` validates `received_quantity`, serial/batch/lot/expiry constraints, warehouse & `warehouse_location` validity, and ensures `SUM(dispositions.quantity) <= received_quantity` per `refund_item`. Each disposition maps to `ReturnCondition` + `ReturnDisposition` -> `transactionPostingEngine.postSalesReturnStock(...)` inside a DB transaction using a unique `idempotency_key` (`REF-DISP-<dispositionId>`), storing `inventory_transaction_id` on `refund_item_dispositions` with a `UNIQUE` constraint / `WHERE inventory_transaction_id IS NULL` guard so each disposition can post at most once. For `RETURN_TO_SUPPLIER`, link/create a `PurchaseReturn` record via the purchasing return workflow.
- **Rationale**: Strictly enforces Section 8 ("Never directly modify stock balance quantities from the Refund Module") and guarantees uninspected items stay unavailable for sale.
- **Alternatives Considered**: Updating `stock_balances` directly in `RefundInventoryService` (rejected: violates single inventory ledger invariant).

### Decision 5: RBAC Permission Catalog & Branch/Warehouse-Scoped RLS
- **Decision**: Register all 40+ `refunds.*` permissions in `permissions.catalog.ts` and seed them into `permissions` + `role_permissions` for `cashier`, `senior_cashier`, `branch_manager`, `refund_officer` (new), `inventory_officer` (new or mapped to `inventory_manager`), `warehouse_manager`, `accountant` (Finance Officer), and `super_admin`. Enforce both backend `RefundAuthorizationService` (checking permission + branch/warehouse/terminal scope + amount limits + self-approval ban + `GRANT`/`DENY` overrides) and PostgreSQL RLS policies using `public.current_company_id()`, `public.has_permission(key, branch_id, warehouse_id)`, `public.has_branch_scope(branch_id)`, and `public.has_warehouse_scope(warehouse_id)`.
- **Rationale**: Dual defense-in-depth satisfies Sections 12 & 13 and mirrors `003-auth-rbac-system` and `016-sales-management`.

### Decision 6: Bilingual Localization (AR/EN, RTL/LTR) & Receipt Rendering
- **Decision**: Add `src/locales/en/refunds.json` and `src/locales/ar/refunds.json` registered in `i18next` config, use `Intl.NumberFormat` / `Intl.DateTimeFormat` with active locale and currency precision, support logical CSS classes (`ms-`, `me-`, `ps-`, `pe-`, `text-start`) for RTL/LTR, and localize thermal/A4 refund receipts in both Management and POS.
