/**
 * TanStack Start Server Functions: Transfer Reporting, In-Transit Aging & KPIs
 * Feature: 011-inventory-transfers (US10: T070)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';

const ReportingQuerySchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String).optional(),
  sourceWarehouseId: z.union([z.string(), z.number()]).transform(String).optional(),
  destinationWarehouseId: z.union([z.string(), z.number()]).transform(String).optional(),
  canViewCost: z.boolean().default(true),
  onlyOverdue: z.boolean().default(false),
});

async function authorizeTransferReport() {
  const ctx = await requireAuthenticatedContext({ requiredPermission: 'transfers.reports.view' });
  const costPerm = await authorizeOperation({
    requiredPermission: 'transfers.cost.view',
    employeeId: ctx.employeeId.toString(),
    authUserId: ctx.authUserId,
    throwOnDenied: false,
  });
  return { ctx, canViewCost: costPerm.allowed };
}

export const getTransferDashboardKpisFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { ctx, canViewCost } = await authorizeTransferReport();
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getDashboardKpis({
      ...data,
      companyId: ctx.companyId.toString(),
      canViewCost,
    });
  });

export const getInTransitAgingReportFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { ctx, canViewCost } = await authorizeTransferReport();
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getInTransitAgingReport({
      ...data,
      companyId: ctx.companyId.toString(),
      canViewCost,
    });
  });

export const getTransferMovementReportFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { ctx, canViewCost } = await authorizeTransferReport();
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getTransferMovementReport({
      ...data,
      companyId: ctx.companyId.toString(),
      canViewCost,
    });
  });

