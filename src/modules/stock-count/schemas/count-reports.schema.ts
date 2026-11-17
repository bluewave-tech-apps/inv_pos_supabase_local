/**
 * Zod Schemas for Stock Count Reporting & Analytics
 * Feature: 019-stock-count-management (T065)
 */

import { z } from 'zod';

export const StockCountReportFilterSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  warehouseId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  countType: z.string().optional().nullable(),
});

export type StockCountReportFilterInput = z.infer<typeof StockCountReportFilterSchema>;

export const ExportReportSchema = z.object({
  reportType: z.enum(['ACCURACY', 'SHRINKAGE', 'EMPLOYEE_PERFORMANCE', 'POS_LOCK_IMPACT']),
  format: z.enum(['CSV', 'JSON', 'EXCEL']).default('CSV'),
  filters: StockCountReportFilterSchema,
});

export type ExportReportInput = z.infer<typeof ExportReportSchema>;
