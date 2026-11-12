/**
 * Transfer Reporting, In-Transit Aging SLA & Dashboard KPI Service
 * Feature: 011-inventory-transfers (US10: T069)
 */

import { prisma } from '@/lib/db/prisma';
import { transferSettingsService } from './transfer-settings.service';
import {
  toTransferDecimal,
  formatQty4,
  formatCost4,
  calculateRemainingInTransit,
  calculateLineValuation,
} from '../utils/transfer-math';

export interface TransferReportingQueryParams {
  companyId: string | bigint;
  sourceWarehouseId?: string | bigint;
  destinationWarehouseId?: string | bigint;
  canViewCost?: boolean;
  onlyOverdue?: boolean;
}

export interface InTransitAgingRow {
  transferId: string;
  transferNumber: string;
  status: string;
  priority: string;
  sourceWarehouseId: string;
  sourceWarehouseName: string;
  destinationWarehouseId: string;
  destinationWarehouseName: string;
  earliestDispatchedAt: string;
  agingHours: number;
  slaHours: number;
  isOverdue: boolean;
  totalQuantityDispatched: string;
  totalQuantityReceivedGood: string;
  totalQuantityReceivedDamaged: string;
  totalQuantityReconciledLoss: string;
  outstandingQuantityInTransit: string;
  inTransitValuation: string | null;
}

export class TransferReportingService {
  /**
   * Computes real-time operational KPIs for the Transfer Dashboard.
   */
  async getDashboardKpis(params: TransferReportingQueryParams) {
    const companyId = BigInt(params.companyId);
    const canViewCost = params.canViewCost ?? true;

    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    const slaHours = settings.defaultAgingSlaHours;

    const [
      pendingApprovalCount,
      inTransitCount,
      openInvestigationCount,
      completedCount,
      agingRows,
    ] = await Promise.all([
      prisma.inventoryTransfer.count({
        where: { companyId, status: 'PENDING_APPROVAL' },
      }),
      prisma.inventoryTransfer.count({
        where: {
          companyId,
          status: { in: ['PARTIALLY_DISPATCHED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED'] },
        },
      }),
      prisma.inventoryTransferException.count({
        where: {
          transfer: { companyId },
          status: { in: ['OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED'] },
        },
      }),
      prisma.inventoryTransfer.count({
        where: { companyId, status: 'COMPLETED' },
      }),
      this.getInTransitAgingReport({
        companyId,
        canViewCost: true,
      }),
    ]);

    const overdueInTransitCount = agingRows.filter((r) => r.isOverdue).length;

    let totalUnitsDec = toTransferDecimal(0);
    let totalValDec = toTransferDecimal(0);

    for (const row of agingRows) {
      totalUnitsDec = totalUnitsDec.plus(toTransferDecimal(row.outstandingQuantityInTransit));
      if (row.inTransitValuation) {
        totalValDec = totalValDec.plus(toTransferDecimal(row.inTransitValuation));
      }
    }

    return {
      pendingApprovalCount,
      inTransitCount,
      overdueInTransitCount,
      openInvestigationCount,
      completedCount,
      slaHours,
      totalActiveInTransitUnits: formatQty4(totalUnitsDec),
      totalActiveInTransitValuation: canViewCost ? formatCost4(totalValDec) : null,
    };
  }

