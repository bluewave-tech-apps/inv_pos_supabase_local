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

// ============================================================================
// Typed Frontend & Endpoint Response DTOs (All 11 Tabs + 16 Analytics Views)
// ============================================================================

export interface OverviewActivityItemDTO {
  id: string
  domain: string
  event_type: string
  reference: string
  description: string
  branch_id: string | null
  warehouse_id: string | null
  occurred_at: string
}

export interface OverviewTrendPointDTO {
  bucket_date: string
  sales_count: number
  sales_total: string | null
  currency_code: string | null
  purchase_orders_count: number
  purchase_orders_total: string | null
  inventory_movements_count: number
  transfers_count: number
}

export interface OverviewTrendsResponseDTO {
  period: { date_from: string; date_to: string }
  currency_code: string | null
  series: OverviewTrendPointDTO[]
}

export interface ProductsSummaryDTO {
  total: number
  active: number
  inactive: number
  draft: number
  pending_approval: number
  rejected: number
  archived: number
  with_variants: number
}

export interface ProductStatusDistributionItemDTO {
  status: string
  count: number
}

export interface ProductStatusRowDTO {
  id: string
  product_code: string
  name: string
  primary_sku: string
  product_type: string
  status: string
  category_name: string
  brand_name: string | null
  variant_count: number
  updated_at: string
}

export interface ProductsStatusesResponseDTO {
  distribution: ProductStatusDistributionItemDTO[]
  items: ProductStatusRowDTO[]
}

export interface ProductPendingApprovalRowDTO {
  id: string
  product_code: string
  name: string
  primary_sku: string
  category_name: string
  submitted_at: string
  submitted_by: string | null
  comments: string | null
}

export interface CatalogHealthSummaryDTO {
  total_products: number
  healthy_products: number
  incomplete_products: number
  completeness_percent: number
  mandatory_rules: string[]
}

export interface ProductMissingDataRowDTO {
  product_id: string
  product_code: string
  name: string
  primary_sku: string
  status: string
  missing_fields: string[]
}

export interface ProductMovementRowDTO {
  product_id: string
  product_code: string
  name: string
  primary_sku: string
  on_hand_quantity: string
  outbound_quantity: string
  sales_revenue: string | null
}

export interface ProductDetailDTO {
  product: {
    id: string
    product_code: string
    name: string
    name_ar: string | null
    primary_sku: string
    product_type: string
    status: string
    has_variants: boolean
    category_name: string
    brand_name: string | null
    base_uom: string
    variants: Array<{
      id: string
      variant_code: string
      variant_name: string
      sku: string
      is_active: boolean
    }>
    approval_history: Array<{
      id: string
      action: string
      from_status: string | null
      to_status: string
      comments: string | null
      created_at: string
    }>
  }
  stock_by_warehouse: Array<{
    warehouse_id: string
    warehouse_name: string
    on_hand_quantity: string
    available_quantity: string
    reserved_quantity: string
    unit_cost: string | null
  }>
}

export interface InventorySummaryDTO {
  sku_warehouse_count: number
  total_on_hand: string
  available_quantity: string
  reserved_quantity: string
  damaged_quantity: string
  quarantined_quantity: string
  expired_quantity: string
  blocked_quantity: string
  low_stock_count: number
  out_of_stock_count: number
  total_valuation: string | null
  unvalued_quantity: string | null
  currency_code: string | null
  valuation_method: string
  incoming_quantity: string
  incoming_po_count: number
  active_reservations: number
  negative_balance_rows: number
}

export interface InventoryValuationResponseDTO {
  currency_code: string | null
  unvalued_quantity: string | null
  valuation_method: string
  items: InventoryBalanceRowDTO[]
}

export interface InventoryIncomingRowDTO {
  po_id: string
  po_number: string
  po_status: string
  expected_delivery_date: string | null
  supplier_id: string
  supplier_name: string
  warehouse_id: string
  warehouse_name: string
  branch_id: string
  product_id: string
  product_name: string
  inventory_item_id: string | null
  ordered_quantity: string
  received_quantity: string
  remaining_quantity: string
  unit_price: string | null
  currency_code: string
}

