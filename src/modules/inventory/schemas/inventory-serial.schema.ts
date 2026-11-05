/**
 * Serial Number Registration & Lifecycle Schemas
 * Feature: 006-inventory-items-tracking (US6 / T051)
 */

import { z } from 'zod'

export const SerialNumberStatusSchema = z.enum([
  'REGISTERED',
  'IN_STOCK',
  'RESERVED',
  'ISSUED',
  'RETURNED',
  'DEFECTIVE',
])
export type SerialNumberStatus = z.infer<typeof SerialNumberStatusSchema>

export const RegisterSerialNumbersSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    batchId: z.string().nullable().optional(),
    serialNumbers: z
      .array(
        z
          .string()
          .min(2, 'Serial number must be at least 2 characters')
          .max(100, 'Serial number cannot exceed 100 characters')
          .regex(
            /^[A-Za-z0-9_-]+$/,
            'Serial numbers must be alphanumeric with hyphens or underscores'
          )
      )
      .min(1, 'At least one serial number is required')
      .max(500, 'Cannot register more than 500 serial numbers per batch'),
    initialStatus: z.enum(['REGISTERED', 'IN_STOCK']).default('REGISTERED'),
    warrantyStartDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    warrantyEndDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    notes: z.string().max(1000).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.warrantyStartDate && data.warrantyEndDate) {
        return new Date(data.warrantyEndDate) >= new Date(data.warrantyStartDate)
      }
      return true
    },
    {
      message: 'Warranty end date must be on or after warranty start date',
      path: ['warrantyEndDate'],
    }
  )
export type RegisterSerialNumbersInput = z.infer<typeof RegisterSerialNumbersSchema>

export const TransitionSerialStatusSchema = z.object({
  serialNumberId: z.string().min(1, 'Serial number ID is required'),
  targetStatus: SerialNumberStatusSchema,
  issuedToOrderReference: z.string().max(100).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
})
export type TransitionSerialStatusInput = z.infer<typeof TransitionSerialStatusSchema>

export const ListSerialNumbersQuerySchema = z.object({
  inventoryItemId: z.string().optional(),
  batchId: z.string().optional(),
  status: SerialNumberStatusSchema.optional(),
  search: z.string().optional(),
})
export type ListSerialNumbersQueryInput = z.infer<typeof ListSerialNumbersQuerySchema>

export const LookupSerialInputSchema = z.object({
  serialNumber: z.string().min(1, 'Serial number is required'),
})
export type LookupSerialInput = z.infer<typeof LookupSerialInputSchema>

