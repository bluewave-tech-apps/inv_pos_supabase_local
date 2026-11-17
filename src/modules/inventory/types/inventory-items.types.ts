/**
 * Inventory Items Master Types & DTOs
 * Feature: 006-inventory-items-tracking
 */

import type {
  InventoryItemStatus,
  TrackingIssueStrategy,
  CreateInventoryItemInput,
  UpdateInventoryItemInput,
  InventoryItemFilterInput,
  TrackingPolicyInput,
} from '../schemas/inventory-item.schema'

export type {
  InventoryItemStatus,
  TrackingIssueStrategy,
  CreateInventoryItemInput,
  UpdateInventoryItemInput,
  InventoryItemFilterInput,
  TrackingPolicyInput,
}

export interface InventoryItemSummaryDto {
  id: string
  inventoryCode: string
  productVariantId: string
  productName: string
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
  defaultWarehouseName: string | null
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

export interface PaginatedInventoryItemsDto {
  items: InventoryItemSummaryDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface StockableVariantLookupDto {
  id: string
  productId: string
  productName: string
  productType: string
  variantCode: string
  variantName: string
  sku: string
  baseUomId: string
  baseUomCode: string
  baseUomName: string
  alreadyTracked: boolean
}

export interface ResolvedInventoryItemDto {
  id: string
  inventoryCode: string
  productVariantId: string
  stockUomId: string
  status: InventoryItemStatus
}

export interface QuickOnboardInventoryItemResult {
  item: InventoryItemDetailDto
  variantId: string
  createdNewVariant: boolean
  createdNewInventoryItem: boolean
}

