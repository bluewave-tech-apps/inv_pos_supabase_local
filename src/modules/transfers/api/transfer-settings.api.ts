/**
 * TanStack Start Server Functions: Company-Wide Transfer Settings & Transit Warehouse Governance
 * Feature: 011-inventory-transfers (US11: T076)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';

export const getTransferSettingsFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String).optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['transfers.settings', 'transfers.request.view'],
    });
    const { transferSettingsService } = await import('../services/transfer-settings.service');
    return await transferSettingsService.getOrCreateSettings(ctx.companyId.toString());
  });

export const updateTransferSettingsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String).optional(),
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
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.settings.manage' });
    const { transferSettingsService } = await import('../services/transfer-settings.service');
    return await transferSettingsService.updateSettings({
      ...data,
      companyId: ctx.companyId.toString(),
      actorEmployeeId: ctx.employeeId.toString(),
    });
  });

