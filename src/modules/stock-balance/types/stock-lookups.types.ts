/**
 * Stock Lookups DTO Types
 * Feature: 007-stock-balance-engine
 */

export interface InventoryItemLookupDTO {
  id: string
  inventoryCode: string
  sku: string
  productName: string
  variantName: string
  categoryId: string
  categoryName: string
  categoryCode: string
  stockUomId: string
  stockUomCode: string
  isBatchTracked: boolean
  isSerialTracked: boolean
}

export interface StockCategoryLookupDTO {
  id: string
  code: string
  name: string
}

export interface WarehouseLocationLookupDTO {
  id: string
  warehouseId: string
  warehouseName: string
  warehouseCode: string
  locationCode: string
  name: string
}

