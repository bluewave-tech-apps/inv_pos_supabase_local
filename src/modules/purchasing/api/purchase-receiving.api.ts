/**
 * Purchase Receiving Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchase-receiving.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { PurchaseReceiveService } from '../services/purchase-receive.service';
import {
  CreatePurchaseReceiptServerInputSchema,
  PurchaseReceiptFilterSchema,
  PostPurchaseReceiptRequestSchema,
} from '../schemas/purchase-receipt.schema';

const getReceiveService = () => new PurchaseReceiveService();

/**
 * Look up remaining balances of approved PO lines for goods receiving dock
 */
export const getPOLineBalancesServerFn = createServerFn({ method: 'GET' })
  .validator((poId: unknown) => z.string().min(1).parse(poId))
  .handler(async ({ data: poId }) => {
    return await getReceiveService().getPOLineBalances(poId);
  });

/**
 * Create a new draft Goods Receipt against an approved PO
 */
export const createPurchaseReceiptServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePurchaseReceiptServerInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getReceiveService().createPurchaseReceipt(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get single Purchase Receipt by ID
 */
export const getPurchaseReceiptServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    return await getReceiveService().getPurchaseReceiptById(id);
  });

/**
 * List Purchase Receipts with filters and pagination
 */
export const listPurchaseReceiptsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => PurchaseReceiptFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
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
    const ctx = await getTenantContext();
    return await getReceiveService().postPurchaseReceipt(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

