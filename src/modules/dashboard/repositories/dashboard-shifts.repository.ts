/**
 * PostgreSQL Repository for all 7 Employee Shifts Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T080)
 * Strictly independent from PosTerminal & PosRegisterSession lifecycles.
 * @module modules/dashboard/repositories/dashboard-shifts.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardRequestContext,
  EmployeeShiftDTO,
} from '../types/dashboard.types'
import { buildBranchScopeSql, buildDateRangeSql } from './dashboard-sql-helpers'

export class DashboardShiftsRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSh = buildBranchScopeSql('sh.branch_id', ctx)
    const brScopeCal = buildBranchScopeSql('st.branch_id', ctx)

    const [shiftCounts, upcomingRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_shifts: bigint
          active_shifts: bigint
          handed_over_shifts: bigint
          ended_shifts: bigint
          force_ended_shifts: bigint
          total_sales_count: bigint
          total_sales_amount: string
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_shifts,
          COUNT(*) FILTER (WHERE sh.status = 'ACTIVE')::bigint AS active_shifts,
          COUNT(*) FILTER (WHERE sh.status = 'HANDED_OVER')::bigint AS handed_over_shifts,
          COUNT(*) FILTER (WHERE sh.status = 'ENDED')::bigint AS ended_shifts,
          COUNT(*) FILTER (WHERE sh.status = 'FORCE_ENDED')::bigint AS force_ended_shifts,
          COALESCE(SUM(sh.sales_count), 0)::bigint AS total_sales_count,
          COALESCE(SUM(sh.sales_total), 0)::text AS total_sales_amount
        FROM pos_employee_shifts sh
        WHERE sh.company_id = ${companyId}
          AND ${brScopeSh}
      `),

      prisma.$queryRaw<Array<{ upcoming_scheduled: bigint }>>(Prisma.sql`
        SELECT COUNT(*)::bigint AS upcoming_scheduled
        FROM calendar_events ce
        JOIN stores st ON st.id = ce.store_id
        JOIN branches b ON b.id = st.branch_id
        WHERE b.company_id = ${companyId}
          AND ce.event_type = 'STAFF_SHIFT'
          AND ce.start >= NOW()
          AND ce.status <> 'CANCELLED'
          AND ${brScopeCal}
      `),
    ])

    const s = shiftCounts[0]
    return {
      total_shifts: Number(s?.total_shifts ?? 0),
      active_shifts: Number(s?.active_shifts ?? 0),
      handed_over_shifts: Number(s?.handed_over_shifts ?? 0),
      ended_shifts: Number(s?.ended_shifts ?? 0),
      force_ended_shifts: Number(s?.force_ended_shifts ?? 0),
      upcoming_scheduled: Number(upcomingRows[0]?.upcoming_scheduled ?? 0),
      total_sales_count: Number(s?.total_sales_count ?? 0),
      total_sales_amount: s?.total_sales_amount ?? '0',
    }
  }

  async listShifts(
    ctx: DashboardRequestContext,
    mode: 'ACTIVE' | 'COMPLETED' | 'EXCEPTIONS',
  ): Promise<{ total: number; items: EmployeeShiftDTO[] }> {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSh = buildBranchScopeSql('sh.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'sh.started_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND ((e.first_name || ' ' || e.last_name) ILIKE ${`%${ctx.requestedFilters.search}%`} OR sh.pos_terminal_id ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    let modeClause = Prisma.sql``
    if (mode === 'ACTIVE') {
      modeClause = Prisma.sql`AND sh.status = 'ACTIVE'`
    } else if (mode === 'COMPLETED') {
      modeClause = Prisma.sql`AND sh.status IN ('ENDED', 'HANDED_OVER', 'FORCE_ENDED')`
    } else if (mode === 'EXCEPTIONS') {
      modeClause = Prisma.sql`AND (sh.status = 'FORCE_ENDED' OR rs.status = 'PENDING_VARIANCE_APPROVAL' OR (rs.cash_variance IS NOT NULL AND rs.cash_variance <> 0))`
    }

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        shift_id: bigint
        employee_id: bigint
        employee_name: string
        branch_id: bigint
        store_id: string
        terminal_id: string
        pos_session_id: bigint | null
        register_session_id: bigint | null
        shift_status: string
        started_at: Date
        ended_at: Date | null
        sales_count: number
        sales_total: string
        returns_total: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        sh.id AS shift_id,
        sh.employee_id,
        e.first_name || ' ' || e.last_name AS employee_name,
        sh.branch_id,
        sh.store_id,
        sh.pos_terminal_id AS terminal_id,
        sh.pos_session_id,
        sh.register_session_id,
        sh.status::text AS shift_status,
        sh.started_at,
        sh.ended_at,
        sh.sales_count,
        sh.sales_total::text AS sales_total,
        sh.returns_total::text AS returns_total,
        COUNT(*) OVER()::bigint AS total_count
      FROM pos_employee_shifts sh
      JOIN employees e ON e.id = sh.employee_id
      LEFT JOIN pos_register_sessions rs ON rs.id = sh.register_session_id
      WHERE sh.company_id = ${companyId}
        AND ${brScopeSh}
        AND ${dateFilter}
        ${modeClause}
        ${searchCond}
      ORDER BY sh.started_at DESC, sh.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        shift_id: r.shift_id.toString(),
        employee_id: r.employee_id.toString(),
        employee_name: r.employee_name,
        branch_id: r.branch_id.toString(),
        store_id: r.store_id,
        terminal_id: r.terminal_id,
        pos_session_id: r.pos_session_id ? r.pos_session_id.toString() : null,
        register_session_id: r.register_session_id
          ? r.register_session_id.toString()
          : null,
        shift_status: r.shift_status,
        started_at: r.started_at.toISOString(),
        ended_at: r.ended_at ? r.ended_at.toISOString() : null,
        sales_count: r.sales_count,
        sales_total: r.sales_total,
        returns_total: r.returns_total,
      })),
    }
  }

  async getUpcoming(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeCal = buildBranchScopeSql('st.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ce.title ILIKE ${`%${ctx.requestedFilters.search}%`} OR st.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR b.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        id: string
        store_id: string
        store_name: string
        branch_id: bigint
        branch_name: string
        title: string
        description: string | null
        start: Date
        end: Date
        status: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        ce.id,
        ce.store_id,
        st.name AS store_name,
        st.branch_id,
        b.name AS branch_name,
        ce.title,
        ce.description,
        ce.start,
        ce."end",
        ce.status,
        COUNT(*) OVER()::bigint AS total_count
      FROM calendar_events ce
      JOIN stores st ON st.id = ce.store_id
      JOIN branches b ON b.id = st.branch_id
      WHERE b.company_id = ${companyId}
        AND ce.event_type = 'STAFF_SHIFT'
        AND ce.start >= NOW()
        AND ce.status <> 'CANCELLED'
        AND ${brScopeCal}
        ${searchCond}
      ORDER BY ce.start ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        event_id: r.id,
        store_id: r.store_id,
        store_name: r.store_name,
        branch_id: r.branch_id.toString(),
        branch_name: r.branch_name,
        title: r.title,
        description: r.description,
        start: r.start.toISOString(),
        end: r.end.toISOString(),
        status: r.status,
      })),
    }
  }

  async getAttendance(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSh = buildBranchScopeSql('sh.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'sh.started_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (e.first_name || ' ' || e.last_name) ILIKE ${`%${ctx.requestedFilters.search}%`}`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        employee_id: bigint
        employee_name: string
        branch_id: bigint
        total_shifts: bigint
        active_shifts: bigint
        handed_over_shifts: bigint
        ended_shifts: bigint
        force_ended_shifts: bigint
        total_duration_minutes: string
      }>
    >(Prisma.sql`
      SELECT
        sh.employee_id,
        e.first_name || ' ' || e.last_name AS employee_name,
        sh.branch_id,
        COUNT(*)::bigint AS total_shifts,
        COUNT(*) FILTER (WHERE sh.status = 'ACTIVE')::bigint AS active_shifts,
        COUNT(*) FILTER (WHERE sh.status = 'HANDED_OVER')::bigint AS handed_over_shifts,
        COUNT(*) FILTER (WHERE sh.status = 'ENDED')::bigint AS ended_shifts,
        COUNT(*) FILTER (WHERE sh.status = 'FORCE_ENDED')::bigint AS force_ended_shifts,
        ROUND(COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(sh.ended_at, NOW()) - sh.started_at)) / 60.0), 0)::numeric, 1)::text AS total_duration_minutes
      FROM pos_employee_shifts sh
      JOIN employees e ON e.id = sh.employee_id
      WHERE sh.company_id = ${companyId}
        AND ${brScopeSh}
        AND ${dateFilter}
        ${searchCond}
      GROUP BY sh.employee_id, e.first_name, e.last_name, sh.branch_id
      ORDER BY total_shifts DESC, employee_name ASC
    `)

    return rows.map((r) => ({
      employee_id: r.employee_id.toString(),
      employee_name: r.employee_name,
      branch_id: r.branch_id.toString(),
      total_shifts: Number(r.total_shifts),
      active_shifts: Number(r.active_shifts),
      handed_over_shifts: Number(r.handed_over_shifts),
      ended_shifts: Number(r.ended_shifts),
      force_ended_shifts: Number(r.force_ended_shifts),
      total_duration_minutes: r.total_duration_minutes,
    }))
  }

  async getReconciliation(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSh = buildBranchScopeSql('sh.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'sh.started_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (e.first_name || ' ' || e.last_name) ILIKE ${`%${ctx.requestedFilters.search}%`}`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        shift_id: bigint
        employee_id: bigint
        employee_name: string
        branch_id: bigint
        shift_status: string
        register_session_id: bigint | null
        register_session_status: string | null
        expected_cash: string | null
        actual_cash: string | null
        cash_variance: string | null
        variance_approved: boolean | null
        started_at: Date
        ended_at: Date | null
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        sh.id AS shift_id,
        sh.employee_id,
        e.first_name || ' ' || e.last_name AS employee_name,
        sh.branch_id,
        sh.status::text AS shift_status,
        rs.id AS register_session_id,
        rs.status::text AS register_session_status,
        rs.expected_cash::text AS expected_cash,
        rs.actual_cash::text AS actual_cash,
        rs.cash_variance::text AS cash_variance,
        rs.variance_approved,
        sh.started_at,
        sh.ended_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM pos_employee_shifts sh
      JOIN employees e ON e.id = sh.employee_id
      LEFT JOIN pos_register_sessions rs ON rs.id = sh.register_session_id
      WHERE sh.company_id = ${companyId}
        AND ${brScopeSh}
        AND ${dateFilter}
        ${searchCond}
      ORDER BY sh.started_at DESC, sh.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        shift_id: r.shift_id.toString(),
        employee_id: r.employee_id.toString(),
        employee_name: r.employee_name,
        branch_id: r.branch_id.toString(),
        shift_status: r.shift_status,
        register_session_id: r.register_session_id
          ? r.register_session_id.toString()
          : null,
        register_session_status: r.register_session_status,
        expected_closing_cash: r.expected_cash,
        actual_closing_cash: r.actual_cash,
        cash_variance: r.cash_variance,
        variance_approved: r.variance_approved,
        started_at: r.started_at.toISOString(),
        ended_at: r.ended_at ? r.ended_at.toISOString() : null,
      })),
    }
  }
}

export const dashboardShiftsRepository = new DashboardShiftsRepository()
