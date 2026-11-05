/**
 * Serial Number Registration & Lifecycle Types
 * Feature: 006-inventory-items-tracking (US6 / T051)
 */

import type { SerialNumberStatus } from '../schemas/inventory-serial.schema'

export interface SerialNumberDto {
  id: string
  inventoryItemId: string
  inventoryCode: string
  variantName: string
  sku: string
  batchId: string | null
  batchNumber: string | null
  serialNumber: string
  status: SerialNumberStatus
  isAvailableForIssue: boolean // true only if IN_STOCK
  registeredAt: string
  issuedAt: string | null
  issuedToOrderReference: string | null
  warrantyStartDate: string | null
  warrantyEndDate: string | null
  notes: string | null
  lastScannedByEmployeeName: string | null
  createdAt: string
  updatedAt: string
}

