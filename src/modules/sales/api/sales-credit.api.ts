/**
 * Customer Credit Exposure, Profile & Override Server Functions
 * Feature: 016-sales-management (T051)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { salesCreditService } from '../services/sales-credit.service';
import { salesAuthService } from '../services/sales-auth.service';
import {
  UpdateCustomerCreditProfileSchema,
  PlaceCreditHoldSchema,
  ReleaseCreditHoldSchema,
} from '../schemas/sales.schema';

export const getCustomerCreditStatusServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ customerId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await salesAuthService.assertAuthorized({
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      requiredPermission: 'sales.credit.view',
    });
    return await salesCreditService.calculateCreditExposure(
      ctx.companyId,
      data.customerId
    );
  });

export const listCreditDashboardServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await getTenantContext();
    await salesAuthService.assertAuthorized({
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      requiredPermission: 'sales.credit.view',
    });
    return await salesCreditService.listCreditDashboard(ctx.companyId);
  }
);

export const upsertCustomerCreditProfileServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateCustomerCreditProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesCreditService.upsertCreditProfile(
      ctx.companyId,
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const placeCreditHoldServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PlaceCreditHoldSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesCreditService.placeHold(
      ctx.companyId,
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const releaseCreditHoldServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReleaseCreditHoldSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesCreditService.releaseHold(
      ctx.companyId,
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const overrideOrderCreditServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        salesOrderId: z.string().min(1),
        reason: z.string().min(5, 'Override justification must be at least 5 characters'),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (!ctx.employeeId) {
      throw new Error('Active employee context required for credit hold overrides.');
    }
    return await salesCreditService.overrideOrderCredit(
      {
        companyId: ctx.companyId,
        salesOrderId: data.salesOrderId,
        reason: data.reason,
      },
      ctx.employeeId.toString()
    );
  });
