/**
 * Inventory Items Master Validation Schemas
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'
import {
  TrackingIssueStrategySchema,
  type TrackingIssueStrategy,
} from './inventory-tracking.schema'

export { TrackingIssueStrategySchema, type TrackingIssueStrategy }

export const InventoryItemStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
export type InventoryItemStatus = z.infer<typeof InventoryItemStatusSchema>

export const InventoryItemFilterSchema = z.object({
  search: z.string().optional(),
  status: InventoryItemStatusSchema.optional(),
  productVariantId: z.string().optional(),
  stockUomId: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['inventoryCode', 'status', 'createdAt', 'updatedAt']).default('inventoryCode'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
})
export type InventoryItemFilterInput = z.infer<typeof InventoryItemFilterSchema>

export const TrackingPolicyInputSchema = z
  .object({
    isBatchTracked: z.boolean().default(false),
    isSerialTracked: z.boolean().default(false),
    isExpiryTracked: z.boolean().default(false),
    isMfgDateTracked: z.boolean().default(false),
    issueStrategy: TrackingIssueStrategySchema.default('FIFO'),
    minShelfLifeDays: z.number().int().min(0).default(0),
    requireSupplierBatch: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.issueStrategy === 'FEFO') {
        return data.isBatchTracked && data.isExpiryTracked
      }
      return true
    },
    {
      message: 'FEFO issue strategy strictly requires both batch tracking and expiry tracking to be enabled',
      path: ['issueStrategy'],
    }
  )
export type TrackingPolicyInput = z.input<typeof TrackingPolicyInputSchema>
export type TrackingPolicyOutput = z.infer<typeof TrackingPolicyInputSchema>

export const CreateInventoryItemSchema = z.object({
  productVariantId: z.string().min(1, 'Product variant is required'),
  inventoryCode: z
    .string()
    .min(2, 'Inventory code must be at least 2 characters')
    .max(40, 'Inventory code cannot exceed 40 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Inventory code must be alphanumeric with hyphens or underscores'),
  stockUomId: z.string().min(1, 'Stock unit of measure is required'),
  description: z.string().max(2000).optional(),
  trackingPolicy: TrackingPolicyInputSchema.optional(),
})
export type CreateInventoryItemInput = z.input<typeof CreateInventoryItemSchema>
export type CreateInventoryItemOutput = z.infer<typeof CreateInventoryItemSchema>

export const UpdateInventoryItemSchema = z.object({
  id: z.string().min(1, 'Inventory item ID is required'),
  inventoryCode: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  stockUomId: z.string().min(1).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: InventoryItemStatusSchema.optional(),
  changeReason: z.string().max(500).optional(),
})
export type UpdateInventoryItemInput = z.infer<typeof UpdateInventoryItemSchema>

export const ArchiveInventoryItemSchema = z.object({
  id: z.string().min(1, 'Inventory item ID is required'),
  changeReason: z.string().max(500).optional(),
})
export type ArchiveInventoryItemInput = z.infer<typeof ArchiveInventoryItemSchema>

export const QuickOnboardInventoryItemSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  variantId: z.string().nullable().optional(),
  inventoryCode: z
    .string()
    .min(2, 'Inventory code must be at least 2 characters')
    .max(40, 'Inventory code cannot exceed 40 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Inventory code must be alphanumeric with hyphens or underscores')
    .optional(),
  stockUomId: z.string().min(1).optional(),
  warehouseId: z.string().nullable().optional(),
  assignWarehouse: z.boolean().default(true),
  description: z.string().max(2000).optional(),
  trackingPolicy: TrackingPolicyInputSchema.optional(),
})
export type QuickOnboardInventoryItemInput = z.input<typeof QuickOnboardInventoryItemSchema>

