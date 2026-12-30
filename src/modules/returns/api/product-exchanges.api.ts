/**
 * Server Functions for Product Exchanges
 * Feature: 010-transactions-management (US5: T042)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { CreateProductExchangeRequestSchema } from '../schemas/returns.schema';
import { productExchangeService } from '../services/product-exchange.service';

export const executeProductExchangeServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreateProductExchangeRequestSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['pos.exchange.create', 'returns.exchanges'],
      isMutation: true,
    });
    const { actorEmployeeId: _ignored, ...payload } = data;
    return await productExchangeService.executeProductExchange(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const listProductExchangesServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['returns.exchanges', 'returns.sales.list'],
    });
    return await productExchangeService.listProductExchanges({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

