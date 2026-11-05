/**
 * Batch & Serial Number Tracking Governance API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const BatchStatusSchema = z.enum(['ACTIVE', 'QUARANTINED', 'EXPIRED', 'RECALLED'])
export type BatchStatus = z.infer<typeof BatchStatusSchema>

export const CreateBatchSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    batchNumber: z
      .string()
      .min(2, 'Batch number must be at least 2 characters')
      .max(60, 'Batch number cannot exceed 60 characters')
      .regex(/^[A-Za-z0-9_-]+$/, 'Batch number must be alphanumeric with hyphens or underscores'),
    supplierBatchNumber: z.string().max(100).optional(),
    supplierId: z.string().optional(),
    manufactureDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    expiryDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    retestDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    qualityNotes: z.string().max(2000).optional(),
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
  quarantineReason: z.string().max(1000).optional(),
  qualityNotes: z.string().max(2000).optional(),
})
export type UpdateBatchStatusInput = z.infer<typeof UpdateBatchStatusSchema>

export interface BatchDto {
  id: string
  inventoryItemId: string
  inventoryCode: string
  batchNumber: string
  supplierBatchNumber: string | null
  supplierId: string | null
  manufactureDate: string | null
  expiryDate: string | null
  retestDate: string | null
  status: BatchStatus
  isIssuable: boolean // false if EXPIRED or RECALLED
  quarantineReason: string | null
  qualityNotes: string | null
  createdByEmployeeName: string | null
  createdAt: string
  updatedAt: string
}

export const SerialNumberStatusSchema = z.enum([
  'REGISTERED',
  'IN_STOCK',
  'RESERVED',
  'ISSUED',
  'RETURNED',
  'DEFECTIVE',
])
export type SerialNumberStatus = z.infer<typeof SerialNumberStatusSchema>

export const RegisterSerialNumbersSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  batchId: z.string().nullable().optional(),
  serialNumbers: z
    .array(
      z
        .string()
        .min(2, 'Serial number must be at least 2 characters')
        .max(100, 'Serial number cannot exceed 100 characters')
        .regex(/^[A-Za-z0-9_-]+$/, 'Serial numbers must be alphanumeric with hyphens or underscores')
    )
    .min(1, 'At least one serial number is required')
    .max(500, 'Cannot register more than 500 serial numbers per batch'),
  warrantyStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  warrantyEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
})
export type RegisterSerialNumbersInput = z.infer<typeof RegisterSerialNumbersSchema>

export const TransitionSerialStatusSchema = z.object({
  serialNumberId: z.string().min(1, 'Serial number ID is required'),
  targetStatus: SerialNumberStatusSchema,
  issuedToOrderReference: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
})
export type TransitionSerialStatusInput = z.infer<typeof TransitionSerialStatusSchema>

export interface SerialNumberDto {
  id: string
  inventoryItemId: string
  inventoryCode: string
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