export interface InventoryReservedRowDTO {
  reservation_id: string
  reservation_number: string
  reference_type: string
  reference_id: string | null
  status: string
  expires_at: string
  warehouse_id: string
  warehouse_name: string
  inventory_item_id: string
  inventory_code: string
  product_name: string
  quantity_reserved: string
  quantity_fulfilled: string
  quantity_released: string
  net_reserved_quantity: string
}

export interface InventoryDamagedRowDTO {
  stock_balance_id: string
  inventory_item_id: string
  inventory_code: string
  product_name: string
  warehouse_id: string
  warehouse_name: string
  location_code: string | null
  batch_number: string | null
  stock_status: string
  quantity_on_hand: string
  unit_cost: string | null
  valuation_amount: string | null
  updated_at: string
}

export interface InventoryMovementRowDTO {
  ledger_entry_id: string
  transaction_number: string
  transaction_type: string
  transaction_date: string
  inventory_item_id: string
  inventory_code: string
  product_name: string
  warehouse_id: string
  warehouse_name: string
  stock_status: string
  quantity_in: string
  quantity_out: string
  quantity_after: string
  unit_cost: string | null
  valuation_amount: string | null
}

export interface InventoryByWarehouseRowDTO {
  warehouse_id: string
  warehouse_code: string
  warehouse_name: string
  branch_id: string
  branch_name: string
  sku_count: number
  on_hand_quantity: string
  available_quantity: string
  reserved_quantity: string
  restricted_quantity: string
  unit_cost: string | null
  valuation_amount: string | null
}

export interface InventoryByLocationRowDTO {
  warehouse_id: string
  warehouse_name: string
  zone_name: string | null
  location_id: string | null
  location_code: string | null
  sku_count: number
  on_hand_quantity: string
  available_quantity: string
  reserved_quantity: string
}

export interface InventorySlowMovingRowDTO {
  inventory_item_id: string
  inventory_code: string
  product_name: string
  warehouse_id: string
  warehouse_name: string
  available_quantity: string
  outbound_quantity: string
  unit_cost: string | null
  valuation_amount: string | null
}

export interface InventoryIntegrityResponseDTO {
  read_only: boolean
  total_issues: number
  critical_count: number
  issues: InventoryIntegrityIssueDTO[]
}

export interface PurchasingSummaryDTO {
  read_only: boolean
  total_orders: number
  draft: number
  pending_approval: number
  approved: number
  partially_received: number
  fully_received: number
  closed: number
  cancelled: number
  overdue: number
  total_committed_amount: string | null
  currency_code: string | null
  currency_conversion_status: string
  by_currency?: CurrencyBreakdownItem[]
}

export interface SupplierPerformanceRowDTO {
  supplier_id: string
  supplier_code: string
  supplier_name: string
  total_orders: number
  total_receipts: number
  on_time_delivery_rate_percent: number | null
  damage_rejection_rate_percent: number
  evaluation_score: string | null
  net_price_variance: string | null
}

export interface PurchasePriceVarianceRowDTO {
  id: string
  po_number: string
  receipt_number: string
  supplier_id: string
  supplier_name: string
  product_id: string
  product_name: string
  po_price_base: string
  actual_price_base: string
  variance_unit_amount: string
  variance_total_amount: string
  variance_percent: string
  recorded_at: string
}

export interface PurchasingLeadTimeRowDTO {
  supplier_id: string
  supplier_name: string
  warehouse_id: string
  warehouse_name: string
  receipt_count: number
  avg_lead_time_days: string
  min_lead_time_days: string
  max_lead_time_days: string
}

export interface ReceivingSummaryDTO {
  read_only: boolean
  total_receipts: number
  pending_receipts: number
  posted_receipts: number
  reversed_receipts: number
  awaiting_po_lines: number
  awaiting_remaining_units: string
  total_received_quantity: string
  total_accepted_quantity: string
  total_rejected_quantity: string
  total_damaged_quantity: string
  total_quarantine_quantity: string
  net_price_variance_amount: string | null
}

export interface ReceivingPendingRowDTO {
  po_id: string
  po_number: string
  po_status: string
  expected_delivery_date: string | null
  supplier_name: string
  warehouse_id: string
  warehouse_name: string
  product_name: string
  ordered_quantity: string
  received_quantity: string
  remaining_quantity: string
}

