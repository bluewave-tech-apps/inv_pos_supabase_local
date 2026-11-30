/**
 * Inventory Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T032)
 * @module modules/dashboard/services/dashboard-inventory.service
 */

import { dashboardInventoryRepository } from '../repositories/dashboard-inventory.repository'
import { redactCostAndValuation } from '../security/field-redactor'
import type { DashboardRequestContext } from '../types/dashboard.types'
import { dashboardCurrencyService } from './dashboard-currency.service'

export class DashboardInventoryService {
  async getSummary(ctx: DashboardRequestContext) {
    const [raw, baseCurrency] = await Promise.all([
      dashboardInventoryRepository.getSummary(ctx),
      dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId)),
    ])
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')

    return {
      sku_warehouse_count: raw.sku_warehouse_count,
      total_on_hand: raw.total_on_hand,
      available_quantity: raw.available_quantity,
      reserved_quantity: raw.reserved_quantity,
      damaged_quantity: raw.damaged_quantity,
      quarantined_quantity: raw.quarantined_quantity,
      expired_quantity: raw.expired_quantity,
      blocked_quantity: raw.blocked_quantity,
      low_stock_count: raw.low_stock_count,
      out_of_stock_count: raw.out_of_stock_count,
      total_valuation: canViewValuation ? raw.total_valuation : null,
      unvalued_quantity: canViewValuation ? raw.unvalued_quantity : null,
      currency_code: canViewValuation ? baseCurrency.currencyCode : null,
      valuation_method: 'LATEST_LEDGER_UNIT_COST',
      incoming_quantity: raw.incoming_quantity,
      incoming_po_count: raw.incoming_po_count,
      active_reservations: raw.active_reservations,
      negative_balance_rows: raw.negative_balance_rows,
    }
  }

  async getBalances(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'VALUATION',
  ) {
    const canViewValuation =
      mode === 'VALUATION' || ctx.hasPermission('dashboard.inventory.valuation.view')
    const [res, baseCurrency] = await Promise.all([
      dashboardInventoryRepository.getBalances(ctx, mode),
      canViewValuation
        ? dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
        : Promise.resolve(null),
    ])

    return {
      total: res.total,
      currency_code: baseCurrency?.currencyCode ?? null,
      unvalued_quantity: canViewValuation ? res.unvaluedTotalQuantity : null,
      items: res.rows.map((r) => redactCostAndValuation(r, canViewValuation)),
    }
  }

  async getIncoming(ctx: DashboardRequestContext) {
    const res = await dashboardInventoryRepository.getIncomingStock(ctx)
    const canViewPrices = ctx.hasPermission('dashboard.purchasing.orders.view')
    return {
      total: res.total,
      items: res.rows.map((r) => ({
        ...r,
        unit_price: canViewPrices ? r.unit_price : null,
      })),
    }
  }

  async getReserved(ctx: DashboardRequestContext) {
    return dashboardInventoryRepository.getReservedStock(ctx)
  }

  async getDamaged(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardInventoryRepository.getDamagedAndRestricted(ctx)
    return {
      total: res.total,
      items: res.rows.map((r) => redactCostAndValuation(r, canViewValuation)),
    }
  }

  async getMovements(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardInventoryRepository.getMovements(ctx)
    return {
      total: res.total,
      items: res.rows.map((r) => redactCostAndValuation(r, canViewValuation)),
    }
  }

  async getByWarehouse(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const rows = await dashboardInventoryRepository.getByWarehouse(ctx)
    return rows.map((r) => redactCostAndValuation(r, canViewValuation))
  }

  async getByLocation(ctx: DashboardRequestContext) {
    return dashboardInventoryRepository.getByLocation(ctx)
  }

  async getSlowMoving(ctx: DashboardRequestContext, lookbackDays = 60) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardInventoryRepository.getSlowMoving(ctx, lookbackDays)
    return {
      total: res.total,
      lookback_days: lookbackDays,
      items: res.rows.map((r) => redactCostAndValuation(r, canViewValuation)),
    }
  }

  async getIntegrity(ctx: DashboardRequestContext) {
    const issues = await dashboardInventoryRepository.getIntegrityIssues(ctx)
    return {
      read_only: true,
      total_issues: issues.length,
      critical_count: issues.filter((i) => i.severity === 'CRITICAL').length,
      issues,
    }
  }
}

export const dashboardInventoryService = new DashboardInventoryService()
