/**
 * Stock Count Reports & Analytics Interface Contracts
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const CountReportFilterSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  countType: z.string().optional(),
  employeeId: z.string().optional(),
  format: z.enum(['JSON', 'CSV', 'EXCEL', 'PDF']).default('JSON'),
});

export type CountReportFilterInput = z.infer<typeof CountReportFilterSchema>;

export interface InventoryAccuracyReportDTO {
  overallAccuracyRate: string; // e.g., "96.40%"
  totalItemsChecked: number;
  exactMatchItemsCount: number;
  discrepantItemsCount: number;
  totalSurplusValue: string;
  totalShortageValue: string;
  netVarianceValue: string;
  accuracyByCategory: Array<{
    categoryId: string;
    categoryName: string;
    accuracyRate: string;
    itemsCount: number;
  }>;
  accuracyByWarehouse: Array<{
    warehouseId: string;
    warehouseName: string;
    accuracyRate: string;
  }>;
}

export interface InventoryShrinkageReportDTO {
  totalShrinkageQuantity: string;
  totalShrinkageValue: string;
  topLossItems: Array<{
    inventoryItemId: string;
    sku: string;
    productName: string;
    shortageQuantity: string;
    unitCost: string;
    totalLossValue: string;
    suspectedRootCause?: string;
  }>;
}

export interface PosLockImpactReportDTO {
  totalLocksCount: number;
  averageLockDurationMinutes: number;
  locks: Array<{
    lockId: string;
    sessionNumber: string;
    warehouseName: string;
    lockMode: string;
    activatedAt: string;
    releasedAt?: string | null;
    durationMinutes: number;
    blockedCheckoutAttemptsCount: number;
    affectedStores: string[];
    releasedBy?: string | null;
  }>;
}
