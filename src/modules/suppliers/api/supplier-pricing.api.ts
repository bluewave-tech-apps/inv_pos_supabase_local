/**
 * Supplier Tiered Pricing Server Functions & API
 * Feature: 009-supplier-management (US5: T047)
 * @module modules/suppliers/api/supplier-pricing.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { Decimal } from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierPricingService } from '../services/supplier-pricing.service';
import {
  CreatePriceScheduleSchema,
  ApprovePriceScheduleSchema,
} from '../schemas/supplier-pricing.schema';

const getPricingService = () => new SupplierPricingService();

/**
 * Create a draft price schedule with tiered volume price breaks
 */
export const createPriceScheduleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePriceScheduleSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.price.manage', {
      isMutation: true,
    });
    return await getPricingService().createPriceSchedule(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * Approve or reject a price schedule
 */
export const approvePriceScheduleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ApprovePriceScheduleSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.price.manage', {
      isMutation: true,
    });
    return await getPricingService().approvePriceSchedule(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * List price schedules for a specific supplier product mapping
 */
export const listPriceSchedulesServerFn = createServerFn({ method: 'GET' })
  .validator((supplierProductId: unknown) => z.string().min(1).parse(supplierProductId))
  .handler(async ({ data: supplierProductId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.price.manage',
    ]);
    return await getPricingService().listPriceSchedules(
      parseBigIntId(supplierProductId, 'supplierProductId'),
      ctx.companyId
    );
  });

/**
 * List all price schedules for a supplier across all linked products
 */
export const listAllSupplierPriceSchedulesServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.price.manage',
    ]);
    return await getPricingService().listAllSupplierPriceSchedules(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Resolve price for a specific product, quantity, and date
 */
export const resolveSupplierPriceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        supplierProductId: z.string().min(1),
        quantity: z.string().min(1),
        currencyId: z.number().int(),
        orderDate: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.price.manage',
      'purchasing.orders.create',
    ]);
    const safeSupplierProductId = parseBigIntId(
      data.supplierProductId,
      'supplierProductId'
    );
    const sp = await prisma.supplierProduct.findFirst({
      where: {
        id: safeSupplierProductId,
        supplier: { companyId: ctx.companyId },
      },
      select: { id: true },
    });
    if (!sp) {
      throw new Error('Supplier product mapping not found in your company');
    }
    const res = await getPricingService().resolvePrice({
      supplierProductId: safeSupplierProductId,
      quantity: new Decimal(data.quantity),
      currencyId: data.currencyId,
      orderDate: data.orderDate ? new Date(data.orderDate) : new Date(),
    });

    if (!res) return null;

    return {
      unitPrice: res.unitPrice.toString(),
      priceScheduleId: res.priceScheduleId.toString(),
      priceBreakId: res.priceBreakId.toString(),
      tierMinQuantity: res.tierMinQuantity.toString(),
      tierMaxQuantity: res.tierMaxQuantity ? res.tierMaxQuantity.toString() : null,
    };
  });

