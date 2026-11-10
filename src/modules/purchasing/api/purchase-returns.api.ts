/**
 * Server Functions for Purchase Returns
 * Feature: 010-transactions-management (US6: T047)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreatePurchaseReturnRequestSchema,
  PostPurchaseReturnRequestSchema,
  purchaseReturnService,
} from '../services/purchase-return.service';

export const createPurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    CreatePurchaseReturnRequestSchema.extend({
      createdByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { createdByEmployeeId, ...payload } = data;
    return await purchaseReturnService.createPurchaseReturn(payload, createdByEmployeeId);
  });

export const approvePurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      purchaseReturnId: z.string().min(1),
      approverEmployeeId: z.string().min(1),
      notes: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    return await purchaseReturnService.approvePurchaseReturn(data);
  });

export const postPurchaseReturnServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    PostPurchaseReturnRequestSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...payload } = data;
    return await purchaseReturnService.postPurchaseReturn(payload, actorEmployeeId);
  });

export const listPurchaseReturnsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional(),
      supplierId: z.string().optional(),
      status: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    return await purchaseReturnService.listPurchaseReturns(data);
  });

