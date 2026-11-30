/**
 * Endpoint Contracts & DTOs: Company-Wide Inventory & POS Dashboard API
 * Feature: 021-company-dashboard-api
 *
 * Covers all 12 API groups + UI authorization metadata endpoint (102 endpoints total).
 */

import type { DashboardPermissionKey } from './dashboard-common.contract'

// ============================================================================
// 1. Overview DTOs (/api/dashboard/overview/*)
// ============================================================================

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

export interface OverviewSummaryDTO {
  products: {
    total: number
    active: number
    inactive: number
    draft: number
    awaiting_approval: number
  } | null
  inventory: {
    total_on_hand: string
    available_quantity: string
    reserved_quantity: string
    low_stock_count: number
    out_of_stock_count: number
    stock_valuation: string | null // Redacted to null without dashboard.inventory.valuation.view
    currency_code: string | null
    incoming_stock_quantity: string
  } | null
  purchasing: {
    total_orders: number
    pending_approval: number
    approved_awaiting_delivery: number
    partially_received: number
    overdue: number
  } | null
  pos: {
    open_terminals: number
    active_register_sessions: number
    active_employee_shifts: number
    sessions_awaiting_closure: number
    cash_reconciliation_discrepancies: number | null // Redacted without dashboard.pos.cash_variance.view
  } | null
  stock_count: {
    active_counts: number
    pending_review: number
    awaiting_approval: number
    items_with_variances: number
    recounts_required: number
  } | null
}

export interface AttentionAlertDTO {
  id: string
  alert_type:
    | 'CRITICAL_LOW_STOCK'
    | 'OUT_OF_STOCK'
    | 'OVERDUE_PURCHASE_ORDER'
    | 'RECEIVING_DISCREPANCY'
    | 'POS_SESSION_AWAITING_CLOSURE'
    | 'CASH_RECONCILIATION_DISCREPANCY'
    | 'OVERDUE_STOCK_COUNT'
    | 'STOCK_COUNT_VARIANCE_APPROVAL'
    | 'TRANSFER_EXCEPTION'
  severity: AlertSeverity
  title: string
  description: string
  related_entity_type: string
  related_entity_id: string
  branch_id: string | null
  branch_name: string | null
  warehouse_id: string | null
  warehouse_name: string | null
  created_at: string
  navigation_target: string
  required_permission: DashboardPermissionKey
}

// ============================================================================
// 2. Inventory DTOs (/api/dashboard/inventory/*)
// ============================================================================

export interface InventoryBalanceRowDTO {
  inventory_item_id: string
  inventory_code: string
  product_id: string
  product_name: string
  sku: string
  warehouse_id: string
  warehouse_name: string
  branch_id: string
  on_hand_quantity: string
  available_quantity: string // Strictly from stock_status = 'AVAILABLE'
  reserved_quantity: string
  damaged_quantity: string
  quarantined_quantity: string
  expired_quantity: string
  blocked_quantity: string
  effective_reorder_point: string
  reorder_policy_source: 'WAREHOUSE_OVERRIDE' | 'COMPANY_DEFAULT' | 'UNCONFIGURED'
  unit_cost: string | null // Redacted without dashboard.inventory.valuation.view
  valuation_amount: string | null
}

export interface InventoryIntegrityIssueDTO {
  issue_type: 'NEGATIVE_STOCK' | 'NEGATIVE_OVERRIDE_ACTIVE' | 'LEDGER_BALANCE_MISMATCH' | 'OPEN_RECONCILIATION_DISCREPANCY'
  severity: AlertSeverity
  warehouse_id: string
  warehouse_name: string
  inventory_item_id: string | null
  inventory_code: string | null
  recorded_on_hand: string
  ledger_expected_on_hand: string | null
  discrepancy_quantity: string
  reference_id: string
  detected_at: string
}

// ============================================================================
// 3. Purchasing & Receiving DTOs
// ============================================================================

export interface PurchaseOrderSummaryRowDTO {
  id: string
  po_number: string
  supplier_id: string
  supplier_name: string
  destination_warehouse_id: string
  destination_warehouse_name: string
  branch_id: string
  order_date: string
  expected_delivery_date: string | null
  approval_status: string
  receiving_status: string
  ordered_quantity: string
  received_quantity: string
  remaining_quantity: string
  grand_total: string
  currency_code: string
  last_activity_at: string
}

export interface ReceivingLineBreakdownDTO {
  receipt_id: string
  receipt_number: string
  po_number: string
  supplier_name: string
  warehouse_id: string
  warehouse_name: string
  received_date: string
  inspection_status: string
  ordered_quantity: string
  received_quantity: string
  accepted_quantity: string
  rejected_quantity: string
  damaged_quantity: string
  quarantine_quantity: string
  remaining_quantity: string
  price_variance_amount: string | null
  currency_code: string
}

// ============================================================================
// 4. POS & Employee Shifts DTOs (Strictly Separate Entities)
// ============================================================================

