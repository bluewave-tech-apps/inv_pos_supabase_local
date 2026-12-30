/**
 * Audited Dashboard Export Request Schema & Dataset RBAC Column Registry
 * Feature: 021-company-dashboard-api (T159)
 * @module modules/dashboard/schemas/dashboard-export
 */

import { z } from 'zod'
import {
  NumericBigIntIdSchema,
  IsoDateOnlySchema,
} from './dashboard-filters.schema'
import type { DashboardPermissionKey } from '../types/dashboard.types'

export const ExportFormatSchema = z.enum(['csv', 'xlsx', 'pdf'])
export type ExportFormat = z.infer<typeof ExportFormatSchema>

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
export type DashboardExportDataset = z.infer<typeof DashboardExportDatasetSchema>

export const DashboardExportBodySchema = z.object({
  dataset: DashboardExportDatasetSchema,
  format: ExportFormatSchema,
  filters: z
    .object({
      branch_id: NumericBigIntIdSchema.optional(),
      warehouse_id: NumericBigIntIdSchema.optional(),
      date_from: IsoDateOnlySchema.optional(),
      date_to: IsoDateOnlySchema.optional(),
      search: z.string().trim().max(120).optional(),
      status: z.string().trim().max(60).optional(),
    })
    .optional(),
  columns: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  forceAsync: z.boolean().optional(),
})
export type DashboardExportBody = z.infer<typeof DashboardExportBodySchema>

export interface ExportColumnDefinition {
  key: string
  header: string
  requiredPermission?: DashboardPermissionKey
}

export interface ExportDatasetSpec {
  title: string
  requiredPermissions: DashboardPermissionKey[]
  columns: ExportColumnDefinition[]
}

export const EXPORT_DATASET_REGISTRY: Record<
  DashboardExportDataset,
  ExportDatasetSpec
