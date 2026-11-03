/**
 * Warehouse Service Branches Types
 * Feature: 005-store-warehouse-assignment
 */

export type ServiceBranchApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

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
  approvalStatus: ServiceBranchApprovalStatus
  approvedById?: string | null
  approvedByName?: string | null
  approvedAt?: string | null
  rejectionReason?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface RequestWarehouseServiceInput {
  warehouseId: string
  branchId: string
}

export interface ReviewWarehouseServiceInput {
  serviceId: string
  action: 'APPROVE' | 'REJECT'
  rejectionReason?: string
}

