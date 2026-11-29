export interface WarehouseDTO {
  id: string
  branchId: string
  warehouseTypeId: number
  warehouseStatusId: number
  warehouseCode: string
  name: string
  description?: string | null
  allowNegativeStock: boolean
  isCentral: boolean
  createdAt: string
  updatedAt: string
}

export interface WarehouseListItemDTO extends WarehouseDTO {
  branchCode: string
  branchName: string
  warehouseTypeCode: string
  warehouseTypeName: string
  warehouseStatusCode: string
  warehouseStatusName: string
  isOperational: boolean
  isActive: boolean
}

export type WarehouseUsageCategoryKey =
  | 'inventory_stock'
  | 'purchasing_sales'
  | 'transfers_fulfillment'
  | 'channels_pos_rbac'
  | 'topology_config'

export interface WarehouseUsageItem {
  key: string
  count: number
}

export interface WarehouseUsageCategory {
  key: WarehouseUsageCategoryKey
  count: number
  items: WarehouseUsageItem[]
}

export interface WarehouseUsageBreakdown {
  warehouseId: string
  isUsed: boolean
  totalReferences: number
  categories: WarehouseUsageCategory[]
}

export interface WarehouseDetailDTO extends WarehouseListItemDTO {
  deletedAt: string | null
  deletedByEmployeeId: string | null
  deletedByEmployeeName: string | null
  usage: WarehouseUsageBreakdown
}

export interface WarehouseZoneDTO {
  id: string
  warehouseId: string
  zoneTypeId: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface WarehouseLocationDTO {
  id: string
  warehouseId: string
  zoneId?: string | null
  parentLocationId?: string | null
  locationTypeId: number
  locationCode: string
  name?: string | null
  maxWeight?: number | null
  maxVolume?: number | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface WarehouseLocationTreeNode extends WarehouseLocationDTO {
  children: WarehouseLocationTreeNode[]
}

export interface WarehouseStorageConditionDTO {
  warehouseId: string
  storageConditionId: number
  minTemperature?: number | null
  maxTemperature?: number | null
  minHumidity?: number | null
  maxHumidity?: number | null
  notes?: string | null
  createdAt: string
}
