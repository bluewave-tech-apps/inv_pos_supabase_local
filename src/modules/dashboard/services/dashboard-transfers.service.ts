/**
 * Warehouse Transfers Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T103)
 * Reuses `transfer-math.ts` formulas and ensures in-transit stock is never
 * counted as destination received inventory.
 * @module modules/dashboard/services/dashboard-transfers.service
 */

import {
  calculateRemainingInTransit,
  calculateRemainingToDispatch,
  toTransferDecimal,
} from '@/modules/transfers/utils/transfer-math'
import { dashboardTransfersRepository } from '../repositories/dashboard-transfers.repository'
import type { DashboardRequestContext } from '../types/dashboard.types'

export class DashboardTransfersService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const raw = await dashboardTransfersRepository.getSummary(ctx)
    return {
      ...raw,
      total_in_transit_valuation: canViewValuation
        ? raw.total_in_transit_valuation
        : null,
      in_transit_excluded_from_destination_stock: true,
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
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardTransfersRepository.listTransfers(ctx, mode)

    return {
      total: res.total,
      items: res.rows.map((r) => {
        const receivedTotal = toTransferDecimal(r.received_good_quantity)
          .plus(toTransferDecimal(r.received_damaged_quantity))
          .toFixed(4)

        const remainingInTransit = calculateRemainingInTransit({
          quantityDispatched: r.dispatched_quantity,
          quantityReceivedGood: r.received_good_quantity,
          quantityReceivedDamaged: r.received_damaged_quantity,
          quantityReconciledLoss: r.reconciled_loss_quantity,
        })

        const remainingToDispatch = calculateRemainingToDispatch({
          quantityApproved: r.approved_quantity,
          quantityDispatched: r.dispatched_quantity,
          quantityCancelled: r.cancelled_quantity,
        })

        return {
          transfer_id: r.transfer_id.toString(),
          transfer_reference: r.transfer_reference,
          source_warehouse_id: r.source_warehouse_id.toString(),
          source_warehouse_name: r.source_warehouse_name,
          destination_warehouse_id: r.destination_warehouse_id.toString(),
          destination_warehouse_name: r.destination_warehouse_name,
          request_date: r.request_date.toISOString(),
          expected_arrival_date: r.expected_arrival_date
            ? r.expected_arrival_date.toISOString()
            : null,
          transfer_status: r.transfer_status,
          requested_quantity: r.requested_quantity,
          dispatched_quantity: r.dispatched_quantity,
          received_quantity: receivedTotal,
          remaining_quantity: remainingInTransit,
          remaining_to_dispatch_quantity: remainingToDispatch,
          valuation_amount: canViewValuation ? r.valuation_amount : null,
          approval_status: r.approved_at ? 'APPROVED' : r.transfer_status,
          last_activity_at: r.last_activity_at.toISOString(),
        }
      }),
    }
  }

  async getExceptions(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardTransfersRepository.getExceptions(ctx)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        loss_valuation: canViewValuation ? item.loss_valuation : null,
      })),
    }
  }
}

export const dashboardTransfersService = new DashboardTransfersService()
