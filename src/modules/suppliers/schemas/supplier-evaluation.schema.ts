/**
 * Supplier Evaluation & Scorecard Zod Validation Schemas
 * Feature: 009-supplier-management (US8: T071)
 * @module modules/suppliers/schemas/supplier-evaluation.schema
 */

import { z } from 'zod';
import { Decimal } from 'decimal.js';

export const EvaluationCategorySchema = z.enum([
  'DELIVERY',
  'QUALITY',
  'FULFILLMENT',
  'PRICING',
  'SERVICE',
]);

export const EvaluationItemInputSchema = z.object({
  criterionName: z.string().min(2, 'Criterion name must be at least 2 characters'),
  category: EvaluationCategorySchema,
  weightPercent: z
    .string()
    .refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Weight must be greater than zero'),
  targetScore: z.string().default('100.00'),
  actualScore: z
    .string()
    .refine(
      (v) => !isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100,
      'Score must be between 0 and 100'
    ),
  commentary: z.string().max(500).nullish(),
});

export const CreateEvaluationSchema = z
  .object({
    supplierId: z.string().min(1, 'Supplier ID is required'),
    periodStart: z.string().min(1, 'Period start date is required'),
    periodEnd: z.string().min(1, 'Period end date is required'),
    evaluationType: z.enum(['AUTOMATED', 'MANUAL', 'HYBRID']).default('MANUAL'),
    notes: z.string().max(1000).nullish(),
    items: z.array(EvaluationItemInputSchema).min(1, 'At least one evaluation item is required'),
  })
  .refine(
    (data) => new Date(data.periodEnd) >= new Date(data.periodStart),
    {
      message: 'Period end date must be on or after period start date',
      path: ['periodEnd'],
    }
  )
  .refine(
    (data) => {
      let sum = new Decimal(0);
      for (const item of data.items) {
        sum = sum.plus(new Decimal(item.weightPercent));
      }
      return sum.equals(100);
    },
    {
      message: 'Evaluation criteria weights must sum to exactly 100%',
      path: ['items'],
    }
  );

export const CalculateScorecardSchema = z.object({
  supplierId: z.string().min(1, 'Supplier ID is required'),
  periodStart: z.string().min(1, 'Period start date is required'),
  periodEnd: z.string().min(1, 'Period end date is required'),
});

export const ApproveEvaluationSchema = z.object({
  evaluationId: z.string().min(1, 'Evaluation ID is required'),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().max(500).optional(),
});

export type EvaluationItemInput = z.input<typeof EvaluationItemInputSchema>;
export type CreateEvaluationInput = z.input<typeof CreateEvaluationSchema>;
export type CalculateScorecardInput = z.input<typeof CalculateScorecardSchema>;
export type ApproveEvaluationInput = z.input<typeof ApproveEvaluationSchema>;
