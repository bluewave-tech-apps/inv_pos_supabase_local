/**
 * Company Operations Dashboard Analytics Repository (16 Historical Endpoints)
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/repositories/dashboard-analytics
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  buildBranchScopeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'
import type { DashboardRequestContext } from '../types/dashboard.types'

export type AnalyticsGranularity = 'day' | 'week' | 'month'

export function resolveGranularityUnit(granularity: AnalyticsGranularity): Prisma.Sql {
  switch (granularity) {
    case 'week':
      return Prisma.raw("'week'")
    case 'month':
      return Prisma.raw("'month'")
    default:
      return Prisma.raw("'day'")
  }
}

export class DashboardAnalyticsRepository {
  async getInventoryValuationSeries(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
    granularity: AnalyticsGranularity,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const nonVirtual = excludeVirtualTransitSql('w')
    const stepInterval =
      granularity === 'week'
        ? Prisma.sql`INTERVAL '7 days'`
        : granularity === 'month'
          ? Prisma.sql`INTERVAL '1 month'`
          : Prisma.sql`INTERVAL '1 day'`

    return prisma.$queryRaw<
      Array<{
        bucket_date: string
        total_quantity: string
        total_valuation: string
        item_count: bigint
      }>
    >(Prisma.sql`
      WITH buckets AS (
        SELECT gs::date AS bucket_date
        FROM generate_series(${dateFrom}::date, ${dateTo}::date, ${stepInterval}) AS gs
      ),
      current_balances AS (
        SELECT
          sb.inventory_item_id,
          sb.warehouse_id,
          SUM(sb.quantity_on_hand) AS current_qty
        FROM public.stock_balances sb
        JOIN public.warehouses w ON w.id = sb.warehouse_id
        WHERE sb.company_id = ${companyId}
          AND ${nonVirtual}
          AND ${whScope}
        GROUP BY sb.inventory_item_id, sb.warehouse_id
      ),
      bucket_stock AS (
        SELECT
          b.bucket_date,
          cb.inventory_item_id,
          cb.warehouse_id,
          GREATEST(
            0,
            cb.current_qty - COALESCE((
              SELECT SUM(ile.quantity_in - ile.quantity_out)
              FROM public.inventory_ledger_entries ile
              WHERE ile.company_id = ${companyId}
                AND ile.inventory_item_id = cb.inventory_item_id
                AND ile.warehouse_id = cb.warehouse_id
                AND ile.transaction_date::date > b.bucket_date
            ), 0)
          ) AS eod_qty,
          COALESCE((
            SELECT ile2.unit_cost
            FROM public.inventory_ledger_entries ile2
            WHERE ile2.company_id = ${companyId}
              AND ile2.inventory_item_id = cb.inventory_item_id
              AND ile2.unit_cost IS NOT NULL
              AND ile2.transaction_date::date <= b.bucket_date
            ORDER BY ile2.transaction_date DESC, ile2.id DESC
            LIMIT 1
          ), 0) AS unit_cost
        FROM buckets b
        CROSS JOIN current_balances cb
      )
      SELECT
        to_char(bucket_date, 'YYYY-MM-DD') AS bucket_date,
        COALESCE(SUM(eod_qty), 0)::text AS total_quantity,
        COALESCE(SUM(eod_qty * unit_cost), 0)::text AS total_valuation,
        COUNT(DISTINCT CASE WHEN eod_qty > 0 THEN inventory_item_id END) AS item_count
      FROM bucket_stock
      GROUP BY bucket_date
      ORDER BY bucket_date ASC
    `)
  }

  async getInventoryTurnoverInputs(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSales = buildWarehouseScopeSql('sil.warehouse_id', 'w.branch_id', ctx)
    const whScopeStock = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const nonVirtual = excludeVirtualTransitSql('w')

    const cogsRows = await prisma.$queryRaw<
      Array<{
        cogs_amount: string
        currency_id: number
        currency_code: string
        exchange_rate: string
        sold_quantity: string
      }>
    >(Prisma.sql`
      SELECT
        COALESCE(SUM(sil.quantity * COALESCE(sil.unit_cost_snapshot, 0)), 0)::text AS cogs_amount,
        si.currency_id,
        c.code AS currency_code,
        AVG(si.exchange_rate)::text AS exchange_rate,
        COALESCE(SUM(sil.quantity), 0)::text AS sold_quantity
      FROM public.sales_invoice_lines sil
      JOIN public.sales_invoices si ON si.id = sil.sales_invoice_id
      JOIN public.warehouses w ON w.id = sil.warehouse_id
      JOIN public.currencies c ON c.id = si.currency_id
      WHERE si.company_id = ${companyId}
        AND si.status = 'POSTED'
        AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${nonVirtual}
        AND ${whScopeSales}
      GROUP BY si.currency_id, c.code
    `)

    const valRows = await prisma.$queryRaw<
      Array<{
        start_valuation: string
        end_valuation: string
      }>
    >(Prisma.sql`
      WITH current_balances AS (
        SELECT
          sb.inventory_item_id,
          sb.warehouse_id,
          SUM(sb.quantity_on_hand) AS current_qty
        FROM public.stock_balances sb
        JOIN public.warehouses w ON w.id = sb.warehouse_id
        WHERE sb.company_id = ${companyId}
          AND ${nonVirtual}
          AND ${whScopeStock}
        GROUP BY sb.inventory_item_id, sb.warehouse_id
      ),
      endpoints AS (
        SELECT
          cb.inventory_item_id,
          cb.warehouse_id,
          GREATEST(0, cb.current_qty - COALESCE((
            SELECT SUM(ile.quantity_in - ile.quantity_out)
            FROM public.inventory_ledger_entries ile
            WHERE ile.company_id = ${companyId}
              AND ile.inventory_item_id = cb.inventory_item_id
              AND ile.warehouse_id = cb.warehouse_id
              AND ile.transaction_date::date > ${dateFrom}::date
          ), 0)) AS start_qty,
          COALESCE((
            SELECT ile2.unit_cost
            FROM public.inventory_ledger_entries ile2
            WHERE ile2.company_id = ${companyId}
              AND ile2.inventory_item_id = cb.inventory_item_id
              AND ile2.unit_cost IS NOT NULL
              AND ile2.transaction_date::date <= ${dateFrom}::date
            ORDER BY ile2.transaction_date DESC, ile2.id DESC
            LIMIT 1
          ), 0) AS start_cost,
          GREATEST(0, cb.current_qty - COALESCE((
            SELECT SUM(ile.quantity_in - ile.quantity_out)
            FROM public.inventory_ledger_entries ile
            WHERE ile.company_id = ${companyId}
              AND ile.inventory_item_id = cb.inventory_item_id
              AND ile.warehouse_id = cb.warehouse_id
              AND ile.transaction_date::date > ${dateTo}::date
          ), 0)) AS end_qty,
          COALESCE((
            SELECT ile3.unit_cost
            FROM public.inventory_ledger_entries ile3
            WHERE ile3.company_id = ${companyId}
              AND ile3.inventory_item_id = cb.inventory_item_id
              AND ile3.unit_cost IS NOT NULL
              AND ile3.transaction_date::date <= ${dateTo}::date
            ORDER BY ile3.transaction_date DESC, ile3.id DESC
            LIMIT 1
          ), 0) AS end_cost
        FROM current_balances cb
      )
      SELECT
        COALESCE(SUM(start_qty * start_cost), 0)::text AS start_valuation,
        COALESCE(SUM(end_qty * end_cost), 0)::text AS end_valuation
      FROM endpoints
    `)

    return { cogsRows, valuation: valRows[0] ?? { start_valuation: '0', end_valuation: '0' } }
  }

  async getDaysOfInventoryInputs(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeStock = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const whScopeSales = buildWarehouseScopeSql('sil.warehouse_id', 'w.branch_id', ctx)
    const whScopeLedger = buildWarehouseScopeSql('ile.warehouse_id', 'w.branch_id', ctx)
    const nonVirtual = excludeVirtualTransitSql('w')

    const rows = await prisma.$queryRaw<
      Array<{
        available_stock: string
        sales_outbound_qty: string
        ledger_outbound_qty: string
      }>
    >(Prisma.sql`
      SELECT
        COALESCE((
          SELECT SUM(sb.quantity_on_hand)
          FROM public.stock_balances sb
          JOIN public.warehouses w ON w.id = sb.warehouse_id
          WHERE sb.company_id = ${companyId}
            AND sb.stock_status = 'AVAILABLE'
            AND ${nonVirtual}
            AND ${whScopeStock}
        ), 0)::text AS available_stock,
        COALESCE((
          SELECT SUM(sil.quantity)
          FROM public.sales_invoice_lines sil
          JOIN public.sales_invoices si ON si.id = sil.sales_invoice_id
          JOIN public.warehouses w ON w.id = sil.warehouse_id
          WHERE si.company_id = ${companyId}
            AND si.status = 'POSTED'
            AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
            AND ${nonVirtual}
            AND ${whScopeSales}
        ), 0)::text AS sales_outbound_qty,
        COALESCE((
          SELECT SUM(ile.quantity_out)
          FROM public.inventory_ledger_entries ile
          JOIN public.warehouses w ON w.id = ile.warehouse_id
          WHERE ile.company_id = ${companyId}
            AND ile.direction = 'OUT'
            AND ile.transaction_date::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
            AND ${nonVirtual}
            AND ${whScopeLedger}
        ), 0)::text AS ledger_outbound_qty
    `)

    return rows[0] ?? {
      available_stock: '0',
      sales_outbound_qty: '0',
      ledger_outbound_qty: '0',
    }
  }

  async getDeadStockRows(
    ctx: DashboardRequestContext,
    lookbackDays: number,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const nonVirtual = excludeVirtualTransitSql('w')

    return prisma.$queryRaw<
      Array<{
        inventory_item_id: bigint
        sku: string
        product_name: string
        warehouse_id: bigint
        warehouse_name: string
        available_quantity: string
        unit_cost: string
        dead_stock_value: string
        last_outbound_at: Date | null
      }>
    >(Prisma.sql`
      SELECT
        ii.id AS inventory_item_id,
        COALESCE(pv.sku, p.product_code, ii.inventory_code) AS sku,
        p.name AS product_name,
        sb.warehouse_id,
        w.name AS warehouse_name,
        SUM(sb.quantity_on_hand)::text AS available_quantity,
        COALESCE(lc.unit_cost, 0)::text AS unit_cost,
        (SUM(sb.quantity_on_hand) * COALESCE(lc.unit_cost, 0))::text AS dead_stock_value,
        lo.last_outbound_at
      FROM public.stock_balances sb
      JOIN public.inventory_items ii ON ii.id = sb.inventory_item_id
      JOIN public.product_variants pv ON pv.id = ii.product_variant_id
      JOIN public.products p ON p.id = pv.product_id
      JOIN public.warehouses w ON w.id = sb.warehouse_id
      LEFT JOIN LATERAL (
        SELECT MAX(ile.transaction_date) AS last_outbound_at
        FROM public.inventory_ledger_entries ile
        WHERE ile.company_id = ${companyId}
          AND ile.inventory_item_id = sb.inventory_item_id
          AND ile.warehouse_id = sb.warehouse_id
          AND ile.direction = 'OUT'
          AND ile.quantity_out > 0
      ) lo ON TRUE
      LEFT JOIN LATERAL (
        SELECT ile2.unit_cost
        FROM public.inventory_ledger_entries ile2
        WHERE ile2.company_id = ${companyId}
          AND ile2.inventory_item_id = sb.inventory_item_id
          AND ile2.unit_cost IS NOT NULL
        ORDER BY ile2.transaction_date DESC, ile2.id DESC
        LIMIT 1
      ) lc ON TRUE
      WHERE sb.company_id = ${companyId}
        AND sb.stock_status = 'AVAILABLE'
        AND ${nonVirtual}
        AND ${whScope}
      GROUP BY ii.id, ii.inventory_code, pv.sku, p.product_code, p.name, sb.warehouse_id, w.name, lc.unit_cost, lo.last_outbound_at
      HAVING SUM(sb.quantity_on_hand) > 0
        AND (
          lo.last_outbound_at IS NULL
          OR lo.last_outbound_at < (NOW() - (${lookbackDays} * INTERVAL '1 day'))
        )
        AND NOT EXISTS (
          SELECT 1
          FROM public.sales_invoice_lines sil
          JOIN public.sales_invoices si ON si.id = sil.sales_invoice_id
          WHERE si.company_id = ${companyId}
            AND si.status = 'POSTED'
            AND sil.inventory_item_id = ii.id
            AND sil.warehouse_id = sb.warehouse_id
            AND si.invoice_date >= (CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day'))
        )
      ORDER BY SUM(sb.quantity_on_hand) DESC, ii.id ASC
      LIMIT 100
    `)
  }

  async getStockAccuracyData(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)

    const rows = await prisma.$queryRaw<
      Array<{
        session_count: bigint
        total_lines: bigint
        exact_match_lines: bigint
        total_variance_value: string
        abs_variance_value: string
      }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT ics.id) AS session_count,
        COUNT(icv.id) AS total_lines,
        COUNT(icv.id) FILTER (WHERE icv.variance_quantity = 0) AS exact_match_lines,
        COALESCE(SUM(icv.variance_value), 0)::text AS total_variance_value,
        COALESCE(SUM(ABS(icv.variance_value)), 0)::text AS abs_variance_value
      FROM public.inventory_count_sessions ics
      JOIN public.warehouses w ON w.id = ics.warehouse_id
      JOIN public.inventory_count_variances icv ON icv.count_session_id = ics.id
      WHERE ics.company_id = ${companyId}
        AND ics.status IN ('APPROVED', 'POSTED', 'CLOSED')
        AND COALESCE(ics.approved_at::date, ics.updated_at::date) BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${whScope}
    `)

    return rows[0] ?? {
      session_count: 0n,
      total_lines: 0n,
      exact_match_lines: 0n,
      total_variance_value: '0',
      abs_variance_value: '0',
    }
  }

  async getSupplierReliabilityRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const poScope = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_code: string
        supplier_name: string
        receipt_count: bigint
        on_time_receipts: bigint
        tracked_expected_receipts: bigint
        po_count: bigint
        full_fill_pos: bigint
        received_base_qty: string
        accepted_base_qty: string
      }>
    >(Prisma.sql`
      WITH po_stats AS (
        SELECT
          po.id AS po_id,
          po.supplier_id,
          COALESCE(SUM(pol.ordered_base_quantity), 0) AS ordered_base,
          COALESCE(SUM(pol.received_base_quantity), 0) AS received_base
        FROM public.purchase_orders po
        JOIN public.purchase_order_lines pol ON pol.purchase_order_id = po.id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED')
          AND po.order_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
          AND ${poScope}
        GROUP BY po.id, po.supplier_id
      ),
      receipt_stats AS (
        SELECT
          pr.supplier_id,
          COUNT(DISTINCT pr.id) AS receipt_count,
          COUNT(DISTINCT pr.id) FILTER (
            WHERE po.expected_delivery_date IS NOT NULL
              AND pr.received_date <= po.expected_delivery_date
          ) AS on_time_receipts,
          COUNT(DISTINCT pr.id) FILTER (WHERE po.expected_delivery_date IS NOT NULL) AS tracked_expected_receipts,
          COALESCE(SUM(prl.received_base_quantity), 0) AS received_base_qty,
          COALESCE(SUM(prl.accepted_base_quantity), 0) AS accepted_base_qty
        FROM public.purchase_receipts pr
        JOIN public.purchase_orders po ON po.id = pr.purchase_order_id
        JOIN public.purchase_receipt_lines prl ON prl.purchase_receipt_id = pr.id
        WHERE pr.company_id = ${companyId}
          AND pr.status IN ('POSTED', 'APPROVED')
          AND pr.received_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
          AND ${poScope}
        GROUP BY pr.supplier_id
      ),
      po_agg AS (
        SELECT
          supplier_id,
          COUNT(*) AS po_count,
          COUNT(*) FILTER (WHERE received_base >= ordered_base AND ordered_base > 0) AS full_fill_pos
        FROM po_stats
        GROUP BY supplier_id
      )
      SELECT
        s.id AS supplier_id,
        s.code AS supplier_code,
        s.name AS supplier_name,
        COALESCE(rs.receipt_count, 0) AS receipt_count,
        COALESCE(rs.on_time_receipts, 0) AS on_time_receipts,
        COALESCE(rs.tracked_expected_receipts, 0) AS tracked_expected_receipts,
        COALESCE(pa.po_count, 0) AS po_count,
        COALESCE(pa.full_fill_pos, 0) AS full_fill_pos,
        COALESCE(rs.received_base_qty, 0)::text AS received_base_qty,
        COALESCE(rs.accepted_base_qty, 0)::text AS accepted_base_qty
      FROM public.suppliers s
      LEFT JOIN receipt_stats rs ON rs.supplier_id = s.id
      LEFT JOIN po_agg pa ON pa.supplier_id = s.id
      WHERE s.company_id = ${companyId}
        AND (COALESCE(rs.receipt_count, 0) > 0 OR COALESCE(pa.po_count, 0) > 0)
      ORDER BY COALESCE(rs.receipt_count, 0) DESC, s.id ASC
    `)
  }

  async getReceivingLeadTimeData(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const prScope = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)

    const summaryRows = await prisma.$queryRaw<
      Array<{
        receipt_count: bigint
        avg_days: string | null
        p50_days: string | null
        p90_days: string | null
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*) AS receipt_count,
        AVG((pr.received_date - COALESCE(po.approved_at::date, po.order_date))::numeric)::text AS avg_days,
        PERCENTILE_CONT(0.5) WITHIN GROUP (
          ORDER BY (pr.received_date - COALESCE(po.approved_at::date, po.order_date))::numeric
        )::text AS p50_days,
        PERCENTILE_CONT(0.9) WITHIN GROUP (
          ORDER BY (pr.received_date - COALESCE(po.approved_at::date, po.order_date))::numeric
        )::text AS p90_days
      FROM public.purchase_receipts pr
      JOIN public.purchase_orders po ON po.id = pr.purchase_order_id
      WHERE pr.company_id = ${companyId}
        AND pr.status IN ('POSTED', 'APPROVED')
        AND pr.received_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${prScope}
    `)

    const bySupplier = await prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_name: string
        receipt_count: bigint
        avg_days: string
      }>
    >(Prisma.sql`
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        COUNT(*) AS receipt_count,
        AVG((pr.received_date - COALESCE(po.approved_at::date, po.order_date))::numeric)::text AS avg_days
      FROM public.purchase_receipts pr
      JOIN public.purchase_orders po ON po.id = pr.purchase_order_id
      JOIN public.suppliers s ON s.id = pr.supplier_id
      WHERE pr.company_id = ${companyId}
        AND pr.status IN ('POSTED', 'APPROVED')
        AND pr.received_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${prScope}
      GROUP BY s.id, s.name
      ORDER BY AVG((pr.received_date - COALESCE(po.approved_at::date, po.order_date))::numeric) DESC
    `)

    return {
      summary: summaryRows[0] ?? {
        receipt_count: 0n,
        avg_days: null,
        p50_days: null,
        p90_days: null,
      },
      bySupplier,
    }
  }

  async getPurchasePriceVarianceTrends(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
    granularity: AnalyticsGranularity,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const poScope = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const unit = resolveGranularityUnit(granularity)

    const series = await prisma.$queryRaw<
      Array<{
        bucket_date: string
        entry_count: bigint
        total_variance_amount: string
        avg_variance_percent: string
      }>
    >(Prisma.sql`
      SELECT
        to_char(date_trunc(${unit}, ppv.recorded_at)::date, 'YYYY-MM-DD') AS bucket_date,
        COUNT(*) AS entry_count,
        COALESCE(SUM(ppv.variance_total_amount), 0)::text AS total_variance_amount,
        COALESCE(AVG(ppv.variance_percent), 0)::text AS avg_variance_percent
      FROM public.purchase_price_variances ppv
      JOIN public.purchase_order_lines pol ON pol.id = ppv.purchase_order_line_id
      JOIN public.purchase_orders po ON po.id = pol.purchase_order_id
      WHERE ppv.company_id = ${companyId}
        AND ppv.recorded_at::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${poScope}
      GROUP BY 1
      ORDER BY bucket_date ASC
    `)

    const topSuppliers = await prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_name: string
        entry_count: bigint
        total_variance_amount: string
        avg_variance_percent: string
      }>
    >(Prisma.sql`
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        COUNT(*) AS entry_count,
        COALESCE(SUM(ppv.variance_total_amount), 0)::text AS total_variance_amount,
        COALESCE(AVG(ppv.variance_percent), 0)::text AS avg_variance_percent
      FROM public.purchase_price_variances ppv
      JOIN public.suppliers s ON s.id = ppv.supplier_id
      JOIN public.purchase_order_lines pol ON pol.id = ppv.purchase_order_line_id
      JOIN public.purchase_orders po ON po.id = pol.purchase_order_id
      WHERE ppv.company_id = ${companyId}
        AND ppv.recorded_at::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${poScope}
      GROUP BY s.id, s.name
      ORDER BY ABS(COALESCE(SUM(ppv.variance_total_amount), 0)) DESC
      LIMIT 20
    `)

    return { series, topSuppliers }
  }

  async getSalesByBranchRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const branchScope = buildBranchScopeSql('si.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        branch_id: bigint
        branch_code: string
        branch_name: string
        currency_id: number
        currency_code: string
        exchange_rate: string
        invoice_count: bigint
        gross_sales_total: string
      }>
    >(Prisma.sql`
      SELECT
        b.id AS branch_id,
        b.branch_code,
        b.name AS branch_name,
        si.currency_id,
        c.code AS currency_code,
        AVG(si.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS invoice_count,
        COALESCE(SUM(si.grand_total), 0)::text AS gross_sales_total
      FROM public.sales_invoices si
      JOIN public.branches b ON b.id = si.branch_id
      JOIN public.currencies c ON c.id = si.currency_id
      WHERE si.company_id = ${companyId}
        AND si.status = 'POSTED'
        AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${branchScope}
      GROUP BY b.id, b.branch_code, b.name, si.currency_id, c.code
      ORDER BY b.id ASC, c.code ASC
    `)
  }

  async getSalesByTerminalRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const scopeSql = buildWarehouseScopeSql('si.warehouse_id', 'si.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        terminal_id: string
        terminal_code: string
        terminal_name: string
        branch_id: bigint
        currency_id: number
        currency_code: string
        exchange_rate: string
        invoice_count: bigint
        gross_sales_total: string
      }>
    >(Prisma.sql`
      SELECT
        pt.id AS terminal_id,
        pt.terminal_code,
        pt.name AS terminal_name,
        si.branch_id,
        si.currency_id,
        c.code AS currency_code,
        AVG(si.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS invoice_count,
        COALESCE(SUM(si.grand_total), 0)::text AS gross_sales_total
      FROM public.sales_invoices si
      JOIN public.pos_terminals pt ON pt.id = si.pos_terminal_id
      JOIN public.currencies c ON c.id = si.currency_id
      WHERE si.company_id = ${companyId}
        AND si.status = 'POSTED'
        AND si.pos_terminal_id IS NOT NULL
        AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${scopeSql}
      GROUP BY pt.id, pt.terminal_code, pt.name, si.branch_id, si.currency_id, c.code
      ORDER BY pt.terminal_code ASC
    `)
  }

  async getSalesByEmployeeRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const branchScope = buildBranchScopeSql('si.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        employee_id: bigint
        employee_code: string
        employee_name: string
        currency_id: number
        currency_code: string
        exchange_rate: string
        invoice_count: bigint
        gross_sales_total: string
      }>
    >(Prisma.sql`
      SELECT
        e.id AS employee_id,
        e.employee_number AS employee_code,
        TRIM(CONCAT(e.first_name, ' ', e.last_name)) AS employee_name,
        si.currency_id,
        c.code AS currency_code,
        AVG(si.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS invoice_count,
        COALESCE(SUM(si.grand_total), 0)::text AS gross_sales_total
      FROM public.sales_invoices si
      JOIN public.employees e ON e.id = si.cashier_employee_id
      JOIN public.currencies c ON c.id = si.currency_id
      WHERE si.company_id = ${companyId}
        AND si.status = 'POSTED'
        AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${branchScope}
      GROUP BY e.id, e.employee_number, e.first_name, e.last_name, si.currency_id, c.code
      ORDER BY e.id ASC
    `)
  }

  async getRefundRateInputs(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const branchScopeInv = buildBranchScopeSql('si.branch_id', ctx)
    const branchScopeRef = buildBranchScopeSql('rr.branch_id', ctx)

    const salesRows = await prisma.$queryRaw<
      Array<{
        currency_id: number
        currency_code: string
        exchange_rate: string
        invoice_count: bigint
        sales_amount: string
      }>
    >(Prisma.sql`
      SELECT
        si.currency_id,
        c.code AS currency_code,
        AVG(si.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS invoice_count,
        COALESCE(SUM(si.grand_total), 0)::text AS sales_amount
      FROM public.sales_invoices si
      JOIN public.currencies c ON c.id = si.currency_id
      WHERE si.company_id = ${companyId}
        AND si.status = 'POSTED'
        AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${branchScopeInv}
      GROUP BY si.currency_id, c.code
    `)

    const refundRows = await prisma.$queryRaw<
      Array<{
        currency_id: number
        currency_code: string
        exchange_rate: string
        refund_count: bigint
        refund_amount: string
      }>
    >(Prisma.sql`
      SELECT
        rr.currency_id,
        c.code AS currency_code,
        AVG(rr.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS refund_count,
        COALESCE(SUM(CASE WHEN rr.refunded_amount > 0 THEN rr.refunded_amount ELSE rr.total_amount END), 0)::text AS refund_amount
      FROM public.refund_requests rr
      JOIN public.currencies c ON c.id = rr.currency_id
      WHERE rr.company_id = ${companyId}
        AND rr.status IN ('COMPLETED', 'CLOSED')
        AND COALESCE(rr.completed_at::date, rr.created_at::date) BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${branchScopeRef}
      GROUP BY rr.currency_id, c.code
    `)

    return { salesRows, refundRows }
  }

  async getPaymentMixRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const branchScope = buildBranchScopeSql('pt.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        payment_method: string
        currency_id: number
        currency_code: string
        exchange_rate: string
        tx_count: bigint
        amount_total: string
      }>
    >(Prisma.sql`
      SELECT
        pt.payment_method::text AS payment_method,
        pt.currency_id,
        c.code AS currency_code,
        AVG(pt.exchange_rate)::text AS exchange_rate,
        COUNT(*) AS tx_count,
        COALESCE(SUM(pt.amount), 0)::text AS amount_total
      FROM public.payment_transactions pt
      JOIN public.currencies c ON c.id = pt.currency_id
      WHERE pt.company_id = ${companyId}
        AND pt.status = 'COMPLETED'
        AND pt.payment_type = 'CUSTOMER_PAYMENT'
        AND pt.created_at::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${branchScope}
      GROUP BY pt.payment_method, pt.currency_id, c.code
      ORDER BY pt.payment_method ASC
    `)
  }

  async getCashVarianceTrendRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
    granularity: AnalyticsGranularity,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const branchScope = buildBranchScopeSql('prs.branch_id', ctx)
    const unit = resolveGranularityUnit(granularity)

    return prisma.$queryRaw<
      Array<{
        bucket_date: string
        currency_id: number
        currency_code: string
        session_count: bigint
        discrepant_sessions: bigint
        net_variance: string
        abs_variance: string
      }>
    >(Prisma.sql`
      SELECT
        to_char(date_trunc(${unit}, prs.opened_at)::date, 'YYYY-MM-DD') AS bucket_date,
        s.currency_id,
        c.code AS currency_code,
        COUNT(*) AS session_count,
        COUNT(*) FILTER (WHERE COALESCE(prs.cash_variance, 0) <> 0) AS discrepant_sessions,
        COALESCE(SUM(prs.cash_variance), 0)::text AS net_variance,
        COALESCE(SUM(ABS(COALESCE(prs.cash_variance, 0))), 0)::text AS abs_variance
      FROM public.pos_register_sessions prs
      JOIN public.stores s ON s.id = prs.store_id
      JOIN public.currencies c ON c.id = s.currency_id
      WHERE prs.company_id = ${companyId}
        AND prs.opened_at::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND prs.cash_variance IS NOT NULL
        AND ${branchScope}
      GROUP BY 1, s.currency_id, c.code
      ORDER BY bucket_date ASC
    `)
  }

  async getStockCountTrendRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
    granularity: AnalyticsGranularity,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const unit = resolveGranularityUnit(granularity)

    return prisma.$queryRaw<
      Array<{
        bucket_date: string
        session_count: bigint
        total_lines: bigint
        exact_match_lines: bigint
        shortage_qty: string
        surplus_qty: string
        shortage_value: string
        surplus_value: string
        net_variance_value: string
      }>
    >(Prisma.sql`
      SELECT
        to_char(date_trunc(${unit}, COALESCE(ics.approved_at, ics.updated_at))::date, 'YYYY-MM-DD') AS bucket_date,
        COUNT(DISTINCT ics.id) AS session_count,
        COUNT(icv.id) AS total_lines,
        COUNT(icv.id) FILTER (WHERE icv.variance_quantity = 0) AS exact_match_lines,
        COALESCE(SUM(CASE WHEN icv.variance_quantity < 0 THEN ABS(icv.variance_quantity) ELSE 0 END), 0)::text AS shortage_qty,
        COALESCE(SUM(CASE WHEN icv.variance_quantity > 0 THEN icv.variance_quantity ELSE 0 END), 0)::text AS surplus_qty,
        COALESCE(SUM(CASE WHEN icv.variance_value < 0 THEN ABS(icv.variance_value) ELSE 0 END), 0)::text AS shortage_value,
        COALESCE(SUM(CASE WHEN icv.variance_value > 0 THEN icv.variance_value ELSE 0 END), 0)::text AS surplus_value,
        COALESCE(SUM(icv.variance_value), 0)::text AS net_variance_value
      FROM public.inventory_count_sessions ics
      JOIN public.warehouses w ON w.id = ics.warehouse_id
      LEFT JOIN public.inventory_count_variances icv ON icv.count_session_id = ics.id
      WHERE ics.company_id = ${companyId}
        AND ics.status IN ('APPROVED', 'POSTED', 'CLOSED')
        AND COALESCE(ics.approved_at::date, ics.updated_at::date) BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND ${whScope}
      GROUP BY 1
      ORDER BY bucket_date ASC
    `)
  }

  async getTransferLeadTimeRows(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const srcScope = buildWarehouseScopeSql('it.source_warehouse_id', 'sw.branch_id', ctx)
    const dstScope = buildWarehouseScopeSql('it.destination_warehouse_id', 'dw.branch_id', ctx)

    return prisma.$queryRaw<
      Array<{
        transfer_id: bigint
        transfer_number: string
        source_warehouse_name: string
        destination_warehouse_name: string
        approval_to_dispatch_hours: string | null
        dispatch_to_receipt_hours: string | null
        total_cycle_hours: string | null
        sla_hours: number
      }>
    >(Prisma.sql`
      SELECT
        it.id AS transfer_id,
        it.transfer_number,
        sw.name AS source_warehouse_name,
        dw.name AS destination_warehouse_name,
        CASE
          WHEN fd.first_dispatched_at IS NOT NULL AND COALESCE(it.approved_at, it.submitted_at) IS NOT NULL
          THEN EXTRACT(EPOCH FROM (fd.first_dispatched_at - COALESCE(it.approved_at, it.submitted_at))) / 3600.0
          ELSE NULL
        END::text AS approval_to_dispatch_hours,
        CASE
          WHEN lr.last_received_at IS NOT NULL AND fd.first_dispatched_at IS NOT NULL
          THEN EXTRACT(EPOCH FROM (lr.last_received_at - fd.first_dispatched_at)) / 3600.0
          ELSE NULL
        END::text AS dispatch_to_receipt_hours,
        CASE
          WHEN lr.last_received_at IS NOT NULL AND COALESCE(it.approved_at, it.submitted_at) IS NOT NULL
          THEN EXTRACT(EPOCH FROM (lr.last_received_at - COALESCE(it.approved_at, it.submitted_at))) / 3600.0
          ELSE NULL
        END::text AS total_cycle_hours,
        COALESCE(its.default_aging_sla_hours, 48) AS sla_hours
      FROM public.inventory_transfers it
      JOIN public.warehouses sw ON sw.id = it.source_warehouse_id
      JOIN public.warehouses dw ON dw.id = it.destination_warehouse_id
      LEFT JOIN public.inventory_transfer_settings its ON its.company_id = it.company_id
      LEFT JOIN LATERAL (
        SELECT MIN(d.dispatched_at) AS first_dispatched_at
        FROM public.inventory_transfer_dispatches d
        WHERE d.transfer_id = it.id
      ) fd ON TRUE
      LEFT JOIN LATERAL (
        SELECT MAX(r.received_at) AS last_received_at
        FROM public.inventory_transfer_receipts r
        WHERE r.transfer_id = it.id
      ) lr ON TRUE
      WHERE it.company_id = ${companyId}
        AND it.created_at::date BETWEEN ${dateFrom}::date AND ${dateTo}::date
        AND (${srcScope} OR ${dstScope})
        AND (fd.first_dispatched_at IS NOT NULL OR lr.last_received_at IS NOT NULL)
      ORDER BY it.id DESC
    `)
  }
}

export const dashboardAnalyticsRepository = new DashboardAnalyticsRepository()
