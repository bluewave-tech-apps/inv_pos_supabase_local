/**
 * Inventory Items & Master Catalog API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const InventoryItemStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED'])
export type InventoryItemStatus = z.infer<typeof InventoryItemStatusSchema>

export const TrackingIssueStrategySchema = z.enum(['FIFO', 'FEFO', 'LIFO', 'MANUAL'])
export type TrackingIssueStrategy = z.infer<typeof TrackingIssueStrategySchema>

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
export type TrackingPolicyInput = z.infer<typeof TrackingPolicyInputSchema>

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
export type CreateInventoryItemInput = z.infer<typeof CreateInventoryItemSchema>

export const UpdateInventoryItemSchema = z.object({
  inventoryCode: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  stockUomId: z.string().min(1).optional(),
  description: z.string().max(2000).optional(),
  status: InventoryItemStatusSchema.optional(),
})
export type UpdateInventoryItemInput = z.infer<typeof UpdateInventoryItemSchema>

export const UpdateTrackingPolicySchema = TrackingPolicyInputSchema
export type UpdateTrackingPolicyInput = z.infer<typeof UpdateTrackingPolicySchema>

export interface InventoryItemSummaryDto {
  id: string
  inventoryCode: string
  productVariantId: string
  variantName: string
  variantCode: string
  sku: string
  stockUomId: string
  stockUomCode: string
  stockUomName: string
  status: InventoryItemStatus
  isBatchTracked: boolean
  isSerialTracked: boolean
  isExpiryTracked: boolean
  issueStrategy: TrackingIssueStrategy
  warehouseAssignmentCount: number
  hasCompanyDefaultReorder: boolean
  createdAt: string
  updatedAt: string
}

export interface InventoryItemDetailDto extends InventoryItemSummaryDto {
  description: string | null
  trackingPolicy: {
    id: string
    isBatchTracked: boolean
    isSerialTracked: boolean
    isExpiryTracked: boolean
    isMfgDateTracked: boolean
    issueStrategy: TrackingIssueStrategy
    minShelfLifeDays: number
    requireSupplierBatch: boolean
  }
  defaultWarehouse?: {
    warehouseId: string
    warehouseCode: string
    warehouseName: string
  } | null
  archivedAt: string | null
  createdByEmployeeName: string | null
  updatedByEmployeeName: string | null
}

