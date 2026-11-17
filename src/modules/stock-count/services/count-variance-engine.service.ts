/**
 * Stock Count Cutoff Reconciliation & Variance Calculation Engine
 * Reconciles baseline snapshot against subsequent posted ledger movements:
 * Expected = Snapshot + Net Movements (QuantityIn - QuantityOut)
 * Variance = Final Counted - Expected
 * Feature: 019-stock-count-management (T040)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  toCountDecimal,
  formatQty4,
  formatCost4,
  formatPercent2,
  calculateExpectedQuantity,
  calculateVarianceQuantity,
  calculateVariancePercentage,
  calculateVarianceValue,
  shouldTriggerRecount,
} from '../utils/count-math';
import type { VarianceLineDTO, VarianceRoundEntryDTO } from '../types/stock-count.types';

export class CountVarianceEngineService {
  /**
   * Replay ledger movements occurring after snapshot capture to compute expected quantity at cutoff
   */
  async calculateExpectedQuantityForDimension(params: {
    companyId: bigint;
    warehouseId: bigint;
    inventoryItemId: bigint;
    locationId?: bigint | null;
    batchId?: bigint | null;
    stockStatus?: string;
    snapshotQuantity: Prisma.Decimal | string | number;
    snapshotCapturedAt: Date;
    cutoffTimestamp?: Date;
  }): Promise<{ expectedQuantity: string; netMovements: string }> {
    const cutoff = params.cutoffTimestamp || new Date();

    const movements = await prisma.inventoryLedgerEntry.findMany({
      where: {
        companyId: params.companyId,
        warehouseId: params.warehouseId,
        inventoryItemId: params.inventoryItemId,
        locationId: params.locationId !== undefined ? params.locationId : undefined,
        batchId: params.batchId !== undefined ? params.batchId : undefined,
        createdAt: {
          gte: params.snapshotCapturedAt,
          lte: cutoff,
        },
      },
      select: {
        quantityIn: true,
        quantityOut: true,
      },
    });

    let totalIn = toCountDecimal(0);
    let totalOut = toCountDecimal(0);

    for (const m of movements) {
      totalIn = totalIn.plus(toCountDecimal(m.quantityIn));
      totalOut = totalOut.plus(toCountDecimal(m.quantityOut));
    }

    const netMovements = totalIn.minus(totalOut);
    const expected = calculateExpectedQuantity(params.snapshotQuantity, netMovements);

    return {
      expectedQuantity: expected,
      netMovements: formatQty4(netMovements),
    };
  }

  /**
   * Evaluate all variances for a session, reconcile against ledger, and populate inventory_count_variances
   */
  async evaluateVariancesForSession(
    sessionId: string,
    tx?: Prisma.TransactionClient
  ): Promise<VarianceLineDTO[]> {
    const client = tx ?? prisma;

    const session = await client.inventoryCountSession.findUnique({
      where: { id: sessionId },
      include: {
        plan: true,
        snapshots: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
            location: { select: { id: true, locationCode: true } },
            batch: { select: { id: true, batchNumber: true } },
            entries: {
              include: {
                counterEmployee: { select: { firstName: true, lastName: true } },
              },
              orderBy: [{ roundNumber: 'desc' }, { createdAt: 'desc' }],
            },
            variance: {
              include: {
                recounts: true,
              },
            },
          },
        },
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${sessionId}`);
    }

    const snapshotCapturedAt = session.snapshotCapturedAt || session.createdAt;
    const plan = session.plan;

    let totalDiscrepancies = 0;
    let netVarianceQty = toCountDecimal(0);
    let netVarianceVal = toCountDecimal(0);

    const varianceLines: VarianceLineDTO[] = [];

    for (const snap of session.snapshots) {
      // Reconcile expected quantity at cutoff using ledger entries
      const { expectedQuantity, netMovements } =
        await this.calculateExpectedQuantityForDimension({
          companyId: session.companyId,
          warehouseId: session.warehouseId,
          inventoryItemId: snap.inventoryItemId,
          locationId: snap.locationId,
          batchId: snap.batchId,
          stockStatus: snap.stockStatus,
          snapshotQuantity: snap.snapshotQuantity,
          snapshotCapturedAt,
        });

      // Find highest round entry or latest submission
      const latestEntry = snap.entries[0];
      const finalCountedQty = latestEntry
        ? formatQty4(latestEntry.physicalQuantity)
        : '0.0000';

      const varQty = calculateVarianceQuantity(finalCountedQty, expectedQuantity);
      const varPct = calculateVariancePercentage(varQty, expectedQuantity);
      const varVal = calculateVarianceValue(varQty, snap.unitCost);

      const hasDiscrepancy = !toCountDecimal(varQty).isZero();
      if (hasDiscrepancy) {
        totalDiscrepancies++;
      }

      netVarianceQty = netVarianceQty.plus(toCountDecimal(varQty));
      netVarianceVal = netVarianceVal.plus(toCountDecimal(varVal));

      // Evaluate recount trigger thresholds
      const requiresRecount = shouldTriggerRecount({
        varianceQuantity: varQty,
        variancePercentage: varPct,
        varianceValue: varVal,
        thresholdQty: plan?.varianceThresholdQty,
        thresholdPct: plan?.recountThresholdPct || plan?.varianceThresholdPct,
        thresholdVal: plan?.recountThresholdVal || plan?.varianceThresholdVal,
      });

      // Upsert variance record
      const varianceRecord = await client.inventoryCountVariance.upsert({
        where: { snapshotItemId: snap.id },
        create: {
          countSessionId: sessionId,
          snapshotItemId: snap.id,
          inventoryItemId: snap.inventoryItemId,
          locationId: snap.locationId,
          batchId: snap.batchId,
          stockStatus: snap.stockStatus,
          snapshotQuantity: snap.snapshotQuantity,
          subsequentMovements: netMovements,
          expectedQuantity: expectedQuantity,
          finalCountedQuantity: finalCountedQty,
          varianceQuantity: varQty,
          variancePercentage: varPct,
          unitCost: snap.unitCost,
          varianceValue: varVal,
          requiresRecount,
          recountStatus: requiresRecount ? 'REQUESTED' : 'NONE',
        },
        update: {
          subsequentMovements: netMovements,
          expectedQuantity: expectedQuantity,
          finalCountedQuantity: finalCountedQty,
          varianceQuantity: varQty,
          variancePercentage: varPct,
          unitCost: snap.unitCost,
          varianceValue: varVal,
          requiresRecount: requiresRecount || undefined,
        },
        include: {
          recounts: true,
        },
      });

      const roundsHistory: VarianceRoundEntryDTO[] = snap.entries.map((e) => ({
        roundNumber: e.roundNumber,
        counterId: e.counterEmployeeId.toString(),
        counterName: `${e.counterEmployee.firstName} ${e.counterEmployee.lastName}`.trim(),
        countedQuantity: formatQty4(e.physicalQuantity),
        scannedBarcode: e.scannedBarcode,
        deviceInfo: e.deviceInfo,
        createdAt: e.createdAt.toISOString(),
      }));

      varianceLines.push({
        id: varianceRecord.id,
        sessionId,
        snapshotItemId: snap.id,
        inventoryItemId: snap.inventoryItemId.toString(),
        sku: snap.inventoryItem.productVariant.sku,
        productName: snap.inventoryItem.productVariant.product.name,
        locationId: snap.locationId ? snap.locationId.toString() : null,
        locationCode: snap.location?.locationCode ?? null,
        batchId: snap.batchId ? snap.batchId.toString() : null,
        batchNumber: snap.batch?.batchNumber ?? null,
        stockStatus: snap.stockStatus,
        snapshotQuantity: formatQty4(snap.snapshotQuantity),
        subsequentMovements: netMovements,
        expectedQuantity: expectedQuantity,
        finalCountedQuantity: finalCountedQty,
        varianceQuantity: varQty,
        variancePercentage: varPct,
        unitCost: formatCost4(snap.unitCost),
        varianceValue: varVal,
        requiresRecount: varianceRecord.requiresRecount,
        recountStatus: varianceRecord.recountStatus,
        investigationStatus: varianceRecord.investigationStatus,
        investigationNotes: varianceRecord.investigationNotes,
        resolutionReason: varianceRecord.resolutionReason,
        roundsHistory,
      });
    }

    // Update session discrepancy aggregations
    await client.inventoryCountSession.update({
      where: { id: sessionId },
      data: {
        discrepantItemsCount: totalDiscrepancies,
        totalVarianceQuantity: formatQty4(netVarianceQty),
        totalVarianceValue: formatCost4(netVarianceVal),
      },
    });

    return varianceLines;
  }
}

export const countVarianceEngineService = new CountVarianceEngineService();
