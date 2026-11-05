/**
 * Inventory Ledger Service
 * Module: 007-stock-balance-engine (US5 / T037)
 *
 * Implements keyset-paginated queries for immutable ledger entries
 * and point-in-time balance reconstruction with mathematical certainty.
 */

import { Decimal } from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import {
  InventoryLedgerFilter,
  InventoryLedgerEntryDTO,
  PaginatedLedgerResponse,
  ReconstructBalanceQuery,
  HistoricalBalanceReconstruction,
} from '../types/stock-balance.types';

export class InventoryLedgerService {
  /**
   * Reconstruct inventory on-hand balance for an item at a specific historical point in time.
   * Calculates sum(quantity_in) - sum(quantity_out) for all ledger entries on or before asOfTimestamp.
   */
  async reconstructHistoricalBalance(
    query: ReconstructBalanceQuery,
    _actorEmployeeId?: string
  ): Promise<HistoricalBalanceReconstruction> {
    const itemIdBigInt = BigInt(query.inventoryItemId);
    const whIdBigInt = BigInt(query.warehouseId);
    const asOfDate = new Date(query.asOfTimestamp);

    // 1. Fetch item and warehouse metadata
    const [item, warehouse] = await Promise.all([
      prisma.inventoryItem.findUniqueOrThrow({
        where: { id: itemIdBigInt },
        include: {
          productVariant: {
            include: { product: true },
          },
        },
      }),
      prisma.warehouse.findUniqueOrThrow({
        where: { id: whIdBigInt },
      }),
    ]);

    // 2. Build where filter for historical cutoff
    const whereClause: any = {
      inventoryItemId: itemIdBigInt,
      warehouseId: whIdBigInt,
      transactionDate: { lte: asOfDate },
    };

    if (query.locationId) {
      whereClause.locationId = BigInt(query.locationId);
    }
    if (query.batchId) {
      whereClause.batchId = BigInt(query.batchId);
    }
    if (query.stockStatus) {
      whereClause.stockStatus = query.stockStatus;
    }

    // 3. Fetch all qualifying ledger entries
    const entries = await prisma.inventoryLedgerEntry.findMany({
      where: whereClause,
      orderBy: [
        { transactionDate: 'asc' },
        { id: 'asc' },
      ],
    });

    let sumIn = new Decimal(0);
    let sumOut = new Decimal(0);

    for (const entry of entries) {
      sumIn = sumIn.plus(entry.quantityIn.toString());
      sumOut = sumOut.plus(entry.quantityOut.toString());
    }

    const calculatedOnHand = sumIn.minus(sumOut);
    const latestEntry = entries.length > 0 ? entries[entries.length - 1] : null;

    const itemName = item.productVariant.variantName !== 'Default Variant'
      ? `${item.productVariant.product.name} - ${item.productVariant.variantName}`
      : item.productVariant.product.name;

    return {
      inventoryItemId: query.inventoryItemId,
      inventoryCode: item.inventoryCode,
      warehouseId: query.warehouseId,
      warehouseName: warehouse.name,
      asOfTimestamp: query.asOfTimestamp,
      calculatedHistoricalOnHand: calculatedOnHand.toFixed(4),
      totalQuantityIn: sumIn.toFixed(4),
      totalQuantityOut: sumOut.toFixed(4),
      ledgerEntriesAnalyzed: entries.length,
      latestLedgerEntryId: latestEntry ? latestEntry.id.toString() : null,
    };
  }

