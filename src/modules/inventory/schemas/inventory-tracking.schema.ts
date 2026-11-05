/**
 * Batch/Lot & Tracking Policy Governance Schemas
 * Feature: 006-inventory-items-tracking (US5 / T043)
 */

import { z } from 'zod'

export const BatchStatusSchema = z.enum(['ACTIVE', 'QUARANTINED', 'EXPIRED', 'RECALLED'])
export type BatchStatus = z.infer<typeof BatchStatusSchema>

export const TrackingIssueStrategySchema = z.enum(['FIFO', 'FEFO', 'LIFO', 'MANUAL'])
export type TrackingIssueStrategy = z.infer<typeof TrackingIssueStrategySchema>

export const UpdateTrackingPolicySchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    isBatchTracked: z.boolean(),
    isSerialTracked: z.boolean(),
    isExpiryTracked: z.boolean(),
    isMfgDateTracked: z.boolean().default(false),
    issueStrategy: TrackingIssueStrategySchema.default('FIFO'),
    minShelfLifeDays: z.number().int().min(0).default(0),
    requireSupplierBatch: z.boolean().default(false),
    changeReason: z.string().max(500).optional(),
  })
  .refine(
    (data) => {
      if (data.issueStrategy === 'FEFO') {
        return data.isBatchTracked && data.isExpiryTracked
      }
      return true
    },
    {
      message: 'FEFO issue strategy requires both batch tracking and expiry tracking to be enabled',
      path: ['issueStrategy'],
    }
  )
export type UpdateTrackingPolicyInput = z.infer<typeof UpdateTrackingPolicySchema>

export const CreateBatchSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    batchNumber: z
      .string()
      .min(2, 'Batch number must be at least 2 characters')
      .max(60, 'Batch number cannot exceed 60 characters')
      .regex(/^[A-Za-z0-9_-]+$/, 'Batch number must be alphanumeric with hyphens or underscores'),
    supplierBatchNumber: z.string().max(100).nullable().optional(),
    supplierId: z.string().nullable().optional(),
    manufactureDate: z
      .string()
      .datetime()
      .optional()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .nullable()
      .optional(),
    expiryDate: z
      .string()
      .datetime()
      .optional()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .nullable()
      .optional(),
    retestDate: z
      .string()
      .datetime()
      .optional()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .nullable()
      .optional(),
    qualityNotes: z.string().max(2000).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.manufactureDate && data.expiryDate) {
        return new Date(data.expiryDate) >= new Date(data.manufactureDate)
      }
      return true
    },
    {
      message: 'Expiration date must be on or after manufacture date',
      path: ['expiryDate'],
    }
  )
export type CreateBatchInput = z.infer<typeof CreateBatchSchema>

export const UpdateBatchStatusSchema = z.object({
  batchId: z.string().min(1, 'Batch ID is required'),
  status: BatchStatusSchema,
  quarantineReason: z.string().max(1000).nullable().optional(),
  qualityNotes: z.string().max(2000).nullable().optional(),
})
export type UpdateBatchStatusInput = z.infer<typeof UpdateBatchStatusSchema>

export const ListBatchesQuerySchema = z.object({
  inventoryItemId: z.string().optional(),
  status: BatchStatusSchema.optional(),
  search: z.string().optional(),
})
export type ListBatchesQueryInput = z.infer<typeof ListBatchesQuerySchema>
