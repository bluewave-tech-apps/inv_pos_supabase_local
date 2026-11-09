/**
 * Supplier Reports & Analytics Validation Schemas
 * Feature: 009-supplier-management (US10: T078)
 * @module modules/suppliers/schemas/supplier-reports.schema
 */

import { z } from 'zod';

export const SupplierReportFilterSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  categoryId: z.string().optional(),
  startDate: z.string().optional(), // YYYY-MM-DD
  endDate: z.string().optional(),   // YYYY-MM-DD
  minScore: z.number().min(0).max(100).optional(),
  status: z.string().optional(),
  complianceStatus: z.string().optional(),
});

export type SupplierReportFilterInput = z.infer<typeof SupplierReportFilterSchema>;

export const ExportSupplierReportSchema = z.object({
  filter: SupplierReportFilterSchema.optional(),
  format: z.enum(['CSV', 'EXCEL', 'JSON']).default('CSV'),
  reportType: z.enum(['SPEND', 'COMPLIANCE', 'LEADERBOARD', 'FULL']).default('SPEND'),
});

export type ExportSupplierReportInput = z.infer<typeof ExportSupplierReportSchema>;

