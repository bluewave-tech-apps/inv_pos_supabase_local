/**
 * Stock Transactions & Posting Engine Server Functions
 * Feature: 007-stock-balance-engine (T013, T026, T051)
 */

import { randomUUID } from 'node:crypto';
import Decimal from 'decimal.js';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
  STRICTLY_ACTIVE_WAREHOUSE_WHERE,
} from '@/modules/warehouse/utils/warehouse-filters';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { logSecurityEvent } from '@/modules/rbac/services/audit.server';
import { StockBalancesService } from '../services/stock-balances.service';
import { StockPostingEngine } from '../services/stock-posting-engine.service';
import type {
  TransferDispatchOrderDetailDTO,
  TransferDispatchReceiptLineSummaryDTO,
  TransferDispatchReceiptStatus,
  TransferReceiptHistoryEntryDTO,
  TransferReceiptHistoryLineDTO,
} from '../types/stock-balance.types';
import {
  PostInventoryTransactionRequestSchema,
  ReverseTransactionRequestSchema,
  OpeningStockFormSchema,
  TransferDispatchFormSchema,
  TransferReceiptFormSchema,
  TransferReturnToSourceFormSchema,
  ManualStockAdjustmentFormSchema,
} from '../schemas/stock-posting.schema';

const postingEngine = new StockPostingEngine();
const stockBalancesService = new StockBalancesService();

/**
 * US1 / T013: Post Opening Stock Balances Wizard Submission
 */
