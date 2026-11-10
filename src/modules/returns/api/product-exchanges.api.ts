/**
 * Server Functions for Product Exchanges
 * Feature: 010-transactions-management (US5: T042)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { CreateProductExchangeRequestSchema } from '../schemas/returns.schema';
import { productExchangeService } from '../services/product-exchange.service';

export const executeProductExchangeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    CreateProductExchangeRequestSchema.extend({
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...payload } = data;
    return await productExchangeService.executeProductExchange(payload, actorEmployeeId);
  });

export const listProductExchangesServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    return await productExchangeService.listProductExchanges(data);
  });