  /**
   * Generates the In-Transit Aging & SLA Overdue Report for all transfers
   * currently holding stock inside the singleton Virtual Transit Warehouse.
   */
  async getInTransitAgingReport(
    params: TransferReportingQueryParams
  ): Promise<InTransitAgingRow[]> {
    const companyId = BigInt(params.companyId);
    const canViewCost = params.canViewCost ?? true;
    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    const slaHours = settings.defaultAgingSlaHours;

    const activeTransfers = await prisma.inventoryTransfer.findMany({
      where: {
        companyId,
        status: {
          in: [
            'PARTIALLY_DISPATCHED',
            'IN_TRANSIT',
            'PARTIALLY_RECEIVED',
            'UNDER_INVESTIGATION',
          ],
        },
        ...(params.sourceWarehouseId
          ? { sourceWarehouseId: BigInt(params.sourceWarehouseId) }
          : {}),
        ...(params.destinationWarehouseId
          ? { destinationWarehouseId: BigInt(params.destinationWarehouseId) }
          : {}),
      },
      include: {
        sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        items: true,
        dispatches: {
          orderBy: { dispatchedAt: 'asc' },
          select: { id: true, dispatchNumber: true, dispatchedAt: true, status: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const nowMs = Date.now();
    const rows: InTransitAgingRow[] = [];

    for (const trf of activeTransfers) {
      let dispatchedDec = toTransferDecimal(0);
      let goodDec = toTransferDecimal(0);
      let damagedDec = toTransferDecimal(0);
      let lossDec = toTransferDecimal(0);
      let outstandingDec = toTransferDecimal(0);
      let valuationDec = toTransferDecimal(0);

      for (const item of trf.items) {
        const d = toTransferDecimal(item.quantityDispatched.toString());
        const g = toTransferDecimal(item.quantityReceivedGood.toString());
        const dm = toTransferDecimal(item.quantityReceivedDamaged.toString());
        const l = toTransferDecimal(item.quantityReconciledLoss.toString());
        const remStr = calculateRemainingInTransit({
          quantityDispatched: d,
          quantityReceivedGood: g,
          quantityReceivedDamaged: dm,
          quantityReconciledLoss: l,
        });
        const rem = toTransferDecimal(remStr);

        dispatchedDec = dispatchedDec.plus(d);
        goodDec = goodDec.plus(g);
        damagedDec = damagedDec.plus(dm);
        lossDec = lossDec.plus(l);
        outstandingDec = outstandingDec.plus(rem);

        const lineVal = calculateLineValuation(rem, item.unitCost?.toString() ?? '0.0000');
        valuationDec = valuationDec.plus(toTransferDecimal(lineVal));
      }

      if (outstandingDec.lessThanOrEqualTo(0)) {
        continue;
      }

      const earliestDispatch =
        trf.dispatches.find((d) => d.status !== 'FULLY_RECEIVED') ?? trf.dispatches[0];
      const dispatchedAtDate = earliestDispatch
        ? new Date(earliestDispatch.dispatchedAt)
        : new Date(trf.createdAt);

      const agingHours = Math.max(
        0,
        Number(((nowMs - dispatchedAtDate.getTime()) / (1000 * 60 * 60)).toFixed(2))
      );
      const isOverdue = agingHours > slaHours;

      if (params.onlyOverdue && !isOverdue) {
        continue;
      }

      rows.push({
        transferId: trf.id.toString(),
        transferNumber: trf.transferNumber,
        status: trf.status,
        priority: trf.priority,
        sourceWarehouseId: trf.sourceWarehouseId.toString(),
        sourceWarehouseName: trf.sourceWarehouse.name,
        destinationWarehouseId: trf.destinationWarehouseId.toString(),
        destinationWarehouseName: trf.destinationWarehouse.name,
        earliestDispatchedAt: dispatchedAtDate.toISOString(),
        agingHours,
        slaHours,
        isOverdue,
        totalQuantityDispatched: formatQty4(dispatchedDec),
        totalQuantityReceivedGood: formatQty4(goodDec),
        totalQuantityReceivedDamaged: formatQty4(damagedDec),
        totalQuantityReconciledLoss: formatQty4(lossDec),
        outstandingQuantityInTransit: formatQty4(outstandingDec),
        inTransitValuation: canViewCost ? formatCost4(valuationDec) : null,
      });
    }

    return rows;
  }

  /**
   * Generates a movement & discrepancy summary report across transfers.
   */
  async getTransferMovementReport(params: TransferReportingQueryParams) {
    const companyId = BigInt(params.companyId);
    const canViewCost = params.canViewCost ?? true;

    const transfers = await prisma.inventoryTransfer.findMany({
      where: {
        companyId,
        ...(params.sourceWarehouseId
          ? { sourceWarehouseId: BigInt(params.sourceWarehouseId) }
          : {}),
        ...(params.destinationWarehouseId
          ? { destinationWarehouseId: BigInt(params.destinationWarehouseId) }
          : {}),
      },
      include: {
        sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return transfers.map((trf) => {
      const items = trf.items.map((item) => {
        const remInTransit = calculateRemainingInTransit({
          quantityDispatched: item.quantityDispatched.toString(),
          quantityReceivedGood: item.quantityReceivedGood.toString(),
          quantityReceivedDamaged: item.quantityReceivedDamaged.toString(),
          quantityReconciledLoss: item.quantityReconciledLoss.toString(),
        });
        const totalValuation = calculateLineValuation(
          item.quantityDispatched.toString(),
          item.unitCost?.toString() ?? '0.0000'
        );

        return {
          transferItemId: item.id.toString(),
          inventoryItemId: item.inventoryItemId.toString(),
          inventoryCode: item.inventoryItem.inventoryCode,
          quantityRequested: formatQty4(item.quantityRequested.toString()),
          quantityApproved: formatQty4(item.quantityApproved.toString()),
          quantityDispatched: formatQty4(item.quantityDispatched.toString()),
          quantityReceivedGood: formatQty4(item.quantityReceivedGood.toString()),
          quantityReceivedDamaged: formatQty4(item.quantityReceivedDamaged.toString()),
          quantityReconciledLoss: formatQty4(item.quantityReconciledLoss.toString()),
          outstandingQuantityInTransit: remInTransit,
          unitCost: canViewCost ? formatCost4(item.unitCost?.toString() ?? '0.0000') : null,
          totalValuation: canViewCost ? totalValuation : null,
        };
      });

      return {
        transferId: trf.id.toString(),
        transferNumber: trf.transferNumber,
        status: trf.status,
        priority: trf.priority,
        sourceWarehouseName: trf.sourceWarehouse.name,
        destinationWarehouseName: trf.destinationWarehouse.name,
        createdAt: trf.createdAt.toISOString(),
        items,
      };
    });
  }
}

export const transferReportingService = new TransferReportingService();

