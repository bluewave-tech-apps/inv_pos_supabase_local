/**
 * Field-Level Sensitive Metric Redaction Utility
 * Feature: 021-company-dashboard-api
 *
 * Redacts unit costs, valuation totals, purchase price variances, POS sales/refunds,
 * cash drawer reconciliation figures, and financial analytics fields unless the caller
 * holds the corresponding granular permission.
 *
 * @module modules/dashboard/security/field-redactor
 */

import type { DashboardPermissionKey } from '../types/dashboard.types'

export type PermissionCheck = (key: DashboardPermissionKey) => boolean

export function redactCostAndValuation<
  T extends { unit_cost: string | null; valuation_amount: string | null },
>(row: T, canViewValuation: boolean): T {
  if (canViewValuation) return row
  return {
    ...row,
    unit_cost: null,
    valuation_amount: null,
  }
}

export function redactOptionalMonetaryField(
  value: string | null | undefined,
  allowed: boolean,
): string | null {
  if (!allowed) return null
  return value ?? null
}

export function redactPosRegisterSessionFinancials<
  T extends {
    opening_cash: string | null
    cash_sales_total: string | null
    cash_refunds_total: string | null
    cash_in_total: string | null
    cash_out_total: string | null
    adjustment_total: string | null
    expected_closing_cash: string | null
    actual_closing_cash: string | null
    cash_variance: string | null
  },
>(
  row: T,
  hasPermission: PermissionCheck,
): T {
  const canViewSales = hasPermission('dashboard.pos.sales.view')
  const canViewCashVariance = hasPermission('dashboard.pos.cash_variance.view')

  return {
    ...row,
    opening_cash: canViewCashVariance ? row.opening_cash : null,
    cash_sales_total: canViewSales ? row.cash_sales_total : null,
    cash_refunds_total: canViewSales ? row.cash_refunds_total : null,
    cash_in_total: canViewCashVariance ? row.cash_in_total : null,
    cash_out_total: canViewCashVariance ? row.cash_out_total : null,
    adjustment_total: canViewCashVariance ? row.adjustment_total : null,
    expected_closing_cash: canViewCashVariance ? row.expected_closing_cash : null,
    actual_closing_cash: canViewCashVariance ? row.actual_closing_cash : null,
    cash_variance: canViewCashVariance ? row.cash_variance : null,
  }
}

export function redactEmployeeShiftFinancials<
  T extends { sales_total: string | null; returns_total: string | null },
>(row: T, hasPermission: PermissionCheck): T {
  const canViewSales = hasPermission('dashboard.pos.sales.view')
  const canViewRefunds = hasPermission('dashboard.pos.refunds.view')
  return {
    ...row,
    sales_total: canViewSales ? row.sales_total : null,
    returns_total: canViewRefunds || canViewSales ? row.returns_total : null,
  }
}
