/**
 * Server Functions for Fulfillment Configuration Settings
 * Feature: 020-fulfillment-shipment-management
 * Task: T074
 * @module modules/fulfillment/api/fulfillment-settings.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { UpdateFulfillmentSettingsSchema } from '../schemas/fulfillment-settings.schema';

export const getFulfillmentSettingsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional().nullable(),
      warehouseId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { fulfillmentSettingsService } = await import(
      '../services/fulfillment-settings.service'
    );
    return await fulfillmentSettingsService.getSettings(
      ctx.companyId.toString(),
      payload.branchId,
      payload.warehouseId
    );
  });

export const updateFulfillmentSettingsFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: UpdateFulfillmentSettingsSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { fulfillmentSettingsService } = await import(
      '../services/fulfillment-settings.service'
    );
    return await fulfillmentSettingsService.updateSettings({
      ...payload.data,
      companyId: ctx.companyId.toString(),
    });
  });
