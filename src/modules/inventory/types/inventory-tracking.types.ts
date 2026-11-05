/**
 * Batch/Lot & Tracking Policy Governance Types
 * Feature: 006-inventory-items-tracking (US5 / T043)
 */

import type { BatchStatus, TrackingIssueStrategy } from '../schemas/inventory-tracking.schema'

export interface TrackingPolicyDto {
  id: string
  inventoryItemId: string
  isBatchTracked: boolean
  isSerialTracked: boolean
  isExpiryTracked: boolean
  isMfgDateTracked: boolean
  issueStrategy: TrackingIssueStrategy
  minShelfLifeDays: number
  requireSupplierBatch: boolean
  updatedAt: string
}

export interface BatchDto {
  id: string
  inventoryItemId: string
  inventoryCode: string
  variantName: string
  sku: string
  batchNumber: string
  supplierBatchNumber: string | null
  supplierId: string | null
  manufactureDate: string | null
  expiryDate: string | null
  retestDate: string | null
  status: BatchStatus
  isIssuable: boolean // false if EXPIRED, RECALLED, or QUARANTINED
  daysUntilExpiry: number | null
  quarantineReason: string | null
  qualityNotes: string | null
  createdByEmployeeName: string | null
  createdAt: string
  updatedAt: string
}

