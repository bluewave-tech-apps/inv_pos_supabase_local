/**
 * PostgreSQL CTE Repository for Executive Overview APIs
 * Feature: 021-company-dashboard-api (T018)
 * @module modules/dashboard/repositories/dashboard-overview.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  AttentionAlertDTO,
  DashboardRequestContext,
} from '../types/dashboard.types'
import {
  buildBranchScopeSql,
  buildDateRangeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'

export interface OverviewRawKpis {
  products: {
    total: number
    active: number
    inactive: number
    draft: number
    awaiting_approval: number
  }
  inventory: {
    total_on_hand: string
    available_quantity: string
    reserved_quantity: string
    low_stock_count: number
    out_of_stock_count: number
    stock_valuation: string
    incoming_stock_quantity: string
  }
  purchasing: {
    total_orders: number
    pending_approval: number
    approved_awaiting_delivery: number
    partially_received: number
    overdue: number
  }
  pos: {
    open_terminals: number
    active_register_sessions: number
    active_employee_shifts: number
    sessions_awaiting_closure: number
    cash_reconciliation_discrepancies: number
  }
  stock_count: {
    active_counts: number
    pending_review: number
    awaiting_approval: number
    items_with_variances: number
    recounts_required: number
  }
}

export interface OverviewActivityItem {
  id: string
  domain: string
  event_type: string
  reference: string
  description: string
  branch_id: string | null
  warehouse_id: string | null
  occurred_at: string
}

export interface OverviewTrendPoint {
  bucket_date: string
  sales_count: number
  sales_total: string | null
  currency_code: string | null
  purchase_orders_count: number
  purchase_orders_total: string | null
  inventory_movements_count: number
  transfers_count: number
}

export class DashboardOverviewRepository {
  async getKpis(ctx: DashboardRequestContext): Promise<OverviewRawKpis> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const brScopePos = buildBranchScopeSql('t.branch_id', ctx)
    const brScopeReg = buildBranchScopeSql('rs.branch_id', ctx)
    const brScopeShift = buildBranchScopeSql('sh.branch_id', ctx)
    const whScopeCount = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const poDateFilter = buildDateRangeSql('po.order_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
    const regDateFilter = buildDateRangeSql('rs.opened_at', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)

    const [prodRows, invRows, incomingRows, poRows, posRows, scRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total: bigint
          active: bigint
          inactive: bigint
          draft: bigint
          awaiting_approval: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total,
          COUNT(*) FILTER (WHERE p.status = 'ACTIVE')::bigint AS active,
          COUNT(*) FILTER (WHERE p.status = 'INACTIVE')::bigint AS inactive,
          COUNT(*) FILTER (WHERE p.status = 'DRAFT')::bigint AS draft,
          COUNT(*) FILTER (WHERE p.status = 'PENDING_APPROVAL')::bigint AS awaiting_approval
        FROM products p
        WHERE p.company_id = ${companyId}
          AND p.deleted_at IS NULL
      `),

      prisma.$queryRaw<
        Array<{
          total_on_hand: string
          available_quantity: string
          reserved_quantity: string
          low_stock_count: bigint
          out_of_stock_count: bigint
          stock_valuation: string
        }>
      >(Prisma.sql`
        WITH item_wh AS (
          SELECT
            sb.inventory_item_id,
            sb.warehouse_id,
            SUM(sb.quantity_on_hand) AS on_hand,
            SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) AS avail_qty,
            SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END) AS reserved_qty
          FROM stock_balances sb
          JOIN warehouses w ON w.id = sb.warehouse_id
          WHERE sb.company_id = ${companyId}
            AND ${excludeVirtualTransitSql('w')}
            AND ${whScopeSb}
          GROUP BY sb.inventory_item_id, sb.warehouse_id
        ),
        latest_cost AS (
          SELECT DISTINCT ON (ile.inventory_item_id)
            ile.inventory_item_id,
            ile.unit_cost
          FROM inventory_ledger_entries ile
          WHERE ile.company_id = ${companyId}
            AND ile.unit_cost IS NOT NULL
          ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
        ),
        with_policy AS (
          SELECT
            iw.inventory_item_id,
            iw.warehouse_id,
            iw.on_hand,
            iw.avail_qty,
            iw.reserved_qty,
            COALESCE(wh_pol.reorder_point, co_pol.reorder_point, 0) AS threshold,
            COALESCE(lc.unit_cost, 0) AS unit_cost
          FROM item_wh iw
          LEFT JOIN inventory_reorder_policies wh_pol
            ON wh_pol.company_id = ${companyId}
            AND wh_pol.inventory_item_id = iw.inventory_item_id
            AND wh_pol.warehouse_id = iw.warehouse_id
            AND wh_pol.is_active = TRUE
          LEFT JOIN inventory_reorder_policies co_pol
            ON co_pol.company_id = ${companyId}
            AND co_pol.inventory_item_id = iw.inventory_item_id
            AND co_pol.warehouse_id IS NULL
            AND co_pol.is_active = TRUE
          LEFT JOIN latest_cost lc
            ON lc.inventory_item_id = iw.inventory_item_id
        )
        SELECT
          COALESCE(SUM(on_hand), 0)::text AS total_on_hand,
          COALESCE(SUM(avail_qty), 0)::text AS available_quantity,
          COALESCE(SUM(reserved_qty), 0)::text AS reserved_quantity,
          COUNT(*) FILTER (WHERE avail_qty > 0 AND threshold > 0 AND avail_qty <= threshold)::bigint AS low_stock_count,
          COUNT(*) FILTER (WHERE avail_qty <= 0)::bigint AS out_of_stock_count,
          COALESCE(SUM(GREATEST(0, on_hand) * unit_cost), 0)::text AS stock_valuation
        FROM with_policy
      `),

      prisma.$queryRaw<Array<{ incoming_qty: string }>>(Prisma.sql`
        SELECT
          COALESCE(SUM(GREATEST(0, pol.remaining_base_quantity)), 0)::text AS incoming_qty
        FROM purchase_order_lines pol
        JOIN purchase_orders po ON po.id = pol.purchase_order_id
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
          AND pol.remaining_base_quantity > 0
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePo}
      `),

      prisma.$queryRaw<
        Array<{
          total_orders: bigint
          pending_approval: bigint
          approved_awaiting_delivery: bigint
          partially_received: bigint
          overdue: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_orders,
          COUNT(*) FILTER (WHERE po.status = 'PENDING_APPROVAL')::bigint AS pending_approval,
          COUNT(*) FILTER (WHERE po.status = 'APPROVED')::bigint AS approved_awaiting_delivery,
          COUNT(*) FILTER (WHERE po.status = 'PARTIALLY_RECEIVED')::bigint AS partially_received,
          COUNT(*) FILTER (
            WHERE po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
              AND po.expected_delivery_date IS NOT NULL
              AND po.expected_delivery_date < CURRENT_DATE
          )::bigint AS overdue
        FROM purchase_orders po
        WHERE po.company_id = ${companyId}
          AND ${whScopePo}
          AND ${poDateFilter}
      `),

      prisma.$queryRaw<
        Array<{
          open_terminals: bigint
          active_register_sessions: bigint
          active_employee_shifts: bigint
          sessions_awaiting_closure: bigint
          cash_discrepancies: bigint
        }>
      >(Prisma.sql`
        SELECT
          (
            SELECT COUNT(*)::bigint
            FROM pos_terminals t
            WHERE t.company_id = ${companyId}
              AND t.status = 'ACTIVE'
              AND t.is_active = TRUE
              AND t.deleted_at IS NULL
              AND ${brScopePos}
          ) AS open_terminals,
          (
            SELECT COUNT(*)::bigint
            FROM pos_register_sessions rs
            WHERE rs.company_id = ${companyId}
              AND rs.status = 'OPEN'
              AND ${brScopeReg}
          ) AS active_register_sessions,
          (
            SELECT COUNT(*)::bigint
            FROM pos_employee_shifts sh
            WHERE sh.company_id = ${companyId}
              AND sh.status = 'ACTIVE'
              AND ${brScopeShift}
          ) AS active_employee_shifts,
          (
            SELECT COUNT(*)::bigint
            FROM pos_register_sessions rs
            WHERE rs.company_id = ${companyId}
              AND rs.status IN ('CLOSING', 'PENDING_VARIANCE_APPROVAL')
              AND ${brScopeReg}
          ) AS sessions_awaiting_closure,
          (
            SELECT COUNT(*)::bigint
            FROM pos_register_sessions rs
            WHERE rs.company_id = ${companyId}
              AND rs.cash_variance IS NOT NULL
              AND rs.cash_variance <> 0
              AND rs.status IN ('CLOSED', 'PENDING_VARIANCE_APPROVAL', 'FORCE_CLOSED')
              AND ${brScopeReg}
              AND ${regDateFilter}
          ) AS cash_discrepancies
      `),

      prisma.$queryRaw<
        Array<{
          active_counts: bigint
          pending_review: bigint
          awaiting_approval: bigint
          items_with_variances: bigint
          recounts_required: bigint
        }>
      >(Prisma.sql`
        WITH scoped_sessions AS (
          SELECT ics.id, ics.status
          FROM inventory_count_sessions ics
          JOIN warehouses w ON w.id = ics.warehouse_id
          WHERE ics.company_id = ${companyId}
            AND ${excludeVirtualTransitSql('w')}
            AND ${whScopeCount}
        )
        SELECT
          COUNT(*) FILTER (WHERE status IN ('RELEASED', 'IN_PROGRESS', 'PAUSED'))::bigint AS active_counts,
          COUNT(*) FILTER (WHERE status IN ('COUNT_COMPLETED', 'UNDER_REVIEW'))::bigint AS pending_review,
          COUNT(*) FILTER (WHERE status = 'PENDING_APPROVAL')::bigint AS awaiting_approval,
          COALESCE((
            SELECT COUNT(*)::bigint
            FROM inventory_count_variances v
            JOIN scoped_sessions ss ON ss.id = v.count_session_id
            WHERE v.variance_quantity <> 0
              AND ss.status NOT IN ('CANCELLED', 'REJECTED')
          ), 0) AS items_with_variances,
          COALESCE((
            SELECT COUNT(*)::bigint
            FROM inventory_count_variances v
            JOIN scoped_sessions ss ON ss.id = v.count_session_id
            WHERE v.requires_recount = TRUE
              AND v.recount_status::text IN ('NONE', 'REQUESTED', 'IN_PROGRESS')
              AND ss.status NOT IN ('CANCELLED', 'REJECTED', 'CLOSED', 'POSTED')
          ), 0) AS recounts_required
        FROM scoped_sessions
      `),
    ])

    const prod = prodRows[0]
    const inv = invRows[0]
    const inc = incomingRows[0]
    const po = poRows[0]
    const pos = posRows[0]
    const sc = scRows[0]

    return {
      products: {
        total: Number(prod?.total ?? 0),
        active: Number(prod?.active ?? 0),
        inactive: Number(prod?.inactive ?? 0),
        draft: Number(prod?.draft ?? 0),
        awaiting_approval: Number(prod?.awaiting_approval ?? 0),
      },
      inventory: {
        total_on_hand: inv?.total_on_hand ?? '0',
        available_quantity: inv?.available_quantity ?? '0',
        reserved_quantity: inv?.reserved_quantity ?? '0',
        low_stock_count: Number(inv?.low_stock_count ?? 0),
        out_of_stock_count: Number(inv?.out_of_stock_count ?? 0),
        stock_valuation: inv?.stock_valuation ?? '0',
        incoming_stock_quantity: inc?.incoming_qty ?? '0',
      },
      purchasing: {
        total_orders: Number(po?.total_orders ?? 0),
        pending_approval: Number(po?.pending_approval ?? 0),
        approved_awaiting_delivery: Number(po?.approved_awaiting_delivery ?? 0),
        partially_received: Number(po?.partially_received ?? 0),
        overdue: Number(po?.overdue ?? 0),
      },
      pos: {
        open_terminals: Number(pos?.open_terminals ?? 0),
        active_register_sessions: Number(pos?.active_register_sessions ?? 0),
        active_employee_shifts: Number(pos?.active_employee_shifts ?? 0),
        sessions_awaiting_closure: Number(pos?.sessions_awaiting_closure ?? 0),
        cash_reconciliation_discrepancies: Number(pos?.cash_discrepancies ?? 0),
      },
      stock_count: {
        active_counts: Number(sc?.active_counts ?? 0),
        pending_review: Number(sc?.pending_review ?? 0),
        awaiting_approval: Number(sc?.awaiting_approval ?? 0),
        items_with_variances: Number(sc?.items_with_variances ?? 0),
        recounts_required: Number(sc?.recounts_required ?? 0),
      },
    }
  }

  async getAttentionAlerts(
    ctx: DashboardRequestContext,
    limit = 100,
  ): Promise<AttentionAlertDTO[]> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const whScopePr = buildWarehouseScopeSql('pr.warehouse_id', 'pr.branch_id', ctx)
    const brScopeReg = buildBranchScopeSql('rs.branch_id', ctx)
    const whScopeCount = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const whScopeTransfer = buildWarehouseScopeSql('it.source_warehouse_id', 'sw.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'occurred_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (reference ILIKE ${`%${ctx.requestedFilters.search}%`} OR description ILIKE ${`%${ctx.requestedFilters.search}%`} OR domain ILIKE ${`%${ctx.requestedFilters.search}%`} OR event_type ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        id: string
        alert_type: AttentionAlertDTO['alert_type']
        severity: AttentionAlertDTO['severity']
        title: string
        description: string
        related_entity_type: string
        related_entity_id: string
        branch_id: bigint | null
        branch_name: string | null
        warehouse_id: bigint | null
        warehouse_name: string | null
        created_at: Date
        navigation_target: string
        required_permission: AttentionAlertDTO['required_permission']
      }>
    >(Prisma.sql`
      WITH stock_agg AS (
        SELECT
          sb.inventory_item_id,
          sb.warehouse_id,
          w.name AS warehouse_name,
          w.branch_id,
          b.name AS branch_name,
          ii.inventory_code,
          p.name AS product_name,
          SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) AS avail_qty,
          COALESCE(wh_pol.reorder_point, co_pol.reorder_point, 0) AS threshold,
          MAX(sb.updated_at) AS last_updated
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        JOIN branches b ON b.id = w.branch_id
        JOIN inventory_items ii ON ii.id = sb.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        JOIN products p ON p.id = pv.product_id
        LEFT JOIN inventory_reorder_policies wh_pol
          ON wh_pol.company_id = ${companyId}
          AND wh_pol.inventory_item_id = sb.inventory_item_id
          AND wh_pol.warehouse_id = sb.warehouse_id
          AND wh_pol.is_active = TRUE
        LEFT JOIN inventory_reorder_policies co_pol
          ON co_pol.company_id = ${companyId}
          AND co_pol.inventory_item_id = sb.inventory_item_id
          AND co_pol.warehouse_id IS NULL
          AND co_pol.is_active = TRUE
        WHERE sb.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
        GROUP BY sb.inventory_item_id, sb.warehouse_id, w.name, w.branch_id, b.name, ii.inventory_code, p.name, wh_pol.reorder_point, co_pol.reorder_point
      ),
      all_alerts AS (
        -- 1. Out of stock
        SELECT
          'oos:' || inventory_item_id::text || ':' || warehouse_id::text AS id,
          'OUT_OF_STOCK'::text AS alert_type,
          'CRITICAL'::text AS severity,
          'Out of Stock: ' || product_name AS title,
          'SKU ' || inventory_code || ' has 0 available units in ' || warehouse_name AS description,
          'INVENTORY_ITEM'::text AS related_entity_type,
          inventory_item_id::text AS related_entity_id,
          branch_id,
          branch_name,
          warehouse_id,
          warehouse_name,
          last_updated AS created_at,
          '/?tab=inventory&view=out-of-stock&warehouse_id=' || warehouse_id::text AS navigation_target,
          'dashboard.inventory.out_of_stock.view'::text AS required_permission
        FROM stock_agg
        WHERE avail_qty <= 0

        UNION ALL
        -- 2. Critical low stock
        SELECT
          'low:' || inventory_item_id::text || ':' || warehouse_id::text AS id,
          'CRITICAL_LOW_STOCK'::text AS alert_type,
          'HIGH'::text AS severity,
          'Low Stock: ' || product_name AS title,
          'Available ' || avail_qty::text || ' <= reorder threshold ' || threshold::text || ' in ' || warehouse_name AS description,
          'INVENTORY_ITEM'::text AS related_entity_type,
          inventory_item_id::text AS related_entity_id,
          branch_id,
          branch_name,
          warehouse_id,
          warehouse_name,
          last_updated AS created_at,
          '/?tab=inventory&view=low-stock&warehouse_id=' || warehouse_id::text AS navigation_target,
          'dashboard.inventory.low_stock.view'::text AS required_permission
        FROM stock_agg
        WHERE avail_qty > 0 AND threshold > 0 AND avail_qty <= threshold

        UNION ALL
        -- 3. Overdue PO
        SELECT
          'po-overdue:' || po.id::text AS id,
          'OVERDUE_PURCHASE_ORDER'::text AS alert_type,
          'HIGH'::text AS severity,
          'Overdue PO ' || po.po_number AS title,
          'Expected delivery ' || po.expected_delivery_date::text || ' has passed' AS description,
          'PURCHASE_ORDER'::text AS related_entity_type,
          po.id::text AS related_entity_id,
          po.branch_id,
          b.name AS branch_name,
          po.warehouse_id,
          w.name AS warehouse_name,
          po.updated_at AS created_at,
          '/?tab=purchasing&view=overdue' AS navigation_target,
          'dashboard.purchasing.overdue.view'::text AS required_permission
        FROM purchase_orders po
        JOIN branches b ON b.id = po.branch_id
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
          AND po.expected_delivery_date IS NOT NULL
          AND po.expected_delivery_date < CURRENT_DATE
          AND ${whScopePo}

        UNION ALL
        -- 4. Receiving Discrepancies
        SELECT
          'recv-disc:' || prl.id::text AS id,
          'RECEIVING_DISCREPANCY'::text AS alert_type,
          'MEDIUM'::text AS severity,
          'Receiving Discrepancy on ' || pr.receipt_number AS title,
          'Damaged/rejected/quarantined units recorded during receipt' AS description,
          'PURCHASE_RECEIPT'::text AS related_entity_type,
          pr.id::text AS related_entity_id,
          pr.branch_id,
          b.name AS branch_name,
          pr.warehouse_id,
          w.name AS warehouse_name,
          prl.updated_at AS created_at,
          '/?tab=receiving&view=discrepancies' AS navigation_target,
          'dashboard.receiving.discrepancies.view'::text AS required_permission
        FROM purchase_receipt_lines prl
        JOIN purchase_receipts pr ON pr.id = prl.purchase_receipt_id
        JOIN branches b ON b.id = pr.branch_id
        JOIN warehouses w ON w.id = pr.warehouse_id
        WHERE pr.company_id = ${companyId}
          AND (prl.rejected_base_quantity > 0 OR prl.damaged_stock_base_quantity > 0 OR prl.damaged_rejected_base_quantity > 0 OR prl.quarantine_base_quantity > 0)
          AND ${whScopePr}

        UNION ALL
        -- 5. POS sessions awaiting closure
        SELECT
          'pos-close:' || rs.id::text AS id,
          'POS_SESSION_AWAITING_CLOSURE'::text AS alert_type,
          'MEDIUM'::text AS severity,
          'Register Session #' || rs.id::text || ' Awaiting Closure' AS title,
          'Status: ' || rs.status::text AS description,
          'POS_REGISTER_SESSION'::text AS related_entity_type,
          rs.id::text AS related_entity_id,
          rs.branch_id,
          b.name AS branch_name,
          NULL::bigint AS warehouse_id,
          NULL::text AS warehouse_name,
          rs.updated_at AS created_at,
          '/?tab=pos&view=awaiting-close' AS navigation_target,
          'dashboard.pos.sessions.view'::text AS required_permission
        FROM pos_register_sessions rs
        JOIN branches b ON b.id = rs.branch_id
        WHERE rs.company_id = ${companyId}
          AND rs.status IN ('CLOSING', 'PENDING_VARIANCE_APPROVAL')
          AND ${brScopeReg}

        UNION ALL
        -- 6. Cash reconciliation discrepancies
        SELECT
          'cash-var:' || rs.id::text AS id,
          'CASH_RECONCILIATION_DISCREPANCY'::text AS alert_type,
          'CRITICAL'::text AS severity,
          'Cash Variance on Register Session #' || rs.id::text AS title,
          'Unresolved cash drawer variance requires review' AS description,
          'POS_REGISTER_SESSION'::text AS related_entity_type,
          rs.id::text AS related_entity_id,
          rs.branch_id,
          b.name AS branch_name,
          NULL::bigint AS warehouse_id,
          NULL::text AS warehouse_name,
          rs.updated_at AS created_at,
          '/?tab=pos&view=cash-variances' AS navigation_target,
          'dashboard.pos.cash_variance.view'::text AS required_permission
        FROM pos_register_sessions rs
        JOIN branches b ON b.id = rs.branch_id
        WHERE rs.company_id = ${companyId}
          AND rs.cash_variance IS NOT NULL
          AND rs.cash_variance <> 0
          AND COALESCE(rs.variance_approved, FALSE) = FALSE
          AND ${brScopeReg}

        UNION ALL
        -- 7. Overdue stock count
        SELECT
          'sc-overdue:' || ics.id::text AS id,
          'OVERDUE_STOCK_COUNT'::text AS alert_type,
          'HIGH'::text AS severity,
          'Overdue Stock Count ' || ics.session_number AS title,
          'Scheduled end date passed while count remains ' || ics.status::text AS description,
          'STOCK_COUNT_SESSION'::text AS related_entity_type,
          ics.id::text AS related_entity_id,
          w.branch_id,
          b.name AS branch_name,
          ics.warehouse_id,
          w.name AS warehouse_name,
          ics.updated_at AS created_at,
          '/?tab=stock-count&view=active' AS navigation_target,
          'dashboard.stock_count.active.view'::text AS required_permission
        FROM inventory_count_sessions ics
        JOIN warehouses w ON w.id = ics.warehouse_id
        JOIN branches b ON b.id = w.branch_id
        WHERE ics.company_id = ${companyId}
          AND ics.status IN ('SCHEDULED', 'RELEASED', 'IN_PROGRESS', 'PAUSED')
          AND ics.scheduled_end_date IS NOT NULL
          AND ics.scheduled_end_date < NOW()
          AND ${whScopeCount}

        UNION ALL
        -- 8. Stock count variance awaiting approval
        SELECT
          'sc-var-appr:' || ics.id::text AS id,
          'STOCK_COUNT_VARIANCE_APPROVAL'::text AS alert_type,
          'HIGH'::text AS severity,
          'Stock Count ' || ics.session_number || ' Awaiting Approval' AS title,
          'Discrepant items require supervisor approval' AS description,
          'STOCK_COUNT_SESSION'::text AS related_entity_type,
          ics.id::text AS related_entity_id,
          w.branch_id,
          b.name AS branch_name,
          ics.warehouse_id,
          w.name AS warehouse_name,
          ics.updated_at AS created_at,
          '/?tab=stock-count&view=awaiting-approval' AS navigation_target,
          'dashboard.stock_count.approvals.view'::text AS required_permission
        FROM inventory_count_sessions ics
        JOIN warehouses w ON w.id = ics.warehouse_id
        JOIN branches b ON b.id = w.branch_id
        WHERE ics.company_id = ${companyId}
          AND ics.status = 'PENDING_APPROVAL'
          AND ${whScopeCount}

        UNION ALL
        -- 9. Transfer exceptions
        SELECT
          'tr-exc:' || ite.id::text AS id,
          'TRANSFER_EXCEPTION'::text AS alert_type,
          'HIGH'::text AS severity,
          'Transfer Exception ' || ite.exception_number AS title,
          'Discrepancy on transfer ' || it.transfer_number || ' (' || ite.quantity_discrepancy::text || ' units)' AS description,
          'WAREHOUSE_TRANSFER'::text AS related_entity_type,
          it.id::text AS related_entity_id,
          sw.branch_id,
          b.name AS branch_name,
          it.source_warehouse_id AS warehouse_id,
          sw.name AS warehouse_name,
          ite.created_at,
          '/?tab=transfers&view=exceptions' AS navigation_target,
          'dashboard.transfers.exceptions.view'::text AS required_permission
        FROM inventory_transfer_exceptions ite
        JOIN inventory_transfers it ON it.id = ite.transfer_id
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        JOIN branches b ON b.id = sw.branch_id
        WHERE it.company_id = ${companyId}
          AND ite.status IN ('OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED')
          AND ${whScopeTransfer}
      )
      SELECT *
      FROM all_alerts
      ORDER BY
        CASE severity
          WHEN 'CRITICAL' THEN 1
          WHEN 'HIGH' THEN 2
          WHEN 'MEDIUM' THEN 3
          ELSE 4
        END ASC,
        created_at DESC
      LIMIT ${limit}
    `)

    return rows.map((r) => ({
      id: r.id,
      alert_type: r.alert_type,
      severity: r.severity,
      title: r.title,
      description: r.description,
      related_entity_type: r.related_entity_type,
      related_entity_id: r.related_entity_id,
      branch_id: r.branch_id ? r.branch_id.toString() : null,
      branch_name: r.branch_name,
      warehouse_id: r.warehouse_id ? r.warehouse_id.toString() : null,
      warehouse_name: r.warehouse_name,
      created_at: r.created_at.toISOString(),
      navigation_target: r.navigation_target,
      required_permission: r.required_permission,
    }))
  }

  async getRecentActivity(
    ctx: DashboardRequestContext,
    limit: number,
    offset: number,
  ): Promise<{ items: OverviewActivityItem[]; total: number }> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeTx = buildWarehouseScopeSql('tx.warehouse_id', 'w.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const brScopeReg = buildBranchScopeSql('rs.branch_id', ctx)
    const whScopeCount = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const whScopeTransfer = buildWarehouseScopeSql('it.source_warehouse_id', 'sw.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'occurred_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (reference ILIKE ${`%${ctx.requestedFilters.search}%`} OR description ILIKE ${`%${ctx.requestedFilters.search}%`} OR domain ILIKE ${`%${ctx.requestedFilters.search}%`} OR event_type ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        id: string
        domain: string
        event_type: string
        reference: string
        description: string
        branch_id: bigint | null
        warehouse_id: bigint | null
        occurred_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH activity_union AS (
        SELECT
          'inv-tx:' || tx.id::text AS id,
          'inventory'::text AS domain,
          tx.transaction_type::text AS event_type,
          tx.transaction_number AS reference,
          'Inventory transaction (' || tx.status::text || ')' AS description,
          w.branch_id,
          tx.warehouse_id,
          tx.transaction_date AS occurred_at
        FROM inventory_transactions tx
        JOIN warehouses w ON w.id = tx.warehouse_id
        WHERE tx.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeTx}

        UNION ALL
        SELECT
          'po:' || po.id::text AS id,
          'purchasing'::text AS domain,
          'PO_' || po.status::text AS event_type,
          po.po_number AS reference,
          'Purchase order status: ' || po.status::text AS description,
          po.branch_id,
          po.warehouse_id,
          po.updated_at AS occurred_at
        FROM purchase_orders po
        WHERE po.company_id = ${companyId}
          AND ${whScopePo}

        UNION ALL
        SELECT
          'pos-reg:' || rs.id::text AS id,
          'pos'::text AS domain,
          'REGISTER_' || rs.status::text AS event_type,
          'REG-' || rs.id::text AS reference,
          'Register session ' || rs.status::text AS description,
          rs.branch_id,
          NULL::bigint AS warehouse_id,
          rs.updated_at AS occurred_at
        FROM pos_register_sessions rs
        WHERE rs.company_id = ${companyId}
          AND ${brScopeReg}

        UNION ALL
        SELECT
          'sc:' || ics.id::text AS id,
          'stock_count'::text AS domain,
          'COUNT_' || ics.status::text AS event_type,
          ics.session_number AS reference,
          'Stock count session ' || ics.status::text AS description,
          w.branch_id,
          ics.warehouse_id,
          ics.updated_at AS occurred_at
        FROM inventory_count_sessions ics
        JOIN warehouses w ON w.id = ics.warehouse_id
        WHERE ics.company_id = ${companyId}
          AND ${whScopeCount}

        UNION ALL
        SELECT
          'tr:' || it.id::text AS id,
          'transfers'::text AS domain,
          'TRANSFER_' || it.status::text AS event_type,
          it.transfer_number AS reference,
          'Warehouse transfer ' || it.status::text AS description,
          sw.branch_id,
          it.source_warehouse_id AS warehouse_id,
          it.updated_at AS occurred_at
        FROM inventory_transfers it
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        WHERE it.company_id = ${companyId}
          AND ${whScopeTransfer}
      ),
      counted AS (
        SELECT *, COUNT(*) OVER()::bigint AS total_count
        FROM activity_union
        WHERE ${dateFilter}
        ${searchCond}
      )
      SELECT *
      FROM counted
      ORDER BY occurred_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    const total = Number(rows[0]?.total_count ?? 0)
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        domain: r.domain,
        event_type: r.event_type,
        reference: r.reference,
        description: r.description,
        branch_id: r.branch_id ? r.branch_id.toString() : null,
        warehouse_id: r.warehouse_id ? r.warehouse_id.toString() : null,
        occurred_at: r.occurred_at.toISOString(),
      })),
    }
  }

  async getTrends(
    ctx: DashboardRequestContext,
    dateFrom: string,
    dateTo: string,
    includeFinancials: boolean,
  ): Promise<OverviewTrendPoint[]> {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSi = buildBranchScopeSql('si.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const whScopeIle = buildWarehouseScopeSql('ile.warehouse_id', 'w.branch_id', ctx)
    const whScopeTr = buildWarehouseScopeSql('it.source_warehouse_id', 'sw.branch_id', ctx)

    const rows = await prisma.$queryRaw<
      Array<{
        bucket_date: Date
        sales_count: bigint
        sales_total: string
        purchase_orders_count: bigint
        purchase_orders_total: string
        inventory_movements_count: bigint
        transfers_count: bigint
      }>
    >(Prisma.sql`
      WITH date_series AS (
        SELECT generate_series(${dateFrom}::date, ${dateTo}::date, interval '1 day')::date AS bucket_date
      ),
      sales_daily AS (
        SELECT
          si.invoice_date AS d,
          COUNT(*)::bigint AS cnt,
          COALESCE(SUM(si.grand_total * COALESCE(si.exchange_rate, 1)), 0)::text AS total
        FROM sales_invoices si
        WHERE si.company_id = ${companyId}
          AND si.status = 'POSTED'
          AND si.invoice_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
          AND ${brScopeSi}
        GROUP BY si.invoice_date
      ),
      po_daily AS (
        SELECT
          po.order_date AS d,
          COUNT(*)::bigint AS cnt,
          COALESCE(SUM(po.grand_total * COALESCE(po.exchange_rate, 1)), 0)::text AS total
        FROM purchase_orders po
        WHERE po.company_id = ${companyId}
          AND po.status <> 'CANCELLED'
          AND po.order_date BETWEEN ${dateFrom}::date AND ${dateTo}::date
          AND ${whScopePo}
        GROUP BY po.order_date
      ),
      inv_daily AS (
        SELECT
          (ile.transaction_date AT TIME ZONE 'UTC')::date AS d,
          COUNT(*)::bigint AS cnt
        FROM inventory_ledger_entries ile
        JOIN warehouses w ON w.id = ile.warehouse_id
        WHERE ile.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ile.transaction_date >= (${dateFrom}::date)::timestamptz
          AND ile.transaction_date < ((${dateTo}::date + INTERVAL '1 day'))::timestamptz
          AND ${whScopeIle}
        GROUP BY (ile.transaction_date AT TIME ZONE 'UTC')::date
      ),
      tr_daily AS (
        SELECT
          (it.created_at AT TIME ZONE 'UTC')::date AS d,
          COUNT(*)::bigint AS cnt
        FROM inventory_transfers it
        JOIN warehouses sw ON sw.id = it.source_warehouse_id
        WHERE it.company_id = ${companyId}
          AND it.created_at >= (${dateFrom}::date)::timestamptz
          AND it.created_at < ((${dateTo}::date + INTERVAL '1 day'))::timestamptz
          AND ${whScopeTr}
        GROUP BY (it.created_at AT TIME ZONE 'UTC')::date
      )
      SELECT
        ds.bucket_date,
        COALESCE(sd.cnt, 0)::bigint AS sales_count,
        COALESCE(sd.total, '0') AS sales_total,
        COALESCE(pd.cnt, 0)::bigint AS purchase_orders_count,
        COALESCE(pd.total, '0') AS purchase_orders_total,
        COALESCE(id.cnt, 0)::bigint AS inventory_movements_count,
        COALESCE(td.cnt, 0)::bigint AS transfers_count
      FROM date_series ds
      LEFT JOIN sales_daily sd ON sd.d = ds.bucket_date
      LEFT JOIN po_daily pd ON pd.d = ds.bucket_date
      LEFT JOIN inv_daily id ON id.d = ds.bucket_date
      LEFT JOIN tr_daily td ON td.d = ds.bucket_date
      ORDER BY ds.bucket_date ASC
    `)

    return rows.map((r) => ({
      bucket_date: r.bucket_date.toISOString().slice(0, 10),
      sales_count: Number(r.sales_count),
      sales_total: includeFinancials ? r.sales_total : null,
      currency_code: null,
      purchase_orders_count: Number(r.purchase_orders_count),
      purchase_orders_total: includeFinancials ? r.purchase_orders_total : null,
      inventory_movements_count: Number(r.inventory_movements_count),
      transfers_count: Number(r.transfers_count),
    }))
  }
}

export const dashboardOverviewRepository = new DashboardOverviewRepository()