export const postOpeningStockServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpeningStockFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.adjustments.create',
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const idempotencyKey = `idemp-open-${ctx.companyId}-${randomUUID()}`;

    const transactionLines = data.lines.map((l) => ({
      inventoryItemId: l.inventoryItemId,
      warehouseId: data.warehouseId,
      locationId: l.locationId ?? null,
      stockStatus: l.stockStatus,
      quantity: l.quantity,
      direction: 'IN' as const,
      unitCost: l.unitCost ?? null,
      notes: l.notes ?? null,
    }));

    return await postingEngine.postTransaction(
      {
        companyId: ctx.companyId.toString(),
        warehouseId: data.warehouseId,
        transactionType: 'OPENING_BALANCE',
        idempotencyKey,
        notes: data.notes ?? 'Opening Stock Balance Onboarding',
        lines: transactionLines,
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * US3 / T026: Generic Atomic Stock Transaction Submission
 */
export const postStockTransactionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PostInventoryTransactionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.adjustments.create',
      warehouseId: data.warehouseId,
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await postingEngine.postTransaction(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * US6 / T044: Post Inter-Warehouse Transfer Dispatch
 */
export const postTransferDispatchServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransferDispatchFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.transfers.dispatch',
      warehouseId: data.originWarehouseId,
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const idempotencyKey = `idemp-td-${ctx.companyId}-${randomUUID()}`;

    return await postingEngine.postTransferDispatch(
      {
        ...data,
        companyId: ctx.companyId.toString(),
        idempotencyKey,
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * US6 / T044: Post Inter-Warehouse Transfer Receipt
 */
export const postTransferReceiptServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransferReceiptFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ isMutation: true });
    await authorizeOperation({
      requiredPermission: 'inventory.transfers.receive',
      warehouseId: data.destinationWarehouseId,
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const idempotencyKey = `idemp-tr-${ctx.companyId}-${randomUUID()}`;

    return await postingEngine.postTransferReceipt(
      {
        ...data,
        companyId: ctx.companyId.toString(),
        idempotencyKey,
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * Recall 100% of remaining IN_TRANSIT stock for a standalone (007) TRANSFER_DISPATCH back to origin AVAILABLE bins.
 * Enforces inventory.adjustments.approve + origin-warehouse ABAC scope.
 */
export const postTransferReturnToSourceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransferReturnToSourceFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const rawRef = data.dispatchTransactionId.trim();
    const isNumeric = /^\d+$/.test(rawRef);

    const targetTx = await prisma.inventoryTransaction.findFirst({
      where: isNumeric
        ? { companyId: ctx.companyId, id: BigInt(rawRef) }
        : { companyId: ctx.companyId, transactionNumber: rawRef },
      select: {
        id: true,
        warehouseId: true,
        transactionNumber: true,
        transactionType: true,
      },
    });

    if (!targetTx) {
      throw new Error(`Dispatch transaction "${rawRef}" not found.`);
    }

    await authorizeOperation({
      requiredPermission: 'inventory.adjustments.approve',
      warehouseId: targetTx.warehouseId.toString(),
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const idempotencyKey =
      data.idempotencyKey ?? `idemp-td-recall-${ctx.companyId}-${randomUUID()}`;

    return await postingEngine.postTransferReturnToSource(
      {
        companyId: ctx.companyId.toString(),
        dispatchTransactionId: targetTx.id.toString(),
        recallReason: data.recallReason,
        idempotencyKey,
      },
      ctx.employeeId?.toString()
    );
  });

/**
 * US7 / T051: Reverse Posted Stock Transaction (strict RBAC + warehouse ABAC + FR-029 transfer guard)
 */
export const reverseStockTransactionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReverseTransactionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();

    const targetTx = await prisma.inventoryTransaction.findFirst({
      where: {
        id: BigInt(data.transactionId),
        companyId: ctx.companyId,
      },
      select: {
        id: true,
        warehouseId: true,
        transactionNumber: true,
        transactionType: true,
      },
    });

    if (!targetTx) {
      throw new Error(`Transaction #${data.transactionId} not found.`);
    }

    await authorizeOperation({
      requiredPermission: 'inventory.adjustments.approve',
      warehouseId: targetTx.warehouseId.toString(),
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const result = await postingEngine.reverseTransaction(data, ctx.employeeId?.toString());

    await logSecurityEvent({
      actorAuthId: ctx.userId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'DOCUMENT_APPROVED',
      targetEntityType: 'DOCUMENT',
      targetEntityId: result.transactionId,
      newValues: {
        action: 'INVENTORY_TRANSACTION_REVERSED',
        originalTransactionId: targetTx.id.toString(),
        originalTransactionNumber: targetTx.transactionNumber,
        reversalTransactionNumber: result.transactionNumber,
      },
      reason: data.reversalReason,
    });

    return result;
  });

/**
 * Post Manual Stock Adjustment directly from Stock Ledger & Movements Workbench
 */
export const postManualStockAdjustmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ManualStockAdjustmentFormSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const empIdStr = ctx.employeeId?.toString();

    const createAuth = await authorizeOperation({
      requiredPermission: 'inventory.adjustments.create',
      warehouseId: data.warehouseId,
      employeeId: empIdStr,
      throwOnDenied: false,
    });
    if (!createAuth.allowed) {
      await authorizeOperation({
        requiredPermission: 'inventory.adjustments.approve',
        warehouseId: data.warehouseId,
        employeeId: empIdStr,
        throwOnDenied: true,
      });
    }

    // Reject Virtual Transit Warehouse
    const warehouseIdBigInt = BigInt(data.warehouseId);
    const transitWh = await prisma.warehouse.findFirst({
      where: {
        id: warehouseIdBigInt,
        OR: [
          { warehouseCode: 'WH-TRANSIT-VIRTUAL' },
          { transitWarehouseSettings: { some: {} } },
        ],
      },
      select: { warehouseCode: true },
    });
    if (transitWh) {
      throw new Error(
        `FORBIDDEN: Manual stock adjustments cannot target the Virtual Transit Warehouse (${transitWh.warehouseCode}).`
      );
    }

    const idempotencyKey =
      data.idempotencyKey ||
      `idemp-adj-${ctx.companyId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const result = await postingEngine.postTransaction(
      {
        companyId: ctx.companyId.toString(),
        warehouseId: data.warehouseId,
        transactionType: 'STOCK_ADJUSTMENT',
        referenceType: data.reasonCode,
        notes: `[${data.reasonCode}] ${data.notes.trim()}`,
        idempotencyKey,
        lines: [
          {
            inventoryItemId: data.inventoryItemId,
            warehouseId: data.warehouseId,
            locationId: data.locationId ?? null,
            batchId: data.batchId ?? null,
            stockStatus: data.stockStatus,
            quantity: data.quantity,
            direction: data.direction,
            unitCost: data.unitCost ?? null,
            notes: data.notes.trim(),
          },
        ],
      },
      empIdStr
    );

    await logSecurityEvent({
      actorAuthId: ctx.userId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'DOCUMENT_APPROVED',
      targetEntityType: 'DOCUMENT',
      targetEntityId: result.transactionId,
      newValues: {
        action: 'MANUAL_STOCK_ADJUSTMENT_POSTED',
        transactionNumber: result.transactionNumber,
        warehouseId: data.warehouseId,
        inventoryItemId: data.inventoryItemId,
        direction: data.direction,
        quantity: data.quantity,
        stockStatus: data.stockStatus,
        reasonCode: data.reasonCode,
      },
      reason: data.notes.trim(),
    });

    return result;
  });

/**
 * List warehouses for stock operations dropdowns (RBAC-scoped, strictly ACTIVE by default)
 */
export const listWarehousesForStockServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        includeInactive: z.boolean().optional(),
        branchId: z.string().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const scope = await stockBalancesService.resolveEmployeeFacilityScope(
      ctx.companyId,
      ctx.employeeId
    );

    if (!scope.isAllFacilities && scope.allowedWarehouseIds.length === 0) {
      return [];
    }

    const statusWhere = data?.includeInactive
      ? ACTIVE_NON_DELETED_WAREHOUSE_WHERE
      : STRICTLY_ACTIVE_WAREHOUSE_WHERE;

    const warehouses = await prisma.warehouse.findMany({
      where: {
        branch: {
          companyId: ctx.companyId,
          ...(data?.branchId ? { id: BigInt(data.branchId) } : {}),
        },
        ...statusWhere,
        ...(!scope.isAllFacilities ? { id: { in: scope.allowedWarehouseIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        warehouseCode: true,
        branchId: true,
        branch: { select: { name: true } },
        warehouseStatus: { select: { code: true } },
      },
      orderBy: { name: 'asc' },
    });

    return warehouses.map((w) => ({
      id: w.id.toString(),
      name: w.name,
      warehouseCode: w.warehouseCode,
      branchId: w.branchId.toString(),
      branchName: w.branch.name,
      statusCode: w.warehouseStatus.code,
    }));
  });

const DISPATCH_DETAIL_INCLUDE = {
  warehouse: { select: { id: true, name: true, warehouseCode: true } },
  destinationWarehouse: { select: { id: true, name: true, warehouseCode: true } },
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
} as const;

type DispatchTxWithDetails = Awaited<
  ReturnType<typeof prisma.inventoryTransaction.findMany<{ include: typeof DISPATCH_DETAIL_INCLUDE }>>
>[number];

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

async function buildTransferDispatchDetails(
  companyId: bigint,
  dispatchTxs: DispatchTxWithDetails[]
): Promise<TransferDispatchOrderDetailDTO[]> {
  if (dispatchTxs.length === 0) return [];

  const txNumbers = dispatchTxs.map((d) => d.transactionNumber);
  const receiptTxs = await prisma.inventoryTransaction.findMany({
    where: {
      companyId,
      transactionType: 'TRANSFER_RECEIPT',
      status: 'POSTED',
      referenceType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_DISPATCH_RECALL'] },
      referenceId: { in: txNumbers },
    },
    include: {
      postedByEmployee: { select: { firstName: true, lastName: true } },
      lines: {
        include: {
          inventoryItem: {
            select: {
              id: true,
              inventoryCode: true,
              productVariant: {
                select: {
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
  });

  const receiptsByDispatchNumber = new Map<string, typeof receiptTxs>();
  for (const r of receiptTxs) {
    if (!r.referenceId) continue;
    const arr = receiptsByDispatchNumber.get(r.referenceId) ?? [];
    arr.push(r);
    receiptsByDispatchNumber.set(r.referenceId, arr);
  }

  return dispatchTxs.map((dispatch) => {
    // Map origin location per (item, batch) from OUT lines
    const originLocationMap = new Map<string, string>();
    for (const l of dispatch.lines) {
      if (l.stockStatus === 'AVAILABLE' && l.direction === 'OUT' && l.location?.locationCode) {
        const key = `${l.inventoryItemId.toString()}::${l.batchId?.toString() ?? 'NONE'}`;
        originLocationMap.set(key, l.location.locationCode);
      }
    }

    // Aggregate dispatched IN_TRANSIT lines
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
      const existing = lineMetaMap.get(key);
      const qty = new Decimal(l.quantity.toString());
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

    // Aggregate prior receipt & recall lines
    const matchingReceipts = receiptsByDispatchNumber.get(dispatch.transactionNumber) ?? [];
    const receiptHistory: TransferReceiptHistoryEntryDTO[] = matchingReceipts.map((r) => {
      const isRecall = r.referenceType === 'TRANSFER_DISPATCH_RECALL';
      const rLineMap = new Map<
        string,
        {
          inventoryItemId: string;
          inventoryCode: string;
          itemName: string;
          batchNumber: string | null;
          locationCode: string | null;
          cleared: Decimal;
          intact: Decimal;
          damaged: Decimal;
          returned: Decimal;
          notes: string[];
        }
      >();

      for (const rl of r.lines) {
        const key = `${rl.inventoryItemId.toString()}::${rl.batchId?.toString() ?? 'NONE'}`;
        let entry = rLineMap.get(key);
        if (!entry) {
          entry = {
            inventoryItemId: rl.inventoryItemId.toString(),
            inventoryCode: rl.inventoryItem.inventoryCode,
            itemName: formatItemDisplayName(rl.inventoryItem),
            batchNumber: rl.batch?.batchNumber ?? null,
            locationCode: null,
            cleared: new Decimal(0),
            intact: new Decimal(0),
            damaged: new Decimal(0),
            returned: new Decimal(0),
            notes: [],
          };
          rLineMap.set(key, entry);
        }

        const q = new Decimal(rl.quantity.toString());
        if (rl.stockStatus === 'IN_TRANSIT' && rl.direction === 'OUT') {
          entry.cleared = entry.cleared.plus(q);
          if (rl.notes && rl.notes.includes('Shortage')) {
            entry.notes.push(rl.notes);
          }
        } else if (rl.stockStatus === 'AVAILABLE' && rl.direction === 'IN') {
          if (isRecall) {
            entry.returned = entry.returned.plus(q);
          } else {
            entry.intact = entry.intact.plus(q);
          }
          if (rl.location?.locationCode) {
            entry.locationCode = rl.location.locationCode;
          }
        } else if (rl.stockStatus === 'DAMAGED' && rl.direction === 'IN') {
          entry.damaged = entry.damaged.plus(q);
          if (!entry.locationCode && rl.location?.locationCode) {
            entry.locationCode = rl.location.locationCode;
          }
          if (rl.notes) {
            entry.notes.push(rl.notes);
          }
        }
      }

      let totalIntact = new Decimal(0);
      let totalDamaged = new Decimal(0);
      let totalShortage = new Decimal(0);
      let totalReturned = new Decimal(0);
      const historyLines: TransferReceiptHistoryLineDTO[] = [];

      for (const [key, entry] of rLineMap.entries()) {
        const shortage = Decimal.max(
          0,
          entry.cleared.minus(entry.intact).minus(entry.damaged).minus(entry.returned)
        );
        totalIntact = totalIntact.plus(entry.intact);
        totalDamaged = totalDamaged.plus(entry.damaged);
        totalShortage = totalShortage.plus(shortage);
        totalReturned = totalReturned.plus(entry.returned);

        const dispMeta = lineMetaMap.get(key);
        if (dispMeta) {
          dispMeta.intact = dispMeta.intact.plus(entry.intact);
          dispMeta.damaged = dispMeta.damaged.plus(entry.damaged);
          dispMeta.shortage = dispMeta.shortage.plus(shortage);
          dispMeta.returned = dispMeta.returned.plus(entry.returned);
        }

        historyLines.push({
          inventoryItemId: entry.inventoryItemId,
          inventoryCode: entry.inventoryCode,
          itemName: entry.itemName,
          batchNumber: entry.batchNumber,
          locationCode: entry.locationCode,
          quantityIntact: entry.intact.toFixed(4),
          quantityDamaged: entry.damaged.toFixed(4),
          quantityShortage: shortage.toFixed(4),
          quantityReturned: entry.returned.toFixed(4),
          notes: entry.notes.length > 0 ? entry.notes.join(' | ') : null,
        });
      }

      const empName = r.postedByEmployee
        ? `${r.postedByEmployee.firstName} ${r.postedByEmployee.lastName}`.trim()
        : null;

      return {
        id: r.id.toString(),
        transactionNumber: r.transactionNumber,
        status: r.status as any,
        transactionDate: r.transactionDate.toISOString(),
        postedAt: r.postedAt?.toISOString() ?? null,
        postedByEmployeeName: empName,
        notes: r.notes,
        isRecall,
        totalIntact: totalIntact.toFixed(4),
        totalDamaged: totalDamaged.toFixed(4),
        totalShortage: totalShortage.toFixed(4),
        totalReturned: totalReturned.toFixed(4),
        lines: historyLines,
      };
    });

    let totalDispatched = new Decimal(0);
    let totalCleared = new Decimal(0);
    let totalRemaining = new Decimal(0);
    let totalReturnedAll = new Decimal(0);
    const lineSummaries: TransferDispatchReceiptLineSummaryDTO[] = [];

    for (const meta of lineMetaMap.values()) {
      const cleared = meta.intact.plus(meta.damaged).plus(meta.shortage).plus(meta.returned);
      const remaining = Decimal.max(0, meta.dispatched.minus(cleared));
      totalDispatched = totalDispatched.plus(meta.dispatched);
      totalCleared = totalCleared.plus(cleared);
      totalRemaining = totalRemaining.plus(remaining);
      totalReturnedAll = totalReturnedAll.plus(meta.returned);

      lineSummaries.push({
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

    let receiptStatus: TransferDispatchReceiptStatus = 'PENDING';
    if (totalRemaining.lte(0) && totalDispatched.gt(0)) {
      receiptStatus = totalReturnedAll.gt(0) ? 'RETURNED_TO_SOURCE' : 'FULLY_RECEIVED';
    } else if (totalCleared.gt(0)) {
      receiptStatus = 'PARTIALLY_RECEIVED';
    }

    return {
      id: dispatch.id.toString(),
      transactionNumber: dispatch.transactionNumber,
      status: dispatch.status as any,
      transactionDate: dispatch.transactionDate.toISOString(),
      postedAt: dispatch.postedAt?.toISOString() ?? null,
      referenceId: dispatch.referenceId,
      notes: dispatch.notes,
      originWarehouse: {
        id: dispatch.warehouse.id.toString(),
        name: dispatch.warehouse.name,
        warehouseCode: dispatch.warehouse.warehouseCode,
      },
      destinationWarehouse: {
        id: dispatch.destinationWarehouse?.id.toString() ?? '',
        name: dispatch.destinationWarehouse?.name ?? 'Unknown',
        warehouseCode: dispatch.destinationWarehouse?.warehouseCode ?? '',
      },
      receiptStatus,
      totalDispatchedQty: totalDispatched.toFixed(4),
      totalClearedQty: totalCleared.toFixed(4),
      totalRemainingInTransitQty: totalRemaining.toFixed(4),
      receiptsCount: receiptHistory.length,
      lines: lineSummaries,
      receipts: receiptHistory,
    };
  });
}

/**
 * List Inter-Warehouse Transfer Dispatches with remaining in-transit & prior receipt summaries
 */
export const listPendingTransferDispatchesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        destinationWarehouseId: z.string().optional(),
        search: z.string().optional(),
        includeCompleted: z.boolean().default(false),
        limit: z.number().int().min(1).max(100).default(50),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }): Promise<TransferDispatchOrderDetailDTO[]> => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const scope = await stockBalancesService.resolveEmployeeFacilityScope(
      ctx.companyId,
      ctx.employeeId
    );

    if (!scope.isAllFacilities && scope.allowedWarehouseIds.length === 0) {
      return [];
    }

    const where: any = {
      companyId: ctx.companyId,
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

    if (data?.destinationWarehouseId) {
      where.destinationWarehouseId = BigInt(data.destinationWarehouseId);
    } else if (!scope.isAllFacilities) {
      where.OR = [
        { warehouseId: { in: scope.allowedWarehouseIds } },
        { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
      ];
    }

    if (data?.search?.trim()) {
      const q = data.search.trim();
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: [
            { transactionNumber: { contains: q, mode: 'insensitive' } },
            { referenceId: { contains: q, mode: 'insensitive' } },
            { warehouse: { name: { contains: q, mode: 'insensitive' } } },
            { destinationWarehouse: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const dispatches = await prisma.inventoryTransaction.findMany({
      where,
      include: DISPATCH_DETAIL_INCLUDE,
      orderBy: { transactionDate: 'desc' },
      take: data?.limit ?? 50,
    });

    const detailed = await buildTransferDispatchDetails(ctx.companyId, dispatches);
    if (data?.includeCompleted) {
      return detailed;
    }
    return detailed.filter(
      (d) => d.receiptStatus !== 'FULLY_RECEIVED' && d.receiptStatus !== 'RETURNED_TO_SOURCE'
    );
  });

/**
 * Fetch detailed line-by-line & receipt history info for a specific TRANSFER_DISPATCH
 */
export const getTransferDispatchDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        dispatchTransactionId: z.string().min(1),
      })
      .parse(data)
  )
  .handler(async ({ data }): Promise<TransferDispatchOrderDetailDTO | null> => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    const rawRef = data.dispatchTransactionId.trim();
    const isNumeric = /^\d+$/.test(rawRef);

    const dispatch = await prisma.inventoryTransaction.findFirst({
      where: isNumeric
        ? { companyId: ctx.companyId, id: BigInt(rawRef), transactionType: 'TRANSFER_DISPATCH' }
        : { companyId: ctx.companyId, transactionNumber: rawRef, transactionType: 'TRANSFER_DISPATCH' },
      include: DISPATCH_DETAIL_INCLUDE,
    });

    if (!dispatch) return null;
    const [detail] = await buildTransferDispatchDetails(ctx.companyId, [dispatch]);
    return detail ?? null;
  });

/**
 * Query Inventory Transactions History
 */
export const listStockTransactionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
        status: z.string().optional(),
        type: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(50),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const where: any = { companyId: ctx.companyId };

    if (data?.warehouseId) {
      where.warehouseId = BigInt(data.warehouseId);
    }
    if (data?.status) {
      where.status = data.status;
    }
    if (data?.type) {
      where.transactionType = data.type;
    }

    const page = data?.page ?? 1;
    const pageSize = data?.pageSize ?? 50;
    const skip = (page - 1) * pageSize;

    const [transactions, total] = await Promise.all([
      prisma.inventoryTransaction.findMany({
        where,
        include: {
          warehouse: { select: { name: true, warehouseCode: true } },
          destinationWarehouse: { select: { id: true, name: true, warehouseCode: true } },
          lines: {
            include: {
              inventoryItem: { select: { inventoryCode: true } },
            },
          },
          transferDispatches: {
            select: {
              id: true,
              dispatchNumber: true,
              status: true,
              transfer: { select: { id: true, transferNumber: true, status: true } },
            },
            take: 1,
          },
          transferReceipts: {
            select: {
              id: true,
              receiptNumber: true,
              status: true,
              transfer: { select: { id: true, transferNumber: true, status: true } },
            },
            take: 1,
          },
        },
        orderBy: { transactionDate: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.inventoryTransaction.count({ where }),
    ]);

    // Compute receipt/recall status summary for visible POSTED standalone TRANSFER_DISPATCH rows
    const postedDispatchNumbers = transactions
      .filter(
        (t) =>
          t.transactionType === 'TRANSFER_DISPATCH' &&
          t.status === 'POSTED' &&
          t.referenceType !== 'INVENTORY_TRANSFER_DISPATCH' &&
          t.transferDispatches.length === 0
      )
      .map((t) => t.transactionNumber);

    const receiptTotalsByDispatch = new Map<
      string,
      { cleared: Decimal; recalled: Decimal; count: number }
    >();

    if (postedDispatchNumbers.length > 0) {
      const linkedReceipts = await prisma.inventoryTransaction.findMany({
        where: {
          companyId: ctx.companyId,
          transactionType: 'TRANSFER_RECEIPT',
          status: 'POSTED',
          referenceType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_DISPATCH_RECALL'] },
          referenceId: { in: postedDispatchNumbers },
        },
        include: {
          lines: {
            where: {
              stockStatus: 'IN_TRANSIT',
              direction: 'OUT',
            },
            select: { quantity: true },
          },
        },
      });

      for (const lr of linkedReceipts) {
        if (!lr.referenceId) continue;
        const curr = receiptTotalsByDispatch.get(lr.referenceId) ?? {
          cleared: new Decimal(0),
          recalled: new Decimal(0),
          count: 0,
        };
        curr.count += 1;
        const isRecall = lr.referenceType === 'TRANSFER_DISPATCH_RECALL';
        for (const l of lr.lines) {
          const qty = new Decimal(l.quantity.toString());
          curr.cleared = curr.cleared.plus(qty);
          if (isRecall) {
            curr.recalled = curr.recalled.plus(qty);
          }
        }
        receiptTotalsByDispatch.set(lr.referenceId, curr);
      }
    }

    return {
      data: transactions.map((t) => {
        const linkedDispatch = t.transferDispatches[0];
        const linkedReceipt = t.transferReceipts[0];
        const isFormalTransfer = Boolean(
          linkedDispatch ||
            linkedReceipt ||
            t.referenceType === 'INVENTORY_TRANSFER_DISPATCH' ||
            t.referenceType === 'INVENTORY_TRANSFER_RECEIPT'
        );
        const formalTransfer = linkedDispatch?.transfer ?? linkedReceipt?.transfer ?? null;

        let receiptStatus: TransferDispatchReceiptStatus | null = null;
        let totalDispatchedQty: string | null = null;
        let totalRemainingInTransitQty: string | null = null;
        let receiptsCount = 0;
        let canRecallToSource = false;

        if (t.transactionType === 'TRANSFER_DISPATCH' && t.status === 'POSTED' && !isFormalTransfer) {
          let dispQty = new Decimal(0);
          for (const l of t.lines) {
            if (l.stockStatus === 'IN_TRANSIT' && l.direction === 'IN') {
              dispQty = dispQty.plus(new Decimal(l.quantity.toString()));
            }
          }
          const recSummary = receiptTotalsByDispatch.get(t.transactionNumber);
          const cleared = recSummary?.cleared ?? new Decimal(0);
          const recalled = recSummary?.recalled ?? new Decimal(0);
          const remaining = Decimal.max(0, dispQty.minus(cleared));
          receiptsCount = recSummary?.count ?? 0;
          totalDispatchedQty = dispQty.toFixed(4);
          totalRemainingInTransitQty = remaining.toFixed(4);
          canRecallToSource = remaining.gt(0);
          if (remaining.lte(0) && dispQty.gt(0)) {
            receiptStatus = recalled.gt(0) ? 'RETURNED_TO_SOURCE' : 'FULLY_RECEIVED';
          } else if (cleared.gt(0)) {
            receiptStatus = 'PARTIALLY_RECEIVED';
          } else {
            receiptStatus = 'PENDING';
          }
        }

        const canReverse =
          t.status === 'POSTED' &&
          t.transactionType !== 'INVENTORY_REVERSAL' &&
          t.transactionType !== 'TRANSFER_DISPATCH' &&
          t.transactionType !== 'TRANSFER_RECEIPT';

        return {
          id: t.id.toString(),
          transactionNumber: t.transactionNumber,
          transactionType: t.transactionType,
          status: t.status,
          warehouseName: t.warehouse.name,
          warehouseCode: t.warehouse.warehouseCode,
          destinationWarehouseId: t.destinationWarehouseId?.toString() ?? null,
          destinationWarehouseName: t.destinationWarehouse?.name ?? null,
          referenceType: t.referenceType ?? null,
          referenceId: t.referenceId ?? null,
          isFormalTransfer,
          formalTransferId: formalTransfer?.id.toString() ?? null,
          formalTransferNumber: formalTransfer?.transferNumber ?? null,
          formalTransferStatus: formalTransfer?.status ?? null,
          formalDocumentNumber:
            linkedDispatch?.dispatchNumber ?? linkedReceipt?.receiptNumber ?? null,
          transactionDate: t.transactionDate.toISOString(),
          postedAt: t.postedAt?.toISOString() ?? null,
          notes: t.notes,
          linesCount: t.lines.length,
          receiptStatus,
          totalDispatchedQty,
          totalRemainingInTransitQty,
          receiptsCount,
          canReverse,
          canRecallToSource,
        };
      }),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  });
