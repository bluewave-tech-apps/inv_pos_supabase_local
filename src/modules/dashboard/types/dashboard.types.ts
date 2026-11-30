/**
 * Shared TypeScript DTOs, Envelopes & Domain Filter Types
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/types/dashboard.types
 */

export type DashboardErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'SCOPE_VIOLATION'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'UNSUPPORTED_FORMAT'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'

export interface DashboardPaginationMeta {
  page: number
  page_size: number
  total_items: number
  total_pages: number
}

export interface DashboardMeta {
  generated_at: string
  filters: Record<string, unknown>
  pagination: DashboardPaginationMeta | null
}

export interface DashboardApiSuccess<T> {
  success: true
  data: T
  meta: DashboardMeta
}

export interface DashboardApiError {
  success: false
  error: {
    code: DashboardErrorCode
    message: string
    details?: Record<string, unknown>
  }
}

export type DashboardApiResponse<T> = DashboardApiSuccess<T> | DashboardApiError

export const DASHBOARD_PERMISSION_KEYS = [
  // Core (8)
  'dashboard.view',
  'dashboard.overview.view',
  'dashboard.kpis.view',
  'dashboard.attention.view',
  'dashboard.activity.view',
  'dashboard.filters.use',
  'dashboard.export',
  'dashboard.customize',
  // Products (5)
  'dashboard.products.view',
  'dashboard.products.status.view',
  'dashboard.products.approval.view',
  'dashboard.products.catalog_health.view',
  'dashboard.products.movement.view',
  // Inventory (11)
  'dashboard.inventory.view',
  'dashboard.inventory.balances.view',
  'dashboard.inventory.low_stock.view',
  'dashboard.inventory.out_of_stock.view',
  'dashboard.inventory.valuation.view',
  'dashboard.inventory.incoming.view',
  'dashboard.inventory.reserved.view',
  'dashboard.inventory.damaged.view',
  'dashboard.inventory.movements.view',
  'dashboard.inventory.locations.view',
  'dashboard.inventory.integrity.view',
  // Purchasing (6)
  'dashboard.purchasing.view',
  'dashboard.purchasing.orders.view',
  'dashboard.purchasing.approvals.view',
  'dashboard.purchasing.overdue.view',
  'dashboard.purchasing.supplier_performance.view',
  'dashboard.purchasing.price_variance.view',
  // Receiving (5)
  'dashboard.receiving.view',
  'dashboard.receiving.pending.view',
  'dashboard.receiving.history.view',
  'dashboard.receiving.discrepancies.view',
  'dashboard.receiving.inspection.view',
  // POS (7)
  'dashboard.pos.view',
  'dashboard.pos.terminals.view',
  'dashboard.pos.sessions.view',
  'dashboard.pos.sales.view',
  'dashboard.pos.payments.view',
  'dashboard.pos.refunds.view',
  'dashboard.pos.cash_variance.view',
  // Shifts (6)
  'dashboard.shifts.view',
  'dashboard.shifts.active.view',
  'dashboard.shifts.schedule.view',
  'dashboard.shifts.attendance.view',
  'dashboard.shifts.exceptions.view',
  'dashboard.shifts.reconciliation.view',
  // Stock Count (6)
  'dashboard.stock_count.view',
  'dashboard.stock_count.active.view',
  'dashboard.stock_count.progress.view',
  'dashboard.stock_count.variances.view',
  'dashboard.stock_count.recounts.view',
  'dashboard.stock_count.approvals.view',
  // Transfers (5)
  'dashboard.transfers.view',
  'dashboard.transfers.pending.view',
  'dashboard.transfers.in_transit.view',
  'dashboard.transfers.receiving.view',
  'dashboard.transfers.exceptions.view',
  // Notifications (3)
  'dashboard.notifications.view',
  'dashboard.notifications.read',
  'dashboard.notifications.acknowledge',
  // Analytics (7: 1 reused + 6 new)
  'dashboard.analytics.view',
  'dashboard.analytics.inventory.view',
  'dashboard.analytics.purchasing.view',
  'dashboard.analytics.sales.view',
  'dashboard.analytics.suppliers.view',
  'dashboard.analytics.stock_accuracy.view',
  'dashboard.analytics.financial.view',
] as const

