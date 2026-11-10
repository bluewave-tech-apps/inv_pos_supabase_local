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
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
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
      companyId: data.companyId || ctx.companyId,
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
      companyId: data?.companyId || ctx.companyId,
      branchId: data?.branchId || ctx.branchId,
      storeId: data?.storeId,
      onlyActive: data?.onlyActive,
    });
  });

export const createPOSTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePosTerminalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posTerminalService.createTerminal(data, ctx.companyId);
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
      companyId: data?.companyId || ctx.companyId,
      search: data?.search,
      onlyActive: data?.onlyActive,
      limit: data?.limit,
    });
  });

export const createCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCustomerSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await customerService.createCustomer(data, ctx.companyId);
  });

export const recalculatePOSCartForCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        customerId: z.string().nullable(),
        items: z.array(
          z.object({
            inventoryItemId: z.string(),
            quantity: z.string(),
            unitPrice: z.string(),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await customerService.recalculateCartPricesForCustomer({
      companyId: data.companyId || ctx.companyId,
      customerId: data.customerId,
      items: data.items,
    });
  });