> = {
  inventory_balances: {
    title: 'Inventory Balances',
    requiredPermissions: [
      'dashboard.inventory.view',
      'dashboard.inventory.balances.view',
    ],
    columns: [
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'warehouse_name', header: 'Warehouse' },
      { key: 'stock_status', header: 'Stock Status' },
      { key: 'quantity_on_hand', header: 'On Hand' },
      { key: 'reserved_quantity', header: 'Reserved' },
      { key: 'available_quantity', header: 'Available' },
      {
        key: 'unit_cost',
        header: 'Unit Cost',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
      {
        key: 'total_valuation',
        header: 'Total Valuation',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
    ],
  },
  inventory_low_stock: {
    title: 'Low Stock Items',
    requiredPermissions: [
      'dashboard.inventory.view',
      'dashboard.inventory.low_stock.view',
    ],
    columns: [
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'warehouse_name', header: 'Warehouse' },
      { key: 'available_quantity', header: 'Available' },
      { key: 'reorder_point', header: 'Reorder Point' },
    ],
  },
  inventory_out_of_stock: {
    title: 'Out of Stock Items',
    requiredPermissions: [
      'dashboard.inventory.view',
      'dashboard.inventory.out_of_stock.view',
    ],
    columns: [
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'warehouse_name', header: 'Warehouse' },
      { key: 'available_quantity', header: 'Available' },
      { key: 'reorder_point', header: 'Reorder Point' },
    ],
  },
  inventory_valuation: {
    title: 'Inventory Valuation',
    requiredPermissions: [
      'dashboard.inventory.view',
      'dashboard.inventory.valuation.view',
    ],
    columns: [
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'warehouse_name', header: 'Warehouse' },
      { key: 'quantity_on_hand', header: 'On Hand' },
      {
        key: 'unit_cost',
        header: 'Unit Cost',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
      {
        key: 'total_valuation',
        header: 'Total Valuation',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
    ],
  },
  inventory_movements: {
    title: 'Inventory Movements',
    requiredPermissions: [
      'dashboard.inventory.view',
      'dashboard.inventory.movements.view',
    ],
    columns: [
      { key: 'transaction_date', header: 'Date' },
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'warehouse_name', header: 'Warehouse' },
      { key: 'direction', header: 'Direction' },
      { key: 'quantity_in', header: 'Qty In' },
      { key: 'quantity_out', header: 'Qty Out' },
      {
        key: 'unit_cost',
        header: 'Unit Cost',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
    ],
  },
  products_status: {
    title: 'Products Status Breakdown',
    requiredPermissions: [
      'dashboard.products.view',
      'dashboard.products.status.view',
    ],
    columns: [
      { key: 'status', header: 'Status' },
      { key: 'product_count', header: 'Product Count' },
      { key: 'variant_count', header: 'Variant Count' },
    ],
  },
  products_movement: {
    title: 'Products Movement Ranking',
    requiredPermissions: [
      'dashboard.products.view',
      'dashboard.products.movement.view',
    ],
    columns: [
      { key: 'product_code', header: 'Product Code' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'sold_quantity', header: 'Sold Quantity' },
      {
        key: 'sales_revenue',
        header: 'Sales Revenue',
        requiredPermission: 'dashboard.pos.sales.view',
      },
    ],
  },
  purchasing_orders: {
    title: 'Purchase Orders',
    requiredPermissions: [
      'dashboard.purchasing.view',
      'dashboard.purchasing.orders.view',
    ],
    columns: [
      { key: 'po_number', header: 'PO Number' },
      { key: 'supplier_name', header: 'Supplier' },
      { key: 'status', header: 'Status' },
      { key: 'order_date', header: 'Order Date' },
      { key: 'expected_delivery_date', header: 'Expected Delivery' },
      { key: 'currency_code', header: 'Currency' },
      {
        key: 'grand_total',
        header: 'Grand Total',
        requiredPermission: 'dashboard.purchasing.orders.view',
      },
    ],
  },
  receiving_history: {
    title: 'Receiving History',
    requiredPermissions: [
      'dashboard.receiving.view',
      'dashboard.receiving.history.view',
    ],
    columns: [
      { key: 'receipt_number', header: 'Receipt Number' },
      { key: 'po_number', header: 'PO Number' },
      { key: 'supplier_name', header: 'Supplier' },
      { key: 'received_date', header: 'Received Date' },
      { key: 'status', header: 'Status' },
      { key: 'accepted_base_quantity', header: 'Accepted Qty' },
      { key: 'damaged_base_quantity', header: 'Damaged Qty' },
      {
        key: 'price_variance_amount',
        header: 'Price Variance',
        requiredPermission: 'dashboard.purchasing.price_variance.view',
      },
    ],
  },
  receiving_discrepancies: {
    title: 'Receiving Discrepancies',
    requiredPermissions: [
      'dashboard.receiving.view',
      'dashboard.receiving.discrepancies.view',
    ],
    columns: [
      { key: 'receipt_number', header: 'Receipt Number' },
      { key: 'po_number', header: 'PO Number' },
      { key: 'supplier_name', header: 'Supplier' },
      { key: 'received_date', header: 'Received Date' },
      { key: 'damaged_base_quantity', header: 'Damaged Qty' },
      { key: 'rejected_base_quantity', header: 'Rejected Qty' },
      {
        key: 'price_variance_amount',
        header: 'Price Variance',
        requiredPermission: 'dashboard.purchasing.price_variance.view',
      },
    ],
  },
  pos_register_sessions: {
    title: 'POS Register Sessions',
    requiredPermissions: [
      'dashboard.pos.view',
      'dashboard.pos.sessions.view',
    ],
    columns: [
      { key: 'register_session_id', header: 'Session ID' },
      { key: 'register_code', header: 'Register Code' },
      { key: 'register_session_status', header: 'Status' },
      { key: 'opened_at', header: 'Opened At' },
      { key: 'closed_at', header: 'Closed At' },
      {
        key: 'cash_sales_total',
        header: 'Cash Sales',
        requiredPermission: 'dashboard.pos.sales.view',
      },
      {
        key: 'expected_closing_cash',
        header: 'Expected Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'actual_closing_cash',
        header: 'Actual Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'cash_variance',
        header: 'Cash Variance',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
    ],
  },
  pos_cash_variances: {
    title: 'POS Cash Variances',
    requiredPermissions: [
      'dashboard.pos.view',
      'dashboard.pos.cash_variance.view',
    ],
    columns: [
      { key: 'register_session_id', header: 'Session ID' },
      { key: 'register_code', header: 'Register Code' },
      { key: 'opened_at', header: 'Opened At' },
      {
        key: 'expected_closing_cash',
        header: 'Expected Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'actual_closing_cash',
        header: 'Actual Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'cash_variance',
        header: 'Cash Variance',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      { key: 'currency_code', header: 'Currency' },
    ],
  },
  shifts_reconciliation: {
    title: 'Shift Reconciliation',
    requiredPermissions: [
      'dashboard.shifts.view',
      'dashboard.shifts.reconciliation.view',
    ],
    columns: [
      { key: 'shift_id', header: 'Shift ID' },
      { key: 'employee_name', header: 'Employee' },
      { key: 'status', header: 'Status' },
      { key: 'started_at', header: 'Started At' },
      { key: 'ended_at', header: 'Ended At' },
      {
        key: 'expected_closing_cash',
        header: 'Expected Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'actual_closing_cash',
        header: 'Actual Cash',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
      {
        key: 'cash_variance',
        header: 'Cash Variance',
        requiredPermission: 'dashboard.pos.cash_variance.view',
      },
    ],
  },
  stock_count_variances: {
    title: 'Stock Count Variances',
    requiredPermissions: [
      'dashboard.stock_count.view',
      'dashboard.stock_count.variances.view',
    ],
    columns: [
      { key: 'count_number', header: 'Count Number' },
      { key: 'sku', header: 'SKU' },
      { key: 'product_name', header: 'Product Name' },
      { key: 'expected_quantity', header: 'Expected Qty' },
      { key: 'final_counted_quantity', header: 'Counted Qty' },
      { key: 'variance_quantity', header: 'Variance Qty' },
      {
        key: 'unit_cost',
        header: 'Unit Cost',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
      {
        key: 'variance_value',
        header: 'Variance Value',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
    ],
  },
  transfers_history: {
    title: 'Inventory Transfers History',
    requiredPermissions: ['dashboard.transfers.view'],
    columns: [
      { key: 'transfer_reference', header: 'Transfer Number' },
      { key: 'source_warehouse_name', header: 'Source Warehouse' },
      { key: 'destination_warehouse_name', header: 'Destination Warehouse' },
      { key: 'transfer_status', header: 'Status' },
      { key: 'requested_quantity', header: 'Requested Qty' },
      { key: 'dispatched_quantity', header: 'Dispatched Qty' },
      { key: 'received_quantity', header: 'Received Qty' },
      {
        key: 'valuation_amount',
        header: 'Valuation',
        requiredPermission: 'dashboard.inventory.valuation.view',
      },
    ],
  },
  analytics_sales_by_branch: {
    title: 'Analytics: Sales by Branch',
    requiredPermissions: [
      'dashboard.analytics.view',
      'dashboard.analytics.sales.view',
      'dashboard.analytics.financial.view',
    ],
    columns: [
      { key: 'branchCode', header: 'Branch Code' },
      { key: 'branchName', header: 'Branch Name' },
      { key: 'invoiceCount', header: 'Invoice Count' },
      {
        key: 'netSalesAmount',
        header: 'Net Sales Amount',
        requiredPermission: 'dashboard.analytics.financial.view',
      },
      { key: 'currencyConversionStatus', header: 'Conversion Status' },
    ],
  },
  analytics_inventory_valuation: {
    title: 'Analytics: Inventory Valuation History',
    requiredPermissions: [
      'dashboard.analytics.view',
      'dashboard.analytics.inventory.view',
      'dashboard.analytics.financial.view',
    ],
    columns: [
      { key: 'bucketDate', header: 'Date' },
      { key: 'totalQuantity', header: 'Total Quantity' },
      {
        key: 'totalValuation',
        header: 'Total Valuation',
        requiredPermission: 'dashboard.analytics.financial.view',
      },
      { key: 'itemCount', header: 'Item Count' },
    ],
  },
}
