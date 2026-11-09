/**
 * Supplier Compliance Document Zod Validation Schemas
 * Feature: 009-supplier-management (US6: T062)
 * @module modules/suppliers/schemas/supplier-document.schema
 */

import { z } from 'zod';

export const DocumentTypeSchema = z.enum([
  'COMMERCIAL_REGISTRATION',
  'TAX_CARD',
  'TAX_CERTIFICATE',
  'QUALITY_CERTIFICATE',
  'IMPORT_LICENSE',
  'CONTRACT',
  'BANK_CERTIFICATE',
  'OTHER',
]);

export const CreateSupplierDocumentSchema = z.object({
  supplierId: z.string().min(1, 'Supplier ID is required'),
  documentType: DocumentTypeSchema,
  documentNumber: z.string().max(100).nullish(),
  fileKey: z.string().min(1, 'Storage file key is required'),
  fileName: z.string().min(1, 'File name is required'),
  mimeType: z.string().min(1, 'MIME type is required'),
  fileSizeBytes: z.number().int().min(1, 'File size must be greater than zero'),
  issueDate: z.string().nullish(),
  expirationDate: z.string().nullish(),
  isMandatory: z.boolean().default(false),
  notes: z.string().max(500).nullish(),
});

export const VerifySupplierDocumentSchema = z
  .object({
    documentId: z.string().min(1, 'Document ID is required'),
    decision: z.enum(['VERIFIED', 'REJECTED']),
    rejectionReason: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.decision === 'REJECTED') {
        return !!data.rejectionReason && data.rejectionReason.trim().length > 0;
      }
      return true;
    },
    {
      message: 'A rejection reason is mandatory when rejecting a compliance document',
      path: ['rejectionReason'],
    }
  );

export type CreateSupplierDocumentInput = z.input<typeof CreateSupplierDocumentSchema>;
export type VerifySupplierDocumentInput = z.input<typeof VerifySupplierDocumentSchema>;
