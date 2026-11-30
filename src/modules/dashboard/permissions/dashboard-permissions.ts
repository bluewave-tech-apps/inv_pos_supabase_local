/**
 * Dashboard Permissions Catalog Constants & Endpoint Metadata Map
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/permissions/dashboard-permissions
 */

import type { PermissionSensitivity } from '@/modules/rbac/types/rbac.types'
import {
  DASHBOARD_PERMISSION_KEYS,
  type DashboardPermissionKey,
} from '../types/dashboard.types'

export { DASHBOARD_PERMISSION_KEYS, type DashboardPermissionKey }

export interface DashboardPermissionDefinition {
  key: DashboardPermissionKey
  resource: string
  action: string
  displayName: string
  description: string
  sensitivity: PermissionSensitivity
  isReusedExisting?: boolean
}

export const DASHBOARD_PERMISSION_DEFINITIONS: DashboardPermissionDefinition[] = [
  // Core (8)
  { key: 'dashboard.view', resource: 'dashboard', action: 'view', displayName: 'Access Company Dashboard', description: 'Access the Company Operations Dashboard module', sensitivity: 'STANDARD' },
  { key: 'dashboard.overview.view', resource: 'overview', action: 'view', displayName: 'View Dashboard Overview', description: 'View the Executive Overview tab and summaries', sensitivity: 'STANDARD' },
  { key: 'dashboard.kpis.view', resource: 'kpis', action: 'view', displayName: 'View Dashboard KPIs', description: 'View unified Dashboard KPI cards', sensitivity: 'STANDARD' },
  { key: 'dashboard.attention.view', resource: 'attention', action: 'view', displayName: 'View Operational Attention Alerts', description: 'View prioritized operational attention alerts', sensitivity: 'STANDARD' },
  { key: 'dashboard.activity.view', resource: 'activity', action: 'view', displayName: 'View Operational Activity Feed', description: 'View recent cross-module operational activity', sensitivity: 'STANDARD' },
  { key: 'dashboard.filters.use', resource: 'filters', action: 'use', displayName: 'Use Dashboard Scope Filters', description: 'Apply authorized branch and warehouse filters on dashboard views', sensitivity: 'STANDARD' },
  { key: 'dashboard.export', resource: 'export', action: 'export', displayName: 'Export Dashboard Data', description: 'Export permitted dashboard datasets to CSV or Excel', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.customize', resource: 'customize', action: 'customize', displayName: 'Customize Dashboard Layout', description: 'Customize personal dashboard tab and widget preferences', sensitivity: 'STANDARD' },

  // Products (5)
  { key: 'dashboard.products.view', resource: 'products', action: 'view', displayName: 'View Products Dashboard', description: 'View the Products Dashboard tab and product summaries', sensitivity: 'STANDARD' },
  { key: 'dashboard.products.status.view', resource: 'products.status', action: 'view', displayName: 'View Product Statuses', description: 'View product lifecycle status distribution', sensitivity: 'STANDARD' },
  { key: 'dashboard.products.approval.view', resource: 'products.approval', action: 'view', displayName: 'View Pending Product Approvals', description: 'View products awaiting approval and approval history', sensitivity: 'ELEVATED' },
  { key: 'dashboard.products.catalog_health.view', resource: 'products.catalog_health', action: 'view', displayName: 'View Catalog Completeness Health', description: 'View catalog completeness health and missing mandatory fields', sensitivity: 'STANDARD' },
  { key: 'dashboard.products.movement.view', resource: 'products.movement', action: 'view', displayName: 'View Product Movement Health', description: 'View top-moving, slow-moving, and non-moving products', sensitivity: 'STANDARD' },

  // Inventory (11)
  { key: 'dashboard.inventory.view', resource: 'inventory', action: 'view', displayName: 'View Inventory Dashboard', description: 'View the Inventory Dashboard tab and summary', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.balances.view', resource: 'inventory.balances', action: 'view', displayName: 'View Stock Balances', description: 'View on-hand, available, reserved, and restricted stock balances', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.low_stock.view', resource: 'inventory.low_stock', action: 'view', displayName: 'View Low-Stock Items', description: 'View items at or below effective reorder thresholds', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.out_of_stock.view', resource: 'inventory.out_of_stock', action: 'view', displayName: 'View Out-of-Stock Items', description: 'View items with zero available stock', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.valuation.view', resource: 'inventory.valuation', action: 'view', displayName: 'View Inventory Cost Valuation', description: 'View ledger-cost inventory valuation and unit cost columns', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.inventory.incoming.view', resource: 'inventory.incoming', action: 'view', displayName: 'View Incoming Inventory', description: 'View expected incoming inventory from approved purchase orders', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.reserved.view', resource: 'inventory.reserved', action: 'view', displayName: 'View Reserved Inventory', description: 'View active stock reservations and reserved quantities', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.damaged.view', resource: 'inventory.damaged', action: 'view', displayName: 'View Damaged & Quarantined Stock', description: 'View damaged, quarantined, expired, and blocked stock', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.movements.view', resource: 'inventory.movements', action: 'view', displayName: 'View Stock Movements', description: 'View inventory movement history and slow-moving stock', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.locations.view', resource: 'inventory.locations', action: 'view', displayName: 'View Warehouse & Location Distribution', description: 'View stock distribution across warehouses and storage bins', sensitivity: 'STANDARD' },
  { key: 'dashboard.inventory.integrity.view', resource: 'inventory.integrity', action: 'view', displayName: 'View Inventory Integrity Alerts', description: 'View negative stock anomalies and reconciliation discrepancies', sensitivity: 'ELEVATED' },

  // Purchasing (6)
  { key: 'dashboard.purchasing.view', resource: 'purchasing', action: 'view', displayName: 'View Purchasing Dashboard', description: 'View the Purchasing Dashboard tab and summary', sensitivity: 'STANDARD' },
  { key: 'dashboard.purchasing.orders.view', resource: 'purchasing.orders', action: 'view', displayName: 'View Purchase Orders Summary', description: 'View purchase order pipeline lists and totals', sensitivity: 'STANDARD' },
  { key: 'dashboard.purchasing.approvals.view', resource: 'purchasing.approvals', action: 'view', displayName: 'View Pending PO Approvals', description: 'View purchase orders awaiting approval', sensitivity: 'ELEVATED' },
  { key: 'dashboard.purchasing.overdue.view', resource: 'purchasing.overdue', action: 'view', displayName: 'View Overdue Purchase Orders', description: 'View purchase orders past expected delivery date', sensitivity: 'STANDARD' },
  { key: 'dashboard.purchasing.supplier_performance.view', resource: 'purchasing.supplier_performance', action: 'view', displayName: 'View Supplier Performance', description: 'View supplier reliability and delivery lead-time metrics', sensitivity: 'ELEVATED' },
  { key: 'dashboard.purchasing.price_variance.view', resource: 'purchasing.price_variance', action: 'view', displayName: 'View Purchase Price Variance', description: 'View purchase price variance amounts against PO prices', sensitivity: 'SENSITIVE' },

  // Receiving (5)
  { key: 'dashboard.receiving.view', resource: 'receiving', action: 'view', displayName: 'View Receiving Dashboard', description: 'View the Receiving Dashboard tab and summary', sensitivity: 'STANDARD' },
  { key: 'dashboard.receiving.pending.view', resource: 'receiving.pending', action: 'view', displayName: 'View Pending Receipts', description: 'View expected deliveries and pending purchase receipts', sensitivity: 'STANDARD' },
  { key: 'dashboard.receiving.history.view', resource: 'receiving.history', action: 'view', displayName: 'View Receiving History', description: 'View posted and reversed purchase receipts', sensitivity: 'STANDARD' },
  { key: 'dashboard.receiving.discrepancies.view', resource: 'receiving.discrepancies', action: 'view', displayName: 'View Receiving Discrepancies', description: 'View receiving quantity shortages, overages, and supplier variances', sensitivity: 'ELEVATED' },
  { key: 'dashboard.receiving.inspection.view', resource: 'receiving.inspection', action: 'view', displayName: 'View Receiving Inspections', description: 'View quality inspection status on received goods', sensitivity: 'STANDARD' },

  // POS (7)
  { key: 'dashboard.pos.view', resource: 'pos', action: 'view', displayName: 'View POS Dashboard', description: 'View the POS Operations Dashboard tab', sensitivity: 'STANDARD' },
  { key: 'dashboard.pos.terminals.view', resource: 'pos.terminals', action: 'view', displayName: 'View POS Terminals', description: 'View POS terminal statuses and assigned warehouses', sensitivity: 'STANDARD' },
  { key: 'dashboard.pos.sessions.view', resource: 'pos.sessions', action: 'view', displayName: 'View POS Register Sessions', description: 'View register sessions, active sessions, and sessions awaiting close', sensitivity: 'STANDARD' },
  { key: 'dashboard.pos.sales.view', resource: 'pos.sales', action: 'view', displayName: 'View POS Sales Summaries', description: 'View POS gross and net sales revenue totals', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.pos.payments.view', resource: 'pos.payments', action: 'view', displayName: 'View POS Payment Summaries', description: 'View payment method distributions and amounts', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.pos.refunds.view', resource: 'pos.refunds', action: 'view', displayName: 'View POS Refund Summaries', description: 'View POS refund volumes and totals', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.pos.cash_variance.view', resource: 'pos.cash_variance', action: 'view', displayName: 'View POS Cash Variances', description: 'View cash drawer reconciliation discrepancies and variances', sensitivity: 'SENSITIVE' },

  // Shifts (6)
  { key: 'dashboard.shifts.view', resource: 'shifts', action: 'view', displayName: 'View Employee Shifts Dashboard', description: 'View the Employee Shifts Dashboard tab', sensitivity: 'STANDARD' },
  { key: 'dashboard.shifts.active.view', resource: 'shifts.active', action: 'view', displayName: 'View Active & Completed Shifts', description: 'View active and completed employee POS shifts', sensitivity: 'STANDARD' },
  { key: 'dashboard.shifts.schedule.view', resource: 'shifts.schedule', action: 'view', displayName: 'View Upcoming Shift Schedules', description: 'View upcoming scheduled staff shifts', sensitivity: 'STANDARD' },
  { key: 'dashboard.shifts.attendance.view', resource: 'shifts.attendance', action: 'view', displayName: 'View Shift Attendance Summaries', description: 'View shift execution and attendance summary metrics', sensitivity: 'ELEVATED' },
  { key: 'dashboard.shifts.exceptions.view', resource: 'shifts.exceptions', action: 'view', displayName: 'View Shift Exceptions', description: 'View force-ended shifts and shift exception flags', sensitivity: 'ELEVATED' },
  { key: 'dashboard.shifts.reconciliation.view', resource: 'shifts.reconciliation', action: 'view', displayName: 'View Shift Reconciliation', description: 'View shift-to-register cash reconciliation summaries', sensitivity: 'SENSITIVE' },

  // Stock Count (6)
  { key: 'dashboard.stock_count.view', resource: 'stock_count', action: 'view', displayName: 'View Stock Count Dashboard', description: 'View the Stock Count Dashboard tab', sensitivity: 'STANDARD' },
  { key: 'dashboard.stock_count.active.view', resource: 'stock_count.active', action: 'view', displayName: 'View Active & Planned Counts', description: 'View active and planned physical stock count sessions', sensitivity: 'STANDARD' },
  { key: 'dashboard.stock_count.progress.view', resource: 'stock_count.progress', action: 'view', displayName: 'View Stock Count Progress', description: 'View distinct-item count progress and detailed session view', sensitivity: 'STANDARD' },
  { key: 'dashboard.stock_count.variances.view', resource: 'stock_count.variances', action: 'view', displayName: 'View Stock Count Variances', description: 'View stock count shortages, surpluses, and discrepancies', sensitivity: 'ELEVATED' },
  { key: 'dashboard.stock_count.recounts.view', resource: 'stock_count.recounts', action: 'view', displayName: 'View Stock Count Recounts', description: 'View items requiring multi-round recounts', sensitivity: 'STANDARD' },
  { key: 'dashboard.stock_count.approvals.view', resource: 'stock_count.approvals', action: 'view', displayName: 'View Pending Count Approvals', description: 'View stock count sessions awaiting approval', sensitivity: 'ELEVATED' },

  // Transfers (5)
  { key: 'dashboard.transfers.view', resource: 'transfers', action: 'view', displayName: 'View Transfers Dashboard', description: 'View the Warehouse Transfers Dashboard tab', sensitivity: 'STANDARD' },
  { key: 'dashboard.transfers.pending.view', resource: 'transfers.pending', action: 'view', displayName: 'View Pending & Preparing Transfers', description: 'View pending, awaiting-approval, and preparing warehouse transfers', sensitivity: 'STANDARD' },
  { key: 'dashboard.transfers.in_transit.view', resource: 'transfers.in_transit', action: 'view', displayName: 'View In-Transit Transfers', description: 'View dispatched transfers currently in transit', sensitivity: 'STANDARD' },
  { key: 'dashboard.transfers.receiving.view', resource: 'transfers.receiving', action: 'view', displayName: 'View Transfer Receiving Status', description: 'View partially received warehouse transfers', sensitivity: 'STANDARD' },
  { key: 'dashboard.transfers.exceptions.view', resource: 'transfers.exceptions', action: 'view', displayName: 'View Transfer Exceptions', description: 'View warehouse transfer exceptions and transit losses', sensitivity: 'ELEVATED' },

  // Notifications (3)
  { key: 'dashboard.notifications.view', resource: 'notifications', action: 'view', displayName: 'View Dashboard Notifications', description: 'View accessible and targeted dashboard notifications', sensitivity: 'STANDARD' },
  { key: 'dashboard.notifications.read', resource: 'notifications', action: 'read', displayName: 'Mark Notifications Read', description: 'Mark permitted dashboard notifications as read', sensitivity: 'STANDARD' },
  { key: 'dashboard.notifications.acknowledge', resource: 'notifications', action: 'acknowledge', displayName: 'Acknowledge Notifications', description: 'Acknowledge actionable dashboard notifications', sensitivity: 'ELEVATED' },

  // Analytics (7: 1 reused + 6 new)
  { key: 'dashboard.analytics.view', resource: 'analytics', action: 'view', displayName: 'View Dashboard Analytics', description: 'View executive KPIs, revenue numbers, and operational widgets', sensitivity: 'STANDARD', isReusedExisting: true },
  { key: 'dashboard.analytics.inventory.view', resource: 'analytics.inventory', action: 'view', displayName: 'View Inventory Analytics', description: 'View historical inventory turnover, coverage, dead stock, and transfer lead time', sensitivity: 'ELEVATED' },
  { key: 'dashboard.analytics.purchasing.view', resource: 'analytics.purchasing', action: 'view', displayName: 'View Purchasing Analytics', description: 'View receiving lead-time and purchase price variance analytics', sensitivity: 'ELEVATED' },
  { key: 'dashboard.analytics.sales.view', resource: 'analytics.sales', action: 'view', displayName: 'View Sales Analytics', description: 'View sales by branch, terminal, employee, refund rate, and payment mix', sensitivity: 'SENSITIVE' },
  { key: 'dashboard.analytics.suppliers.view', resource: 'analytics.suppliers', action: 'view', displayName: 'View Supplier Analytics', description: 'View historical supplier reliability analytics', sensitivity: 'ELEVATED' },
  { key: 'dashboard.analytics.stock_accuracy.view', resource: 'analytics.stock_accuracy', action: 'view', displayName: 'View Stock Accuracy Analytics', description: 'View historical stock count accuracy and variance trends', sensitivity: 'STANDARD' },
  { key: 'dashboard.analytics.financial.view', resource: 'analytics.financial', action: 'view', displayName: 'View Financial Analytics', description: 'View monetary valuation, revenue, PPV, and cash-variance financial analytics', sensitivity: 'CRITICAL' },
]

export const NEW_DASHBOARD_PERMISSION_DEFINITIONS = DASHBOARD_PERMISSION_DEFINITIONS.filter(
  (p) => !p.isReusedExisting,
)

export interface DashboardEndpointPermissionRule {
  method: 'GET' | 'POST'
  path: string
  requiredPermissions: DashboardPermissionKey[]
  sensitiveSecondaryPermissions?: DashboardPermissionKey[]
}

export const DASHBOARD_ENDPOINT_PERMISSION_MAP: Record<string, DashboardEndpointPermissionRule> = {
  'GET /api/dashboard/auth/permissions': { method: 'GET', path: '/api/dashboard/auth/permissions', requiredPermissions: [] },
  'GET /api/dashboard/overview/summary': { method: 'GET', path: '/api/dashboard/overview/summary', requiredPermissions: ['dashboard.view', 'dashboard.overview.view'], sensitiveSecondaryPermissions: ['dashboard.inventory.valuation.view', 'dashboard.pos.cash_variance.view'] },
  'GET /api/dashboard/overview/kpis': { method: 'GET', path: '/api/dashboard/overview/kpis', requiredPermissions: ['dashboard.view', 'dashboard.kpis.view'], sensitiveSecondaryPermissions: ['dashboard.inventory.valuation.view', 'dashboard.pos.cash_variance.view'] },
  'GET /api/dashboard/overview/attention': { method: 'GET', path: '/api/dashboard/overview/attention', requiredPermissions: ['dashboard.view', 'dashboard.attention.view'] },
  'GET /api/dashboard/overview/activity': { method: 'GET', path: '/api/dashboard/overview/activity', requiredPermissions: ['dashboard.view', 'dashboard.activity.view'] },
  'GET /api/dashboard/overview/trends': { method: 'GET', path: '/api/dashboard/overview/trends', requiredPermissions: ['dashboard.view', 'dashboard.overview.view'], sensitiveSecondaryPermissions: ['dashboard.analytics.financial.view'] },
}
