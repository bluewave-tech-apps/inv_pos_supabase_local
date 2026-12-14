/**
 * Supplier Pricing & Price Variance Server Functions
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/supplier-pricing.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.supplier.view', 'purchasing.orders.create', 'suppliers.price.manage'],
    });
    const supplier = await prisma.supplier.findFirst({
      where: { id: BigInt(data.supplierId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!supplier) {
      throw new AuthGuardError('FORBIDDEN: Supplier not found in your company.', 403, 'FORBIDDEN');
    }
    return await getPricingService().getContractedPrice(data);
  });

/**
 * Query price variance report entries
 */
export const getPriceVariancesServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => PriceVarianceFilterSchema.parse(filter || {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.reports.price_variance', 'purchasing.reports.view'],
    });
    return await getPricingService().getPriceVariances({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

