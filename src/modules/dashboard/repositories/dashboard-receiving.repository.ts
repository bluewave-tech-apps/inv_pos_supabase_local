/**
 * PostgreSQL Repository for all 6 Receiving Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T060)
 * @module modules/dashboard/repositories/dashboard-receiving.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardRequestContext,
  ReceivingLineBreakdownDTO,
} from '../types/dashboard.types'
import {
  buildDateRangeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'

export class DashboardReceivingRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pr.received_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    const [receiptStats, pendingPoLines, ppvRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_receipts: bigint
          pending_receipts: bigint
          posted_receipts: bigint
          reversed_receipts: bigint
          total_received_qty: string
          total_accepted_qty: string
          total_rejected_qty: string
          total_damaged_qty: string
          total_quarantine_qty: string
        }>
      >(Prisma.sql`
        SELECT
          COUNT(DISTINCT pr.id)::bigint AS total_receipts,
          COUNT(DISTINCT pr.id) FILTER (WHERE pr.status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED'))::bigint AS pending_receipts,
          COUNT(DISTINCT pr.id) FILTER (WHERE pr.status = 'POSTED')::bigint AS posted_receipts,
          COUNT(DISTINCT pr.id) FILTER (WHERE pr.status = 'REVERSED')::bigint AS reversed_receipts,
          COALESCE(SUM(prl.received_base_quantity), 0)::text AS total_received_qty,
          COALESCE(SUM(prl.accepted_base_quantity), 0)::text AS total_accepted_qty,
          COALESCE(SUM(prl.rejected_base_quantity), 0)::text AS total_rejected_qty,
          COALESCE(SUM(prl.damaged_stock_base_quantity + prl.damaged_rejected_base_quantity), 0)::text AS total_damaged_qty,
          COALESCE(SUM(prl.quarantine_base_quantity), 0)::text AS total_quarantine_qty
        FROM purchase_receipts pr
        LEFT JOIN purchase_receipt_lines prl ON prl.purchase_receipt_id = pr.id
        JOIN warehouses w ON w.id = pr.warehouse_id
        WHERE pr.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePr}
          AND ${dateFilter}
      `),

      prisma.$queryRaw<Array<{ awaiting_po_lines: bigint; remaining_units: string }>>(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS awaiting_po_lines,
          COALESCE(SUM(GREATEST(0, pol.remaining_base_quantity)), 0)::text AS remaining_units
        FROM purchase_order_lines pol
        JOIN purchase_orders po ON po.id = pol.purchase_order_id
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
          AND pol.remaining_base_quantity > 0
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePo}
      `),

      prisma.$queryRaw<Array<{ net_ppv: string }>>(Prisma.sql`
        SELECT COALESCE(SUM(ppv.variance_total_amount), 0)::text AS net_ppv
        FROM purchase_price_variances ppv
        JOIN purchase_receipt_lines prl ON prl.id = ppv.purchase_receipt_line_id
        JOIN purchase_receipts pr ON pr.id = prl.purchase_receipt_id
        WHERE ppv.company_id = ${companyId}
          AND ${whScopePr}
          AND ${dateFilter}
      `),
    ])

    const r = receiptStats[0]
    return {
      total_receipts: Number(r?.total_receipts ?? 0),
      pending_receipts: Number(r?.pending_receipts ?? 0),
      posted_receipts: Number(r?.posted_receipts ?? 0),
      reversed_receipts: Number(r?.reversed_receipts ?? 0),
      awaiting_po_lines: Number(pendingPoLines[0]?.awaiting_po_lines ?? 0),
      awaiting_remaining_units: pendingPoLines[0]?.remaining_units ?? '0',
      total_received_quantity: r?.total_received_qty ?? '0',
      total_accepted_quantity: r?.total_accepted_qty ?? '0',
      total_rejected_quantity: r?.total_rejected_qty ?? '0',
      total_damaged_quantity: r?.total_damaged_qty ?? '0',
      total_quarantine_quantity: r?.total_quarantine_qty ?? '0',
      net_price_variance_amount: ppvRows[0]?.net_ppv ?? '0',
    }
  }

  async getPending(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (po.po_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        po_id: bigint
        po_number: string
        po_status: string
        expected_delivery_date: Date | null
        supplier_name: string
        warehouse_id: bigint
        warehouse_name: string
        product_name: string
        ordered_quantity: string
        received_quantity: string
        remaining_quantity: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        po.id AS po_id,
        po.po_number,
        po.status::text AS po_status,
        po.expected_delivery_date,
        s.name AS supplier_name,
        po.warehouse_id,
        w.name AS warehouse_name,
        p.name AS product_name,
        pol.ordered_base_quantity::text AS ordered_quantity,
        pol.received_base_quantity::text AS received_quantity,
        pol.remaining_base_quantity::text AS remaining_quantity,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_order_lines pol
      JOIN purchase_orders po ON po.id = pol.purchase_order_id
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN warehouses w ON w.id = po.warehouse_id
      JOIN products p ON p.id = pol.product_id
      WHERE po.company_id = ${companyId}
        AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
        AND pol.remaining_base_quantity > 0
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopePo}
        ${searchCond}
      ORDER BY po.expected_delivery_date ASC NULLS LAST, po.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        po_id: r.po_id.toString(),
        po_number: r.po_number,
        po_status: r.po_status,
        expected_delivery_date: r.expected_delivery_date
          ? r.expected_delivery_date.toISOString().slice(0, 10)
          : null,
        supplier_name: r.supplier_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        product_name: r.product_name,
        ordered_quantity: r.ordered_quantity,
        received_quantity: r.received_quantity,
        remaining_quantity: r.remaining_quantity,
      })),
    }
  }

  async listReceiptBreakdowns(
    ctx: DashboardRequestContext,
    onlyDiscrepancies: boolean,
  ): Promise<{ total: number; items: ReceivingLineBreakdownDTO[] }> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pr.received_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (pr.receipt_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR po.po_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const discrepancyClause = onlyDiscrepancies
      ? Prisma.sql`AND (
          prl.rejected_base_quantity > 0
          OR prl.damaged_stock_base_quantity > 0
          OR prl.damaged_rejected_base_quantity > 0
          OR prl.quarantine_base_quantity > 0
          OR prl.received_base_quantity <> pol.ordered_base_quantity
          OR prl.price_variance_amount <> 0
        )`
      : Prisma.sql`AND pr.status IN ('POSTED', 'REVERSED')`

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        receipt_id: bigint
        receipt_number: string
        po_number: string
        supplier_name: string
        warehouse_id: bigint
        warehouse_name: string
        received_date: Date
        inspection_status: string
        ordered_quantity: string
        received_quantity: string
        accepted_quantity: string
        rejected_quantity: string
        damaged_quantity: string
        quarantine_quantity: string
        remaining_quantity: string
        conversion_factor: string
        raw_received_quantity: string
        price_variance_amount: string
        currency_code: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        pr.id AS receipt_id,
        pr.receipt_number,
        po.po_number,
        s.name AS supplier_name,
        pr.warehouse_id,
        w.name AS warehouse_name,
        pr.received_date,
        prl.inspection_status::text AS inspection_status,
        pol.ordered_base_quantity::text AS ordered_quantity,
        prl.received_base_quantity::text AS received_quantity,
        prl.accepted_base_quantity::text AS accepted_quantity,
        prl.rejected_base_quantity::text AS rejected_quantity,
        (prl.damaged_stock_base_quantity + prl.damaged_rejected_base_quantity)::text AS damaged_quantity,
        prl.quarantine_base_quantity::text AS quarantine_quantity,
        GREATEST(0, pol.remaining_base_quantity)::text AS remaining_quantity,
        prl.conversion_factor_snapshot::text AS conversion_factor,
        prl.received_quantity::text AS raw_received_quantity,
        prl.price_variance_amount::text AS price_variance_amount,
        COALESCE(c.code, 'EGP') AS currency_code,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_receipt_lines prl
      JOIN purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      JOIN purchase_order_lines pol ON pol.id = prl.purchase_order_line_id
      JOIN purchase_orders po ON po.id = pr.purchase_order_id
      JOIN suppliers s ON s.id = pr.supplier_id
      JOIN warehouses w ON w.id = pr.warehouse_id
      LEFT JOIN currencies c ON c.id = po.currency_id
      WHERE pr.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopePr}
        AND ${dateFilter}
        ${discrepancyClause}
        ${searchCond}
      ORDER BY pr.received_date DESC, pr.id DESC, prl.line_number ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        receipt_id: r.receipt_id.toString(),
        receipt_number: r.receipt_number,
        po_number: r.po_number,
        supplier_name: r.supplier_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        received_date: r.received_date.toISOString().slice(0, 10),
        inspection_status: r.inspection_status,
        ordered_quantity: r.ordered_quantity,
        received_quantity: r.received_quantity,
        accepted_quantity: r.accepted_quantity,
        rejected_quantity: r.rejected_quantity,
        damaged_quantity: r.damaged_quantity,
        quarantine_quantity: r.quarantine_quantity,
        remaining_quantity: r.remaining_quantity,
        price_variance_amount: r.price_variance_amount,
        currency_code: r.currency_code,
      })),
    }
  }

  async getInspections(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pri.inspection_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (pr.receipt_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        inspection_id: bigint
        receipt_number: string
        warehouse_id: bigint
        warehouse_name: string
        product_name: string
        inspector_name: string
        inspection_date: Date
        status: string
        inspected_quantity: string
        accepted_quantity: string
        rejected_quantity: string
        damaged_quantity: string
        quarantine_quantity: string
        reason_code: string | null
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        pri.id AS inspection_id,
        pr.receipt_number,
        pr.warehouse_id,
        w.name AS warehouse_name,
        p.name AS product_name,
        e.first_name || ' ' || e.last_name AS inspector_name,
        pri.inspection_date,
        pri.status::text AS status,
        pri.inspected_quantity::text AS inspected_quantity,
        pri.accepted_quantity::text AS accepted_quantity,
        pri.rejected_quantity::text AS rejected_quantity,
        (pri.damaged_stock_quantity + pri.damaged_rejected_quantity)::text AS damaged_quantity,
        pri.quarantine_quantity::text AS quarantine_quantity,
        pri.reason_code,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_receipt_inspections pri
      JOIN purchase_receipt_lines prl ON prl.id = pri.purchase_receipt_line_id
      JOIN purchase_receipts pr ON pr.id = prl.purchase_receipt_id
      JOIN warehouses w ON w.id = pr.warehouse_id
      JOIN products p ON p.id = prl.product_id
      JOIN employees e ON e.id = pri.inspector_employee_id
      WHERE pr.company_id = ${companyId}
        AND ${whScopePr}
        AND ${dateFilter}
        ${searchCond}
      ORDER BY pri.inspection_date DESC, pri.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        inspection_id: r.inspection_id.toString(),
        receipt_number: r.receipt_number,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        product_name: r.product_name,
        inspector_name: r.inspector_name,
        inspection_date: r.inspection_date.toISOString().slice(0, 10),
        status: r.status,
        inspected_quantity: r.inspected_quantity,
        accepted_quantity: r.accepted_quantity,
        rejected_quantity: r.rejected_quantity,
        damaged_quantity: r.damaged_quantity,
        quarantine_quantity: r.quarantine_quantity,
        reason_code: r.reason_code,
      })),
    }
  }

  async getSupplierVariance(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pr.received_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND s.name ILIKE ${`%${ctx.requestedFilters.search}%`}`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        supplier_id: bigint
        supplier_name: string
        receipt_count: bigint
        received_quantity: string
        accepted_quantity: string
        rejected_quantity: string
        damaged_quantity: string
        quarantine_quantity: string
        net_ppv_amount: string
      }>
    >(Prisma.sql`
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        COUNT(DISTINCT pr.id)::bigint AS receipt_count,
        COALESCE(SUM(prl.received_base_quantity), 0)::text AS received_quantity,
        COALESCE(SUM(prl.accepted_base_quantity), 0)::text AS accepted_quantity,
        COALESCE(SUM(prl.rejected_base_quantity), 0)::text AS rejected_quantity,
        COALESCE(SUM(prl.damaged_stock_base_quantity + prl.damaged_rejected_base_quantity), 0)::text AS damaged_quantity,
        COALESCE(SUM(prl.quarantine_base_quantity), 0)::text AS quarantine_quantity,
        COALESCE(SUM(prl.price_variance_amount), 0)::text AS net_ppv_amount
      FROM purchase_receipts pr
      JOIN purchase_receipt_lines prl ON prl.purchase_receipt_id = pr.id
      JOIN suppliers s ON s.id = pr.supplier_id
      WHERE pr.company_id = ${companyId}
        AND pr.status = 'POSTED'
        AND ${whScopePr}
        AND ${dateFilter}
        ${searchCond}
      GROUP BY s.id, s.name
      ORDER BY SUM(prl.rejected_base_quantity + prl.damaged_stock_base_quantity + prl.damaged_rejected_base_quantity) DESC
    `)

    return rows.map((r) => {
      const rec = Number(r.received_quantity)
      const acc = Number(r.accepted_quantity)
      return {
        supplier_id: r.supplier_id.toString(),
        supplier_name: r.supplier_name,
        receipt_count: Number(r.receipt_count),
        received_quantity: r.received_quantity,
        accepted_quantity: r.accepted_quantity,
        rejected_quantity: r.rejected_quantity,
        damaged_quantity: r.damaged_quantity,
        quarantine_quantity: r.quarantine_quantity,
        acceptance_rate_percent: rec === 0 ? 100 : Number(((acc / rec) * 100).toFixed(2)),
        net_price_variance_amount: r.net_ppv_amount as string | null,
      }
    })
  }
}

export const dashboardReceivingRepository = new DashboardReceivingRepository()
