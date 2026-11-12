/**
 * TanStack Start Server Functions: Transfer Reporting, In-Transit Aging & KPIs
 * Feature: 011-inventory-transfers (US10: T070)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const ReportingQuerySchema = z.object({
  companyId: z.union([z.string(), z.number()]).transform(String),
  sourceWarehouseId: z.union([z.string(), z.number()]).transform(String).optional(),
  destinationWarehouseId: z.union([z.string(), z.number()]).transform(String).optional(),
  canViewCost: z.boolean().default(true),
  onlyOverdue: z.boolean().default(false),
});

export const getTransferDashboardKpisFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getDashboardKpis(data);
  });

export const getInTransitAgingReportFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getInTransitAgingReport(data);
  });

export const getTransferMovementReportFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => ReportingQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { transferReportingService } = await import('../services/transfer-reporting.service');
    return await transferReportingService.getTransferMovementReport(data);
  });

