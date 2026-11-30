/**
 * Employee Shifts Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T082)
 * @module modules/dashboard/services/dashboard-shifts.service
 */

import { dashboardShiftsRepository } from '../repositories/dashboard-shifts.repository'
import { redactEmployeeShiftFinancials } from '../security/field-redactor'
import type { DashboardRequestContext } from '../types/dashboard.types'

export class DashboardShiftsService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewSales = ctx.hasPermission('dashboard.pos.sales.view')
    const raw = await dashboardShiftsRepository.getSummary(ctx)
    return {
      ...raw,
      total_sales_amount: canViewSales ? raw.total_sales_amount : null,
    }
  }

  async listShifts(
    ctx: DashboardRequestContext,
    mode: 'ACTIVE' | 'COMPLETED' | 'EXCEPTIONS',
  ) {
    const res = await dashboardShiftsRepository.listShifts(ctx, mode)
    return {
      total: res.total,
      items: res.items.map((item) =>
        redactEmployeeShiftFinancials(item, ctx.hasPermission),
      ),
    }
  }

  async getUpcoming(ctx: DashboardRequestContext) {
    return dashboardShiftsRepository.getUpcoming(ctx)
  }

  async getAttendance(ctx: DashboardRequestContext) {
    const employees = await dashboardShiftsRepository.getAttendance(ctx)
    return {
      data_source_note:
        'Derived from pos_employee_shifts execution records; no standalone HR timeclock attendance table exists in the operational system.',
      items: employees,
    }
  }

  async getReconciliation(ctx: DashboardRequestContext) {
    const canViewCashVariance = ctx.hasPermission('dashboard.pos.cash_variance.view')
    const res = await dashboardShiftsRepository.getReconciliation(ctx)
    return {
      total: res.total,
      items: res.items.map((row) => ({
        ...row,
        expected_closing_cash: canViewCashVariance ? row.expected_closing_cash : null,
        actual_closing_cash: canViewCashVariance ? row.actual_closing_cash : null,
        cash_variance: canViewCashVariance ? row.cash_variance : null,
      })),
    }
  }
}

export const dashboardShiftsService = new DashboardShiftsService()
