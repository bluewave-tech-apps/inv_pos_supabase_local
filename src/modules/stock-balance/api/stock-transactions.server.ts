/**
 * Stock Transactions & Posting Engine Server Functions
 * Feature: 007-stock-balance-engine (T013, T026, T051)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
  STRICTLY_ACTIVE_WAREHOUSE_WHERE,
} from '@/modules/warehouse/utils/warehouse-filters';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StockBalancesService } from '../services/stock-balances.service';
import { StockPostingEngine } from '../services/stock-posting-engine.service';
import {
  PostInventoryTransactionRequestSchema,
  ReverseTransactionRequestSchema,
  OpeningStockFormSchema,
  TransferDispatchFormSchema,
  TransferReceiptFormSchema,
} from '../schemas/stock-posting.schema';

const postingEngine = new StockPostingEngine();
const stockBalancesService = new StockBalancesService();

/**
 * US1 / T013: Post Opening Stock Balances Wizard Submission
 */
export const postOpeningStockServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpeningStockFormSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    const idempotencyKey = `idemp-open-${ctx.companyId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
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
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    const idempotencyKey = `idemp-td-${ctx.companyId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    const idempotencyKey = `idemp-tr-${ctx.companyId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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
 * US7 / T051: Reverse Posted Stock Transaction
 */
export const reverseStockTransactionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReverseTransactionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      throwOnDenied: false,
    });

    const ctx = await getTenantContext();
    return await postingEngine.reverseTransaction(data, ctx.employeeId?.toString());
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
          destinationWarehouse: { select: { name: true, warehouseCode: true } },
          lines: {
            include: {
              inventoryItem: { select: { inventoryCode: true } },
            },
          },
        },
        orderBy: { transactionDate: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.inventoryTransaction.count({ where }),
    ]);

    return {
      data: transactions.map((t) => ({
        id: t.id.toString(),
        transactionNumber: t.transactionNumber,
        transactionType: t.transactionType,
        status: t.status,
        warehouseName: t.warehouse.name,
        warehouseCode: t.warehouse.warehouseCode,
        destinationWarehouseName: t.destinationWarehouse?.name ?? null,
        transactionDate: t.transactionDate.toISOString(),
        postedAt: t.postedAt?.toISOString() ?? null,
        notes: t.notes,
        linesCount: t.lines.length,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  });
