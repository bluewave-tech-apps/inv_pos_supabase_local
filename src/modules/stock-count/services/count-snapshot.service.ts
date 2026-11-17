/**
 * Stock Count Snapshot Service
 * Captures immutable baseline stock balance snapshots at count session release.
 * Feature: 019-stock-count-management (T039)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { formatQty4, formatCost4, toCountDecimal } from '../utils/count-math';

export class CountSnapshotService {
  /**
   * Capture immutable baseline on-hand balances for a session
   */
  async captureBaselineSnapshot(sessionId: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? prisma;

    const session = await client.inventoryCountSession.findUnique({
      where: { id: sessionId },
      include: {
        scopes: true,
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${sessionId}`);
    }

    // Check if snapshot is already captured
    const existingCount = await client.inventoryCountSnapshotItem.count({
      where: { countSessionId: sessionId },
    });

    if (existingCount > 0) {
      return this.getSnapshotItems(sessionId);
    }

    const scopedLocationIds = session.scopes
      .map((s) => s.locationId)
      .filter((id): id is bigint => id !== null);

    const scopedItemIds = session.scopes
      .map((s) => s.productId)
      .filter((id): id is bigint => id !== null);

    const where: Prisma.StockBalanceWhereInput = {
      companyId: session.companyId,
      warehouseId: session.warehouseId,
      locationId: scopedLocationIds.length > 0 ? { in: scopedLocationIds } : undefined,
      inventoryItemId: scopedItemIds.length > 0 ? { in: scopedItemIds } : undefined,
    };

    const balances = await client.stockBalance.findMany({
      where,
      include: {
        inventoryItem: {
          select: {
            id: true,
          },
        },
      },
    });

    const itemIds = [...new Set(balances.map((b) => b.inventoryItemId))];
    const latestLedgers = itemIds.length > 0
      ? await client.inventoryLedgerEntry.findMany({
          where: {
            inventoryItemId: { in: itemIds },
            unitCost: { not: null },
          },
          orderBy: { transactionDate: 'desc' },
          distinct: ['inventoryItemId'],
          select: {
            inventoryItemId: true,
            unitCost: true,
          },
        })
      : [];

    const costMap = new Map<string, string>();
    for (const l of latestLedgers) {
      if (l.unitCost) {
        costMap.set(l.inventoryItemId.toString(), l.unitCost.toString());
      }
    }

    const now = new Date();
    const snapshotInserts: Prisma.InventoryCountSnapshotItemCreateManyInput[] = [];

    for (const b of balances) {
      const costStr = costMap.get(b.inventoryItemId.toString()) ?? '0';
      const unitCost = toCountDecimal(costStr);
      const onHand = toCountDecimal(b.quantityOnHand);
      const val = onHand.times(unitCost);

      snapshotInserts.push({
        countSessionId: sessionId,
        inventoryItemId: b.inventoryItemId,
        warehouseId: b.warehouseId,
        locationId: b.locationId,
        batchId: b.batchId,
        stockStatus: b.stockStatus,
        snapshotQuantity: onHand.toString(),
        unitCost: unitCost.toString(),
        valuationValue: val.toString(),
        capturedAt: now,
      });
    }

    if (snapshotInserts.length > 0) {
      await client.inventoryCountSnapshotItem.createMany({
        data: snapshotInserts,
        skipDuplicates: true,
      });
    }

    await client.inventoryCountSession.update({
      where: { id: sessionId },
      data: { snapshotCapturedAt: now },
    });

    return this.getSnapshotItems(sessionId);
  }

  /**
   * Get all captured snapshot items for a session
   */
  async getSnapshotItems(sessionId: string) {
    const items = await prisma.inventoryCountSnapshotItem.findMany({
      where: { countSessionId: sessionId },
      include: {
        inventoryItem: {
          include: {
            productVariant: {
              include: { product: true },
            },
          },
        },
        location: { select: { locationCode: true } },
        batch: { select: { batchNumber: true } },
      },
      orderBy: { capturedAt: 'asc' },
    });

    return items.map((item) => ({
      id: item.id,
      sessionId: item.countSessionId,
      inventoryItemId: item.inventoryItemId.toString(),
      sku: item.inventoryItem.productVariant.sku,
      productName: item.inventoryItem.productVariant.product.name,
      locationId: item.locationId ? item.locationId.toString() : null,
      locationCode: item.location?.locationCode ?? null,
      batchId: item.batchId ? item.batchId.toString() : null,
      batchNumber: item.batch?.batchNumber ?? null,
      stockStatus: item.stockStatus,
      snapshotQuantity: formatQty4(item.snapshotQuantity),
      unitCost: formatCost4(item.unitCost),
      valuationValue: formatCost4(item.valuationValue),
      capturedAt: item.capturedAt.toISOString(),
    }));
  }
}

export const countSnapshotService = new CountSnapshotService();
