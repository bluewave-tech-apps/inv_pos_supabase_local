/**
 * Supplier Reports & Analytics Server Functions
 * Feature: 009-supplier-management (US10: T080)
 * @module modules/suppliers/api/supplier-reports.api
 */

import { createServerFn } from '@tanstack/react-start';
import { requireAuthorizedSupplierContext } from '../utils/supplier-auth.server';
import { SupplierReportsService } from '../services/supplier-reports.service';
import {
  SupplierReportFilterSchema,
  ExportSupplierReportSchema,
} from '../schemas/supplier-reports.schema';

const getReportsService = () => new SupplierReportsService();

/**
 * Get supplier spend aggregation summary
 */
export const getSupplierSpendSummaryServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => SupplierReportFilterSchema.optional().parse(filter))
  .handler(async ({ data: filter }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.reports.view');
    return await getReportsService().getSupplierSpendSummary(ctx.companyId, filter);
  });

/**
 * Get supplier statutory compliance matrix
 */
export const getSupplierComplianceMatrixServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => SupplierReportFilterSchema.optional().parse(filter))
  .handler(async ({ data: filter }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.reports.view');
    return await getReportsService().getComplianceMatrix(ctx.companyId, filter);
  });

/**
 * Get performance leaderboard ranked by evaluation score
 */
export const getSupplierLeaderboardServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => SupplierReportFilterSchema.optional().parse(filter))
  .handler(async ({ data: filter }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.reports.view');
    return await getReportsService().getPerformanceLeaderboard(ctx.companyId, filter);
  });

/**
 * Get high-level executive analytics dashboard metrics
 */
export const getSupplierAnalyticsDashboardServerFn = createServerFn({ method: 'GET' })
  .validator((filter: unknown) => SupplierReportFilterSchema.optional().parse(filter))
  .handler(async ({ data: filter }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.reports.view');
    return await getReportsService().getAnalyticsDashboard(ctx.companyId, filter);
  });

/**
 * Export report dataset as CSV
 */
export const exportSupplierReportServerFn = createServerFn({ method: 'POST' })
  .validator((options: unknown) => ExportSupplierReportSchema.parse(options))
  .handler(async ({ data: options }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.export.data', {
      isMutation: true,
    });
    return await getReportsService().generateExportData(ctx.companyId, options);
  });