export interface ReceivingInspectionRowDTO {
  inspection_id: string
  receipt_number: string
  warehouse_id: string
  warehouse_name: string
  product_name: string
  inspector_name: string
  inspection_date: string
  status: string
  inspected_quantity: string
  accepted_quantity: string
  rejected_quantity: string
  damaged_quantity: string
  quarantine_quantity: string
  reason_code: string | null
}

export interface ReceivingSupplierVarianceRowDTO {
  supplier_id: string
  supplier_name: string
  receipt_count: number
  received_quantity: string
  accepted_quantity: string
  rejected_quantity: string
  damaged_quantity: string
  quarantine_quantity: string
  acceptance_rate_percent: number
  net_price_variance_amount: string | null
}

export interface PosSummaryDTO {
  terminals: {
    total_terminals: number
    active_terminals: number
    maintenance_terminals: number
    inactive_terminals: number
  }
  register_sessions: {
    open_register_sessions: number
    awaiting_close_sessions: number
    closed_register_sessions: number
    discrepant_sessions: number | null
    net_cash_variance: string | null
  }
  sales: {
    invoice_count: number
    total_sales: string | null
    currency_code: string | null
    currency_conversion_status: string
  }
  refunds: {
    refund_count: number
    total_refund_amount: string | null
  }
}

export interface PosSalesSummaryDTO {
  currency_code: string | null
  currency_conversion_status: string
  total_net_sales: string | null
  by_currency: Array<{
    currencyCode: string
    rawTotal: string
    convertedTotal: string | null
    converted: boolean
  }>
  by_branch: Array<{
    branch_id: string
    branch_name: string
    invoice_count: number
    gross_sales: string
    discount_total: string
    tax_total: string
    net_sales: string
  }>
}

export interface PosPaymentSummaryDTO {
  currency_code: string | null
  methods: Array<{
    payment_method: string
    transaction_count: number
    total_amount: string
  }>
}

export interface PosRefundRowDTO {
  id: string
  refund_number: string
  branch_id: string
  branch_name: string
  pos_terminal_id: string | null
  refund_type: string
  status: string
  payment_status: string
  total_amount: string
  currency_code: string
  created_at: string
}

export interface ShiftsSummaryDTO {
  total_shifts: number
  active_shifts: number
  handed_over_shifts: number
  ended_shifts: number
  force_ended_shifts: number
  upcoming_scheduled: number
  total_sales_count: number
  total_sales_amount: string | null
}

export interface UpcomingShiftEventDTO {
  event_id: string
  store_id: string
  store_name: string
  branch_id: string
  branch_name: string
  title: string
  description: string | null
  start: string
  end: string
  status: string
}

export interface ShiftAttendanceRowDTO {
  employee_id: string
  employee_name: string
  branch_id: string
  total_shifts: number
  active_shifts: number
  handed_over_shifts: number
  ended_shifts: number
  force_ended_shifts: number
  total_duration_minutes: string
}

export interface ShiftAttendanceResponseDTO {
  data_source_note: string
  items: ShiftAttendanceRowDTO[]
}

export interface ShiftReconciliationRowDTO {
  shift_id: string
  employee_id: string
  employee_name: string
  branch_id: string
  shift_status: string
  register_session_id: string | null
  register_session_status: string | null
  expected_closing_cash: string | null
  actual_closing_cash: string | null
  cash_variance: string | null
  variance_approved: boolean | null
  started_at: string
  ended_at: string | null
}

export interface StockCountSummaryDTO {
  total_sessions: number
  planned: number
  active: number
  awaiting_review: number
  awaiting_approval: number
  approved_or_posted: number
  recount_required_sessions: number
  open_variance_items: number
  approved_variance_value: string | null
  unapproved_variance_value: string | null
  active_operational_locks: number
  hard_freeze_warehouses: number
  soft_lock_warehouses: number
  unapproved_balances_excluded_from_official_stock: boolean
}

export interface StockCountSessionRowDTO {
  count_id: string
  count_reference: string
  name: string
  count_type: string
  lock_mode: string
  status: string
  warehouse_id: string
  warehouse_name: string
  branch_id: string
  branch_name: string
  started_at: string | null
  completed_at: string | null
  total_eligible_items: number
  completed_eligible_items: number
  pending_items: number
  progress_percent: number
  variance_count: number
  has_active_lock: boolean
}

