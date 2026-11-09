/**
 * Quality Inspection API Interface & DTO Contracts
 * Defect classification, quantity reconciliation, and inspection certification.
 * 
 * Branch: 008-purchase-order-receiving
 */

import { z } from 'zod';

export const QualityInspectionStatusSchema = z.enum([
  'NOT_REQUIRED',
  'PENDING',
  'PASSED',
  'FAILED',
  'CONDITIONALLY_PASSED',
]);
export type QualityInspectionStatus = z.infer<typeof QualityInspectionStatusSchema>;

export const RecordLineInspectionRequestSchema = z.object({
  purchaseReceiptLineId: z.string(),
  inspectionDate: z.string(), // YYYY-MM-DD
  inspectedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
  acceptedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  damagedStockQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  damagedRejectedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  rejectedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  quarantineQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  reasonCode: z.string().max(100).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  attachments: z.array(z.string().url()).optional(),
}).refine(
  (data) => {
    // Validate mathematical reconciliation
    const inspected = Number(data.inspectedQuantity);
    const sum =
      Number(data.acceptedQuantity) +
      Number(data.damagedStockQuantity) +
      Number(data.damagedRejectedQuantity) +
      Number(data.rejectedQuantity) +
      Number(data.quarantineQuantity);
    return Math.abs(inspected - sum) < 0.0001;
  },
  {
    message: 'Inspected quantity must exactly equal the sum of Accepted, Damaged Stock, Damaged Rejected, Rejected, and Quarantine quantities',
    path: ['inspectedQuantity'],
  }
);
export type RecordLineInspectionRequest = z.infer<typeof RecordLineInspectionRequestSchema>;

export interface PurchaseReceiptInspectionDTO {
  id: string;
  purchaseReceiptLineId: string;
  inspectorEmployeeId: string;
  inspectorName: string;
  inspectionDate: string;
  status: QualityInspectionStatus;
  inspectedQuantity: string;
  acceptedQuantity: string;
  damagedStockQuantity: string;
  damagedRejectedQuantity: string;
  rejectedQuantity: string;
  quarantineQuantity: string;
  reasonCode?: string | null;
  notes?: string | null;
  attachments?: string[] | null;
  createdAt: string;
}

