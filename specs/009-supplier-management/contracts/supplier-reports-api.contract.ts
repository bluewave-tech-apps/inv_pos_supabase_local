/**
 * Supplier Reports & Analytics API Interface & DTO Contracts
 * Spend analysis, compliance tracking matrices, vendor score leaderboards, and data export.
 * 
 * Branch: 009-supplier-management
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
export type SupplierReportFilter = z.infer<typeof SupplierReportFilterSchema>;

export interface SupplierSpendSummaryDTO {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  categoryName: string | null;
  totalPurchaseOrders: number;
  totalSpendAmount: string;
  averageOrderValue: string;
  currencyCode: string;
  spendSharePercent: number;
}

export interface SupplierComplianceMatrixRowDTO {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  complianceStatus: string;
  commercialRegistrationStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING';
  commercialRegistrationExpiry: string | null;
  taxCardStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING';
  taxCardExpiry: string | null;
  qualityCertificateStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'NOT_APPLICABLE';
  qualityCertificateExpiry: string | null;
  isCompliant: boolean;
  daysToEarliestExpiration: number | null;
}

export interface SupplierPerformanceLeaderboardItemDTO {
  rank: number;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  categoryName: string | null;
  overallScore: number;
  grade: string;
  onTimeDeliveryRate: number;
  qualityAcceptanceRate: number;
  orderFulfillmentRate: number;
  totalOrdersDelivered: number;
}

export interface SupplierAnalyticsDashboardDTO {
  totalSuppliersCount: number;
  activeSuppliersCount: number;
  pendingApprovalCount: number;
  nonCompliantCount: number;
  expiringDocuments30dCount: number;
  totalYtdSpendAmount: string;
  averageEvaluationScore: number;
  topSuppliers: SupplierPerformanceLeaderboardItemDTO[];
  spendByCategory: { categoryName: string; spendAmount: string; percent: number }[];
}

