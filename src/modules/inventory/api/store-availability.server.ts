/**
 * Store Availability Server Functions
 * Feature: 007-stock-balance-engine (US2 / T018)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { StoreAvailabilityService } from '../services/store-availability.service';
import {
  StoreAvailabilityQuerySchema,
  StoreOrderAllocationRequestSchema,
} from '../schemas/stock-balance.schema';

const availabilityService = new StoreAvailabilityService();

/**
 * Get real-time sellable inventory aggregated for a retail store
 */
export const getStoreAvailabilityServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => StoreAvailabilityQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await availabilityService.getStoreAvailability(data);
  });

/**
 * Calculate multi-warehouse priority routing and split allocation plan
 */
export const calculateStoreAllocationPlanServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => StoreOrderAllocationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await availabilityService.calculateAllocationPlan(data);
  });

/**
 * List stores accessible to company
 */
export const listStoresForAvailabilityServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext();
    const stores = await prisma.store.findMany({
      where: {
        branch: { companyId: ctx.companyId },
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        storeCode: true,
        branch: { select: { name: true, branchCode: true } },
      },
      orderBy: { name: 'asc' },
    });

    return stores.map((s) => ({
      id: s.id,
      name: s.name,
      storeCode: s.storeCode,
      branchName: s.branch.name,
    }));
  });

