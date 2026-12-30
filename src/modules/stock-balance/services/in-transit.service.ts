/**
 * Unified In-Transit Shipments Tracking & Resolution Service
 * Aggregates both standalone (007) TRANSFER_DISPATCH orders and formal (011) InventoryTransfer shipments.
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockBalancesService } from './stock-balances.service';
import type {
  InTransitKPISummary,
  InTransitShipmentDTO,
  InTransitShipmentLineDTO,
  InTransitShipmentsFilter,
  InTransitShipmentsResponse,
  InTransitShipmentStatus,
  InTransitStatusView,
} from '../types/stock-balance.types';

function formatItemDisplayName(item: {
  inventoryCode: string;
  productVariant?: {
    variantName?: string | null;
    product?: { name?: string | null } | null;
  } | null;
}): string {
  const prodName = item.productVariant?.product?.name;
  const varName = item.productVariant?.variantName;
  if (prodName && varName && varName !== 'Default Variant' && varName !== 'Default') {
    return `${prodName} — ${varName}`;
  }
  return prodName || varName || item.inventoryCode;
}

export class InTransitService {
  private balancesService = new StockBalancesService();

  /**
   * Lists unified in-transit shipments with live SLA aging, progress tracking,
   * facility RBAC scoping, and KPI summary.
   */
  async listInTransitShipments(
    filter: InTransitShipmentsFilter,
    actorEmployeeId?: string
  ): Promise<InTransitShipmentsResponse> {
    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : 1n;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const scope = await this.balancesService.resolveEmployeeFacilityScope(
      companyIdBigInt,
      actorEmpIdBigInt
    );

    const setting = await prisma.inventoryTransferSetting.findUnique({
      where: { companyId: companyIdBigInt },
      select: { defaultAgingSlaHours: true },
    });
    const slaHours = setting?.defaultAgingSlaHours ?? 48;

    if (!scope.isAllFacilities && scope.allowedWarehouseIds.length === 0) {
      return {
        data: [],
        kpi: {
          activeShipmentsCount: 0,
          totalUnitsInTransit: '0.0000',
          overdueShipmentsCount: 0,
          partialReceiptsCount: 0,
          settledLast30DaysCount: 0,
          slaHours,
        },
      };
    }

    const nowMs = Date.now();
    const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
    const shipments: InTransitShipmentDTO[] = [];

    const includeStandalone =
      !filter.sourceType || filter.sourceType === 'STANDALONE_DISPATCH';
    const includeFormal =
      !filter.sourceType || filter.sourceType === 'FORMAL_TRANSFER';

    // 1. Standalone TRANSFER_DISPATCH (TD-*) transactions
    if (includeStandalone) {
      const standaloneWhere: any = {
        companyId: companyIdBigInt,
        transactionType: 'TRANSFER_DISPATCH',
        status: 'POSTED',
        destinationWarehouseId: { not: null },
        AND: [
          {
            OR: [
              { referenceType: null },
              { referenceType: { not: 'INVENTORY_TRANSFER_DISPATCH' } },
            ],
          },
          { transferDispatches: { none: {} } },
        ],
      };

      if (!scope.isAllFacilities) {
        standaloneWhere.AND.push({
          OR: [
            { warehouseId: { in: scope.allowedWarehouseIds } },
            { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
          ],
        });
      }

      const dispatches = await prisma.inventoryTransaction.findMany({
        where: standaloneWhere,
        include: {
          warehouse: {
            select: {
              id: true,
              name: true,
              warehouseCode: true,
              branchId: true,
              branch: { select: { name: true } },
            },
          },
          destinationWarehouse: {
            select: {
              id: true,
              name: true,
              warehouseCode: true,
              branchId: true,
              branch: { select: { name: true } },
            },
          },
          lines: {
            include: {
              inventoryItem: {
                select: {
                  id: true,
                  inventoryCode: true,
                  stockUom: { select: { code: true } },
                  productVariant: {
                    select: {
                      sku: true,
                      variantName: true,
                      product: { select: { name: true } },
                    },
                  },
                },
              },
              batch: { select: { id: true, batchNumber: true } },
              location: { select: { locationCode: true } },
            },
          },
        },
        orderBy: { transactionDate: 'desc' },
        take: 300,
      });

      const txNumbers = dispatches.map((d) => d.transactionNumber);
      const receiptsByDispatch = new Map<
        string,
        Array<{
          referenceType: string | null;
          referenceId: string | null;
          lines: Array<{
            inventoryItemId: bigint;
            batchId: bigint | null;
            stockStatus: string;
            direction: string;
            quantity: { toString(): string };
          }>;
        }>
      >();

      if (txNumbers.length > 0) {
        const receiptTxs = await prisma.inventoryTransaction.findMany({
          where: {
            companyId: companyIdBigInt,
            transactionType: 'TRANSFER_RECEIPT',
            status: 'POSTED',
            referenceType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_DISPATCH_RECALL'] },
            referenceId: { in: txNumbers },
          },
          select: {
            referenceType: true,
            referenceId: true,
            lines: {
              select: {
                inventoryItemId: true,
                batchId: true,
                stockStatus: true,
                direction: true,
                quantity: true,
              },
            },
          },
        });

        for (const r of receiptTxs) {
          if (!r.referenceId) continue;
          const list = receiptsByDispatch.get(r.referenceId) ?? [];
          list.push(r);
          receiptsByDispatch.set(r.referenceId, list);
        }
      }

      for (const dispatch of dispatches) {
        const originLocationMap = new Map<string, string>();
        for (const l of dispatch.lines) {
          if (l.stockStatus === 'AVAILABLE' && l.direction === 'OUT' && l.location?.locationCode) {
            const key = `${l.inventoryItemId.toString()}::${l.batchId?.toString() ?? 'NONE'}`;
            originLocationMap.set(key, l.location.locationCode);
          }
        }

        const lineMetaMap = new Map<
          string,
          {
            inventoryItemId: string;
            inventoryCode: string;
            itemName: string;
            sku: string | null;
            uomCode: string | null;
            batchId: string | null;
            batchNumber: string | null;
            originLocationCode: string | null;
            dispatched: Decimal;
            intact: Decimal;
            damaged: Decimal;
            shortage: Decimal;
            returned: Decimal;
          }
        >();

        for (const l of dispatch.lines) {
          if (l.stockStatus !== 'IN_TRANSIT' || l.direction !== 'IN') continue;
          const key = `${l.inventoryItemId.toString()}::${l.batchId?.toString() ?? 'NONE'}`;
          const qty = new Decimal(l.quantity.toString());
          const existing = lineMetaMap.get(key);
          if (existing) {
            existing.dispatched = existing.dispatched.plus(qty);
          } else {
            lineMetaMap.set(key, {
              inventoryItemId: l.inventoryItemId.toString(),
              inventoryCode: l.inventoryItem.inventoryCode,
              itemName: formatItemDisplayName(l.inventoryItem),
              sku: l.inventoryItem.productVariant?.sku ?? null,
              uomCode: l.inventoryItem.stockUom?.code ?? null,
              batchId: l.batchId?.toString() ?? null,
              batchNumber: l.batch?.batchNumber ?? null,
              originLocationCode: originLocationMap.get(key) ?? null,
              dispatched: qty,
              intact: new Decimal(0),
              damaged: new Decimal(0),
              shortage: new Decimal(0),
              returned: new Decimal(0),
            });
          }
        }

        const matchingReceipts = receiptsByDispatch.get(dispatch.transactionNumber) ?? [];
        for (const r of matchingReceipts) {
          const isRecall = r.referenceType === 'TRANSFER_DISPATCH_RECALL';
          const rLineMap = new Map<
            string,
            { cleared: Decimal; intact: Decimal; damaged: Decimal; returned: Decimal }
          >();

          for (const rl of r.lines) {
            const key = `${rl.inventoryItemId.toString()}::${rl.batchId?.toString() ?? 'NONE'}`;
            let entry = rLineMap.get(key);
            if (!entry) {
              entry = {
                cleared: new Decimal(0),
                intact: new Decimal(0),
                damaged: new Decimal(0),
                returned: new Decimal(0),
              };
              rLineMap.set(key, entry);
            }
            const q = new Decimal(rl.quantity.toString());
            if (rl.stockStatus === 'IN_TRANSIT' && rl.direction === 'OUT') {
              entry.cleared = entry.cleared.plus(q);
            } else if (rl.stockStatus === 'AVAILABLE' && rl.direction === 'IN') {
              if (isRecall) entry.returned = entry.returned.plus(q);
              else entry.intact = entry.intact.plus(q);
            } else if (rl.stockStatus === 'DAMAGED' && rl.direction === 'IN') {
              entry.damaged = entry.damaged.plus(q);
            }
          }

          for (const [key, entry] of rLineMap.entries()) {
            const shortage = Decimal.max(
              0,
              entry.cleared.minus(entry.intact).minus(entry.damaged).minus(entry.returned)
            );
            const dispMeta = lineMetaMap.get(key);
            if (dispMeta) {
              dispMeta.intact = dispMeta.intact.plus(entry.intact);
              dispMeta.damaged = dispMeta.damaged.plus(entry.damaged);
              dispMeta.shortage = dispMeta.shortage.plus(shortage);
              dispMeta.returned = dispMeta.returned.plus(entry.returned);
            }
          }
        }

        let totalDispatched = new Decimal(0);
        let totalCleared = new Decimal(0);
        let totalRemaining = new Decimal(0);
        let totalReturnedAll = new Decimal(0);
        const lines: InTransitShipmentLineDTO[] = [];

        for (const meta of lineMetaMap.values()) {
          const cleared = meta.intact.plus(meta.damaged).plus(meta.shortage).plus(meta.returned);
          const remaining = Decimal.max(0, meta.dispatched.minus(cleared));
          totalDispatched = totalDispatched.plus(meta.dispatched);
          totalCleared = totalCleared.plus(cleared);
          totalRemaining = totalRemaining.plus(remaining);
          totalReturnedAll = totalReturnedAll.plus(meta.returned);

          lines.push({
            inventoryItemId: meta.inventoryItemId,
            inventoryCode: meta.inventoryCode,
            itemName: meta.itemName,
            sku: meta.sku,
            uomCode: meta.uomCode,
            batchId: meta.batchId,
            batchNumber: meta.batchNumber,
            originLocationCode: meta.originLocationCode,
            quantityDispatched: meta.dispatched.toFixed(4),
            quantityReceivedIntact: meta.intact.toFixed(4),
            quantityReceivedDamaged: meta.damaged.toFixed(4),
            quantityShortage: meta.shortage.toFixed(4),
            quantityReturnedToSource: meta.returned.toFixed(4),
            quantityRemainingInTransit: remaining.toFixed(4),
          });
        }

        let status: InTransitShipmentStatus = 'PENDING';
        if (totalRemaining.lte(0) && totalDispatched.gt(0)) {
          status = totalReturnedAll.gt(0) ? 'RETURNED_TO_SOURCE' : 'FULLY_RECEIVED';
        } else if (totalCleared.gt(0)) {
          status = 'PARTIALLY_RECEIVED';
        }

        const dispatchedAtDate = dispatch.postedAt ?? dispatch.transactionDate;
        const ageHours = Math.max(0, (nowMs - dispatchedAtDate.getTime()) / 3_600_000);
        const isOverdue = totalRemaining.gt(0) && ageHours > slaHours;
        const progressPercent = totalDispatched.gt(0)
          ? Math.min(100, Math.round(totalCleared.div(totalDispatched).times(100).toNumber()))
          : 0;

        shipments.push({
          id: dispatch.id.toString(),
          sourceType: 'STANDALONE_DISPATCH',
          documentNumber: dispatch.transactionNumber,
          formalTransferId: null,
          formalTransferStatus: null,
          referenceId: dispatch.referenceId ?? null,
          dispatchedAt: dispatchedAtDate.toISOString(),
          ageHours: Math.round(ageHours * 10) / 10,
          isOverdue,
          slaHours,
          originWarehouse: {
            id: dispatch.warehouse.id.toString(),
            name: dispatch.warehouse.name,
            warehouseCode: dispatch.warehouse.warehouseCode,
            branchId: dispatch.warehouse.branchId.toString(),
            branchName: dispatch.warehouse.branch?.name ?? null,
          },
          destinationWarehouse: {
            id: dispatch.destinationWarehouse?.id.toString() ?? '',
            name: dispatch.destinationWarehouse?.name ?? 'Unknown',
            warehouseCode: dispatch.destinationWarehouse?.warehouseCode ?? '',
            branchId: dispatch.destinationWarehouse?.branchId.toString() ?? null,
            branchName: dispatch.destinationWarehouse?.branch?.name ?? null,
          },
          status,
          totalDispatchedQty: totalDispatched.toFixed(4),
          totalClearedQty: totalCleared.toFixed(4),
          totalRemainingInTransitQty: totalRemaining.toFixed(4),
          progressPercent,
          receiptsCount: matchingReceipts.length,
          canReceive: totalRemaining.gt(0),
          canRecallToSource: totalRemaining.gt(0),
          notes: dispatch.notes ?? null,
          lines,
        });
      }
    }

    // 2. Formal InventoryTransfer (011) shipments
    if (includeFormal) {
      const formalWhere: any = {
        companyId: companyIdBigInt,
        status: {
          in: [
            'PARTIALLY_DISPATCHED',
            'IN_TRANSIT',
            'PARTIALLY_RECEIVED',
            'UNDER_INVESTIGATION',
            'RECEIVED',
            'COMPLETED',
          ],
        },
      };

      if (!scope.isAllFacilities) {
        formalWhere.OR = [
          { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
          { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
        ];
      }

      const transfers = await prisma.inventoryTransfer.findMany({
        where: formalWhere,
        include: {
          sourceWarehouse: {
            select: {
              id: true,
              name: true,
              warehouseCode: true,
              branchId: true,
              branch: { select: { name: true } },
            },
          },
          destinationWarehouse: {
            select: {
              id: true,
              name: true,
              warehouseCode: true,
              branchId: true,
              branch: { select: { name: true } },
            },
          },
          items: {
            include: {
              inventoryItem: {
                select: {
                  id: true,
                  inventoryCode: true,
                  stockUom: { select: { code: true } },
                  productVariant: {
                    select: {
                      sku: true,
                      variantName: true,
                      product: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
          dispatches: {
            select: { dispatchedAt: true },
            orderBy: { dispatchedAt: 'asc' },
            take: 1,
          },
          _count: { select: { receipts: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 200,
      });

      for (const tr of transfers) {
        let totalDispatched = new Decimal(0);
        let totalCleared = new Decimal(0);
        let totalRemaining = new Decimal(0);
        const lines: InTransitShipmentLineDTO[] = [];

        for (const item of tr.items) {
          const dispatched = new Decimal(item.quantityDispatched.toString());
          if (dispatched.lte(0)) continue;
          const intact = new Decimal(item.quantityReceivedGood.toString());
          const damaged = new Decimal(item.quantityReceivedDamaged.toString());
          const shortage = new Decimal(item.quantityReconciledLoss.toString());
          const cleared = intact.plus(damaged).plus(shortage);
          const remaining = Decimal.max(0, dispatched.minus(cleared));

          totalDispatched = totalDispatched.plus(dispatched);
          totalCleared = totalCleared.plus(cleared);
          totalRemaining = totalRemaining.plus(remaining);

          lines.push({
            inventoryItemId: item.inventoryItemId.toString(),
            inventoryCode: item.inventoryItem.inventoryCode,
            itemName: formatItemDisplayName(item.inventoryItem),
            sku: item.inventoryItem.productVariant?.sku ?? null,
            uomCode: item.inventoryItem.stockUom?.code ?? null,
            batchId: null,
            batchNumber: null,
            originLocationCode: null,
            quantityDispatched: dispatched.toFixed(4),
            quantityReceivedIntact: intact.toFixed(4),
            quantityReceivedDamaged: damaged.toFixed(4),
            quantityShortage: shortage.toFixed(4),
            quantityReturnedToSource: '0.0000',
            quantityRemainingInTransit: remaining.toFixed(4),
          });
        }

        if (totalDispatched.lte(0)) continue;

        let status: InTransitShipmentStatus = 'PENDING';
        if (tr.status === 'UNDER_INVESTIGATION') {
          status = 'UNDER_INVESTIGATION';
        } else if (totalRemaining.lte(0)) {
          status = 'FULLY_RECEIVED';
        } else if (totalCleared.gt(0)) {
          status = 'PARTIALLY_RECEIVED';
        }

        const dispatchedAtDate =
          tr.dispatches[0]?.dispatchedAt ?? tr.approvedAt ?? tr.createdAt;
        const ageHours = Math.max(0, (nowMs - dispatchedAtDate.getTime()) / 3_600_000);
        const isOverdue = totalRemaining.gt(0) && ageHours > slaHours;
        const progressPercent = Math.min(
          100,
          Math.round(totalCleared.div(totalDispatched).times(100).toNumber())
        );

        shipments.push({
          id: `trf-${tr.id.toString()}`,
          sourceType: 'FORMAL_TRANSFER',
          documentNumber: tr.transferNumber,
          formalTransferId: tr.id.toString(),
          formalTransferStatus: tr.status,
          referenceId: null,
          dispatchedAt: dispatchedAtDate.toISOString(),
          ageHours: Math.round(ageHours * 10) / 10,
          isOverdue,
          slaHours,
          originWarehouse: {
            id: tr.sourceWarehouse.id.toString(),
            name: tr.sourceWarehouse.name,
            warehouseCode: tr.sourceWarehouse.warehouseCode,
            branchId: tr.sourceWarehouse.branchId.toString(),
            branchName: tr.sourceWarehouse.branch?.name ?? null,
          },
          destinationWarehouse: {
            id: tr.destinationWarehouse.id.toString(),
            name: tr.destinationWarehouse.name,
            warehouseCode: tr.destinationWarehouse.warehouseCode,
            branchId: tr.destinationWarehouse.branchId.toString(),
            branchName: tr.destinationWarehouse.branch?.name ?? null,
          },
          status,
          totalDispatchedQty: totalDispatched.toFixed(4),
          totalClearedQty: totalCleared.toFixed(4),
          totalRemainingInTransitQty: totalRemaining.toFixed(4),
          progressPercent,
          receiptsCount: tr._count.receipts,
          canReceive: totalRemaining.gt(0),
          canRecallToSource: false,
          notes: tr.notes ?? tr.reason ?? null,
          lines,
        });
      }
    }

    // 3. Apply dimension/search filters before computing KPI summary
    const searchQ = filter.search?.trim().toLowerCase() ?? '';
    const scopedShipments = shipments.filter((s) => {
      if (filter.branchId) {
        const matchesBranch =
          s.originWarehouse.branchId === filter.branchId ||
          s.destinationWarehouse.branchId === filter.branchId;
        if (!matchesBranch) return false;
      }
      if (filter.originWarehouseId && s.originWarehouse.id !== filter.originWarehouseId) {
        return false;
      }
      if (
        filter.destinationWarehouseId &&
        s.destinationWarehouse.id !== filter.destinationWarehouseId
      ) {
        return false;
      }
      if (searchQ) {
        const matchesDoc =
          s.documentNumber.toLowerCase().includes(searchQ) ||
          (s.referenceId?.toLowerCase().includes(searchQ) ?? false) ||
          s.originWarehouse.name.toLowerCase().includes(searchQ) ||
          s.originWarehouse.warehouseCode.toLowerCase().includes(searchQ) ||
          s.destinationWarehouse.name.toLowerCase().includes(searchQ) ||
          s.destinationWarehouse.warehouseCode.toLowerCase().includes(searchQ) ||
          s.lines.some(
            (l) =>
              l.inventoryCode.toLowerCase().includes(searchQ) ||
              l.itemName.toLowerCase().includes(searchQ) ||
              (l.sku?.toLowerCase().includes(searchQ) ?? false)
          );
        if (!matchesDoc) return false;
      }
      return true;
    });

    // 4. Compute KPIs across all scoped shipments
    let activeShipmentsCount = 0;
    let totalUnitsInTransit = new Decimal(0);
    let overdueShipmentsCount = 0;
    let partialReceiptsCount = 0;
    let settledLast30DaysCount = 0;

    for (const s of scopedShipments) {
      const rem = new Decimal(s.totalRemainingInTransitQty);
      const isActive = rem.gt(0) || s.status === 'UNDER_INVESTIGATION';
      if (isActive) {
        activeShipmentsCount++;
        totalUnitsInTransit = totalUnitsInTransit.plus(rem);
      }
      if (s.isOverdue) {
        overdueShipmentsCount++;
      }
      if (s.status === 'PARTIALLY_RECEIVED' && rem.gt(0)) {
        partialReceiptsCount++;
      }
      if (
        (s.status === 'FULLY_RECEIVED' || s.status === 'RETURNED_TO_SOURCE') &&
        new Date(s.dispatchedAt).getTime() >= thirtyDaysAgoMs
      ) {
        settledLast30DaysCount++;
      }
    }

    const kpi: InTransitKPISummary = {
      activeShipmentsCount,
      totalUnitsInTransit: totalUnitsInTransit.toFixed(4),
      overdueShipmentsCount,
      partialReceiptsCount,
      settledLast30DaysCount,
      slaHours,
    };

    // 5. Filter by statusView and sort
    const statusView: InTransitStatusView = filter.statusView ?? 'ACTIVE';
    const viewFiltered = scopedShipments.filter((s) => {
      const rem = new Decimal(s.totalRemainingInTransitQty);
      switch (statusView) {
        case 'ACTIVE':
          return rem.gt(0) || s.status === 'UNDER_INVESTIGATION';
        case 'PENDING':
          return s.status === 'PENDING' && rem.gt(0);
        case 'PARTIAL':
          return s.status === 'PARTIALLY_RECEIVED' && rem.gt(0);
        case 'OVERDUE':
          return s.isOverdue;
        case 'SETTLED':
          return s.status === 'FULLY_RECEIVED' || s.status === 'RETURNED_TO_SOURCE';
        case 'ALL':
        default:
          return true;
      }
    });

    const isActiveView =
      statusView === 'ACTIVE' ||
      statusView === 'PENDING' ||
      statusView === 'PARTIAL' ||
      statusView === 'OVERDUE';

    viewFiltered.sort((a, b) => {
      if (isActiveView) {
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        return new Date(a.dispatchedAt).getTime() - new Date(b.dispatchedAt).getTime();
      }
      return new Date(b.dispatchedAt).getTime() - new Date(a.dispatchedAt).getTime();
    });

    const limit = Math.min(Math.max(filter.limit ?? 100, 1), 300);

    return {
      data: viewFiltered.slice(0, limit),
      kpi,
    };
  }
}
