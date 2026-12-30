/**
 * Server Functions for Fulfillment Dashboard & Analytics
 * Feature: 020-fulfillment-shipment-management
 * Task: T074
 * @module modules/fulfillment/api/fulfillment-dashboard.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';

export const getFulfillmentDashboardKPIsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional().nullable(),
      warehouseId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.fulfillment.dashboard', 'sales.fulfillment.view'],
    });
    const { fulfillmentAnalyticsService } = await import(
      '../services/fulfillment-analytics.service'
    );
    return await fulfillmentAnalyticsService.getDashboardKPIs({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });
