/**
 * Quality Inspection Zod Validation Schemas
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/schemas/quality-inspection.schema
 */

import { z } from 'zod';
import Decimal from 'decimal.js';

export interface FiveWayReconciliationInput {
  receivedBaseQuantity: string | number;
  acceptedBaseQuantity: string | number;
  damagedStockBaseQuantity: string | number;
  damagedRejectedBaseQuantity: string | number;
  rejectedBaseQuantity: string | number;
  quarantineBaseQuantity: string | number;
}

export interface FiveWayReconciliationResult {
  isValid: boolean;
  discrepancy: Decimal;
  sum: Decimal;
  expected: Decimal;
  error?: string;
}

/**
 * Pure function to validate exact 5-way quantity reconciliation:
 * ReceivedBaseQuantity = Accepted + Damaged Stock + Damaged Rejected + Rejected + Quarantine
 */
export function validateFiveWayReconciliation(
  input: FiveWayReconciliationInput
): FiveWayReconciliationResult {
  const expected = new Decimal(input.receivedBaseQuantity);
  const accepted = new Decimal(input.acceptedBaseQuantity);
  const damagedStock = new Decimal(input.damagedStockBaseQuantity);
  const damagedRejected = new Decimal(input.damagedRejectedBaseQuantity);
  const rejected = new Decimal(input.rejectedBaseQuantity);
  const quarantine = new Decimal(input.quarantineBaseQuantity);

  if (
    accepted.isNegative() ||
    damagedStock.isNegative() ||
    damagedRejected.isNegative() ||
    rejected.isNegative() ||
    quarantine.isNegative()
  ) {
    throw new Error('Quantity buckets cannot be negative.');
  }

  const sum = accepted
    .plus(damagedStock)
    .plus(damagedRejected)
    .plus(rejected)
    .plus(quarantine);

  const discrepancy = sum.minus(expected);
  const isValid = discrepancy.abs().lessThanOrEqualTo('0.0001');

  if (!isValid) {
    return {
      isValid: false,
      discrepancy,
      sum,
      expected,
      error: `Quantity reconciliation failure: sum (${sum.toFixed(4)}) does not match total received (${expected.toFixed(4)}). Discrepancy: ${discrepancy.toFixed(4)}`,
    };
  }

  return {
    isValid: true,
    discrepancy: new Decimal(0),
    sum,
    expected,
  };
}

export const QualityInspectionSeveritySchema = z.enum(['CRITICAL', 'MAJOR', 'MINOR']);
export const QualityInspectionActionSchema = z.enum([
  'ACCEPT_ALL',
  'REJECT_ALL',
  'SEGREGATE_SCRAP',
  'VENDOR_RETURN',
  'QUARANTINE_HOLD',
]);

const decimalStringRegex = /^\d+(\.\d{1,4})?$/;

export const QualityInspectionSchema = z
  .object({
    purchaseReceiptLineId: z.string().min(1, 'Purchase receipt line ID is required'),
    inspectorEmployeeId: z.string().optional(),
    inspectedQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid positive decimal string')
      .refine((val) => Number(val) > 0, 'Inspected quantity must be > 0'),
    acceptedQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid non-negative decimal string')
      .default('0.0000'),
    damagedStockQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid non-negative decimal string')
      .default('0.0000'),
    damagedRejectedQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid non-negative decimal string')
      .default('0.0000'),
    rejectedQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid non-negative decimal string')
      .default('0.0000'),
    quarantineQuantity: z
      .string()
      .regex(decimalStringRegex, 'Must be a valid non-negative decimal string')
      .default('0.0000'),
    defectReasonCode: z.string().max(100).optional(),
    severity: QualityInspectionSeveritySchema.default('MINOR'),
    actionTaken: QualityInspectionActionSchema.default('ACCEPT_ALL'),
    photos: z.array(z.string().url()).optional(),
    inspectionNotes: z.string().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    try {
      const recon = validateFiveWayReconciliation({
        receivedBaseQuantity: data.inspectedQuantity,
        acceptedBaseQuantity: data.acceptedQuantity,
        damagedStockBaseQuantity: data.damagedStockQuantity,
        damagedRejectedBaseQuantity: data.damagedRejectedQuantity,
        rejectedBaseQuantity: data.rejectedQuantity,
        quarantineBaseQuantity: data.quarantineQuantity,
      });

      if (!recon.isValid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: recon.error || 'Reconciliation failed: sum does not match inspected quantity',
          path: ['inspectedQuantity'],
        });
      }
    } catch (err: unknown) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err instanceof Error ? err.message : 'Invalid reconciliation values',
        path: ['inspectedQuantity'],
      });
    }
  });

export type QualityInspectionInput = z.infer<typeof QualityInspectionSchema>;
export type QualityInspectionSeverity = z.infer<typeof QualityInspectionSeveritySchema>;
export type QualityInspectionAction = z.infer<typeof QualityInspectionActionSchema>;

