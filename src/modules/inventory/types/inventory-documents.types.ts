/**
 * Inventory Documents & Compliance Attachments Types
 * Feature: 006-inventory-items-tracking (US7 / T058)
 */

import type { DocumentCategory } from '../schemas/inventory-documents.schema'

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

