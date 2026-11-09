/**
 * Purchase Orders Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchase-orders.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { PurchaseOrderService } from '../services/purchase-order.service';
import {
  CreatePurchaseOrderRequestSchema,
  PurchaseOrderFilterSchema,
  SubmitPurchaseOrderRequestSchema,
  ApprovePurchaseOrderRequestSchema,
  RejectPurchaseOrderRequestSchema,
  RevisePurchaseOrderRequestSchema,
  ClosePurchaseOrderRequestSchema,
} from '../schemas/purchase-order.schema';

const getPoService = () => new PurchaseOrderService();

/**
 * Create a new draft Purchase Order
 */
export const createPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().createPurchaseOrder(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get single Purchase Order by ID
 */
export const getPurchaseOrderServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    return await getPoService().getPurchaseOrderById(id);
  });

/**
 * List Purchase Orders with filtering and pagination
 */
export const listPurchaseOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => PurchaseOrderFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().listPurchaseOrders({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * Submit Purchase Order for Approval (US2)
 */
export const submitPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SubmitPurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().submitPurchaseOrder(
      data.purchaseOrderId,
      data.comments,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Approve Purchase Order (US2)
 */
export const approvePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ApprovePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().approvePurchaseOrder(
      data.purchaseOrderId,
      data.comments,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Reject Purchase Order (US2)
 */
export const rejectPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RejectPurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().rejectPurchaseOrder(
      data.purchaseOrderId,
      data.rejectionReason,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Revise approved Purchase Order (US9)
 */
export const revisePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RevisePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().revisePurchaseOrder(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get Purchase Order revisions history (US9)
 */
export const getPurchaseOrderRevisionsServerFn = createServerFn({ method: 'GET' })
  .validator((poId: unknown) => z.string().min(1).parse(poId))
  .handler(async ({ data: poId }) => {
    return await getPoService().getPurchaseOrderRevisions(poId);
  });

/**
 * Close Purchase Order
 */
export const closePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ClosePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().closePurchaseOrder(
      data.purchaseOrderId,
      data.closureReason,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });
