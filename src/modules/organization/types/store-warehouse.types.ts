/**
 * Store-Warehouse Assignment Types & DTOs
 * Feature: 005-store-warehouse-assignment
 */

export type AssignmentApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface AssignWarehouseInput {
  storeId: string
  warehouseId: string
  canSell?: boolean
  canFulfill?: boolean
  canReplenish?: boolean
  canReceiveReturns?: boolean
  priority?: number
  effectiveFrom?: string
  effectiveTo?: string | null
  isDefaultSalesSource?: boolean
  isDefaultFulfillmentSource?: boolean
  isDefaultReplenishmentSource?: boolean
}

export interface UpdateAssignmentCapabilitiesInput {
  canSell?: boolean
  canFulfill?: boolean
  canReplenish?: boolean
  canReceiveReturns?: boolean
  priority?: number
  effectiveFrom?: string
  effectiveTo?: string | null
  isActive?: boolean
}

export interface SetDefaultSourcesInput {
  storeId: string
  defaultSalesWarehouseId?: string
  defaultFulfillmentWarehouseId?: string
  defaultReplenishmentWarehouseId?: string
}

export interface ReviewAssignmentInput {
  assignmentId: string
  action: 'APPROVE' | 'REJECT'
  rejectionReason?: string
}

export interface AssignableWarehouseOptionDTO {
  id: string
  warehouseCode: string
  name: string
  isCentral: boolean
  branchId: string
  branchCode: string
  branchName: string
}

export interface StoreWarehouseAssignmentDTO {
  id: string
  storeId: string
  storeCode?: string
  storeName?: string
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
