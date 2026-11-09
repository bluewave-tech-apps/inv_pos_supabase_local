/**
 * Supplier Pricing & Price Variance Server Functions
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/supplier-pricing.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { SupplierPricingService } from '../services/supplier-pricing.service';
import type { PriceVarianceFilter } from '../types/purchasing.types';

const getPricingService = () => new SupplierPricingService();

const PriceVarianceFilterSchema = z.object({
  supplierId: z.string().optional(),
  productId: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

/**
 * Look up active contracted supplier price
 */
export const getContractedPriceServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) =>
    z
      .object({
        supplierId: z.string().min(1),
        productId: z.string().min(1),
        variantId: z.string().nullable().optional(),
        uomId: z.string().min(1),
      })
      .parse(params)
  )
  .handler(async ({ data }) => {
    return await getPricingService().getContractedPrice(data);
  });

/**
 * Query price variance report entries
 */
export const getPriceVariancesServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => PriceVarianceFilterSchema.parse(filter || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPricingService().getPriceVariances({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