export interface PosTerminalStatusDTO {
  terminal_id: string
  terminal_code: string
  terminal_name: string
  terminal_status: string
  branch_id: string
  branch_name: string
  store_id: string
  assigned_warehouse_id: string
  assigned_warehouse_name: string
  active_pos_session_id: string | null
  active_register_session_id: string | null
  active_shift_id: string | null
  assigned_employee_id: string | null
  assigned_employee_name: string | null
  device_last_seen_at: string | null // Reported only from pos_devices.last_seen_at; never fabricated
  last_activity_at: string | null
}

export interface PosRegisterSessionDTO {
  register_session_id: string
  cash_register_id: string
  register_code: string
  terminal_id: string | null
  branch_id: string
  register_session_status: string
  opened_by_employee_id: string
  opened_at: string
  closed_at: string | null
  opening_cash: string
  cash_sales_total: string
  cash_refunds_total: string
  cash_in_total: string
  cash_out_total: string
  adjustment_total: string
  expected_closing_cash: string
  actual_closing_cash: string | null
  cash_variance: string | null // Redacted without dashboard.pos.cash_variance.view
  currency_code: string
}

export interface EmployeeShiftDTO {
  shift_id: string
  employee_id: string
  employee_name: string
  branch_id: string
  store_id: string
  terminal_id: string
  pos_session_id: string | null
  register_session_id: string | null
  shift_status: string
  started_at: string
  ended_at: string | null
  sales_count: number
  sales_total: string | null
  returns_total: string | null
}

// ============================================================================
// 5. Stock Count & Transfers DTOs
// ============================================================================

export interface StockCountDetailDTO {
  count_id: string
  count_reference: string
  scope_summary: string
  branch_id: string
  branch_name: string
  warehouse_id: string
  warehouse_name: string
  status: string
  lock_mode: string
  started_at: string | null
  completed_at: string | null
  assigned_employees: Array<{ employee_id: string; name: string }>
  total_eligible_items: number
  completed_eligible_items: number // Distinct eligible snapshot items counted
  pending_items: number
  variance_count: number
  shortage_quantity: string
  surplus_quantity: string
  approval_status: string
  recount_status: string
  active_restrictions: Array<{
    lock_id: string
    lock_mode: string
    scope_type: 'WAREHOUSE' | 'LOCATION' | 'ITEM'
    warehouse_id: string
    location_id: string | null
    inventory_item_id: string | null
    blocks_pos_checkout: boolean
    requires_supervisor_override: boolean
  }>
}

export interface WarehouseTransferRowDTO {
  transfer_id: string
  transfer_reference: string
  source_warehouse_id: string
  source_warehouse_name: string
  destination_warehouse_id: string
  destination_warehouse_name: string
  request_date: string
  expected_arrival_date: string | null
  transfer_status: string
  requested_quantity: string
  dispatched_quantity: string
  received_quantity: string
  remaining_quantity: string
  approval_status: string
  last_activity_at: string
}

// ============================================================================
// 6. Notifications & Analytics DTOs
// ============================================================================

export interface DashboardNotificationDTO {
  id: string
  severity: string
  event_type: string
  entity_type: string
  entity_id: string
  title_en: string
  title_ar: string
  body_en: string
  body_ar: string
  action_url: string | null
  branch_id: string | null
  is_read: boolean
  read_at: string | null
  acknowledged_at: string | null
  created_at: string
}

export interface AnalyticsResponseDTO<TPoint> {
  metric: string
  is_historical: true
  period: { date_from: string; date_to: string }
  currency_code: string | null
  currency_conversion_status: 'CONVERTED' | 'SINGLE_CURRENCY' | 'PARTIAL_UNCONVERTED' | 'NOT_APPLICABLE'
  assumptions: string[]
  series: TPoint[]
}

// ============================================================================
// 7. Complete Endpoint Inventory (102 Endpoints)
// ============================================================================

