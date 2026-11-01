export interface WarehouseDTO {
  id: string
  branchId: string
  warehouseTypeId: number
  warehouseStatusId: number
  warehouseCode: string
  name: string
  description?: string | null
  allowNegativeStock: boolean
  createdAt: string
  updatedAt: string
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

