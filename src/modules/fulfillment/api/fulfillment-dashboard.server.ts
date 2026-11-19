/**
 * Server Functions for Fulfillment Dashboard & Analytics
 * Feature: 020-fulfillment-shipment-management
 * Task: T074
 * @module modules/fulfillment/api/fulfillment-dashboard.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getFulfillmentDashboardKPIsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional().nullable(),
      warehouseId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { fulfillmentAnalyticsService } = await import(
      '../services/fulfillment-analytics.service'
    );
    return await fulfillmentAnalyticsService.getDashboardKPIs(payload);
  });
