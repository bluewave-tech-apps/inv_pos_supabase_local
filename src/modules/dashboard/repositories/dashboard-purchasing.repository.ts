/**
 * PostgreSQL Repository for all 9 Purchasing Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T059)
 * @module modules/dashboard/repositories/dashboard-purchasing.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardRequestContext,
  PurchaseOrderSummaryRowDTO,
} from '../types/dashboard.types'
import {
  buildDateRangeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'

export class DashboardPurchasingRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'po.order_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    const [counts, currencyAmounts] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_orders: bigint
          draft: bigint
          pending_approval: bigint
          approved: bigint
          partially_received: bigint
          fully_received: bigint
          closed: bigint
          cancelled: bigint
          overdue: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_orders,
          COUNT(*) FILTER (WHERE po.status = 'DRAFT')::bigint AS draft,
          COUNT(*) FILTER (WHERE po.status = 'PENDING_APPROVAL')::bigint AS pending_approval,
          COUNT(*) FILTER (WHERE po.status = 'APPROVED')::bigint AS approved,
          COUNT(*) FILTER (WHERE po.status = 'PARTIALLY_RECEIVED')::bigint AS partially_received,
          COUNT(*) FILTER (WHERE po.status = 'FULLY_RECEIVED')::bigint AS fully_received,
          COUNT(*) FILTER (WHERE po.status = 'CLOSED')::bigint AS closed,
          COUNT(*) FILTER (WHERE po.status = 'CANCELLED')::bigint AS cancelled,
          COUNT(*) FILTER (
            WHERE po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
              AND po.expected_delivery_date IS NOT NULL
              AND po.expected_delivery_date < CURRENT_DATE
          )::bigint AS overdue
        FROM purchase_orders po
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePo}
          AND ${dateFilter}
      `),
      prisma.$queryRaw<
        Array<{
          currency_id: number
          currency_code: string
          grand_total: string
          exchange_rate: string
          order_date: Date
        }>
      >(Prisma.sql`
        SELECT
          COALESCE(po.currency_id, c_def.id) AS currency_id,
          COALESCE(c.code, c_def.code, 'EGP') AS currency_code,
          po.grand_total::text AS grand_total,
          po.exchange_rate::text AS exchange_rate,
          po.order_date
        FROM purchase_orders po
        JOIN companies comp ON comp.id = po.company_id
        JOIN currencies c_def ON c_def.id = comp.default_currency_id
        LEFT JOIN currencies c ON c.id = po.currency_id
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePo}
          AND ${dateFilter}
      `),
    ])

    const c = counts[0]
    return {
      counts: {
        total_orders: Number(c?.total_orders ?? 0),
        draft: Number(c?.draft ?? 0),
        pending_approval: Number(c?.pending_approval ?? 0),
        approved: Number(c?.approved ?? 0),
        partially_received: Number(c?.partially_received ?? 0),
        fully_received: Number(c?.fully_received ?? 0),
        closed: Number(c?.closed ?? 0),
        cancelled: Number(c?.cancelled ?? 0),
        overdue: Number(c?.overdue ?? 0),
      },
      committedEntries: currencyAmounts,
    }
  }

  async listOrders(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'PENDING_APPROVAL' | 'AWAITING_DELIVERY' | 'PARTIALLY_RECEIVED' | 'OVERDUE',
  ): Promise<{ total: number; items: PurchaseOrderSummaryRowDTO[] }> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'po.order_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (po.po_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    let statusFilter = Prisma.sql``
    if (mode === 'PENDING_APPROVAL') {
      statusFilter = Prisma.sql`AND po.status = 'PENDING_APPROVAL'`
    } else if (mode === 'AWAITING_DELIVERY') {
      statusFilter = Prisma.sql`AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')`
    } else if (mode === 'PARTIALLY_RECEIVED') {
      statusFilter = Prisma.sql`AND po.status = 'PARTIALLY_RECEIVED'`
    } else if (mode === 'OVERDUE') {
      statusFilter = Prisma.sql`AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED') AND po.expected_delivery_date IS NOT NULL AND po.expected_delivery_date < CURRENT_DATE`
    } else if (ctx.requestedFilters.status) {
      statusFilter = Prisma.sql`AND po.status::text = ${ctx.requestedFilters.status}`
    }

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        id: bigint
        po_number: string
        supplier_id: bigint
        supplier_name: string
        destination_warehouse_id: bigint
        destination_warehouse_name: string
        branch_id: bigint
        order_date: Date
        expected_delivery_date: Date | null
        status: string
        ordered_quantity: string
        received_quantity: string
        remaining_quantity: string
        grand_total: string
        currency_code: string
        last_activity_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH line_totals AS (
        SELECT
          pol.purchase_order_id,
          COALESCE(SUM(pol.ordered_base_quantity), 0) AS ordered_qty,
          COALESCE(SUM(pol.received_base_quantity), 0) AS received_qty,
          COALESCE(SUM(GREATEST(0, pol.remaining_base_quantity)), 0) AS remaining_qty
        FROM purchase_order_lines pol
        GROUP BY pol.purchase_order_id
      ),
      last_appr AS (
        SELECT purchase_order_id, MAX(decided_at) AS max_decided_at
        FROM purchase_order_approvals
        GROUP BY purchase_order_id
      )
      SELECT
        po.id,
        po.po_number,
        po.supplier_id,
        s.name AS supplier_name,
        po.warehouse_id AS destination_warehouse_id,
        w.name AS destination_warehouse_name,
        po.branch_id,
        po.order_date,
        po.expected_delivery_date,
        po.status::text AS status,
        COALESCE(lt.ordered_qty, 0)::text AS ordered_quantity,
        COALESCE(lt.received_qty, 0)::text AS received_quantity,
        COALESCE(lt.remaining_qty, 0)::text AS remaining_quantity,
        po.grand_total::text AS grand_total,
        COALESCE(c.code, 'EGP') AS currency_code,
        GREATEST(po.updated_at, COALESCE(la.max_decided_at, po.updated_at)) AS last_activity_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN warehouses w ON w.id = po.warehouse_id
      LEFT JOIN currencies c ON c.id = po.currency_id
      LEFT JOIN line_totals lt ON lt.purchase_order_id = po.id
      LEFT JOIN last_appr la ON la.purchase_order_id = po.id
      WHERE po.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopePo}
        AND ${dateFilter}
        ${statusFilter}
        ${searchCond}
      ORDER BY last_activity_at DESC, po.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        id: r.id.toString(),
        po_number: r.po_number,
        supplier_id: r.supplier_id.toString(),
        supplier_name: r.supplier_name,
        destination_warehouse_id: r.destination_warehouse_id.toString(),
        destination_warehouse_name: r.destination_warehouse_name,
        branch_id: r.branch_id.toString(),
        order_date: r.order_date.toISOString().slice(0, 10),
        expected_delivery_date: r.expected_delivery_date
          ? r.expected_delivery_date.toISOString().slice(0, 10)
          : null,
        approval_status:
          r.status === 'PENDING_APPROVAL' || r.status === 'DRAFT' || r.status === 'REJECTED'
            ? r.status
            : 'APPROVED',
        receiving_status: r.status,
        ordered_quantity: r.ordered_quantity,
        received_quantity: r.received_quantity,
        remaining_quantity: r.remaining_quantity,
        grand_total: r.grand_total,
        currency_code: r.currency_code,
        last_activity_at: r.last_activity_at.toISOString(),
      })),
    }
  }

  async getSupplierPerformance(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const poDateFilter = buildDateRangeSql('po.order_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
    const prDateFilter = buildDateRangeSql('pr.received_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
    const ppvDateFilter = buildDateRangeSql('ppv.recorded_at', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.code ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_code: string
        supplier_name: string
        total_orders: bigint
        on_time_receipts: bigint
        total_receipts: bigint
        total_received_qty: string
        damaged_or_rejected_qty: string
        net_price_variance: string | null
        latest_evaluation_score: string | null
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH po_agg AS (
        SELECT
          po.supplier_id,
          COUNT(*)::bigint AS total_orders
        FROM purchase_orders po
        WHERE po.company_id = ${companyId}
          AND po.status <> 'CANCELLED'
          AND ${whScopePo}
          AND ${poDateFilter}
        GROUP BY po.supplier_id
      ),
      recv_agg AS (
        SELECT
          pr.supplier_id,
          COUNT(DISTINCT pr.id)::bigint AS total_receipts,
          COUNT(DISTINCT pr.id) FILTER (
            WHERE po.expected_delivery_date IS NOT NULL AND pr.received_date <= po.expected_delivery_date
          )::bigint AS on_time_receipts,
          COALESCE(SUM(prl.received_base_quantity), 0) AS total_received_qty,
          COALESCE(SUM(prl.rejected_base_quantity + prl.damaged_stock_base_quantity + prl.damaged_rejected_base_quantity), 0) AS bad_qty
        FROM purchase_receipts pr
        JOIN purchase_orders po ON po.id = pr.purchase_order_id
        LEFT JOIN purchase_receipt_lines prl ON prl.purchase_receipt_id = pr.id
        WHERE pr.company_id = ${companyId}
          AND pr.status = 'POSTED'
          AND ${whScopePo}
          AND ${prDateFilter}
        GROUP BY pr.supplier_id
      ),
      ppv_agg AS (
        SELECT
          ppv.supplier_id,
          COALESCE(SUM(ppv.variance_total_amount), 0) AS net_ppv
        FROM purchase_price_variances ppv
        WHERE ppv.company_id = ${companyId}
          AND ${ppvDateFilter}
        GROUP BY ppv.supplier_id
      ),
      eval_latest AS (
        SELECT DISTINCT ON (se.supplier_id)
          se.supplier_id,
          se.overall_score
        FROM supplier_evaluations se
        ORDER BY se.supplier_id, se.period_end DESC, se.id DESC
      )
      SELECT
        s.id AS supplier_id,
        s.code AS supplier_code,
        s.name AS supplier_name,
        COALESCE(pa.total_orders, 0)::bigint AS total_orders,
        COALESCE(ra.on_time_receipts, 0)::bigint AS on_time_receipts,
        COALESCE(ra.total_receipts, 0)::bigint AS total_receipts,
        COALESCE(ra.total_received_qty, 0)::text AS total_received_qty,
        COALESCE(ra.bad_qty, 0)::text AS damaged_or_rejected_qty,
        ppv.net_ppv::text AS net_price_variance,
        COALESCE(el.overall_score, s.evaluation_score)::text AS latest_evaluation_score,
        COUNT(*) OVER()::bigint AS total_count
      FROM suppliers s
      LEFT JOIN po_agg pa ON pa.supplier_id = s.id
      LEFT JOIN recv_agg ra ON ra.supplier_id = s.id
      LEFT JOIN ppv_agg ppv ON ppv.supplier_id = s.id
      LEFT JOIN eval_latest el ON el.supplier_id = s.id
      WHERE s.company_id = ${companyId}
        AND (COALESCE(pa.total_orders, 0) > 0 OR COALESCE(ra.total_receipts, 0) > 0)
        ${searchCond}
      ORDER BY total_orders DESC, s.name ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => {
        const totRec = Number(r.total_receipts)
        const onTime = Number(r.on_time_receipts)
        const recQty = Number(r.total_received_qty)
        const badQty = Number(r.damaged_or_rejected_qty)
        return {
          supplier_id: r.supplier_id.toString(),
          supplier_code: r.supplier_code,
          supplier_name: r.supplier_name,
          total_orders: Number(r.total_orders),
          total_receipts: totRec,
          on_time_delivery_rate_percent: totRec === 0 ? null : Number(((onTime / totRec) * 100).toFixed(2)),
          damage_rejection_rate_percent: recQty === 0 ? 0 : Number(((badQty / recQty) * 100).toFixed(2)),
          evaluation_score: r.latest_evaluation_score,
          net_price_variance: r.net_price_variance,
        }
      }),
    }
  }

  async getPriceVariances(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'ppv.recorded_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (po.po_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR pr.receipt_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        id: bigint
        po_number: string
        receipt_number: string
        supplier_id: bigint
        supplier_name: string
        product_id: bigint
        product_name: string
        po_price_base: string
        actual_price_base: string
        variance_unit_amount: string
        variance_total_amount: string
        variance_percent: string
        recorded_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        ppv.id,
        po.po_number,
        pr.receipt_number,
        ppv.supplier_id,
        s.name AS supplier_name,
        ppv.product_id,
        p.name AS product_name,
        ppv.po_price_base::text AS po_price_base,
        ppv.actual_price_base::text AS actual_price_base,
        ppv.variance_unit_amount::text AS variance_unit_amount,
        ppv.variance_total_amount::text AS variance_total_amount,
        ppv.variance_percent::text AS variance_percent,
        ppv.recorded_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_price_variances ppv
      JOIN purchase_receipt_lines prl ON prl.id = ppv.purchase_receipt_line_id
      JOIN purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      JOIN purchase_orders po ON po.id = pr.purchase_order_id
      JOIN suppliers s ON s.id = ppv.supplier_id
      JOIN products p ON p.id = ppv.product_id
      WHERE ppv.company_id = ${companyId}
        AND ${whScopePr}
        AND ${dateFilter}
        ${searchCond}
      ORDER BY ppv.recorded_at DESC, ppv.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        id: r.id.toString(),
        po_number: r.po_number,
        receipt_number: r.receipt_number,
        supplier_id: r.supplier_id.toString(),
        supplier_name: r.supplier_name,
        product_id: r.product_id.toString(),
        product_name: r.product_name,
        po_price_base: r.po_price_base,
        actual_price_base: r.actual_price_base,
        variance_unit_amount: r.variance_unit_amount,
        variance_total_amount: r.variance_total_amount,
        variance_percent: r.variance_percent,
        recorded_at: r.recorded_at.toISOString(),
      })),
    }
  }

  async getLeadTimes(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pr.received_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_name: string
        warehouse_id: bigint
        warehouse_name: string
        receipt_count: bigint
        avg_lead_time_days: string
        min_lead_time_days: string
        max_lead_time_days: string
      }>
    >(Prisma.sql`
      SELECT
        pr.supplier_id,
        s.name AS supplier_name,
        pr.warehouse_id,
        w.name AS warehouse_name,
        COUNT(DISTINCT pr.id)::bigint AS receipt_count,
        ROUND(AVG(GREATEST(0, EXTRACT(EPOCH FROM (pr.received_date::timestamptz - COALESCE(po.approved_at, po.order_date::timestamptz))) / 86400.0))::numeric, 2)::text AS avg_lead_time_days,
        ROUND(MIN(GREATEST(0, EXTRACT(EPOCH FROM (pr.received_date::timestamptz - COALESCE(po.approved_at, po.order_date::timestamptz))) / 86400.0))::numeric, 2)::text AS min_lead_time_days,
        ROUND(MAX(GREATEST(0, EXTRACT(EPOCH FROM (pr.received_date::timestamptz - COALESCE(po.approved_at, po.order_date::timestamptz))) / 86400.0))::numeric, 2)::text AS max_lead_time_days
      FROM purchase_receipts pr
      JOIN purchase_orders po ON po.id = pr.purchase_order_id
      JOIN suppliers s ON s.id = pr.supplier_id
      JOIN warehouses w ON w.id = pr.warehouse_id
      WHERE pr.company_id = ${companyId}
        AND pr.status = 'POSTED'
        AND ${whScopePr}
        AND ${dateFilter}
        ${searchCond}
      GROUP BY pr.supplier_id, s.name, pr.warehouse_id, w.name
      ORDER BY AVG(EXTRACT(EPOCH FROM (pr.received_date::timestamptz - COALESCE(po.approved_at, po.order_date::timestamptz))) / 86400.0) DESC
    `)

    return rows.map((r) => ({
      supplier_id: r.supplier_id.toString(),
      supplier_name: r.supplier_name,
      warehouse_id: r.warehouse_id.toString(),
      warehouse_name: r.warehouse_name,
      receipt_count: Number(r.receipt_count),
      avg_lead_time_days: r.avg_lead_time_days,
      min_lead_time_days: r.min_lead_time_days,
      max_lead_time_days: r.max_lead_time_days,
    }))
  }
}

export const dashboardPurchasingRepository = new DashboardPurchasingRepository()
