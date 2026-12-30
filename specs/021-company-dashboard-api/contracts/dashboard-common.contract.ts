/**
 * Common API Contracts: Company-Wide Inventory & POS Dashboard
 * Feature: 021-company-dashboard-api
 *
 * Defines standard filter validation, PK-type-aware ID schemas,
 * unified response/error envelopes, and frontend permission metadata.
 */

import { z } from 'zod'

// ============================================================================
// 1. Identifier Schemas (Aligned with verified PostgreSQL PK column types)
// ============================================================================

/** BigInt entities: branches, warehouses, products, inventory_items, POs, shifts, transfers */
export const NumericBigIntIdSchema = z
  .string()
  .trim()
  .regex(/^\d{1,19}$/, 'Must be a valid positive numeric identifier')

/** UUID entities: inventory_count_sessions, app_notifications, dashboard_export_jobs, pos_devices */
export const UuidIdSchema = z.string().trim().uuid('Must be a valid UUID identifier')

/** TEXT UUID/string entities: pos_terminals, stores */
export const TerminalIdSchema = z
  .string()
  .trim()
  .min(1, 'Terminal identifier is required')
  .max(64, 'Terminal identifier exceeds maximum length')

// ============================================================================
// 2. Common Query Filters & Pagination
// ============================================================================

export const SortOrderSchema = z.enum(['asc', 'desc']).default('desc')

export const DashboardPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(25),
})

export const DashboardDateRangeSchema = z
  .object({
    date_from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date_from must be YYYY-MM-DD')
      .optional(),
    date_to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date_to must be YYYY-MM-DD')
      .optional(),
  })
  .refine(
    (data) => {
      if (data.date_from && data.date_to) {
        return data.date_from <= data.date_to
      }
      return true
    },
    { message: 'date_from must be less than or equal to date_to', path: ['date_from'] },
  )

export const DashboardCommonFilterBaseSchema = DashboardPaginationSchema.extend({
  branch_id: NumericBigIntIdSchema.optional(),
  warehouse_id: NumericBigIntIdSchema.optional(),
  date_from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date_from must be YYYY-MM-DD')
    .optional(),
  date_to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date_to must be YYYY-MM-DD')
    .optional(),
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().max(60).optional(),
  sort_by: z.string().trim().max(60).optional(),
  sort_order: SortOrderSchema.optional(),
})

export const DashboardCommonFilterSchema = DashboardCommonFilterBaseSchema.refine(
  (data) => {
    if (data.date_from && data.date_to) {
      return data.date_from <= data.date_to
    }
    return true
  },
  { message: 'date_from must be less than or equal to date_to', path: ['date_from'] },
)

export type DashboardCommonFilter = z.infer<typeof DashboardCommonFilterSchema>

// ============================================================================
// 3. Standard Response & Error Envelopes
// ============================================================================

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

export type DashboardErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'SCOPE_VIOLATION'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'UNSUPPORTED_FORMAT'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'

export interface DashboardApiError {
  success: false
  error: {
    code: DashboardErrorCode
    message: string
    details?: Record<string, unknown>
  }
}

export type DashboardApiResponse<T> = DashboardApiSuccess<T> | DashboardApiError

// ============================================================================
// 4. Frontend Permission & Scope Contract (UI presentation only)
// ============================================================================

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

export interface DashboardAuthorizationMetadata {
  employee_id: string
  company_id: string
  permissions: Record<DashboardPermissionKey, boolean>
  scope: {
    is_unrestricted: boolean
    allowed_branch_ids: string[]
    allowed_warehouse_ids: string[]
  }
}

// ============================================================================
// 5. Export Request Contract
// ============================================================================

export const ExportFormatSchema = z.enum(['csv', 'xlsx', 'pdf'])

export const DashboardExportDatasetSchema = z.enum([
  'inventory_balances',
  'inventory_low_stock',
  'inventory_out_of_stock',
  'inventory_valuation',
  'inventory_movements',
  'products_status',
  'products_movement',
  'purchasing_orders',
  'receiving_history',
  'receiving_discrepancies',
  'pos_register_sessions',
  'pos_cash_variances',
  'shifts_reconciliation',
  'stock_count_variances',
  'transfers_history',
  'analytics_sales_by_branch',
  'analytics_inventory_valuation',
])

export const DashboardExportRequestSchema = z.object({
  dataset: DashboardExportDatasetSchema,
  format: ExportFormatSchema,
  filters: DashboardCommonFilterBaseSchema.omit({ page: true, page_size: true }).optional(),
  columns: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
})

export type DashboardExportRequest = z.infer<typeof DashboardExportRequestSchema>
