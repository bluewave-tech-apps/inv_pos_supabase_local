/**
 * Warehouse Service Branches API Contract (Central Warehouse Service Authorization)
 * Feature: 005-store-warehouse-assignment
 */

import { z } from 'zod'

export const RequestWarehouseServiceSchema = z.object({
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  branchId: z.string().min(1, 'Branch ID is required'),
})
export type RequestWarehouseServiceInput = z.infer<typeof RequestWarehouseServiceSchema>

export const ReviewWarehouseServiceSchema = z.object({
  serviceId: z.string().uuid(),
  action: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().max(500).optional(),
})
export type ReviewWarehouseServiceInput = z.infer<typeof ReviewWarehouseServiceSchema>

export interface WarehouseServiceBranchDTO {
  id: string
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  isCentral: boolean
  warehouseBranchId: string
  warehouseBranchName: string
  branchId: string
  branchCode: string
  branchName: string
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'
  approvedById?: string | null
  approvedByName?: string | null
  approvedAt?: string | null
  rejectionReason?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

