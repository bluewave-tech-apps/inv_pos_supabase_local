/**
 * PostgreSQL Repository for all 8 Warehouse Transfers Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T101)
 * Never counts dispatched/in-transit stock as destination warehouse inventory.
 * @module modules/dashboard/repositories/dashboard-transfers.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { DashboardRequestContext } from '../types/dashboard.types'
import {
  buildDateRangeSql,
  buildWarehouseScopeSql,
} from './dashboard-sql-helpers'

export class DashboardTransfersRepository {
  private buildTransferScopeSql(ctx: DashboardRequestContext): Prisma.Sql {
    const srcScope = buildWarehouseScopeSql('it.source_warehouse_id', 'sw.branch_id', ctx)
    const dstScope = buildWarehouseScopeSql('it.destination_warehouse_id', 'dw.branch_id', ctx)
    return Prisma.sql`(${srcScope} OR ${dstScope})`
  }

  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const scopeSql = this.buildTransferScopeSql(ctx)

    const [statusRows, qtyRows, excRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_transfers: bigint
          pending_requests: bigint
          awaiting_approval: bigint
          preparing: bigint
          in_transit: bigint
          partial_receiving: bigint
          completed: bigint
          cancelled_or_rejected: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_transfers,
          COUNT(*) FILTER (WHERE it.status = 'DRAFT')::bigint AS pending_requests,
          COUNT(*) FILTER (WHERE it.status = 'PENDING_APPROVAL')::bigint AS awaiting_approval,
          COUNT(*) FILTER (WHERE it.status IN ('APPROVED', 'PARTIALLY_PICKED', 'PICKED', 'PARTIALLY_DISPATCHED'))::bigint AS preparing,
          COUNT(*) FILTER (WHERE it.status = 'IN_TRANSIT')::bigint AS in_transit,
          COUNT(*) FILTER (WHERE it.status = 'PARTIALLY_RECEIVED')::bigint AS partial_receiving,
          COUNT(*) FILTER (WHERE it.status IN ('RECEIVED', 'COMPLETED'))::bigint AS completed,
          COUNT(*) FILTER (WHERE it.status IN ('CANCELLED', 'REJECTED'))::bigint AS cancelled_or_rejected
        FROM inventory_transfers it
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        JOIN warehouses dw ON dw.id = it.destination_warehouse_id
        WHERE it.company_id = ${companyId}
          AND ${scopeSql}
      `),

      prisma.$queryRaw<
        Array<{
          total_in_transit_qty: string
          total_in_transit_val: string
        }>
      >(Prisma.sql`
        SELECT
          COALESCE(SUM(GREATEST(0, iti.quantity_dispatched - iti.quantity_received_good - iti.quantity_received_damaged - iti.quantity_reconciled_loss)), 0)::text AS total_in_transit_qty,
          COALESCE(SUM(GREATEST(0, iti.quantity_dispatched - iti.quantity_received_good - iti.quantity_received_damaged - iti.quantity_reconciled_loss) * COALESCE(iti.unit_cost, 0)), 0)::text AS total_in_transit_val
        FROM inventory_transfer_items iti
        JOIN inventory_transfers it ON it.id = iti.transfer_id
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        JOIN warehouses dw ON dw.id = it.destination_warehouse_id
        WHERE it.company_id = ${companyId}
          AND it.status IN ('PARTIALLY_DISPATCHED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED', 'UNDER_INVESTIGATION')
          AND ${scopeSql}
      `),

      prisma.$queryRaw<Array<{ open_exceptions: bigint }>>(Prisma.sql`
        SELECT COUNT(*)::bigint AS open_exceptions
        FROM inventory_transfer_exceptions ite
        JOIN inventory_transfers it ON it.id = ite.transfer_id
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        JOIN warehouses dw ON dw.id = it.destination_warehouse_id
        WHERE it.company_id = ${companyId}
          AND ite.status IN ('OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED')
          AND ${scopeSql}
      `),
    ])

    const s = statusRows[0]
    const q = qtyRows[0]
    return {
      total_transfers: Number(s?.total_transfers ?? 0),
      pending_requests: Number(s?.pending_requests ?? 0),
      awaiting_approval: Number(s?.awaiting_approval ?? 0),
      preparing: Number(s?.preparing ?? 0),
      in_transit: Number(s?.in_transit ?? 0),
      partial_receiving: Number(s?.partial_receiving ?? 0),
      completed: Number(s?.completed ?? 0),
      cancelled_or_rejected: Number(s?.cancelled_or_rejected ?? 0),
      open_exceptions: Number(excRows[0]?.open_exceptions ?? 0),
      total_in_transit_quantity: q?.total_in_transit_qty ?? '0',
      total_in_transit_valuation: q?.total_in_transit_val ?? '0',
    }
  }

  async listTransfers(
    ctx: DashboardRequestContext,
    mode:
      | 'PENDING'
      | 'AWAITING_APPROVAL'
      | 'PREPARING'
      | 'IN_TRANSIT'
      | 'PARTIAL_RECEIVING'
      | 'HISTORY',
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const scopeSql = this.buildTransferScopeSql(ctx)
    const dateFilter = buildDateRangeSql(
      'it.created_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    let statusClause = Prisma.sql``
    if (mode === 'PENDING') {
      statusClause = Prisma.sql`AND it.status IN ('DRAFT', 'PENDING_APPROVAL')`
    } else if (mode === 'AWAITING_APPROVAL') {
      statusClause = Prisma.sql`AND it.status = 'PENDING_APPROVAL'`
    } else if (mode === 'PREPARING') {
      statusClause = Prisma.sql`AND it.status IN ('APPROVED', 'PARTIALLY_PICKED', 'PICKED', 'PARTIALLY_DISPATCHED')`
    } else if (mode === 'IN_TRANSIT') {
      statusClause = Prisma.sql`AND it.status IN ('IN_TRANSIT', 'PARTIALLY_DISPATCHED')`
    } else if (mode === 'PARTIAL_RECEIVING') {
      statusClause = Prisma.sql`AND it.status = 'PARTIALLY_RECEIVED'`
    } else if (ctx.requestedFilters.status) {
      statusClause = Prisma.sql`AND it.status::text = ${ctx.requestedFilters.status}`
    }

    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (it.transfer_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR sw.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR dw.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        transfer_id: bigint
        transfer_reference: string
        source_warehouse_id: bigint
        source_warehouse_name: string
        destination_warehouse_id: bigint
        destination_warehouse_name: string
        request_date: Date
        expected_arrival_date: Date | null
        transfer_status: string
        requested_quantity: string
        approved_quantity: string
        dispatched_quantity: string
        received_good_quantity: string
        received_damaged_quantity: string
        reconciled_loss_quantity: string
        cancelled_quantity: string
        valuation_amount: string
        approved_at: Date | null
        last_activity_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH item_agg AS (
        SELECT
          iti.transfer_id,
          COALESCE(SUM(iti.quantity_requested), 0) AS req_qty,
          COALESCE(SUM(iti.quantity_approved), 0) AS appr_qty,
          COALESCE(SUM(iti.quantity_dispatched), 0) AS disp_qty,
          COALESCE(SUM(iti.quantity_received_good), 0) AS rec_good_qty,
          COALESCE(SUM(iti.quantity_received_damaged), 0) AS rec_dmg_qty,
          COALESCE(SUM(iti.quantity_reconciled_loss), 0) AS loss_qty,
          COALESCE(SUM(iti.quantity_cancelled), 0) AS canc_qty,
          COALESCE(SUM(iti.quantity_dispatched * COALESCE(iti.unit_cost, 0)), 0) AS val_amt
        FROM inventory_transfer_items iti
        GROUP BY iti.transfer_id
      )
      SELECT
        it.id AS transfer_id,
        it.transfer_number AS transfer_reference,
        it.source_warehouse_id,
        sw.name AS source_warehouse_name,
        it.destination_warehouse_id,
        dw.name AS destination_warehouse_name,
        it.created_at AS request_date,
        it.expected_receipt_date AS expected_arrival_date,
        it.status::text AS transfer_status,
        COALESCE(ia.req_qty, 0)::text AS requested_quantity,
        COALESCE(ia.appr_qty, 0)::text AS approved_quantity,
        COALESCE(ia.disp_qty, 0)::text AS dispatched_quantity,
        COALESCE(ia.rec_good_qty, 0)::text AS received_good_quantity,
        COALESCE(ia.rec_dmg_qty, 0)::text AS received_damaged_quantity,
        COALESCE(ia.loss_qty, 0)::text AS reconciled_loss_quantity,
        COALESCE(ia.canc_qty, 0)::text AS cancelled_quantity,
        COALESCE(ia.val_amt, 0)::text AS valuation_amount,
        it.approved_at,
        it.updated_at AS last_activity_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_transfers it
      JOIN warehouses sw ON sw.id = it.source_warehouse_id
      JOIN warehouses dw ON dw.id = it.destination_warehouse_id
      LEFT JOIN item_agg ia ON ia.transfer_id = it.id
      WHERE it.company_id = ${companyId}
        AND ${scopeSql}
        AND ${dateFilter}
        ${statusClause}
        ${searchCond}
      ORDER BY it.updated_at DESC, it.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows,
    }
  }

  async getExceptions(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const scopeSql = this.buildTransferScopeSql(ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ite.exception_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR it.transfer_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR sw.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR dw.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        exception_id: bigint
        exception_number: string
        transfer_id: bigint
        transfer_number: string
        source_warehouse_name: string
        destination_warehouse_name: string
        status: string
        quantity_expected: string
        quantity_actual: string
        quantity_discrepancy: string
        unit_cost: string | null
        created_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        ite.id AS exception_id,
        ite.exception_number,
        it.id AS transfer_id,
        it.transfer_number,
        sw.name AS source_warehouse_name,
        dw.name AS destination_warehouse_name,
        ite.status::text AS status,
        ite.quantity_expected::text AS quantity_expected,
        ite.quantity_actual::text AS quantity_actual,
        ite.quantity_discrepancy::text AS quantity_discrepancy,
        iti.unit_cost::text AS unit_cost,
        ite.created_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_transfer_exceptions ite
      JOIN inventory_transfers it ON it.id = ite.transfer_id
      JOIN inventory_transfer_items iti ON iti.id = ite.transfer_item_id
      JOIN warehouses sw ON sw.id = it.source_warehouse_id
      JOIN warehouses dw ON dw.id = it.destination_warehouse_id
      WHERE it.company_id = ${companyId}
        AND ${scopeSql}
        ${searchCond}
      ORDER BY ite.created_at DESC, ite.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        exception_id: r.exception_id.toString(),
        exception_number: r.exception_number,
        transfer_id: r.transfer_id.toString(),
        transfer_number: r.transfer_number,
        source_warehouse_name: r.source_warehouse_name,
        destination_warehouse_name: r.destination_warehouse_name,
        status: r.status,
        quantity_expected: r.quantity_expected,
        quantity_actual: r.quantity_actual,
        quantity_discrepancy: r.quantity_discrepancy,
        loss_valuation:
          r.unit_cost !== null
            ? String(Math.abs(Number(r.quantity_discrepancy)) * Number(r.unit_cost))
            : null,
        created_at: r.created_at.toISOString(),
      })),
    }
  }
}

export const dashboardTransfersRepository = new DashboardTransfersRepository()
