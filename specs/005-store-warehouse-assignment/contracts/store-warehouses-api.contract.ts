/**
 * Store-Warehouse Assignment & Capability API Contract
 * Feature: 005-store-warehouse-assignment
 */

import { z } from 'zod'

export const AssignmentApprovalStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED'])
export type AssignmentApprovalStatus = z.infer<typeof AssignmentApprovalStatusSchema>

export const AssignWarehouseSchema = z.object({
  storeId: z.string().uuid(),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  canSell: z.boolean().default(true),
  canFulfill: z.boolean().default(true),
  canReplenish: z.boolean().default(true),
  canReceiveReturns: z.boolean().default(true),
  priority: z.number().int().min(1, 'Priority must be a positive integer').default(1),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().nullable().optional(),
  isDefaultSalesSource: z.boolean().default(false),
  isDefaultFulfillmentSource: z.boolean().default(false),
  isDefaultReplenishmentSource: z.boolean().default(false),
})
export type AssignWarehouseInput = z.infer<typeof AssignWarehouseSchema>

export const UpdateAssignmentCapabilitiesSchema = z.object({
  canSell: z.boolean().optional(),
  canFulfill: z.boolean().optional(),
  canReplenish: z.boolean().optional(),
  canReceiveReturns: z.boolean().optional(),
  priority: z.number().int().min(1).optional(),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
})
export type UpdateAssignmentCapabilitiesInput = z.infer<typeof UpdateAssignmentCapabilitiesSchema>

export const SetDefaultSourcesSchema = z.object({
  storeId: z.string().uuid(),
  defaultSalesWarehouseId: z.string().optional(),
  defaultFulfillmentWarehouseId: z.string().optional(),
  defaultReplenishmentWarehouseId: z.string().optional(),
})
export type SetDefaultSourcesInput = z.infer<typeof SetDefaultSourcesSchema>

export const ReviewAssignmentSchema = z.object({
  assignmentId: z.string().uuid(),
  action: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().max(500).optional(),
})
export type ReviewAssignmentInput = z.infer<typeof ReviewAssignmentSchema>

export interface StoreWarehouseAssignmentDTO {
  id: string
  storeId: string
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  isCentral: boolean
  branchId: string
  branchName: string
  canSell: boolean
  canFulfill: boolean
  canReplenish: boolean
  canReceiveReturns: boolean
  isDefaultSalesSource: boolean
  isDefaultFulfillmentSource: boolean
  isDefaultReplenishmentSource: boolean
  priority: number
  approvalStatus: AssignmentApprovalStatus
  approvedById?: string | null
  approvedByName?: string | null
  approvedAt?: string | null
  rejectionReason?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

