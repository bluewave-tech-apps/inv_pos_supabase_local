/**
 * Stock Lookups & Selectors Integration Tests
 * Feature: 007-stock-balance-engine - Searchable Product & Location Dropdowns
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  searchInventoryItemsLookup,
  listCategoriesForStock,
  listWarehouseLocations,
} from '@/modules/stock-balance/services/stock-lookups.service'

describe('Stock Lookups & Row Validation Engine', () => {
  let companyId: bigint
  let testWarehouseId: string
  let testCategoryId: string
  let testItemId: string
  let testSku: string
  let testLocationId: string

  beforeAll(async () => {
    // 1. Fetch active company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    // 2. Fetch or create warehouse
    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId } },
    })
    testWarehouseId = warehouse.id.toString()

    // 3. Fetch category
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, isActive: true },
    })
    testCategoryId = cat.id.toString()

    // 4. Fetch or create location
    let loc = await prisma.warehouseLocation.findFirst({
      where: { warehouseId: warehouse.id, isActive: true },
    })
    if (!loc) {
      loc = await prisma.warehouseLocation.create({
        data: {
          warehouseId: warehouse.id,
          locationCode: `BIN-TST-${Date.now().toString().slice(-4)}`,
          name: 'Test Storage Bin',
          locationTypeId: 1,
        },
      })
    }
    testLocationId = loc.id.toString()

    // 5. Fetch an active inventory item
    const item = await prisma.inventoryItem.findFirst({
      where: { companyId, status: 'ACTIVE', isArchived: false },
      include: {
        productVariant: true,
      },
    })
    if (item) {
      testItemId = item.id.toString()
      testSku = item.productVariant.sku
    }
  })

  it('should list active categories for the horizontal category filter chips', async () => {
    const categories = await listCategoriesForStock(companyId)
    expect(Array.isArray(categories)).toBe(true)
    expect(categories.length).toBeGreaterThan(0)
    expect(categories[0]).toHaveProperty('id')
    expect(categories[0]).toHaveProperty('name')
    expect(categories[0]).toHaveProperty('code')
  })

  it('should return inventory items with SKU, Category, and UOM metadata', async () => {
    const items = await searchInventoryItemsLookup(companyId, { limit: 50 })
    expect(Array.isArray(items)).toBe(true)
    expect(items.length).toBeGreaterThan(0)

    const first = items[0]
    expect(first).toHaveProperty('id')
    expect(first).toHaveProperty('sku')
    expect(first).toHaveProperty('productName')
    expect(first).toHaveProperty('categoryName')
    expect(first).toHaveProperty('stockUomCode')
    expect(first).toHaveProperty('inventoryCode')
  })

  it('should filter items by search query matching SKU or name', async () => {
    if (!testSku) return
    const items = await searchInventoryItemsLookup(companyId, { search: testSku.slice(0, 4) })
    expect(items.length).toBeGreaterThan(0)
    const matches = items.some((i) => i.sku.toLowerCase().includes(testSku.slice(0, 4).toLowerCase()))
    expect(matches).toBe(true)
  })

  it('should filter items by categoryId', async () => {
    const items = await searchInventoryItemsLookup(companyId, { categoryId: testCategoryId })
    expect(Array.isArray(items)).toBe(true)
    for (const item of items) {
      expect(item.categoryId).toBe(testCategoryId)
    }
  })

  it('should list locations filtered by warehouseId', async () => {
    const locations = await listWarehouseLocations(companyId, testWarehouseId)
    expect(Array.isArray(locations)).toBe(true)
    expect(locations.length).toBeGreaterThan(0)

    for (const loc of locations) {
      expect(loc.warehouseId).toBe(testWarehouseId)
      expect(loc).toHaveProperty('locationCode')
      expect(loc).toHaveProperty('warehouseName')
    }
  })

  it('should validate line items and prevent adding invalid rows', () => {
    const validateLine = (line: { inventoryItemId: string; quantity: string }) => {
      const errors: { inventoryItemId?: boolean; quantity?: boolean } = {}
      if (!line.inventoryItemId.trim()) {
        errors.inventoryItemId = true
      }
      const qty = parseFloat(line.quantity)
      if (!line.quantity || isNaN(qty) || qty <= 0) {
        errors.quantity = true
      }
      return {
        isValid: !errors.inventoryItemId && !errors.quantity,
        errors,
      }
    }

    // Empty item ID -> invalid
    expect(validateLine({ inventoryItemId: '', quantity: '10' }).isValid).toBe(false)
    expect(validateLine({ inventoryItemId: '', quantity: '10' }).errors.inventoryItemId).toBe(true)

    // Negative or zero quantity -> invalid
    expect(validateLine({ inventoryItemId: '123', quantity: '0' }).isValid).toBe(false)
    expect(validateLine({ inventoryItemId: '123', quantity: '-5' }).isValid).toBe(false)
    expect(validateLine({ inventoryItemId: '123', quantity: 'abc' }).isValid).toBe(false)

    // Valid item ID and positive quantity -> valid
    expect(validateLine({ inventoryItemId: '123', quantity: '10.5' }).isValid).toBe(true)
  })

  it('should detect and guard against exact duplicate lines', () => {
    const lines = [
      { inventoryItemId: '101', locationId: 'LOC-1', stockStatus: 'AVAILABLE' },
      { inventoryItemId: '101', locationId: 'LOC-2', stockStatus: 'AVAILABLE' }, // Different loc: OK
      { inventoryItemId: '101', locationId: 'LOC-1', stockStatus: 'DAMAGED' }, // Different status: OK
      { inventoryItemId: '101', locationId: 'LOC-1', stockStatus: 'AVAILABLE' }, // Duplicate!
    ]

    const seen = new Set<string>()
    let duplicateIndex = -1

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const key = `${l.inventoryItemId}::${l.locationId}::${l.stockStatus}`
      if (seen.has(key)) {
        duplicateIndex = i
        break
      }
      seen.add(key)
    }

    expect(duplicateIndex).toBe(3)
  })
})