export type DashboardPermissionKey = (typeof DASHBOARD_PERMISSION_KEYS)[number]

export interface DashboardBranchOption {
  id: string
  code: string
  name: string
}

export interface DashboardWarehouseOption {
  id: string
  code: string
  name: string
  branch_id: string
}

export interface DashboardAuthorizationMetadata {
  employee_id: string
  company_id: string
  permissions: Record<DashboardPermissionKey, boolean>
  scope: {
    is_unrestricted: boolean
    allowed_branch_ids: string[]
    allowed_warehouse_ids: string[]
    allowed_branches: DashboardBranchOption[]
    allowed_warehouses: DashboardWarehouseOption[]
  }
}

export interface DashboardFilterParams {
  branch_id?: string
  warehouse_id?: string
  date_from?: string
  date_to?: string
  search?: string
  status?: string
  page: number
  page_size: number
  sort_by?: string
  sort_order: 'asc' | 'desc'
}

export interface DashboardAuthContext {
  authUserId: string
  employeeId: string
  companyId: string
  primaryBranchId: string
  employeeNumber: string
  fullName: string
  email: string
  status: string
}

export interface DashboardAuthorizedScope {
  isUnrestricted: boolean
  allowedBranchIds: bigint[]
  allowedWarehouseIds: bigint[]
  effectiveWarehouseIds: bigint[]
  deniedBranchIds: bigint[]
  deniedWarehouseIds: bigint[]
  isSuperAdmin: boolean
}

export interface DashboardRequestContext {
  auth: DashboardAuthContext
  scope: DashboardAuthorizedScope
  effectivePermissions: Set<string>
  requestedFilters: {
    branchId: bigint | null
    warehouseId: bigint | null
    dateFrom: string | null
    dateTo: string | null
    search: string | null
    status: string | null
    page: number
    pageSize: number
    sortBy: string | null
    sortOrder: 'asc' | 'desc'
  }
  hasPermission: (key: DashboardPermissionKey) => boolean
}

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

export type CurrencyConversionStatus =
  | 'CONVERTED'
  | 'SINGLE_CURRENCY'
  | 'PARTIAL_UNCONVERTED'
  | 'NOT_APPLICABLE'

export interface CurrencyBreakdownItem {
  currency_code: string
  amount: string
  converted_amount: string | null
  rate_used: string | null
  converted: boolean
}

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
    stock_valuation: string | null
    currency_code: string | null
    currency_conversion_status?: CurrencyConversionStatus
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
    cash_reconciliation_discrepancies: number | null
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
  available_quantity: string
  reserved_quantity: string
  damaged_quantity: string
  quarantined_quantity: string
  expired_quantity: string
  blocked_quantity: string
  effective_reorder_point: string
  reorder_policy_source: 'WAREHOUSE_OVERRIDE' | 'COMPANY_DEFAULT' | 'UNCONFIGURED'
  unit_cost: string | null
  valuation_amount: string | null
}

export interface InventoryIntegrityIssueDTO {
  issue_type:
    | 'NEGATIVE_STOCK'
    | 'NEGATIVE_OVERRIDE_ACTIVE'
    | 'LEDGER_BALANCE_MISMATCH'
    | 'OPEN_RECONCILIATION_DISCREPANCY'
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
  grand_total: string | null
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
  device_last_seen_at: string | null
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
  opening_cash: string | null
  cash_sales_total: string | null
  cash_refunds_total: string | null
  cash_in_total: string | null
  cash_out_total: string | null
  adjustment_total: string | null
  expected_closing_cash: string | null
  actual_closing_cash: string | null
  cash_variance: string | null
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
  completed_eligible_items: number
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
  currency_conversion_status: CurrencyConversionStatus
  by_currency?: CurrencyBreakdownItem[]
  assumptions: string[]
  series: TPoint[]
}