  /**
   * Keyset-paginated query to retrieve chronological ledger audit records.
   */
  async getLedgerEntries(
    filter: InventoryLedgerFilter,
    _actorEmployeeId?: string
  ): Promise<PaginatedLedgerResponse> {
    const pageSize = Math.min(Math.max(filter.pageSize || 50, 1), 100);

    const whereClause: any = {};

    if (filter.companyId) {
      whereClause.companyId = BigInt(filter.companyId);
    }
    if (filter.warehouseId) {
      whereClause.warehouseId = BigInt(filter.warehouseId);
    }
    if (filter.locationId) {
      whereClause.locationId = BigInt(filter.locationId);
    }
    if (filter.inventoryItemId) {
      whereClause.inventoryItemId = BigInt(filter.inventoryItemId);
    }
    if (filter.batchId) {
      whereClause.batchId = BigInt(filter.batchId);
    }
    if (filter.stockStatus) {
      whereClause.stockStatus = filter.stockStatus;
    }
    if (filter.direction) {
      whereClause.direction = filter.direction;
    }
    if (filter.transactionId) {
      whereClause.transactionId = BigInt(filter.transactionId);
    }

    if (filter.fromDate || filter.toDate) {
      whereClause.transactionDate = {};
      if (filter.fromDate) {
        whereClause.transactionDate.gte = new Date(filter.fromDate);
      }
      if (filter.toDate) {
        whereClause.transactionDate.lte = new Date(filter.toDate);
      }
    }

    if (filter.search) {
      const q = filter.search.trim();
      whereClause.OR = [
        {
          transaction: {
            transactionNumber: { contains: q, mode: 'insensitive' },
          },
        },
        {
          inventoryItem: {
            inventoryCode: { contains: q, mode: 'insensitive' },
          },
        },
        {
          inventoryItem: {
            productVariant: {
              product: {
                name: { contains: q, mode: 'insensitive' },
              },
            },
          },
        },
      ];
    }

    const queryArgs: any = {
      where: whereClause,
      take: pageSize + 1,
      orderBy: [
        { transactionDate: 'desc' },
        { id: 'desc' },
      ],
      include: {
        transaction: true,
        inventoryItem: {
          include: {
            productVariant: {
              include: { product: true },
            },
          },
        },
        warehouse: true,
        location: true,
        batch: true,
      },
    };

    if (filter.cursor) {
      queryArgs.cursor = { id: BigInt(filter.cursor) };
      queryArgs.skip = 1;
    }

    const records: any[] = await prisma.inventoryLedgerEntry.findMany(queryArgs);

    let nextCursor: string | null = null;
    let dataSlice: any[] = records;

    if (records.length > pageSize) {
      dataSlice = records.slice(0, pageSize);
      nextCursor = dataSlice[dataSlice.length - 1].id.toString();
    }

    const data: InventoryLedgerEntryDTO[] = dataSlice.map((r) => {
      const p = r.inventoryItem.productVariant.product;
      const v = r.inventoryItem.productVariant;
      const itemName = v.variantName !== 'Default Variant' ? `${p.name} - ${v.variantName}` : p.name;

      return {
        id: r.id.toString(),
        companyId: r.companyId.toString(),
        transactionId: r.transactionId.toString(),
        transactionNumber: r.transaction.transactionNumber,
        transactionType: r.transaction.transactionType,
        transactionLineId: r.transactionLineId.toString(),
        inventoryItemId: r.inventoryItemId.toString(),
        inventoryCode: r.inventoryItem.inventoryCode,
        itemName,
        sku: v.sku,
        warehouseId: r.warehouseId.toString(),
        warehouseName: r.warehouse.name,
        warehouseCode: r.warehouse.code,
        locationId: r.locationId ? r.locationId.toString() : null,
        locationCode: r.location ? r.location.locationCode : null,
        batchId: r.batchId ? r.batchId.toString() : null,
        batchNumber: r.batch ? r.batch.batchNumber : null,
        stockStatus: r.stockStatus,
        direction: r.direction as 'IN' | 'OUT',
        quantityIn: r.quantityIn.toString(),
        quantityOut: r.quantityOut.toString(),
        quantityBefore: r.quantityBefore.toString(),
        quantityAfter: r.quantityAfter.toString(),
        unitCost: r.unitCost ? r.unitCost.toString() : null,
        transactionDate: r.transactionDate.toISOString(),
        createdAt: r.createdAt.toISOString(),
      };
    });

    return {
      data,
      nextCursor,
      totalEstimatedCount: data.length,
    };
  }
}
