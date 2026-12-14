/**
 * Server Functions for Fulfillment Configuration Settings
 * Feature: 020-fulfillment-shipment-management
 * Task: T074
 * @module modules/fulfillment/api/fulfillment-settings.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.fulfillment.view', 'sales.settings.view'],
    });
    const { fulfillmentSettingsService } = await import(
      '../services/fulfillment-settings.service'
    );
    const settings = await fulfillmentSettingsService.getSettings(
      ctx.companyId.toString(),
      payload.branchId,
      payload.warehouseId
    );
    return serializeForClient(settings);
  });

export const updateFulfillmentSettingsFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: UpdateFulfillmentSettingsSchema,
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.settings.manage', 'sales.fulfillment.manage_backorders'],
      isMutation: true,
    });
    const { fulfillmentSettingsService } = await import(
      '../services/fulfillment-settings.service'
    );
    const updated = await fulfillmentSettingsService.updateSettings({
      ...payload.data,
      companyId: ctx.companyId.toString(),
    });
    return serializeForClient(updated);
  });