export interface StockCountVarianceRowDTO {
  variance_id: string
  count_id: string
  count_reference: string
  session_status: string
  warehouse_id: string
  warehouse_name: string
  inventory_item_id: string
  inventory_code: string
  product_name: string
  expected_quantity: string
  final_counted_quantity: string
  variance_quantity: string
  shortage_quantity: string
  surplus_quantity: string
  unit_cost: string | null
  variance_value: string | null
  requires_recount: boolean
  recount_status: string
  investigation_status: string
  is_approved: boolean
}

export interface StockCountRecountRowDTO {
  recount_id: string
  count_id: string
  count_reference: string
  warehouse_id: string
  warehouse_name: string
  round_number: number
  assignee_name: string
  recount_reason: string
  status: string
  inventory_code: string
  product_name: string
  created_at: string
}

export interface TransfersSummaryDTO {
  total_transfers: number
  pending_requests: number
  awaiting_approval: number
  preparing: number
  in_transit: number
  partial_receiving: number
  completed: number
  cancelled_or_rejected: number
  open_exceptions: number
  total_in_transit_quantity: string
  total_in_transit_valuation: string | null
  in_transit_excluded_from_destination_stock: boolean
}

export interface TransferExceptionRowDTO {
  exception_id: string
  exception_number: string
  transfer_id: string
  transfer_number: string
  source_warehouse_name: string
  destination_warehouse_name: string
  status: string
  quantity_expected: string
  quantity_actual: string
  quantity_discrepancy: string
  loss_valuation: string | null
  created_at: string
}

export interface NotificationsSummaryDTO {
  total_accessible: number
  unread_count: number
  critical_count: number
  unacknowledged_count: number
}

export interface AnalyticsCurrencyBucketDTO {
  currencyCode: string
  rawTotal: string
  convertedTotal: string | null
  converted: boolean
}

export interface InventoryValuationAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  granularity: 'day' | 'week' | 'month'
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  summary: {
    startValuation: string
    endValuation: string
    changeAmount: string
    changePercent: string | null
  }
  series: Array<{
    bucketDate: string
    totalQuantity: string
    totalValuation: string
    itemCount: number
  }>
}

export interface InventoryTurnoverAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string; periodDays: number }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  byCurrency: AnalyticsCurrencyBucketDTO[]
  cogsAmount: string | null
  startValuation: string
  endValuation: string
  averageInventoryValuation: string
  turnoverRatio: string | null
  annualizedTurnoverRatio: string | null
  turnoverStatus: 'OK' | 'ZERO_AVERAGE_INVENTORY' | 'PARTIAL_UNCONVERTED'
}

export interface DaysOfInventoryAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string; periodDays: number }
  currencyCode: string
  availableStock: string
  totalOutboundUsage: string
  averageDailyOutboundUsage: string
  daysOfInventory: string | null
  coverageStatus: 'OK' | 'NO_CONSUMPTION'
}

export interface DeadStockAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  lookbackDays: number
  currencyCode: string
  financialRedacted: boolean
  summary: {
    deadStockItemCount: number
    totalDeadStockQuantity: string
    totalDeadStockValue: string | null
  }
  items: Array<{
    inventoryItemId: string
    sku: string
    productName: string
    warehouseId: string
    warehouseName: string
    availableQuantity: string
    lastOutboundAt: string | null
    unitCost: string | null
    deadStockValue: string | null
  }>
}

export interface StockAccuracyAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  financialRedacted: boolean
  sessionCount: number
  totalVarianceLines: number
  exactMatchLines: number
  accuracyPercent: string | null
  accuracyStatus: 'OK' | 'NO_DATA'
  totalVarianceValue: string | null
  absVarianceValue: string | null
}

export interface SupplierReliabilityAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  summary: {
    supplierCount: number
    onTimeReceiptPercent: string | null
    fullFillPercent: string | null
    acceptancePercent: string | null
  }
  suppliers: Array<{
    supplierId: string
    supplierCode: string
    supplierName: string
    receiptCount: number
    poCount: number
    onTimeReceiptPercent: string | null
    fullFillPercent: string | null
    acceptancePercent: string | null
  }>
}

