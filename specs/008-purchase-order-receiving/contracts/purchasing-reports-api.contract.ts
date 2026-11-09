/**
 * Purchasing Reports & Pricing Variance API Interface & DTO Contracts
 * Dashboard KPIs, supplier performance, and historical pricing variance intelligence.
 * 
 * Branch: 008-purchase-order-receiving
 */

import { z } from 'zod';

export interface PurchasingDashboardKPIsDTO {
  totalPurchaseOrders: number;
  draftOrdersCount: number;
  pendingApprovalsCount: number;
  approvedOrdersCount: number;
  partiallyReceivedCount: number;
  fullyReceivedCount: number;
  overdueDeliveriesCount: number;
  totalPurchaseValueBase: string;
  receiptsTodayCount: number;
  pendingInspectionsCount: number;
  damagedReceiptsCount: number;
}

export const SupplierPerformanceFilterSchema = z.object({
  companyId: z.string().optional(),
  supplierId: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});
export type SupplierPerformanceFilter = z.infer<typeof SupplierPerformanceFilterSchema>;

export interface SupplierPerformanceDTO {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  totalOrdersCount: number;
  onTimeDeliveryRatePercent: number;
  fulfillmentRatePercent: number;
  totalOrderedBaseQuantity: string;
  totalAcceptedBaseQuantity: string;
  totalDamagedStockBaseQuantity: string;
  totalSupplierRejectedBaseQuantity: string;
  damageRatePercent: number;
  rejectionRatePercent: number;
  totalSpendBase: string;
}

export const PriceVarianceFilterSchema = z.object({
  companyId: z.string().optional(),
  supplierId: z.string().optional(),
  productId: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});
export type PriceVarianceFilter = z.input<typeof PriceVarianceFilterSchema>;

export interface PriceVarianceDTO {
  id: string;
  receiptNumber: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  sku: string;
  variantName?: string | null;
  poPriceBase: string;
  actualPriceBase: string;
  varianceUnitAmount: string;
  varianceTotalAmount: string;
  variancePercent: string;
  receivedDate: string;
  recordedByName?: string | null;
}

