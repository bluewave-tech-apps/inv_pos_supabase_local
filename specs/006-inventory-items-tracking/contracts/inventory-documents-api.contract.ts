/**
 * Inventory Documents & Compliance Attachments API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const DocumentCategorySchema = z.enum([
  'MSDS',
  'COMPLIANCE_CERTIFICATE',
  'USER_MANUAL',
  'QUALITY_REPORT',
  'OTHER',
])
export type DocumentCategory = z.infer<typeof DocumentCategorySchema>

export const AttachItemDocumentMetadataSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  documentCategory: DocumentCategorySchema.default('OTHER'),
  title: z.string().min(2, 'Document title is required').max(200),
  fileName: z.string().min(1, 'Original file name is required').max(255),
  filePath: z.string().min(1, 'Storage file path is required').max(500),
  fileSizeBytes: z.number().int().gt(0, 'File size must be positive'),
  mimeType: z.string().min(1, 'MIME type is required').max(100),
  expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})
export type AttachItemDocumentMetadataInput = z.infer<typeof AttachItemDocumentMetadataSchema>

export const GetDocumentDownloadUrlSchema = z.object({
  documentId: z.string().min(1, 'Document ID is required'),
  expiresInSeconds: z.number().int().min(60).max(3600).default(900), // 15 mins default
})
export type GetDocumentDownloadUrlInput = z.infer<typeof GetDocumentDownloadUrlSchema>

export interface InventoryItemDocumentDto {
  id: string
  inventoryItemId: string
  documentCategory: DocumentCategory
  title: string
  fileName: string
  filePath: string
  fileSizeBytes: number
  mimeType: string
  expirationDate: string | null
  isExpired: boolean
  uploadedByEmployeeName: string | null
  createdAt: string
  updatedAt: string
}

