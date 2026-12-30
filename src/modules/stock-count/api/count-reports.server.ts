/**
 * Server Functions for Stock Count Reports & Analytics
 * Feature: 019-stock-count-management (T067)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { StockCountReportFilterSchema } from '../schemas/count-reports.schema';

export const getAccuracyReportServerFn = createServerFn({ method: 'GET' })
  .validator(StockCountReportFilterSchema)
  .handler(async ({ data }) => {
    try {
      const ctx = await requireAuthenticatedContext({
        requiredPermission: ['stock_count.progress', 'stock_count.variances', 'inventory.items.view'],
      });
      const { countReportsService } = await import('../services/count-reports.service');
      const result = await countReportsService.generateAccuracyReport({
        ...data,
        companyId: ctx.companyId.toString(),
      });
      return { success: true, data: result };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to generate accuracy report' };
    }
  });

export const getShrinkageReportServerFn = createServerFn({ method: 'GET' })
  .validator(StockCountReportFilterSchema)
  .handler(async ({ data }) => {
    try {
      const ctx = await requireAuthenticatedContext({
        requiredPermission: ['stock_count.variances', 'stock_count.progress', 'inventory.items.view'],
      });
      const { countReportsService } = await import('../services/count-reports.service');
      const result = await countReportsService.generateShrinkageReport({
        ...data,
        companyId: ctx.companyId.toString(),
      });
      return { success: true, data: result };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to generate shrinkage report' };
    }
  });

export const getEmployeePerformanceReportServerFn = createServerFn({ method: 'GET' })
  .validator(StockCountReportFilterSchema)
  .handler(async ({ data }) => {
    try {
      const ctx = await requireAuthenticatedContext({
        requiredPermission: ['stock_count.progress', 'stock_count.approvals', 'inventory.items.view'],
      });
      const { countReportsService } = await import('../services/count-reports.service');
      const result = await countReportsService.generateEmployeePerformanceReport({
        ...data,
        companyId: ctx.companyId.toString(),
      });
      return { success: true, data: result };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to generate employee report' };
    }
  });

export const getPosLockImpactReportServerFn = createServerFn({ method: 'GET' })
  .validator(StockCountReportFilterSchema)
  .handler(async ({ data }) => {
    try {
      const ctx = await requireAuthenticatedContext({
        requiredPermission: ['stock_count.progress', 'stock_count.active', 'inventory.items.view'],
      });
      const { countReportsService } = await import('../services/count-reports.service');
      const result = await countReportsService.generatePosLockImpactReport({
        ...data,
        companyId: ctx.companyId.toString(),
      });
      return { success: true, data: result };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to generate POS lock report' };
    }
  });

export const exportReportCsvServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      reportType: z.enum(['ACCURACY', 'SHRINKAGE', 'EMPLOYEE', 'POS_LOCK']),
      filter: StockCountReportFilterSchema,
    })
  )
  .handler(async ({ data }) => {
    try {
      const ctx = await requireAuthenticatedContext({
        requiredPermission: ['stock_count.variances', 'stock_count.progress', 'inventory.items.view'],
        isMutation: true,
      });
      const { countReportsService } = await import('../services/count-reports.service');
      const { reportType } = data;
      const filter = { ...data.filter, companyId: ctx.companyId.toString() };
      if (reportType === 'ACCURACY') {
        const result = await countReportsService.generateAccuracyReport(filter);
        const headers = ['Session #', 'Name', 'Warehouse', 'Count Type', 'Total Lines', 'Matched Lines', 'Accuracy Rate (%)', 'Discrepancy Value'];
        const rows = result.sessionBreakdowns.map((s) => [
          s.sessionNumber,
          s.name,
          s.warehouseName,
          s.countType,
          s.totalLines,
          s.matchedLines,
          s.accuracyRate,
          s.discrepancyValue,
        ]);
        const csv = countReportsService.exportToCsv(headers, rows);
        return { success: true, csv, filename: `inventory-accuracy-${Date.now()}.csv` };
      }

      if (reportType === 'SHRINKAGE') {
        const result = await countReportsService.generateShrinkageReport(filter);
        const headers = ['Item Code', 'Product Name', 'Variant', 'Shortage Qty', 'Total Loss Value', 'Incidents'];
        const rows = result.items.map((i) => [
          i.itemCode,
          i.productName,
          i.variantName,
          i.shortageQuantity,
          i.totalLossValue,
          i.incidentsCount,
        ]);
        const csv = countReportsService.exportToCsv(headers, rows);
        return { success: true, csv, filename: `shrinkage-loss-${Date.now()}.csv` };
      }

      return { success: false, error: 'Unsupported export type' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to export CSV' };
    }
  });