export const DASHBOARD_ENDPOINT_GROUPS = {
  auth: ['GET /api/dashboard/auth/permissions'],
  overview: [
    'GET /api/dashboard/overview/summary',
    'GET /api/dashboard/overview/kpis',
    'GET /api/dashboard/overview/attention',
    'GET /api/dashboard/overview/activity',
    'GET /api/dashboard/overview/trends',
  ],
  products: [
    'GET /api/dashboard/products/summary',
    'GET /api/dashboard/products/statuses',
    'GET /api/dashboard/products/pending-approval',
    'GET /api/dashboard/products/catalog-health',
    'GET /api/dashboard/products/missing-data',
    'GET /api/dashboard/products/top-moving',
    'GET /api/dashboard/products/slow-moving',
    'GET /api/dashboard/products/non-moving',
    'GET /api/dashboard/products/:productId',
  ],
  inventory: [
    'GET /api/dashboard/inventory/summary',
    'GET /api/dashboard/inventory/balances',
    'GET /api/dashboard/inventory/low-stock',
    'GET /api/dashboard/inventory/out-of-stock',
    'GET /api/dashboard/inventory/valuation',
    'GET /api/dashboard/inventory/incoming',
    'GET /api/dashboard/inventory/reserved',
    'GET /api/dashboard/inventory/damaged',
    'GET /api/dashboard/inventory/movements',
    'GET /api/dashboard/inventory/by-warehouse',
    'GET /api/dashboard/inventory/by-location',
    'GET /api/dashboard/inventory/slow-moving',
    'GET /api/dashboard/inventory/integrity',
  ],
  purchasing: [
    'GET /api/dashboard/purchasing/summary',
    'GET /api/dashboard/purchasing/orders',
    'GET /api/dashboard/purchasing/pending-approval',
    'GET /api/dashboard/purchasing/awaiting-delivery',
    'GET /api/dashboard/purchasing/partially-received',
    'GET /api/dashboard/purchasing/overdue',
    'GET /api/dashboard/purchasing/supplier-performance',
    'GET /api/dashboard/purchasing/price-variance',
    'GET /api/dashboard/purchasing/lead-time',
  ],
  receiving: [
    'GET /api/dashboard/receiving/summary',
    'GET /api/dashboard/receiving/pending',
    'GET /api/dashboard/receiving/history',
    'GET /api/dashboard/receiving/discrepancies',
    'GET /api/dashboard/receiving/inspection',
    'GET /api/dashboard/receiving/supplier-variance',
  ],
  pos: [
    'GET /api/dashboard/pos/summary',
    'GET /api/dashboard/pos/terminals',
    'GET /api/dashboard/pos/register-sessions',
    'GET /api/dashboard/pos/active-sessions',
    'GET /api/dashboard/pos/awaiting-close',
    'GET /api/dashboard/pos/sales-summary',
    'GET /api/dashboard/pos/payment-summary',
    'GET /api/dashboard/pos/refunds',
    'GET /api/dashboard/pos/cash-variances',
  ],
  shifts: [
    'GET /api/dashboard/shifts/summary',
    'GET /api/dashboard/shifts/active',
    'GET /api/dashboard/shifts/upcoming',
    'GET /api/dashboard/shifts/completed',
    'GET /api/dashboard/shifts/exceptions',
    'GET /api/dashboard/shifts/attendance',
    'GET /api/dashboard/shifts/reconciliation',
  ],
  stockCount: [
    'GET /api/dashboard/stock-count/summary',
    'GET /api/dashboard/stock-count/active',
    'GET /api/dashboard/stock-count/planned',
    'GET /api/dashboard/stock-count/awaiting-review',
    'GET /api/dashboard/stock-count/awaiting-approval',
    'GET /api/dashboard/stock-count/variances',
    'GET /api/dashboard/stock-count/recounts',
    'GET /api/dashboard/stock-count/:countId',
  ],
  transfers: [
    'GET /api/dashboard/transfers/summary',
    'GET /api/dashboard/transfers/pending',
    'GET /api/dashboard/transfers/awaiting-approval',
    'GET /api/dashboard/transfers/preparing',
    'GET /api/dashboard/transfers/in-transit',
    'GET /api/dashboard/transfers/partial-receiving',
    'GET /api/dashboard/transfers/exceptions',
    'GET /api/dashboard/transfers/history',
  ],
  notifications: [
    'GET /api/dashboard/notifications/summary',
    'GET /api/dashboard/notifications',
    'GET /api/dashboard/notifications/unread',
    'GET /api/dashboard/notifications/critical',
    'GET /api/dashboard/notifications/:notificationId',
    'POST /api/dashboard/notifications/:notificationId/read',
    'POST /api/dashboard/notifications/:notificationId/acknowledge',
    'POST /api/dashboard/notifications/read-all',
  ],
  analytics: [
    'GET /api/dashboard/analytics/inventory-valuation',
    'GET /api/dashboard/analytics/inventory-turnover',
    'GET /api/dashboard/analytics/days-of-inventory',
    'GET /api/dashboard/analytics/dead-stock',
    'GET /api/dashboard/analytics/stock-accuracy',
    'GET /api/dashboard/analytics/supplier-reliability',
    'GET /api/dashboard/analytics/receiving-lead-time',
    'GET /api/dashboard/analytics/purchase-price-variance',
    'GET /api/dashboard/analytics/sales-by-branch',
    'GET /api/dashboard/analytics/sales-by-terminal',
    'GET /api/dashboard/analytics/sales-by-employee',
    'GET /api/dashboard/analytics/refund-rate',
    'GET /api/dashboard/analytics/payment-mix',
    'GET /api/dashboard/analytics/cash-variance-trends',
    'GET /api/dashboard/analytics/stock-count-trends',
    'GET /api/dashboard/analytics/transfer-lead-time',
  ],
  export: [
    'POST /api/dashboard/export',
    'GET /api/dashboard/export/:exportId/status',
    'GET /api/dashboard/export/:exportId/download',
  ],
} as const
