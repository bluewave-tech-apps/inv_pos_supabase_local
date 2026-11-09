/**
 * Supplier Documents & Expiration Tracking API Interface & DTO Contracts
 * Statutory compliance certificates, secure uploads, expiration sweeps, and alert dispatches.
 * 
 * Branch: 009-supplier-management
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
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const DocumentVerificationStatusSchema = z.enum([
  'PENDING',
  'VERIFIED',
  'REJECTED',
  'EXPIRED',
]);
export type DocumentVerificationStatus = z.infer<typeof DocumentVerificationStatusSchema>;

export const UploadSupplierDocumentRequestSchema = z.object({
  supplierId: z.string(),
  documentType: DocumentTypeSchema,
  documentNumber: z.string().max(100).nullable().optional(),
  fileName: z.string().min(1).max(255),
  fileKey: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  fileSizeBytes: z.number().int().positive(),
  issueDate: z.string().nullable().optional(), // YYYY-MM-DD
  expirationDate: z.string().nullable().optional(), // YYYY-MM-DD
  isMandatory: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});
export type UploadSupplierDocumentRequest = z.input<typeof UploadSupplierDocumentRequestSchema>;

export const VerifySupplierDocumentRequestSchema = z.object({
  documentId: z.string(),
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(1000).optional(),
});
export type VerifySupplierDocumentRequest = z.infer<typeof VerifySupplierDocumentRequestSchema>;

export interface SupplierDocumentDTO {
  id: string;
  supplierId: string;
  documentType: DocumentType;
  documentNumber: string | null;
  fileName: string;
  fileKey: string;
  downloadUrl?: string;
  mimeType: string;
  fileSizeBytes: number;
  issueDate: string | null;
  expirationDate: string | null;
  isMandatory: boolean;
  isExpired: boolean;
  daysUntilExpiration: number | null;
  verificationStatus: DocumentVerificationStatus;
  verifiedByEmployeeName: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface DocumentExpirationAlertDTO {
  id: string;
  documentId: string;
  supplierId: string;
  supplierName: string;
  documentType: DocumentType;
  alertType: 'EXPIRATION_30D' | 'EXPIRATION_7D' | 'EXPIRATION_1D' | 'EXPIRED';
  targetDate: string;
  sentAt: string | null;
  status: 'PENDING' | 'SENT' | 'FAILED';
}

