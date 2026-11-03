/**
 * Store Management Domain Types & DTOs
 * Feature: 005-store-warehouse-assignment
 */

export type StoreType = 'RETAIL' | 'ONLINE' | 'WHOLESALE'

export interface StoreFilterInput {
  branchId?: string
  storeType?: StoreType
  isActive?: boolean
  search?: string
  page?: number
  pageSize?: number
  sortBy?: 'storeCode' | 'name' | 'createdAt' | 'branch'
  sortOrder?: 'asc' | 'desc'
}

export interface CreateStoreInput {
  branchId: string
  storeCode: string
  name: string
  storeType?: StoreType
  description?: string
  addressId?: string
  phone?: string
  email?: string
  currencyId: number
  allowPosSales?: boolean
  allowOnlineOrders?: boolean
  allowReturns?: boolean
  allowNegativeStock?: boolean
  isDefault?: boolean
  isActive?: boolean
}

export interface UpdateStoreInput {
  name?: string
  storeType?: StoreType
  description?: string
  addressId?: string
  phone?: string
  email?: string
  currencyId?: number
  allowPosSales?: boolean
  allowOnlineOrders?: boolean
  allowReturns?: boolean
  allowNegativeStock?: boolean
  isDefault?: boolean
  isActive?: boolean
}

export interface StoreStatusInput {
  isActive: boolean
  reason: string
}

export interface StoreSummaryDTO {
  id: string
  branchId: string
  branchCode: string
  branchName: string
  storeCode: string
  name: string
  storeType: StoreType
  description?: string | null
  phone?: string | null
  email?: string | null
  currencyId: number
  currencyCode: string
  allowPosSales: boolean
  allowOnlineOrders: boolean
  allowReturns: boolean
  allowNegativeStock: boolean
  isDefault: boolean
  isActive: boolean
  assignedWarehousesCount: number
  defaultSalesWarehouseName?: string | null
  createdAt: string
  updatedAt: string
}

export interface AssignedWarehouseSummaryDTO {
  id: string
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  isCentral: boolean
  canSell: boolean
  canFulfill: boolean
  canReplenish: boolean
  canReceiveReturns: boolean
  isDefaultSalesSource: boolean
  isDefaultFulfillmentSource: boolean
  isDefaultReplenishmentSource: boolean
  priority: number
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'
  isActive: boolean
}

export interface StoreDetailDTO extends StoreSummaryDTO {
  description?: string | null
  address?: {
    id: string
    cityName?: string | null
    district?: string | null
    street?: string | null
    buildingNumber?: string | null
  } | null
  assignedWarehouses: AssignedWarehouseSummaryDTO[]
}

export interface PaginatedStoresDTO {
  items: StoreSummaryDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}
