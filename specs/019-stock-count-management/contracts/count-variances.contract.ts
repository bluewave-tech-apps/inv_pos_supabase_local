/**
 * Stock Count Variances, Discrepancies & Recounts Interface Contracts
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const RequestRecountSchema = z.object({
  sessionId: z.string().uuid(),
  varianceId: z.string().uuid(),
  assigneeEmployeeId: z.string().min(1, 'Recount must be assigned to an employee'),
  reason: z.string().min(5, 'Recount reason is mandatory'),
  isBlindRecount: z.boolean().default(true),
  notes: z.string().optional(),
});

export const LogVarianceInvestigationSchema = z.object({
  varianceId: z.string().uuid(),
  investigationStatus: z.enum([
    'PENDING',
    'INVESTIGATING',
    'RESOLVED_NORMAL',
    'RESOLVED_SHRINKAGE',
    'RESOLVED_DATA_ERROR',
  ]),
  investigationNotes: z.string().min(10, 'Detailed investigation notes are required'),
  resolutionReason: z.string().min(3),
  rootCauseCategory: z.enum([
    'THEFT_SHRINKAGE',
    'DAMAGED_UNRECORDED',
    'RECEIVING_MISCOUNT',
    'WRONG_PICKING',
    'DATA_ENTRY_ERROR',
    'UNRECORDED_TRANSFER',
    'OTHER',
  ]).optional(),
});

export type RequestRecountInput = z.infer<typeof RequestRecountSchema>;
export type LogVarianceInvestigationInput = z.infer<typeof LogVarianceInvestigationSchema>;

export interface VarianceLineDTO {
  id: string;
  sessionId: string;
  inventoryItemId: string;
  sku: string;
  productName: string;
  locationCode?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  snapshotQuantity: string;
  subsequentMovements: string;
  expectedQuantity: string;
  finalCountedQuantity: string;
  varianceQuantity: string;
  variancePercentage: string;
  unitCost: string;
  varianceValue: string;
  requiresRecount: boolean;
  recountStatus: 'NONE' | 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'RESOLVED';
  investigationStatus: string;
  investigationNotes?: string | null;
  resolutionReason?: string | null;
  roundsHistory: Array<{
    roundNumber: number;
    counterName: string;
    countedQuantity: string;
    createdAt: string;
  }>;
}
