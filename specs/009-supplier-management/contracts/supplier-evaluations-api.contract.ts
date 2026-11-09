/**
 * Supplier Evaluations & Scorecards API Interface & DTO Contracts
 * Automated scorecard engine (on-time, quality, fulfillment, price, lead time) and manual reviews.
 * 
 * Branch: 009-supplier-management
 */

import { z } from 'zod';

export const EvaluationTypeSchema = z.enum(['AUTOMATED', 'MANUAL', 'HYBRID']);
export type EvaluationType = z.infer<typeof EvaluationTypeSchema>;

export const EvaluationStatusSchema = z.enum(['DRAFT', 'SUBMITTED', 'APPROVED']);
export type EvaluationStatus = z.infer<typeof EvaluationStatusSchema>;

export const EvaluationCategorySchema = z.enum([
  'DELIVERY',
  'QUALITY',
  'FULFILLMENT',
  'PRICING',
  'SERVICE',
]);
export type EvaluationCategory = z.infer<typeof EvaluationCategorySchema>;

export const EvaluationItemInputSchema = z.object({
  criterionName: z.string().min(2).max(100),
  category: EvaluationCategorySchema,
  weightPercent: z.string().regex(/^\d+(\.\d{1,2})?$/),
  targetScore: z.string().regex(/^\d+(\.\d{1,2})?$/).default('100.00'),
  actualScore: z.string().regex(/^\d+(\.\d{1,2})?$/),
  commentary: z.string().max(1000).nullable().optional(),
});
export type EvaluationItemInput = z.input<typeof EvaluationItemInputSchema>;

export const CreateEvaluationRequestSchema = z.object({
  supplierId: z.string(),
  periodStart: z.string(), // YYYY-MM-DD
  periodEnd: z.string(),   // YYYY-MM-DD
  evaluationType: EvaluationTypeSchema.default('MANUAL'),
  notes: z.string().max(2000).nullable().optional(),
  items: z.array(EvaluationItemInputSchema).min(1, 'At least one scoring item is required'),
});
export type CreateEvaluationRequest = z.input<typeof CreateEvaluationRequestSchema>;

export const CalculateScorecardRequestSchema = z.object({
  supplierId: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
});
export type CalculateScorecardRequest = z.infer<typeof CalculateScorecardRequestSchema>;

export const ApproveEvaluationRequestSchema = z.object({
  evaluationId: z.string(),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().max(1000).optional(),
});
export type ApproveEvaluationRequest = z.infer<typeof ApproveEvaluationRequestSchema>;

export interface EvaluationItemDTO {
  id: string;
  criterionName: string;
  category: EvaluationCategory;
  weightPercent: number;
  targetScore: number;
  actualScore: number;
  weightedScore: number;
  commentary: string | null;
}

export interface SupplierEvaluationDTO {
  id: string;
  supplierId: string;
  supplierName: string;
  periodStart: string;
  periodEnd: string;
  evaluationType: EvaluationType;
  overallScore: number;
  grade: string;
  status: EvaluationStatus;
  evaluatorEmployeeName: string | null;
  approvedByEmployeeName: string | null;
  completedAt: string | null;
  notes: string | null;
  items: EvaluationItemDTO[];
  createdAt: string;
}

export interface AutomatedScorecardResultDTO {
  supplierId: string;
  periodStart: string;
  periodEnd: string;
  totalOrders: number;
  totalReceipts: number;
  onTimeDeliveryRate: number;      // 30% weight
  qualityAcceptanceRate: number;   // 30% weight
  orderFulfillmentRate: number;    // 20% weight
  priceCompetitivenessRate: number;// 10% weight
  leadTimePerformanceRate: number; // 10% weight
  compositeScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  isInsufficientHistory: boolean;
  minOrdersThreshold: number;
}