export interface ReceivingLeadTimeAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  receiptCount: number
  avgLeadTimeDays: string | null
  p50LeadTimeDays: string | null
  p90LeadTimeDays: string | null
  bySupplier: Array<{
    supplierId: string
    supplierName: string
    receiptCount: number
    avgLeadTimeDays: string
  }>
}

export interface PurchasePriceVarianceAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  granularity: 'day' | 'week' | 'month'
  currencyCode: string
  totalVarianceAmount: string
  series: Array<{
    bucketDate: string
    entryCount: number
    totalVarianceAmount: string
    avgVariancePercent: string
  }>
  topSuppliers: Array<{
    supplierId: string
    supplierName: string
    entryCount: number
    totalVarianceAmount: string
    avgVariancePercent: string
  }>
}

export interface SalesByBranchAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  byCurrency: AnalyticsCurrencyBucketDTO[]
  totalNetSales: string | null
  branches: Array<{
    branchId: string
    branchCode: string
    branchName: string
    invoiceCount: number
    netSalesAmount: string | null
    currencyConversionStatus: CurrencyConversionStatus
    byCurrency: AnalyticsCurrencyBucketDTO[]
  }>
}

export interface SalesByTerminalAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  totalNetSales: string | null
  terminals: Array<{
    terminalId: string
    terminalCode: string
    terminalName: string
    branchId: string
    invoiceCount: number
    netSalesAmount: string | null
    currencyConversionStatus: CurrencyConversionStatus
    byCurrency: AnalyticsCurrencyBucketDTO[]
  }>
}

export interface SalesByEmployeeAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  totalNetSales: string | null
  employees: Array<{
    employeeId: string
    employeeCode: string
    employeeName: string
    invoiceCount: number
    netSalesAmount: string | null
    currencyConversionStatus: CurrencyConversionStatus
    byCurrency: AnalyticsCurrencyBucketDTO[]
  }>
}

export interface RefundRateAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  invoiceCount: number
  refundCount: number
  grossSalesAmount: string | null
  completedRefundAmount: string | null
  refundAmountRatePercent: string | null
  refundCountRatePercent: string | null
  rateStatus: 'OK' | 'NO_SALES'
}

export interface PaymentMixAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  totalCollectedAmount: string | null
  methods: Array<{
    paymentMethod: string
    transactionCount: number
    totalAmount: string | null
    sharePercent: string | null
    currencyConversionStatus: CurrencyConversionStatus
    byCurrency: AnalyticsCurrencyBucketDTO[]
  }>
}

export interface CashVarianceTrendsAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  granularity: 'day' | 'week' | 'month'
  currencyCode: string
  currencyConversionStatus: CurrencyConversionStatus
  totalAbsCashVariance: string | null
  series: Array<{
    bucketDate: string
    sessionCount: number
    discrepantSessions: number
    netCashVariance: string | null
    absCashVariance: string | null
    currencyConversionStatus: CurrencyConversionStatus
    byCurrency: AnalyticsCurrencyBucketDTO[]
  }>
}

export interface StockCountTrendsAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  granularity: 'day' | 'week' | 'month'
  currencyCode: string
  financialRedacted: boolean
  series: Array<{
    bucketDate: string
    sessionCount: number
    totalVarianceLines: number
    accuracyPercent: string | null
    shortageQuantity: string
    surplusQuantity: string
    shortageValue: string | null
    surplusValue: string | null
    netVarianceValue: string | null
  }>
}

export interface TransferLeadTimeAnalyticsDTO {
  isHistorical: true
  period: { dateFrom: string; dateTo: string }
  currencyCode: string
  summary: {
    transferCount: number
    avgApprovalToDispatchHours: string | null
    avgDispatchToReceiptHours: string | null
    avgTotalCycleHours: string | null
    slaBreachCount: number
    slaBreachRatePercent: string | null
  }
  items: Array<{
    transferId: string
    transferNumber: string
    sourceWarehouseName: string
    destinationWarehouseName: string
    approvalToDispatchHours: string | null
    dispatchToReceiptHours: string | null
    totalCycleHours: string | null
    slaHours: number
    slaBreached: boolean
  }>
}
