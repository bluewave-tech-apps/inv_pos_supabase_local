/**
 * PostgreSQL CTE Repository for all 8 Stock Count Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T100)
 * @module modules/dashboard/repositories/dashboard-stock-count.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardRequestContext,
  StockCountDetailDTO,
} from '../types/dashboard.types'
import {
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'
import { DashboardNotFoundError } from '../utils/dashboard-errors'

export class DashboardStockCountRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const whScopeLock = buildWarehouseScopeSql('l.warehouse_id', 'w.branch_id', ctx)

    const [sessionRows, varRows, lockRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_sessions: bigint
          planned: bigint
          active: bigint
          awaiting_review: bigint
          awaiting_approval: bigint
          approved_or_posted: bigint
          recount_required_sessions: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_sessions,
          COUNT(*) FILTER (WHERE ics.status IN ('DRAFT', 'SCHEDULED'))::bigint AS planned,
          COUNT(*) FILTER (WHERE ics.status IN ('RELEASED', 'IN_PROGRESS', 'PAUSED'))::bigint AS active,
          COUNT(*) FILTER (WHERE ics.status IN ('COUNT_COMPLETED', 'UNDER_REVIEW'))::bigint AS awaiting_review,
          COUNT(*) FILTER (WHERE ics.status = 'PENDING_APPROVAL')::bigint AS awaiting_approval,
          COUNT(*) FILTER (WHERE ics.status IN ('APPROVED', 'POSTED', 'CLOSED'))::bigint AS approved_or_posted,
          COUNT(*) FILTER (WHERE ics.status = 'RECOUNT_REQUIRED')::bigint AS recount_required_sessions
        FROM inventory_count_sessions ics
        JOIN warehouses w ON w.id = ics.warehouse_id
        WHERE ics.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScope}
      `),

      prisma.$queryRaw<
        Array<{
          open_variance_items: bigint
          approved_variance_value: string
          unapproved_variance_value: string
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*) FILTER (WHERE v.variance_quantity <> 0 AND ics.status NOT IN ('CANCELLED', 'REJECTED'))::bigint AS open_variance_items,
          COALESCE(SUM(v.variance_value) FILTER (WHERE v.is_approved = TRUE AND ics.status IN ('APPROVED', 'POSTED', 'CLOSED')), 0)::text AS approved_variance_value,
          COALESCE(SUM(v.variance_value) FILTER (WHERE v.is_approved = FALSE AND ics.status NOT IN ('CANCELLED', 'REJECTED')), 0)::text AS unapproved_variance_value
        FROM inventory_count_variances v
        JOIN inventory_count_sessions ics ON ics.id = v.count_session_id
        JOIN warehouses w ON w.id = ics.warehouse_id
        WHERE ics.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScope}
      `),

      prisma.$queryRaw<
        Array<{
          active_locks: bigint
          hard_freeze_warehouses: bigint
          soft_lock_warehouses: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS active_locks,
          COUNT(DISTINCT l.warehouse_id) FILTER (WHERE l.lock_mode = 'HARD_FREEZE')::bigint AS hard_freeze_warehouses,
          COUNT(DISTINCT l.warehouse_id) FILTER (WHERE l.lock_mode = 'SOFT_LOCK')::bigint AS soft_lock_warehouses
        FROM inventory_count_operational_locks l
        JOIN warehouses w ON w.id = l.warehouse_id
        WHERE l.company_id = ${companyId}
          AND l.status = 'ACTIVE'
          AND ${whScopeLock}
      `),
    ])

    const s = sessionRows[0]
    const v = varRows[0]
    const l = lockRows[0]
    return {
      total_sessions: Number(s?.total_sessions ?? 0),
      planned: Number(s?.planned ?? 0),
      active: Number(s?.active ?? 0),
      awaiting_review: Number(s?.awaiting_review ?? 0),
      awaiting_approval: Number(s?.awaiting_approval ?? 0),
      approved_or_posted: Number(s?.approved_or_posted ?? 0),
      recount_required_sessions: Number(s?.recount_required_sessions ?? 0),
      open_variance_items: Number(v?.open_variance_items ?? 0),
      approved_variance_value: v?.approved_variance_value ?? '0',
      unapproved_variance_value: v?.unapproved_variance_value ?? '0',
      active_operational_locks: Number(l?.active_locks ?? 0),
      hard_freeze_warehouses: Number(l?.hard_freeze_warehouses ?? 0),
      soft_lock_warehouses: Number(l?.soft_lock_warehouses ?? 0),
    }
  }

  async listSessions(
    ctx: DashboardRequestContext,
    mode: 'ACTIVE' | 'PLANNED' | 'AWAITING_REVIEW' | 'AWAITING_APPROVAL',
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)

    const statusClause =
      mode === 'ACTIVE'
        ? Prisma.sql`AND ics.status IN ('RELEASED', 'IN_PROGRESS', 'PAUSED', 'RECOUNT_REQUIRED')`
        : mode === 'PLANNED'
          ? Prisma.sql`AND ics.status IN ('DRAFT', 'SCHEDULED')`
          : mode === 'AWAITING_REVIEW'
            ? Prisma.sql`AND ics.status IN ('COUNT_COMPLETED', 'UNDER_REVIEW')`
            : Prisma.sql`AND ics.status = 'PENDING_APPROVAL'`

    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ics.session_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR ics.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        count_id: string
        count_reference: string
        name: string
        count_type: string
        lock_mode: string
        status: string
        warehouse_id: bigint
        warehouse_name: string
        branch_id: bigint
        branch_name: string
        started_at: Date | null
        completed_at: Date | null
        total_eligible_items: bigint
        completed_eligible_items: bigint
        variance_count: bigint
        active_lock_count: bigint
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH snap_counts AS (
        SELECT count_session_id, COUNT(*)::bigint AS total_eligible
        FROM inventory_count_snapshot_items
        GROUP BY count_session_id
      ),
      distinct_entries AS (
        SELECT count_session_id, COUNT(DISTINCT snapshot_item_id)::bigint AS completed_eligible
        FROM inventory_count_entries
        WHERE snapshot_item_id IS NOT NULL
        GROUP BY count_session_id
      ),
      var_counts AS (
        SELECT count_session_id, COUNT(*) FILTER (WHERE variance_quantity <> 0)::bigint AS variance_cnt
        FROM inventory_count_variances
        GROUP BY count_session_id
      ),
      lock_counts AS (
        SELECT count_session_id, COUNT(*)::bigint AS active_locks
        FROM inventory_count_operational_locks
        WHERE status = 'ACTIVE'
        GROUP BY count_session_id
      )
      SELECT
        ics.id::text AS count_id,
        ics.session_number AS count_reference,
        ics.name,
        ics.count_type::text AS count_type,
        ics.lock_mode::text AS lock_mode,
        ics.status::text AS status,
        ics.warehouse_id,
        w.name AS warehouse_name,
        w.branch_id,
        b.name AS branch_name,
        ics.started_at,
        ics.completed_at,
        COALESCE(sc.total_eligible, 0)::bigint AS total_eligible_items,
        COALESCE(de.completed_eligible, 0)::bigint AS completed_eligible_items,
        COALESCE(vc.variance_cnt, 0)::bigint AS variance_count,
        COALESCE(lc.active_locks, 0)::bigint AS active_lock_count,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_count_sessions ics
      JOIN warehouses w ON w.id = ics.warehouse_id
      JOIN branches b ON b.id = w.branch_id
      LEFT JOIN snap_counts sc ON sc.count_session_id = ics.id
      LEFT JOIN distinct_entries de ON de.count_session_id = ics.id
      LEFT JOIN var_counts vc ON vc.count_session_id = ics.id
      LEFT JOIN lock_counts lc ON lc.count_session_id = ics.id
      WHERE ics.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScope}
        ${statusClause}
        ${searchCond}
      ORDER BY ics.updated_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => {
        const totalElig = Number(r.total_eligible_items)
        const compElig = Math.min(totalElig, Number(r.completed_eligible_items))
        return {
          count_id: r.count_id,
          count_reference: r.count_reference,
          name: r.name,
          count_type: r.count_type,
          lock_mode: r.lock_mode,
          status: r.status,
          warehouse_id: r.warehouse_id.toString(),
          warehouse_name: r.warehouse_name,
          branch_id: r.branch_id.toString(),
          branch_name: r.branch_name,
          started_at: r.started_at ? r.started_at.toISOString() : null,
          completed_at: r.completed_at ? r.completed_at.toISOString() : null,
          total_eligible_items: totalElig,
          completed_eligible_items: compElig,
          pending_items: Math.max(0, totalElig - compElig),
          progress_percent: totalElig === 0 ? 0 : Number(((compElig / totalElig) * 100).toFixed(2)),
          variance_count: Number(r.variance_count),
          has_active_lock: Number(r.active_lock_count) > 0,
        }
      }),
    }
  }

  async getVariances(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ics.session_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        variance_id: string
        count_id: string
        count_reference: string
        session_status: string
        warehouse_id: bigint
        warehouse_name: string
        inventory_item_id: bigint
        inventory_code: string
        product_name: string
        expected_quantity: string
        final_counted_quantity: string
        variance_quantity: string
        unit_cost: string
        variance_value: string
        requires_recount: boolean
        recount_status: string
        investigation_status: string
        is_approved: boolean
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        v.id::text AS variance_id,
        ics.id::text AS count_id,
        ics.session_number AS count_reference,
        ics.status::text AS session_status,
        ics.warehouse_id,
        w.name AS warehouse_name,
        v.inventory_item_id,
        ii.inventory_code,
        p.name AS product_name,
        v.expected_quantity::text AS expected_quantity,
        v.final_counted_quantity::text AS final_counted_quantity,
        v.variance_quantity::text AS variance_quantity,
        v.unit_cost::text AS unit_cost,
        v.variance_value::text AS variance_value,
        v.requires_recount,
        v.recount_status::text AS recount_status,
        v.investigation_status::text AS investigation_status,
        v.is_approved,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_count_variances v
      JOIN inventory_count_sessions ics ON ics.id = v.count_session_id
      JOIN warehouses w ON w.id = ics.warehouse_id
      JOIN inventory_items ii ON ii.id = v.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE ics.company_id = ${companyId}
        AND v.variance_quantity <> 0
        AND ics.status NOT IN ('CANCELLED', 'REJECTED')
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScope}
        ${searchCond}
      ORDER BY ABS(v.variance_value) DESC, v.updated_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        variance_id: r.variance_id,
        count_id: r.count_id,
        count_reference: r.count_reference,
        session_status: r.session_status,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        product_name: r.product_name,
        expected_quantity: r.expected_quantity,
        final_counted_quantity: r.final_counted_quantity,
        variance_quantity: r.variance_quantity,
        shortage_quantity: Number(r.variance_quantity) < 0 ? String(Math.abs(Number(r.variance_quantity))) : '0',
        surplus_quantity: Number(r.variance_quantity) > 0 ? r.variance_quantity : '0',
        unit_cost: r.unit_cost as string | null,
        variance_value: r.variance_value as string | null,
        requires_recount: r.requires_recount,
        recount_status: r.recount_status,
        investigation_status: r.investigation_status,
        is_approved: r.is_approved,
      })),
    }
  }

  async getRecounts(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ics.session_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        recount_id: string
        count_id: string
        count_reference: string
        warehouse_id: bigint
        warehouse_name: string
        round_number: number
        assignee_name: string
        recount_reason: string
        status: string
        inventory_code: string
        product_name: string
        created_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        r.id::text AS recount_id,
        ics.id::text AS count_id,
        ics.session_number AS count_reference,
        ics.warehouse_id,
        w.name AS warehouse_name,
        r.round_number,
        e.first_name || ' ' || e.last_name AS assignee_name,
        r.recount_reason,
        r.status::text AS status,
        ii.inventory_code,
        p.name AS product_name,
        r.created_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_count_recounts r
      JOIN inventory_count_sessions ics ON ics.id = r.count_session_id
      JOIN warehouses w ON w.id = ics.warehouse_id
      JOIN inventory_count_variances v ON v.id = r.variance_id
      JOIN inventory_items ii ON ii.id = v.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      JOIN products p ON p.id = pv.product_id
      JOIN employees e ON e.id = r.assignee_employee_id
      WHERE ics.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScope}
        ${searchCond}
      ORDER BY r.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        recount_id: r.recount_id,
        count_id: r.count_id,
        count_reference: r.count_reference,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        round_number: r.round_number,
        assignee_name: r.assignee_name,
        recount_reason: r.recount_reason,
        status: r.status,
        inventory_code: r.inventory_code,
        product_name: r.product_name,
        created_at: r.created_at.toISOString(),
      })),
    }
  }

  async getSessionDetail(
    ctx: DashboardRequestContext,
    countId: string,
  ): Promise<StockCountDetailDTO> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScope = buildWarehouseScopeSql('ics.warehouse_id', 'w.branch_id', ctx)

    const sessionRows = await prisma.$queryRaw<
      Array<{
        count_id: string
        count_reference: string
        name: string
        count_type: string
        lock_mode: string
        status: string
        is_blind_count: boolean
        warehouse_id: bigint
        warehouse_name: string
        branch_id: bigint
        branch_name: string
        started_at: Date | null
        completed_at: Date | null
      }>
    >(Prisma.sql`
      SELECT
        ics.id::text AS count_id,
        ics.session_number AS count_reference,
        ics.name,
        ics.count_type::text AS count_type,
        ics.lock_mode::text AS lock_mode,
        ics.status::text AS status,
        ics.is_blind_count,
        ics.warehouse_id,
        w.name AS warehouse_name,
        w.branch_id,
        b.name AS branch_name,
        ics.started_at,
        ics.completed_at
      FROM inventory_count_sessions ics
      JOIN warehouses w ON w.id = ics.warehouse_id
      JOIN branches b ON b.id = w.branch_id
      WHERE ics.id = ${countId}::uuid
        AND ics.company_id = ${companyId}
        AND ${whScope}
      LIMIT 1
    `)

    const s = sessionRows[0]
    if (!s) {
      throw new DashboardNotFoundError('Stock count session not found in your authorized scope')
    }

    const [eligRows, latestEntryRows, assigneeRows, varianceAgg, lockRows, posLinkRows] =
      await Promise.all([
        prisma.$queryRaw<Array<{ total_eligible: bigint }>>(Prisma.sql`
          SELECT COUNT(*)::bigint AS total_eligible
          FROM inventory_count_snapshot_items
          WHERE count_session_id = ${countId}::uuid
        `),
        prisma.$queryRaw<Array<{ completed_eligible: bigint }>>(Prisma.sql`
          WITH latest_entries AS (
            SELECT DISTINCT ON (e.snapshot_item_id)
              e.snapshot_item_id,
              e.round_number,
              e.physical_quantity
            FROM inventory_count_entries e
            WHERE e.count_session_id = ${countId}::uuid
              AND e.snapshot_item_id IS NOT NULL
            ORDER BY e.snapshot_item_id, e.round_number DESC, e.created_at DESC
          )
          SELECT COUNT(*)::bigint AS completed_eligible
          FROM latest_entries
        `),
        prisma.$queryRaw<Array<{ employee_id: bigint; name: string }>>(Prisma.sql`
          SELECT DISTINCT
            a.assignee_employee_id AS employee_id,
            e.first_name || ' ' || e.last_name AS name
          FROM inventory_count_assignments a
          JOIN employees e ON e.id = a.assignee_employee_id
          WHERE a.count_session_id = ${countId}::uuid
        `),
        prisma.$queryRaw<
          Array<{
            variance_count: bigint
            shortage_qty: string
            surplus_qty: string
            pending_recount: bigint
          }>
        >(Prisma.sql`
          SELECT
            COUNT(*) FILTER (WHERE variance_quantity <> 0)::bigint AS variance_count,
            COALESCE(SUM(ABS(variance_quantity)) FILTER (WHERE variance_quantity < 0), 0)::text AS shortage_qty,
            COALESCE(SUM(variance_quantity) FILTER (WHERE variance_quantity > 0), 0)::text AS surplus_qty,
            COUNT(*) FILTER (WHERE requires_recount = TRUE AND recount_status::text IN ('NONE', 'REQUESTED', 'IN_PROGRESS'))::bigint AS pending_recount
          FROM inventory_count_variances
          WHERE count_session_id = ${countId}::uuid
        `),
        prisma.$queryRaw<
          Array<{
            lock_id: string
            lock_mode: string
            warehouse_id: bigint
            location_id: bigint | null
            inventory_item_id: bigint | null
          }>
        >(Prisma.sql`
          SELECT
            l.id::text AS lock_id,
            l.lock_mode::text AS lock_mode,
            l.warehouse_id,
            l.location_id,
            l.inventory_item_id
          FROM inventory_count_operational_locks l
          WHERE l.count_session_id = ${countId}::uuid
            AND l.status = 'ACTIVE'
        `),
        prisma.$queryRaw<Array<{ cnt: bigint }>>(Prisma.sql`
          SELECT COUNT(*)::bigint AS cnt
          FROM pos_terminals t
          WHERE t.assigned_warehouse_id = ${s.warehouse_id}
            AND t.deleted_at IS NULL
            AND t.is_active = TRUE
        `),
      ])

    const totalEligible = Number(eligRows[0]?.total_eligible ?? 0)
    const completedEligible = Math.min(
      totalEligible,
      Number(latestEntryRows[0]?.completed_eligible ?? 0),
    )
    const vAgg = varianceAgg[0]
    const hasMappedTerminals = Number(posLinkRows[0]?.cnt ?? 0) > 0

    return {
      count_id: s.count_id,
      count_reference: s.count_reference,
      scope_summary: `${s.count_type} • ${s.warehouse_name}`,
      branch_id: s.branch_id.toString(),
      branch_name: s.branch_name,
      warehouse_id: s.warehouse_id.toString(),
      warehouse_name: s.warehouse_name,
      status: s.status,
      lock_mode: s.lock_mode,
      started_at: s.started_at ? s.started_at.toISOString() : null,
      completed_at: s.completed_at ? s.completed_at.toISOString() : null,
      assigned_employees: assigneeRows.map((a) => ({
        employee_id: a.employee_id.toString(),
        name: a.name,
      })),
      total_eligible_items: totalEligible,
      completed_eligible_items: completedEligible,
      pending_items: Math.max(0, totalEligible - completedEligible),
      variance_count: Number(vAgg?.variance_count ?? 0),
      shortage_quantity: vAgg?.shortage_qty ?? '0',
      surplus_quantity: vAgg?.surplus_qty ?? '0',
      approval_status: s.status === 'APPROVED' || s.status === 'POSTED' || s.status === 'CLOSED'
        ? 'APPROVED'
        : s.status === 'PENDING_APPROVAL'
          ? 'PENDING_APPROVAL'
          : 'NOT_SUBMITTED',
      recount_status: Number(vAgg?.pending_recount ?? 0) > 0 ? 'RECOUNT_REQUIRED' : 'NONE',
      active_restrictions: lockRows.map((l) => ({
        lock_id: l.lock_id,
        lock_mode: l.lock_mode,
        scope_type: l.inventory_item_id
          ? 'ITEM'
          : l.location_id
            ? 'LOCATION'
            : 'WAREHOUSE',
        warehouse_id: l.warehouse_id.toString(),
        location_id: l.location_id ? l.location_id.toString() : null,
        inventory_item_id: l.inventory_item_id
          ? l.inventory_item_id.toString()
          : null,
        blocks_pos_checkout: l.lock_mode === 'HARD_FREEZE' && hasMappedTerminals,
        requires_supervisor_override: l.lock_mode === 'SOFT_LOCK',
      })),
    }
  }
}

export const dashboardStockCountRepository = new DashboardStockCountRepository()
