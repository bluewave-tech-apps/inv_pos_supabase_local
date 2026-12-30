/**
 * PostgreSQL Repository for all 9 POS Dashboard Endpoints (Read-Only)
 * Feature: 021-company-dashboard-api (T079)
 * Strictly separates PosTerminal, PosRegisterSession, and PosEmployeeShift.
 * @module modules/dashboard/repositories/dashboard-pos.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardRequestContext,
  PosTerminalStatusDTO,
} from '../types/dashboard.types'
import {
  buildBranchScopeSql,
  buildDateRangeSql,
  buildWarehouseScopeSql,
} from './dashboard-sql-helpers'

export class DashboardPosRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeTerm = buildWarehouseScopeSql('t.assigned_warehouse_id', 't.branch_id', ctx)
    const brScopeReg = buildBranchScopeSql('rs.branch_id', ctx)
    const brScopeSi = buildBranchScopeSql('si.branch_id', ctx)
    const brScopeRef = buildBranchScopeSql('rr.branch_id', ctx)

    const regDateFilter = buildDateRangeSql(
      'rs.opened_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const refDateFilter = buildDateRangeSql(
      'rr.created_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    const [termRows, regRows, salesRows, refundRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_terminals: bigint
          active_terminals: bigint
          maintenance_terminals: bigint
          inactive_terminals: bigint
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*)::bigint AS total_terminals,
          COUNT(*) FILTER (WHERE t.status = 'ACTIVE' AND t.is_active = TRUE)::bigint AS active_terminals,
          COUNT(*) FILTER (WHERE t.status = 'MAINTENANCE')::bigint AS maintenance_terminals,
          COUNT(*) FILTER (WHERE t.status IN ('INACTIVE', 'SUSPENDED', 'DECOMMISSIONED'))::bigint AS inactive_terminals
        FROM pos_terminals t
        WHERE t.company_id = ${companyId}
          AND t.deleted_at IS NULL
          AND ${whScopeTerm}
      `),

      prisma.$queryRaw<
        Array<{
          open_register_sessions: bigint
          awaiting_close_sessions: bigint
          closed_register_sessions: bigint
          discrepant_sessions: bigint
          net_cash_variance: string
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*) FILTER (WHERE rs.status = 'OPEN')::bigint AS open_register_sessions,
          COUNT(*) FILTER (WHERE rs.status IN ('CLOSING', 'PENDING_VARIANCE_APPROVAL'))::bigint AS awaiting_close_sessions,
          COUNT(*) FILTER (WHERE rs.status IN ('CLOSED', 'RECONCILED', 'FORCE_CLOSED') AND ${regDateFilter})::bigint AS closed_register_sessions,
          COUNT(*) FILTER (WHERE rs.cash_variance IS NOT NULL AND rs.cash_variance <> 0 AND ${regDateFilter})::bigint AS discrepant_sessions,
          COALESCE(SUM(rs.cash_variance) FILTER (WHERE ${regDateFilter}), 0)::text AS net_cash_variance
        FROM pos_register_sessions rs
        WHERE rs.company_id = ${companyId}
          AND ${brScopeReg}
      `),

      prisma.$queryRaw<
        Array<{
          invoice_count: bigint
          currency_id: number
          currency_code: string
          grand_total: string
          exchange_rate: string
          invoice_date: Date
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*) OVER()::bigint AS invoice_count,
          si.currency_id,
          c.code AS currency_code,
          si.grand_total::text AS grand_total,
          si.exchange_rate::text AS exchange_rate,
          si.invoice_date
        FROM sales_invoices si
        JOIN currencies c ON c.id = si.currency_id
        WHERE si.company_id = ${companyId}
          AND si.pos_terminal_id IS NOT NULL
          AND si.status = 'POSTED'
          AND ${brScopeSi}
          AND ${buildDateRangeSql('si.invoice_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)}
      `),

      prisma.$queryRaw<
        Array<{
          refund_count: bigint
          currency_id: number
          currency_code: string
          total_amount: string
          exchange_rate: string
          created_at: Date
        }>
      >(Prisma.sql`
        SELECT
          COUNT(*) OVER()::bigint AS refund_count,
          rr.currency_id,
          c.code AS currency_code,
          rr.total_amount::text AS total_amount,
          COALESCE(rr.exchange_rate, 1)::text AS exchange_rate,
          rr.created_at
        FROM refund_requests rr
        JOIN currencies c ON c.id = rr.currency_id
        WHERE rr.company_id = ${companyId}
          AND rr.pos_terminal_id IS NOT NULL
          AND rr.status NOT IN ('CANCELLED', 'REJECTED')
          AND ${brScopeRef}
          AND ${refDateFilter}
      `),
    ])

    const t = termRows[0]
    const r = regRows[0]
    return {
      terminals: {
        total_terminals: Number(t?.total_terminals ?? 0),
        active_terminals: Number(t?.active_terminals ?? 0),
        maintenance_terminals: Number(t?.maintenance_terminals ?? 0),
        inactive_terminals: Number(t?.inactive_terminals ?? 0),
      },
      register_sessions: {
        open_register_sessions: Number(r?.open_register_sessions ?? 0),
        awaiting_close_sessions: Number(r?.awaiting_close_sessions ?? 0),
        closed_register_sessions: Number(r?.closed_register_sessions ?? 0),
        discrepant_sessions: Number(r?.discrepant_sessions ?? 0),
        net_cash_variance: r?.net_cash_variance ?? '0',
      },
      sales_count: Number(salesRows[0]?.invoice_count ?? 0),
      salesEntries: salesRows,
      refund_count: Number(refundRows[0]?.refund_count ?? 0),
      refundEntries: refundRows,
    }
  }

  async getTerminals(ctx: DashboardRequestContext): Promise<{ total: number; items: PosTerminalStatusDTO[] }> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeTerm = buildWarehouseScopeSql('t.assigned_warehouse_id', 't.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (t.terminal_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR t.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR b.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        terminal_id: string
        terminal_code: string
        terminal_name: string
        terminal_status: string
        branch_id: bigint
        branch_name: string
        store_id: string
        assigned_warehouse_id: bigint
        assigned_warehouse_name: string
        active_pos_session_id: bigint | null
        active_register_session_id: bigint | null
        active_shift_id: bigint | null
        assigned_employee_id: bigint | null
        assigned_employee_name: string | null
        device_last_seen_at: Date | null
        last_activity_at: Date | null
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH latest_device AS (
        SELECT DISTINCT ON (d.pos_terminal_id)
          d.pos_terminal_id,
          d.last_seen_at
        FROM pos_devices d
        WHERE d.company_id = ${companyId}
          AND d.pos_terminal_id IS NOT NULL
        ORDER BY d.pos_terminal_id, d.last_seen_at DESC NULLS LAST
      ),
      open_pos_sess AS (
        SELECT DISTINCT ON (ps.terminal_id)
          ps.terminal_id,
          ps.id AS pos_session_id,
          ps.register_session_id,
          ps.last_activity_at
        FROM pos_sessions ps
        WHERE ps.company_id = ${companyId}
          AND ps.status = 'OPEN'
        ORDER BY ps.terminal_id, ps.opened_at DESC
      ),
      open_reg AS (
        SELECT DISTINCT ON (rs.pos_terminal_id)
          rs.pos_terminal_id,
          rs.id AS register_session_id
        FROM pos_register_sessions rs
        WHERE rs.company_id = ${companyId}
          AND rs.status = 'OPEN'
          AND rs.pos_terminal_id IS NOT NULL
        ORDER BY rs.pos_terminal_id, rs.opened_at DESC
      ),
      open_shift AS (
        SELECT DISTINCT ON (sh.pos_terminal_id)
          sh.pos_terminal_id,
          sh.id AS shift_id,
          sh.employee_id,
          e.first_name || ' ' || e.last_name AS emp_name
        FROM pos_employee_shifts sh
        JOIN employees e ON e.id = sh.employee_id
        WHERE sh.company_id = ${companyId}
          AND sh.status = 'ACTIVE'
        ORDER BY sh.pos_terminal_id, sh.started_at DESC
      )
      SELECT
        t.id AS terminal_id,
        t.terminal_code,
        t.name AS terminal_name,
        t.status::text AS terminal_status,
        t.branch_id,
        b.name AS branch_name,
        t.store_id,
        t.assigned_warehouse_id,
        w.name AS assigned_warehouse_name,
        ops.pos_session_id AS active_pos_session_id,
        COALESCE(oreg.register_session_id, ops.register_session_id) AS active_register_session_id,
        osh.shift_id AS active_shift_id,
        osh.employee_id AS assigned_employee_id,
        osh.emp_name AS assigned_employee_name,
        ld.last_seen_at AS device_last_seen_at,
        ops.last_activity_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM pos_terminals t
      JOIN branches b ON b.id = t.branch_id
      JOIN warehouses w ON w.id = t.assigned_warehouse_id
      LEFT JOIN latest_device ld ON ld.pos_terminal_id = t.id
      LEFT JOIN open_pos_sess ops ON ops.terminal_id = t.id
      LEFT JOIN open_reg oreg ON oreg.pos_terminal_id = t.id
      LEFT JOIN open_shift osh ON osh.pos_terminal_id = t.id
      WHERE t.company_id = ${companyId}
        AND t.deleted_at IS NULL
        AND ${whScopeTerm}
        ${searchCond}
      ORDER BY t.terminal_code ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        terminal_id: r.terminal_id,
        terminal_code: r.terminal_code,
        terminal_name: r.terminal_name,
        terminal_status: r.terminal_status,
        branch_id: r.branch_id.toString(),
        branch_name: r.branch_name,
        store_id: r.store_id,
        assigned_warehouse_id: r.assigned_warehouse_id.toString(),
        assigned_warehouse_name: r.assigned_warehouse_name,
        active_pos_session_id: r.active_pos_session_id
          ? r.active_pos_session_id.toString()
          : null,
        active_register_session_id: r.active_register_session_id
          ? r.active_register_session_id.toString()
          : null,
        active_shift_id: r.active_shift_id ? r.active_shift_id.toString() : null,
        assigned_employee_id: r.assigned_employee_id
          ? r.assigned_employee_id.toString()
          : null,
        assigned_employee_name: r.assigned_employee_name,
        device_last_seen_at: r.device_last_seen_at
          ? r.device_last_seen_at.toISOString()
          : null,
        last_activity_at: r.last_activity_at
          ? r.last_activity_at.toISOString()
          : null,
      })),
    }
  }

  async listRegisterSessions(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'ACTIVE' | 'AWAITING_CLOSE' | 'CASH_VARIANCES',
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeReg = buildBranchScopeSql('rs.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'rs.opened_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    let modeClause = Prisma.sql``
    if (mode === 'ACTIVE') {
      modeClause = Prisma.sql`AND rs.status = 'OPEN'`
    } else if (mode === 'AWAITING_CLOSE') {
      modeClause = Prisma.sql`AND rs.status IN ('CLOSING', 'PENDING_VARIANCE_APPROVAL')`
    } else if (mode === 'CASH_VARIANCES') {
      modeClause = Prisma.sql`AND rs.cash_variance IS NOT NULL AND rs.cash_variance <> 0`
    } else if (ctx.requestedFilters.status) {
      modeClause = Prisma.sql`AND rs.status::text = ${ctx.requestedFilters.status}`
    }

    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (cr.register_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR rs.status::text ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        register_session_id: bigint
        cash_register_id: string
        register_code: string
        terminal_id: string | null
        branch_id: bigint
        register_session_status: string
        opened_by_employee_id: bigint
        opened_at: Date
        closed_at: Date | null
        opening_balance: string
        cash_sales_total: string
        cash_refunds_total: string
        cash_in_total: string
        cash_out_total: string
        adjustment_total: string
        actual_cash: string | null
        currency_code: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        rs.id AS register_session_id,
        rs.cash_register_id::text AS cash_register_id,
        cr.register_code,
        rs.pos_terminal_id AS terminal_id,
        rs.branch_id,
        rs.status::text AS register_session_status,
        rs.opened_by_employee_id,
        rs.opened_at,
        rs.closed_at,
        rs.opening_balance::text AS opening_balance,
        rs.cash_sales_total::text AS cash_sales_total,
        rs.cash_refunds_total::text AS cash_refunds_total,
        rs.cash_in_total::text AS cash_in_total,
        rs.cash_out_total::text AS cash_out_total,
        rs.adjustment_total::text AS adjustment_total,
        rs.actual_cash::text AS actual_cash,
        c.code AS currency_code,
        COUNT(*) OVER()::bigint AS total_count
      FROM pos_register_sessions rs
      JOIN pos_cash_registers cr ON cr.id = rs.cash_register_id
      JOIN currencies c ON c.id = cr.currency_id
      WHERE rs.company_id = ${companyId}
        AND ${brScopeReg}
        AND ${dateFilter}
        ${modeClause}
        ${searchCond}
      ORDER BY rs.opened_at DESC, rs.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows,
    }
  }

  async getSalesSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeSi = buildBranchScopeSql('si.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'si.invoice_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    const [byBranch, entries] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          branch_id: bigint
          branch_name: string
          invoice_count: bigint
          gross_sales: string
          discount_total: string
          tax_total: string
          net_sales: string
        }>
      >(Prisma.sql`
        SELECT
          si.branch_id,
          b.name AS branch_name,
          COUNT(*)::bigint AS invoice_count,
          COALESCE(SUM((si.grand_total + si.discount_amount) * COALESCE(si.exchange_rate, 1)), 0)::text AS gross_sales,
          COALESCE(SUM(si.discount_amount * COALESCE(si.exchange_rate, 1)), 0)::text AS discount_total,
          COALESCE(SUM(si.tax_amount * COALESCE(si.exchange_rate, 1)), 0)::text AS tax_total,
          COALESCE(SUM(si.grand_total * COALESCE(si.exchange_rate, 1)), 0)::text AS net_sales
        FROM sales_invoices si
        JOIN branches b ON b.id = si.branch_id
        WHERE si.company_id = ${companyId}
          AND si.pos_terminal_id IS NOT NULL
          AND si.status = 'POSTED'
          AND ${brScopeSi}
          AND ${dateFilter}
        GROUP BY si.branch_id, b.name
        ORDER BY SUM(si.grand_total * COALESCE(si.exchange_rate, 1)) DESC
      `),
      prisma.$queryRaw<
        Array<{
          currency_id: number
          currency_code: string
          grand_total: string
          exchange_rate: string
          invoice_date: Date
        }>
      >(Prisma.sql`
        SELECT
          si.currency_id,
          c.code AS currency_code,
          si.grand_total::text AS grand_total,
          si.exchange_rate::text AS exchange_rate,
          si.invoice_date
        FROM sales_invoices si
        JOIN currencies c ON c.id = si.currency_id
        WHERE si.company_id = ${companyId}
          AND si.pos_terminal_id IS NOT NULL
          AND si.status = 'POSTED'
          AND ${brScopeSi}
          AND ${dateFilter}
      `),
    ])

    return {
      by_branch: byBranch.map((b) => ({
        branch_id: b.branch_id.toString(),
        branch_name: b.branch_name,
        invoice_count: Number(b.invoice_count),
        gross_sales: b.gross_sales,
        discount_total: b.discount_total,
        tax_total: b.tax_total,
        net_sales: b.net_sales,
      })),
      entries,
    }
  }

  async getPaymentSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopePt = buildBranchScopeSql('pt.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'pt.created_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )

    const rows = await prisma.$queryRaw<
      Array<{
        payment_method: string
        transaction_count: bigint
        total_amount_base: string
      }>
    >(Prisma.sql`
      SELECT
        pt.payment_method::text AS payment_method,
        COUNT(*)::bigint AS transaction_count,
        COALESCE(SUM(pt.amount * COALESCE(pt.exchange_rate, 1)), 0)::text AS total_amount_base
      FROM payment_transactions pt
      WHERE pt.company_id = ${companyId}
        AND pt.status = 'COMPLETED'
        AND pt.payment_type = 'RECEIPT'
        AND ${brScopePt}
        AND ${dateFilter}
      GROUP BY pt.payment_method
      ORDER BY SUM(pt.amount * COALESCE(pt.exchange_rate, 1)) DESC
    `)

    return rows.map((r) => ({
      payment_method: r.payment_method,
      transaction_count: Number(r.transaction_count),
      total_amount: r.total_amount_base,
    }))
  }

  async getRefunds(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const brScopeRr = buildBranchScopeSql('rr.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'rr.created_at',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (rr.refund_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR b.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        id: bigint
        refund_number: string
        branch_id: bigint
        branch_name: string
        pos_terminal_id: string | null
        refund_type: string
        status: string
        payment_status: string
        total_amount: string
        currency_code: string
        created_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        rr.id,
        rr.refund_number,
        rr.branch_id,
        b.name AS branch_name,
        rr.pos_terminal_id,
        rr.refund_type::text AS refund_type,
        rr.status::text AS status,
        rr.payment_status::text AS payment_status,
        rr.total_amount::text AS total_amount,
        c.code AS currency_code,
        rr.created_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM refund_requests rr
      JOIN branches b ON b.id = rr.branch_id
      JOIN currencies c ON c.id = rr.currency_id
      WHERE rr.company_id = ${companyId}
        AND rr.pos_terminal_id IS NOT NULL
        AND ${brScopeRr}
        AND ${dateFilter}
        ${searchCond}
      ORDER BY rr.created_at DESC, rr.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        id: r.id.toString(),
        refund_number: r.refund_number,
        branch_id: r.branch_id.toString(),
        branch_name: r.branch_name,
        pos_terminal_id: r.pos_terminal_id,
        refund_type: r.refund_type,
        status: r.status,
        payment_status: r.payment_status,
        total_amount: r.total_amount,
        currency_code: r.currency_code,
        created_at: r.created_at.toISOString(),
      })),
    }
  }
}

export const dashboardPosRepository = new DashboardPosRepository()
