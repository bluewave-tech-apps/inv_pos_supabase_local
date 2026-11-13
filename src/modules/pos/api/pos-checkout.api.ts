/**
 * POS Checkout, Product Lookup & Terminal Server Functions
 * Feature: 010-transactions-management (US1: T016)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { posSalesService } from '../services/pos-sales.service';
import { posTerminalService } from '../services/pos-terminal.service';
import { customerService } from '@/modules/sales/services/customer.service';
import {
  POSCheckoutRequestSchema,
  CreatePosTerminalSchema,
  CreateCustomerSchema,
} from '../schemas/pos.schema';

export const executePOSCheckoutServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => POSCheckoutRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSalesService.executeCheckout(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const lookupPOSProductsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        warehouseId: z.string(),
        search: z.string().optional(),
        categoryId: z.string().optional(),
        limit: z.number().int().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posSalesService.lookupProductsForPOS({
      companyId: data.companyId || ctx.companyId.toString(),
      warehouseId: data.warehouseId,
      search: data.search,
      categoryId: data.categoryId,
      limit: data.limit,
    });
  });

export const listPOSTerminalsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        onlyActive: z.boolean().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posTerminalService.listTerminals({
      companyId: data?.companyId || ctx.companyId.toString(),
      branchId: data?.branchId,
      storeId: data?.storeId,
      onlyActive: data?.onlyActive,
    });
  });

export const createPOSTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePosTerminalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posTerminalService.createTerminal(data, ctx.companyId.toString());
  });

export const listCustomersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        search: z.string().optional(),
        onlyActive: z.boolean().optional(),
        limit: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await customerService.listCustomers({
      companyId: data?.companyId || ctx.companyId.toString(),
      search: data?.search,
      onlyActive: data?.onlyActive,
      limit: data?.limit,
    });
  });

export const createCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCustomerSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await customerService.createCustomer(data, ctx.companyId.toString());
  });

export const recalculatePOSCartForCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        customerId: z.string().nullable(),
        customerGroupIds: z.array(z.string()).optional(),
        posTerminalId: z.string().optional(),
        storeId: z.string().optional(),
        branchId: z.string().optional(),
        items: z.array(
          z.object({
            inventoryItemId: z.string(),
            productId: z.string().optional(),
            productVariantId: z.string().optional().nullable(),
            unitOfMeasureId: z.string().optional(),
            name: z.string().optional(),
            quantity: z.string(),
            unitPrice: z.string(),
            currentPriceListCode: z.string().optional().nullable(),
            manualPrice: z.string().optional().nullable(),
            manualPriceReason: z.string().optional().nullable(),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const companyId = data.companyId || ctx.companyId.toString();

    // Use centralized PosPricingService
    const { PosPricingService } = await import('../services/pos-pricing.service');
    const diff = await PosPricingService.calculateCustomerChangePriceDiff({
      companyId,
      newCustomerId: data.customerId,
      newCustomerGroupIds: data.customerGroupIds,
      posTerminalId: data.posTerminalId,
      storeId: data.storeId,
      branchId: data.branchId,
      items: data.items.map((i) => ({
        inventoryItemId: i.inventoryItemId,
        productId: i.productId || i.inventoryItemId,
        productVariantId: i.productVariantId,
        unitOfMeasureId: i.unitOfMeasureId || '1',
        name: i.name || `Item #${i.inventoryItemId}`,
        quantity: i.quantity,
        currentUnitPrice: i.unitPrice,
        currentPriceListCode: i.currentPriceListCode,
        manualPrice: i.manualPrice,
        manualPriceReason: i.manualPriceReason,
      })),
    });

    return diff;
  });

export const validatePosCheckoutPricingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        customerId: z.string().optional().nullable(),
        posTerminalId: z.string().optional().nullable(),
        storeId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
        items: z.array(
          z.object({
            inventoryItemId: z.string(),
            productId: z.string().optional(),
            productVariantId: z.string().optional().nullable(),
            unitOfMeasureId: z.string().optional(),
            quantity: z.string(),
            unitPrice: z.string(),
            isManualPriceOverride: z.boolean().optional(),
            manualPriceReason: z.string().optional().nullable(),
            approvedByEmployeeId: z.string().optional().nullable(),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const companyId = data.companyId || ctx.companyId.toString();
    const { PosPricingService } = await import('../services/pos-pricing.service');

    const validationErrors: string[] = [];
    const snapshots: Record<string, any> = {};

    for (const item of data.items) {
      const res = await PosPricingService.resolveScannedItemPrice({
        companyId,
        productId: item.productId || item.inventoryItemId,
        productVariantId: item.productVariantId,
        unitOfMeasureId: item.unitOfMeasureId || '1',
        quantity: item.quantity,
        customerId: data.customerId,
        posTerminalId: data.posTerminalId,
        storeId: data.storeId,
        branchId: data.branchId,
        manualPrice: item.isManualPriceOverride ? item.unitPrice : undefined,
        manualPriceReason: item.manualPriceReason ?? undefined,
      });

      if (res.status === 'CONFLICT') {
        validationErrors.push(`Pricing conflict for item ${item.inventoryItemId}: ${res.conflictDetails?.message}`);
      } else if (res.status === 'UNRESOLVED' && !item.isManualPriceOverride) {
        validationErrors.push(`Price missing for item ${item.inventoryItemId}`);
      } else if (res.status === 'RESOLVED') {
        snapshots[item.inventoryItemId] = res.snapshot;
        if (!item.isManualPriceOverride && Number(item.unitPrice) !== Number(res.finalUnitPrice)) {
          validationErrors.push(
            `Cart price ${item.unitPrice} does not match authoritative price ${res.finalUnitPrice} for item ${item.inventoryItemId}`
          );
        }
      }
    }

    return {
      isValid: validationErrors.length === 0,
      validationErrors,
      snapshots,
    };
  });

export const previewPOSPromotionsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().default('1'),
        storeId: z.string().optional().nullable(),
        warehouseId: z.string().optional().nullable(),
        posTerminalId: z.string().optional().nullable(),
        customerId: z.string().optional().nullable(),
        couponCodes: z.array(z.string()).default([]),
        lines: z.array(
          z.object({
            lineId: z.string(),
            inventoryItemId: z.string(),
            productId: z.string().optional().nullable(),
            variantId: z.string().optional().nullable(),
            categoryId: z.string().optional().nullable(),
            brandId: z.string().optional().nullable(),
            quantity: z.union([z.string(), z.number()]),
            unitPrice: z.union([z.string(), z.number()]),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.previewCartPromotions({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
    });
  });

export const validatePOSCouponServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        code: z.string().min(1),
        customerId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.validateCouponForPos({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
    });
  });

export const authorizePOSManualDiscountServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().default('1'),
        approvedByEmployeeId: z.string().optional().nullable(),
        cartSubtotal: z.union([z.string(), z.number()]),
        manualDiscountAmount: z.union([z.string(), z.number()]),
        appliedPromotionsCount: z.number().int().default(0),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.authorizeManualDiscount({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
      cashierEmployeeId: ctx.employeeId?.toString() ?? null,
    });
  });


