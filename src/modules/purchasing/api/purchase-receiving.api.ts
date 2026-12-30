/**
 * Purchase Receiving Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchase-receiving.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { PurchaseReceiveService } from '../services/purchase-receive.service';
import {
  CreatePurchaseReceiptServerInputSchema,
  PurchaseReceiptFilterSchema,
  PostPurchaseReceiptRequestSchema,
  AssociateReceiptLineInventoryItemSchema,
  QuickOnboardAndAssociateLineSchema,
  ReassignReceiptWarehouseSchema,
  CheckSerialConflictsInputSchema,
} from '../schemas/purchase-receipt.schema';

const getReceiveService = () => new PurchaseReceiveService();

/**
 * Look up remaining balances of approved PO lines for goods receiving dock
 */
export const getPOLineBalancesServerFn = createServerFn({ method: 'GET' })
  .validator((poId: unknown) => z.string().min(1).parse(poId))
  .handler(async ({ data: poId }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.receipt.view', 'purchasing.receipt.create', 'purchasing.orders.view'],
    });
    const po = await prisma.purchaseOrder.findFirst({
      where: { id: BigInt(poId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!po) {
      throw new AuthGuardError('FORBIDDEN: Purchase order not found in your company.', 403, 'FORBIDDEN');
    }
    return await getReceiveService().getPOLineBalances(poId);
  });

/**
 * Create a new draft Goods Receipt against an approved PO
 */
export const createPurchaseReceiptServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePurchaseReceiptServerInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.create',
      isMutation: true,
    });
    return await getReceiveService().createPurchaseReceipt(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    );
  });

/**
 * Get single Purchase Receipt by ID
 */
export const getPurchaseReceiptServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.view',
    });
    const receipt = await prisma.purchaseReceipt.findFirst({
      where: { id: BigInt(id), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!receipt) {
      throw new AuthGuardError('FORBIDDEN: Purchase receipt not found in your company.', 403, 'FORBIDDEN');
    }
    return await getReceiveService().getPurchaseReceiptById(id);
  });

/**
 * List Purchase Receipts with filters and pagination
 */
export const listPurchaseReceiptsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => PurchaseReceiptFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.view',
    });
    return await getReceiveService().listPurchaseReceipts({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * Post Goods Receipt atomically into inventory balances and perpetual ledger (US5)
 */
export const postPurchaseReceiptServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PostPurchaseReceiptRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.post',
      isMutation: true,
    });
    return await getReceiveService().postPurchaseReceipt(
      data,
      ctx.employeeId.toString()
    );
  });

/**
 * Associate an existing active InventoryItem to a DRAFT Purchase Receipt Line
 */
export const associateReceiptLineInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AssociateReceiptLineInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.create',
      isMutation: true,
    });
    return await getReceiveService().associateInventoryItemToReceiptLine(ctx.companyId, data);
  });

/**
 * Quick-onboard a new InventoryItem (provisioning a default variant for standalone products)
 * and associate it with a PO Line and/or DRAFT Receipt Line.
 */
export const quickOnboardAndAssociateLineServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => QuickOnboardAndAssociateLineSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.create',
      isMutation: true,
    });
    return await getReceiveService().quickOnboardAndAssociateLine(
      ctx.companyId,
      data,
      ctx.employeeId.toString()
    );
  });

/**
 * Reassign a DRAFT Goods Receipt's destination warehouse to a valid physical warehouse
 */
export const reassignReceiptWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReassignReceiptWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.create',
      isMutation: true,
    });
    return await getReceiveService().reassignReceiptWarehouse(ctx.companyId, data);
  });

/**
 * Check candidate serial numbers against existing company serial registry for uniqueness conflicts.
 */
export const checkSerialConflictsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CheckSerialConflictsInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.receipt.create', 'purchasing.receipt.view'],
      isMutation: true,
    });
    return await getReceiveService().checkSerialNumberConflicts(ctx.companyId, data.serialNumbers);
  });

