# Data Model & Database Source Mapping: Company-Wide Inventory & POS Dashboard API

**Feature**: `021-company-dashboard-api`  
**Date**: 2026-11-30  
**Status**: Phase 0/1 Design (Zero schema changes applied; migrations gated on approval)

---

## Part 1: Complete Database Source Mapping (Zero Duplicate Operational Tables)

All Dashboard metrics read directly from existing authoritative PostgreSQL tables (`prisma/schema.prisma`) using parameterized queries scoped by `company_id` (resolved exclusively from the authenticated user's employee record) and the caller's authorized `branch_id` / `warehouse_id` scope.

### 1.1 Scope & Common Filter Resolution
- **Company Scope**: `employees.id` → `employees.primary_branch_id` → `branches.company_id` (plus active `employee_role_assignments` + `assignment_scopes`).
- **Branch-Warehouse Validation**:
  - `warehouses.branch_id = branches.id` AND `warehouses.deleted_at IS NULL` AND `warehouses.warehouse_code <> 'WH-TRANSIT-VIRTUAL'` (unless querying transfer transit).
  - Cross-branch servicing also honors `warehouse_service_branches` (`approval_status = 'APPROVED'`, `is_active = TRUE`) and `store_warehouses` (`approval_status = 'APPROVED'`, `is_active = TRUE`).

---

### 1.2 Overview (`/api/dashboard/overview/*`)
| Endpoint | Primary Tables & Joins | KPI / Calculation Rules |
|---|---|---|
| `/summary`, `/kpis` | `products`, `stock_balances`, `warehouses`, `branches`, `inventory_ledger_entries`, `purchase_orders`, `purchase_order_lines`, `pos_terminals`, `pos_register_sessions`, `pos_employee_shifts`, `inventory_count_sessions`, `inventory_count_variances` | Combines authorized domain KPIs (omitting financial/valuation/cash-variance KPIs if caller lacks respective sensitive permissions):<br>• **Products**: `COUNT(*)` grouped by `status` (`ACTIVE`, `INACTIVE`, `DRAFT`, `PENDING_APPROVAL`) where `deleted_at IS NULL`.<br>• **Inventory**: `on_hand = SUM(quantity_on_hand)` (physical warehouses, excluding `WH-TRANSIT-VIRTUAL`); `reserved = SUM(quantity_reserved) WHERE stock_status = 'AVAILABLE'`; `available = SUM(GREATEST(0, quantity_on_hand - quantity_reserved)) WHERE stock_status = 'AVAILABLE'`; `low_stock_count` & `out_of_stock_count` per `(inventory_item_id, warehouse_id)` vs effective `inventory_reorder_policies`; `valuation` (requires `dashboard.inventory.valuation.view`) = `SUM(on_hand * latest_ledger_unit_cost)`; `incoming` = `SUM(GREATEST(0, remaining_base_quantity))` from `APPROVED \| PARTIALLY_RECEIVED` POs.<br>• **Purchasing**: `purchase_orders` counts by `status` + `overdue = status IN ('APPROVED','PARTIALLY_RECEIVED') AND expected_delivery_date < CURRENT_DATE`.<br>• **POS**: `open_terminals` (`pos_terminals.status = 'ACTIVE' AND is_active = TRUE AND deleted_at IS NULL`); `active_register_sessions` (`pos_register_sessions.status = 'OPEN'`); `active_employee_shifts` (`pos_employee_shifts.status = 'ACTIVE'`); `sessions_awaiting_closure` (`pos_register_sessions.status IN ('CLOSING','PENDING_VARIANCE_APPROVAL')`); `cash_discrepancies` (`ABS(cash_variance) > 0` where permitted).<br>• **Stock Count**: `active` (`RELEASED`, `IN_PROGRESS`, `PAUSED`), `pending_review` (`COUNT_COMPLETED`, `UNDER_REVIEW`), `awaiting_approval` (`PENDING_APPROVAL`), `items_with_variances` (open `variance_quantity <> 0`), `recounts_required` (`requires_recount = TRUE AND recount_status <> 'RESOLVED'`). |
| `/attention` | `stock_balances`, `inventory_reorder_policies`, `purchase_orders`, `purchase_receipt_lines`, `pos_register_sessions`, `inventory_count_sessions`, `inventory_count_variances`, `inventory_transfers`, `inventory_transfer_exceptions` | Union CTE generating normalized actionable alerts (`id`, `alert_type`, `severity`, `title`, `description`, `related_entity_type`, `related_entity_id`, `branch_id`, `warehouse_id`, `created_at`, `navigation_target`, `required_permission`), post-filtered by user permissions & branch/warehouse scope. |
| `/activity` | `inventory_transactions`, `purchase_orders`, `purchase_receipts`, `pos_register_sessions`, `inventory_count_sessions`, `inventory_transfers`, `security_audit_logs` | Time-ordered union of recent authorized operational events (`occurred_at DESC`), filtered per permission and scope. |
| `/trends` | `sales_invoices`, `refund_requests`, `inventory_ledger_entries`, `purchase_orders`, `inventory_transfers` | Daily/weekly bucketed time series within `date_from..date_to` (converted to `companies.default_currency_id` via `currency_rates` when financial permission is held). |

---

### 1.3 Products (`/api/dashboard/products/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `/summary`, `/statuses`, `/pending-approval` | `products`, `product_approval_history`, `product_categories`, `brands` | Counts & paginated lists grouped by `products.status` (`ACTIVE`, `INACTIVE`, `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `ARCHIVED`) where `deleted_at IS NULL`. Reuses `ProductApprovalHistory` latest transition metadata. |
| `/catalog-health`, `/missing-data` | `products`, `product_variants` | Evaluates ONLY genuinely mandatory rules from `CreateProductInputSchema` + `LifecycleService.validateProductCompleteness`: `product_code`, `name`, `primary_sku`, `category_id`, `base_uom_id`, and `has_variants = TRUE -> >= 1 active non-deleted variant`. Optional `barcode`, `image_url`, `default_tax_id`, `price`, `name_ar` are **never** marked missing. |
| `/top-moving`, `/slow-moving`, `/non-moving` | `products`, `product_variants`, `inventory_items`, `inventory_ledger_entries`, `sales_invoice_lines` | Aggregates posted outbound movement (`quantity_out` on `SALES_ISSUE` / `sales_invoice_lines` net of returns) in `date_from..date_to` (default 30d) within authorized warehouses/branches. `non-moving` = active stockable products with positive on-hand stock and `0` outbound movement in the window. |
| `/:productId` | `products`, `product_variants`, `product_barcodes`, `product_approval_history`, `inventory_items`, `stock_balances` | Detailed product profile, status history, variant breakdown, and authorized warehouse stock summary. |

---

### 1.4 Inventory (`/api/dashboard/inventory/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `/summary`, `/balances` | `stock_balances`, `inventory_items`, `product_variants`, `products`, `warehouses`, `branches`, `inventory_reorder_policies` | Aggregates per `(inventory_item_id, warehouse_id)` (excluding `WH-TRANSIT-VIRTUAL`):<br>• `on_hand = SUM(quantity_on_hand)`<br>• `available = SUM(CASE WHEN stock_status = 'AVAILABLE' THEN GREATEST(0, quantity_on_hand - quantity_reserved) ELSE 0 END)`<br>• `reserved = SUM(quantity_reserved) WHERE stock_status = 'AVAILABLE'`<br>• `restricted = SUM(quantity_on_hand) WHERE stock_status IN ('QUARANTINED','DAMAGED','EXPIRED','BLOCKED')` (never double-subtracted from `available`!) |
| `/low-stock`, `/out-of-stock` | `stock_balances`, `inventory_reorder_policies`, `inventory_items`, `warehouses` | Effective threshold CTE: `COALESCE(wh_policy.reorder_point_or_min, company_policy.reorder_point_or_min, 0)` where `wh_policy.warehouse_id = sb.warehouse_id` precedes `company_policy.warehouse_id IS NULL`.<br>• `out_of_stock`: `available <= 0`<br>• `low_stock`: `available > 0 AND threshold > 0 AND available <= threshold` (per `stock-balances.service.ts` L727-756). |
| `/valuation` | `stock_balances`, `inventory_ledger_entries`, `inventory_items`, `warehouses`, `companies`, `currencies` | Requires `dashboard.inventory.valuation.view`. Latest non-null cost CTE:<br>`SELECT DISTINCT ON (inventory_item_id) inventory_item_id, unit_cost FROM inventory_ledger_entries WHERE company_id = $1 AND unit_cost IS NOT NULL ORDER BY inventory_item_id, transaction_date DESC, id DESC`.<br>`valuation = SUM(quantity_on_hand * COALESCE(unit_cost, 0))` (never selling price!). Also returns `unvalued_quantity` where `unit_cost IS NULL`. |
| `/incoming` | `purchase_order_lines`, `purchase_orders`, `suppliers`, `warehouses`, `inventory_items` | `SUM(GREATEST(0, remaining_base_quantity))` strictly where `purchase_orders.status IN ('APPROVED', 'PARTIALLY_RECEIVED')` and `remaining_base_quantity > 0`. Never added to `on_hand`. |
| `/reserved` | `stock_reservation_lines`, `stock_reservations`, `inventory_items`, `warehouses` | Active reservations (`status IN ('ACTIVE', 'PARTIALLY_FULFILLED')`), showing `quantity_reserved - quantity_fulfilled - quantity_released`. |
| `/damaged` | `stock_balances`, `inventory_items`, `warehouses`, `warehouse_locations`, `inventory_batches` | Rows where `stock_status IN ('DAMAGED', 'QUARANTINED', 'EXPIRED', 'BLOCKED')` and `quantity_on_hand > 0`. |
| `/movements` | `inventory_ledger_entries`, `inventory_transactions`, `inventory_items`, `warehouses` | Paginated ledger entries; `unit_cost` / movement value redacted unless user holds `dashboard.inventory.valuation.view`. |
| `/by-warehouse`, `/by-location` | `stock_balances`, `warehouses`, `warehouse_zones`, `warehouse_locations` | Grouped balances by warehouse or bin location (`location_id`). |
| `/slow-moving` | `stock_balances`, `inventory_ledger_entries`, `inventory_items`, `warehouses` | Items with `available > 0` and outbound movement below configurable threshold over lookback period (default 60 days). |
| `/integrity` | `stock_balances`, `stock_reconciliations`, `inventory_ledger_entries` | Reports two anomaly classes read-only:<br>1. `quantity_on_hand < 0 OR is_negative_override = TRUE`<br>2. Open `stock_reconciliations` with `status = 'DISCREPANCY_DETECTED'` or live `SUM(ledger in - out) <> SUM(stock_balances.on_hand)` mismatches. |

---

### 1.5 Purchasing (`/api/dashboard/purchasing/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `/summary` | `purchase_orders`, `purchase_order_lines`, `currencies`, `currency_rates` | Counts by status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CLOSED`, `CANCELLED`), overdue count, and base-currency converted committed totals. |
| `/orders`, `/pending-approval`, `/awaiting-delivery`, `/partially-received`, `/overdue` | `purchase_orders`, `purchase_order_lines`, `purchase_order_approvals`, `suppliers`, `warehouses`, `branches`, `currencies` | Exposes `po_number`, `supplier`, `destination_warehouse`, `order_date`, `expected_delivery_date`, `approval_status`/`status`, `ordered_qty = SUM(ordered_base_quantity)`, `received_qty = SUM(received_base_quantity)`, `remaining_qty = SUM(GREATEST(0, remaining_base_quantity))`, `grand_total`, `currency_code`, `last_activity_at = GREATEST(updated_at, MAX(approval.decided_at))`. |
| `/supplier-performance` | `suppliers`, `supplier_evaluations`, `purchase_orders`, `purchase_receipts`, `purchase_price_variances` | Aggregates on-time delivery rate (`received_date <= expected_delivery_date`), damage rate, evaluation score, and net price variance per supplier. |
| `/price-variance` | `purchase_price_variances`, `purchase_receipt_lines`, `suppliers`, `products` | Reuses `PurchasePriceVariance` (`actual_price_base - po_price_base`, `variance_total_amount`, `variance_percent`). |
| `/lead-time` | `purchase_orders`, `purchase_receipts`, `suppliers` | `AVG(EXTRACT(EPOCH FROM (received_date - COALESCE(approved_at, order_date))) / 86400)` in days per supplier/warehouse. |

---

### 1.6 Receiving (`/api/dashboard/receiving/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `/summary`, `/pending`, `/history` | `purchase_receipts`, `purchase_receipt_lines`, `purchase_orders`, `purchase_order_lines`, `suppliers`, `warehouses` | `/pending`: eligible `APPROVED \| PARTIALLY_RECEIVED` PO lines with `remaining_base_quantity > 0` + unposted `DRAFT \| PENDING_APPROVAL \| APPROVED` receipts.<br>`/history`: `POSTED \| REVERSED` receipts.<br>Exposes `ordered_base_quantity`, `received_base_quantity`, `accepted_base_quantity`, `rejected_base_quantity`, `damaged_quantity = damaged_stock_base_quantity + damaged_rejected_base_quantity`, `quarantine_base_quantity`, and `remaining_base_quantity` (all converted via `conversion_factor_snapshot`). |
| `/discrepancies` | `purchase_receipt_lines`, `purchase_price_variances`, `purchase_receipts` | Quantity shortages/overages (`received <> ordered`), damaged/rejected/quarantine quantities, and `price_variance_amount <> 0`. |
| `/inspection` | `purchase_receipt_inspections`, `purchase_receipt_lines`, `purchase_receipts`, `employees` | Inspection counts & records grouped by `QualityInspectionStatus`. |
| `/supplier-variance` | `purchase_receipts`, `purchase_receipt_lines`, `purchase_price_variances`, `suppliers` | Supplier-level acceptance rate, rejection/damage rate, and net PPV. |

---

### 1.7 POS (`/api/dashboard/pos/*`) & Employee Shifts (`/api/dashboard/shifts/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `pos/summary`, `pos/terminals` | `pos_terminals`, `pos_devices`, `pos_terminal_warehouses`, `stores`, `branches`, `warehouses` | Reports `pos_terminals` independently of register sessions! Includes `terminal.status`, `assigned_warehouse_id`, `device.last_seen_at` (never fabricated `is_online`), `active_register_session_id` (nullable), `active_pos_session_id` (nullable), `active_shift_id` (nullable). |
| `pos/register-sessions`, `pos/active-sessions`, `pos/awaiting-close` | `pos_register_sessions`, `pos_cash_registers`, `pos_terminals`, `pos_sessions`, `pos_session_cash_movements`, `employees` | Authoritative cash drawer sessions: `OPEN`, `CLOSING`, `PENDING_VARIANCE_APPROVAL` (`awaiting-close`), `CLOSED`, `RECONCILED`, `FORCE_CLOSED`. Exposes `opening_balance`, `cash_sales_total`, `cash_refunds_total`, `cash_in_total`, `cash_out_total`, `adjustment_total`, `expected_cash`, `actual_cash`, `cash_variance = actual_cash - expected_cash`. |
| `pos/sales-summary`, `pos/payment-summary`, `pos/refunds` | `sales_invoices`, `payment_transactions`, `refund_requests`, `refund_payments` | Scoped to POS channel/terminals (`sales_invoices.pos_terminal_id IS NOT NULL`, `status = 'POSTED'`). Payment mix from `payment_transactions` (`status = 'COMPLETED'`); refunds from `refund_requests` / `refund_payments`. Gated by `dashboard.pos.sales.view`, `payments.view`, `refunds.view`. |
| `pos/cash-variances` | `pos_register_sessions`, `pos_cash_registers`, `pos_terminals`, `employees` | Requires `dashboard.pos.cash_variance.view`. Lists sessions where `cash_variance IS NOT NULL AND cash_variance <> 0`. |
| `shifts/summary`, `shifts/active`, `shifts/completed`, `shifts/exceptions`, `shifts/attendance`, `shifts/reconciliation` | `pos_employee_shifts`, `pos_terminals`, `pos_sessions`, `pos_register_sessions`, `employees` | Tracks `PosEmployeeShift` independently (`ACTIVE`, `HANDED_OVER`, `ENDED`, `FORCE_ENDED`), handover chain, per-shift `sales_count`/`sales_total`/`returns_total`, exceptions (`FORCE_ENDED` or linked `PENDING_VARIANCE_APPROVAL`), and reconciliation linked via `register_session_id`. `/attendance` aggregates shift execution metrics with `data_source_note` noting no separate HR timeclock table exists. |
| `shifts/upcoming` | `calendar_events`, `stores`, `branches` | Reads `calendar_events` where `event_type = 'STAFF_SHIFT' AND start >= now() AND status <> 'CANCELLED'` scoped by `store.branch_id`. |

---

### 1.8 Stock Count (`/api/dashboard/stock-count/*`) & Transfers (`/api/dashboard/transfers/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `stock-count/summary`, `/active`, `/planned`, `/awaiting-review`, `/awaiting-approval`, `/:countId` | `inventory_count_sessions`, `inventory_count_snapshot_items`, `inventory_count_entries`, `inventory_count_assignments`, `inventory_count_variances`, `inventory_count_recounts`, `inventory_count_operational_locks`, `warehouses`, `branches` | **Progress**: `total_eligible_items = COUNT(snapshot_items)` and `completed_eligible_items = COUNT(DISTINCT entry.snapshot_item_id)` (NEVER `session.total_items_counted`!).<br>**Latest recount**: `DISTINCT ON (snapshot_item_id)` ordered by `round_number DESC, created_at DESC`.<br>**Balances protection**: Never merges unapproved variances into inventory totals.<br>**Restrictions**: Joins `inventory_count_operational_locks` (`status = 'ACTIVE'`) scoped strictly to the affected `warehouse_id` / `location_id` / `inventory_item_id` and its `pos_terminal_warehouses` / `store_warehouses` mappings. |
| `stock-count/variances`, `/recounts` | `inventory_count_variances`, `inventory_count_recounts`, `inventory_count_sessions` | Variances (`shortage_qty`, `surplus_qty`, `variance_value`, `investigation_status`, `is_approved`) and open recounts (`requires_recount = TRUE` / `InventoryCountRecount`). |
| `transfers/summary`, `/pending`, `/awaiting-approval`, `/preparing`, `/in-transit`, `/partial-receiving`, `/exceptions`, `/history` | `inventory_transfers`, `inventory_transfer_items`, `inventory_transfer_pickings`, `inventory_transfer_dispatches`, `inventory_transfer_receipts`, `inventory_transfer_exceptions`, `inventory_transfer_settings`, `warehouses` | Uses `transfer-math.ts` formulas:<br>• `remaining_to_dispatch = GREATEST(0, approved - dispatched - cancelled)`<br>• `remaining_in_transit = GREATEST(0, dispatched - received_good - received_damaged - reconciled_loss)`<br>Scope enforces `source_warehouse_id` OR `destination_warehouse_id` within caller's authorized scope. Never counts in-transit stock as destination on-hand stock. |

---

### 1.9 Notifications (`/api/dashboard/notifications/*`)
| Endpoint | Primary Tables & Joins | Calculation & Business Rules |
|---|---|---|
| `GET /summary`, `/`, `/unread`, `/critical`, `/:notificationId` | `app_notifications` LEFT JOIN `app_notification_receipts` (`employee_id = currentEmployeeId`) | Filters to `company_id` AND (`recipient_employee_id = currentEmployeeId` OR (`recipient_employee_id IS NULL` AND (`branch_id IS NULL` OR `branch_id IN allowedBranchIds`) AND (`target_permission_key IS NULL` OR user holds `target_permission_key`))). Read/acknowledged state comes from `COALESCE(receipt.is_read, CASE WHEN recipient_employee_id = currentEmployeeId THEN n.is_read ELSE FALSE END)`. |
| `POST /:notificationId/read`, `/acknowledge`, `/read-all` | `app_notifications`, `app_notification_receipts` | Upserts `app_notification_receipts (notification_id, employee_id)` setting `is_read = TRUE`, `read_at`, and/or `acknowledged_at`. For direct personal notifications (`recipient_employee_id = currentEmployeeId`), also syncs `app_notifications.is_read`/`read_at` for backwards compatibility with `NotificationBell`. Logs acknowledgement in `security_audit_logs`. |

---

### 1.10 Analytics (`/api/dashboard/analytics/*`) — All 16 Endpoints
All analytics endpoints support `branch_id`, `warehouse_id`, `date_from`, `date_to` (default 30d/90d depending on metric), return `period`, `granularity`, `is_historical: true`, `currency_code`, `currency_conversion_status`, and require `dashboard.analytics.view` + domain analytics permission (`dashboard.analytics.financial.view` for monetary fields):

| Endpoint | Source Tables | Formula & Documented Assumptions |
|---|---|---|
| `/inventory-valuation` | `inventory_ledger_entries`, `stock_balances` | Historical daily/weekly EOD on-hand balance reconstructed from `stock_balances` minus post-date ledger net movements (`quantity_in - quantity_out`) valued at latest `unit_cost <= bucket_date`. Requires `dashboard.analytics.financial.view`. |
| `/inventory-turnover` | `sales_invoice_lines`, `inventory_ledger_entries`, `stock_balances` | `COGS (SUM(qty * unit_cost_snapshot)) / Average Inventory Valuation` over `date_from..date_to` (annualized option noted in metadata). |
| `/days-of-inventory` | `stock_balances`, `sales_invoice_lines`, `inventory_ledger_entries` | `Average Available Stock / Average Daily Outbound Usage` (`NULL` with `coverage_status: 'NO_CONSUMPTION'` when usage = 0). |
| `/dead-stock` | `stock_balances`, `inventory_ledger_entries`, `inventory_items` | Items with `available > 0` and zero `SALES_ISSUE` / outbound movement over lookback window (default 90 days; configurable `lookback_days`). |
| `/stock-accuracy` | `inventory_count_sessions`, `inventory_count_variances` | `(COUNT(variances WHERE variance_quantity = 0) / NULLIF(COUNT(variances), 0)) * 100` strictly across `status IN ('APPROVED','POSTED','CLOSED')` sessions. |
| `/supplier-reliability` | `purchase_orders`, `purchase_receipts`, `purchase_receipt_lines`, `suppliers` | On-time receipt %, full-fill % (`received >= ordered`), acceptance % (`accepted / received`). |
| `/receiving-lead-time` | `purchase_orders`, `purchase_receipts` | Average/p50/p90 days from `COALESCE(po.approved_at, po.order_date)` to `receipt.received_date`. |
| `/purchase-price-variance` | `purchase_price_variances`, `suppliers`, `products` | Period trend of `SUM(variance_total_amount)` and average `variance_percent` (base currency). Requires `dashboard.analytics.financial.view`. |
| `/sales-by-branch` | `sales_invoices`, `branches`, `currency_rates` | Net posted sales (`POSTED`, non-reversed) grouped by `branch_id` converted to company base currency. Requires `dashboard.analytics.financial.view` for monetary amounts. |
| `/sales-by-terminal` | `sales_invoices`, `pos_terminals` | Posted POS sales count & net totals grouped by `pos_terminal_id`. |
| `/sales-by-employee` | `sales_invoices`, `pos_employee_shifts`, `employees` | Posted sales count & net totals grouped by `cashier_employee_id` (displaying non-sensitive employee code/name only). |
| `/refund-rate` | `refund_requests`, `sales_invoices` | `(Completed Refund Amount / Gross Posted Sales Amount) * 100` and `(Refund Count / Invoice Count) * 100`. |
| `/payment-mix` | `payment_transactions`, `currencies`, `currency_rates` | `SUM(amount_base)` and share % grouped by `payment_method` (`status = 'COMPLETED'`). |
| `/cash-variance-trends` | `pos_register_sessions`, `branches` | Daily/weekly `SUM(cash_variance)`, `SUM(ABS(cash_variance))`, and discrepant session counts. Requires `dashboard.analytics.financial.view`. |
| `/stock-count-trends` | `inventory_count_sessions`, `inventory_count_variances` | Period trend of completed/posted counts, accuracy %, shortage vs surplus quantities & values. |
| `/transfer-lead-time` | `inventory_transfers`, `inventory_transfer_dispatches`, `inventory_transfer_receipts`, `inventory_transfer_settings` | Average hours from `submitted_at/approved_at` to `dispatched_at` and `dispatched_at` to `received_at`, plus SLA breach rate vs `default_aging_sla_hours`. |

---

## Part 2: Proposed Additive Schema & Index Changes (Gated on Phase 0 Approval — NOT Applied Yet)

> **STRICT RULE**: Zero operational tables (`products`, `stock_balances`, `purchase_orders`, `pos_sessions`, etc.) are modified or duplicated. Only the 4 minimal, additive, versioned, reversible changes below are proposed for **Phase 1 / Phase 6 / Phase 7** after Phase 0 approval.

### Migration A (Phase 1): Idempotent Dashboard RBAC Permissions & Conservative Role Grants
- Insert **68** missing `dashboard.*` permissions under existing `modules.key = 'dashboard'` (`ON CONFLICT (key) DO NOTHING`), leaving existing `dashboard.analytics.view` untouched.
- Insert conservative `role_permissions` grants per `contracts/permission-matrix.md` (`ON CONFLICT DO NOTHING`).
- Insert an audit entry into `security_audit_logs` (`event_type = 'RBAC_DASHBOARD_PERMISSIONS_MIGRATED'`).

### Migration B (Phase 6): Per-Employee Notification Receipts, Severity & RLS Hardening
```sql
ALTER TABLE public.app_notifications
  ADD COLUMN IF NOT EXISTS severity VARCHAR(20) NOT NULL DEFAULT 'INFO';

CREATE TABLE IF NOT EXISTS public.app_notification_receipts (
  notification_id UUID NOT NULL REFERENCES public.app_notifications(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ(6),
  acknowledged_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_app_notification_receipts_emp_read
  ON public.app_notification_receipts (employee_id, is_read, acknowledged_at);

ALTER TABLE public.app_notification_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notification_receipts FORCE ROW LEVEL SECURITY;

CREATE POLICY p_app_notification_receipts_select ON public.app_notification_receipts
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE POLICY p_app_notification_receipts_insert ON public.app_notification_receipts
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY p_app_notification_receipts_update ON public.app_notification_receipts
  FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id())
  WITH CHECK (employee_id = public.current_employee_id());
```
Also tightens `p_app_notifications_update` on `app_notifications` so users can only mutate `is_read` on rows where `recipient_employee_id = public.current_employee_id()`.

### Migration C (Phase 7 — Optional, Only If Async Exports Are Enabled): `dashboard_export_jobs`
- Stores asynchronous export job metadata (`id UUID PK`, `company_id`, `requested_by_employee_id`, `dataset`, `format`, `filters_json`, `allowed_columns`, `status`, `row_count`, `storage_path`, `error_message`, `expires_at`, `created_at`, `completed_at`) with `ENABLE` + `FORCE ROW LEVEL SECURITY` (`requested_by_employee_id = public.current_employee_id()`).
- If all exports remain synchronous streaming (`<= 10,000` rows), Migration C can be skipped entirely.

### Migration D (Phase 7): Justified Targeted Performance Indexes
| Index | Table | Justification |
|---|---|---|
| `idx_stock_balances_avail_positive` | `stock_balances (company_id, warehouse_id, inventory_item_id) WHERE stock_status = 'AVAILABLE' AND quantity_on_hand > 0` | Accelerates `/inventory/balances`, `/low-stock`, `/out-of-stock`, `/overview/kpis` |
| `idx_ledger_cost_lookup` | `inventory_ledger_entries (company_id, inventory_item_id, transaction_date DESC, id DESC) INCLUDE (unit_cost) WHERE unit_cost IS NOT NULL` | Accelerates `DISTINCT ON` latest-cost CTE in `/inventory/valuation` |
| `idx_po_incoming_delivery` | `purchase_orders (company_id, branch_id, warehouse_id, expected_delivery_date) WHERE status IN ('APPROVED', 'PARTIALLY_RECEIVED')` | Accelerates `/overview/kpis`, `/inventory/incoming`, `/purchasing/overdue` |
| `idx_pos_reg_sessions_company_status` | `pos_register_sessions (company_id, branch_id, status, opened_at DESC)` | Accelerates `/pos/active-sessions`, `/pos/awaiting-close`, `/pos/cash-variances` |
| `idx_pos_emp_shifts_company_status` | `pos_employee_shifts (company_id, branch_id, status, started_at DESC)` | Accelerates `/shifts/active`, `/shifts/summary`, `/overview/kpis` |
| `idx_count_locks_active` | `inventory_count_operational_locks (company_id, warehouse_id, activated_at DESC) WHERE status = 'ACTIVE'` | Accelerates `/stock-count/:countId` restriction visibility and `/overview/attention` |
| `idx_app_notifications_broadcast` | `app_notifications (company_id, target_permission_key, created_at DESC) WHERE recipient_employee_id IS NULL` | Accelerates `/notifications` broadcast + permission-targeted queries |
