/**
 * TanStack Start Server Functions: Company-Wide Transfer Settings & Transit Warehouse Governance
 * Feature: 011-inventory-transfers (US11: T076)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getTransferSettingsFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { transferSettingsService } = await import('../services/transfer-settings.service');
    return await transferSettingsService.getOrCreateSettings(data.companyId);
  });

export const updateTransferSettingsFn = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String),
        allowPartialDispatch: z.boolean().optional(),
        allowPartialReceipt: z.boolean().optional(),
        allowOverReceipt: z.boolean().optional(),
        requirePhotoOnDamage: z.boolean().optional(),
        defaultAgingSlaHours: z.number().int().min(1).max(720).optional(),
        approvalPolicyId: z.string().uuid().nullable().optional(),
        actorEmployeeId: z.union([z.string(), z.number()]).transform(String).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { transferSettingsService } = await import('../services/transfer-settings.service');
    return await transferSettingsService.updateSettings(data);
  });

