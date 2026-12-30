-- =============================================================================
-- Migration: 20261130000004_dashboard_performance_indexes
-- Feature: 021-company-dashboard-api (Migration D / T166)
-- Description: Add 7 targeted partial & composite indexes for sub-second
--              dashboard Overview, Inventory, Purchasing, POS, Shifts, Stock
--              Count Lock, and Broadcast Notification CTE queries.
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_stock_balances_avail_positive
  ON public.stock_balances (company_id, warehouse_id, inventory_item_id)
  WHERE stock_status = 'AVAILABLE' AND quantity_on_hand > 0;

CREATE INDEX IF NOT EXISTS idx_ledger_cost_lookup
  ON public.inventory_ledger_entries (company_id, inventory_item_id, transaction_date DESC, id DESC)
  INCLUDE (unit_cost)
  WHERE unit_cost IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_po_incoming_delivery
  ON public.purchase_orders (company_id, branch_id, warehouse_id, expected_delivery_date)
  WHERE status IN ('APPROVED', 'PARTIALLY_RECEIVED');

CREATE INDEX IF NOT EXISTS idx_pos_reg_sessions_company_status
  ON public.pos_register_sessions (company_id, branch_id, status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_emp_shifts_company_status
  ON public.pos_employee_shifts (company_id, branch_id, status, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_count_locks_active
  ON public.inventory_count_operational_locks (company_id, warehouse_id, activated_at DESC)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_app_notifications_broadcast
  ON public.app_notifications (company_id, target_permission_key, created_at DESC)
  WHERE recipient_employee_id IS NULL;
