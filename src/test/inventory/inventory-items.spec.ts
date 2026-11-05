/**
 * Unit & Integration Tests: Inventory Item Master Creation & Optional Variant Stock Tracking (User Story 1)
 * Feature: 006-inventory-items-tracking
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  TrackingPolicyInputSchema,
} from '@/modules/inventory/schemas/inventory-item.schema'
import {
  createInventoryItem,
  updateInventoryItem,
  archiveInventoryItem,
  listInventoryItems,
  getInventoryItemById,
} from '@/modules/inventory/services/inventory-items.service'

describe('User Story 1: Inventory Item Master Creation & Optional Variant Stock Tracking', () => {
  let companyId: bigint
  let uomId: bigint
  let categoryId: bigint
  let stockableProductId: bigint
  let stockableVariantId: bigint
  let serviceProductId: bigint
  let serviceVariantId: bigint
  let createdItemId: string

  const testRunSuffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    const company = await prisma.company.findFirst({ where: { isActive: true } })
    if (!company) {
      throw new Error('No active company found in test database')
    }
    companyId = company.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) {
      throw new Error('No active UOM found in test database')
    }
    uomId = uom.id

    let cat = await prisma.productCategory.findFirst({
      where: { companyId, deletedAt: null },
    })
    if (!cat) {
      cat = await prisma.productCategory.create({
        data: {
          companyId,
          code: `CAT-INV-${testRunSuffix}`,
          name: 'Inventory Test Category',
        },
      })
    }
    categoryId = cat.id

    // Create a STOCKABLE product + variant
    const stockProduct = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-STK-${testRunSuffix}`,
        name: `Test Stockable Espresso ${testRunSuffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-STK-${testRunSuffix}`,
      },
    })
    stockableProductId = stockProduct.id

    const stockVariant = await prisma.productVariant.create({
      data: {
        productId: stockProduct.id,
        companyId,
        variantCode: `VAR-STK-${testRunSuffix}`,
        variantName: `Espresso 1KG Pack ${testRunSuffix}`,
        sku: `VSKU-STK-${testRunSuffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    stockableVariantId = stockVariant.id

    // Create a SERVICE (non-stock) product + variant
    const srvProduct = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SRV-${testRunSuffix}`,
        name: `Test Service Warranty ${testRunSuffix}`,
        categoryId,
        productType: 'SERVICE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-SRV-${testRunSuffix}`,
      },
    })
    serviceProductId = srvProduct.id

    const srvVariant = await prisma.productVariant.create({
      data: {
        productId: srvProduct.id,
        companyId,
        variantCode: `VAR-SRV-${testRunSuffix}`,
        variantName: `Extended Machine Calibration Service ${testRunSuffix}`,
        sku: `VSKU-SRV-${testRunSuffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    serviceVariantId = srvVariant.id
  })

  afterAll(async () => {
    try {
      await prisma.inventoryItem.deleteMany({
        where: {
          productVariantId: { in: [stockableVariantId, serviceVariantId] },
        },
      })
      await prisma.product.deleteMany({
        where: {
          id: { in: [stockableProductId, serviceProductId] },
        },
      })
    } catch {
      // ignore cleanup errors
    }
  })

  it('validates CreateInventoryItemSchema and TrackingPolicyInputSchema rules', () => {
    const valid = CreateInventoryItemSchema.parse({
      productVariantId: '101',
      inventoryCode: 'INV-TEST-001',
      stockUomId: '1',
      description: 'Valid inventory item',
    })
    expect(valid.inventoryCode).toBe('INV-TEST-001')

    // Reject FEFO when batch/expiry tracking is false
    expect(() =>
      TrackingPolicyInputSchema.parse({
        isBatchTracked: false,
        isExpiryTracked: false,
        issueStrategy: 'FEFO',
      })
    ).toThrow(/FEFO issue strategy strictly requires both batch tracking and expiry tracking/)
  })

  it('creates an inventory item for an active stockable product variant in ACTIVE status', async () => {
    const result = await createInventoryItem(companyId, {
      productVariantId: stockableVariantId.toString(),
      inventoryCode: `INV-STK-${testRunSuffix}`,
      stockUomId: uomId.toString(),
      description: 'Authoritative inventory item for stockable variant',
      trackingPolicy: {
        isBatchTracked: true,
        isSerialTracked: false,
        isExpiryTracked: true,
        isMfgDateTracked: true,
        issueStrategy: 'FEFO',
        minShelfLifeDays: 60,
        requireSupplierBatch: true,
      },
    })

    expect(result.id).toBeDefined()
    expect(result.status).toBe('ACTIVE')
    expect(result.inventoryCode).toBe(`INV-STK-${testRunSuffix}`)
    expect(result.trackingPolicy.issueStrategy).toBe('FEFO')
    expect(result.trackingPolicy.minShelfLifeDays).toBe(60)
    createdItemId = result.id
  })

  it('rejects duplicate inventory item creation for the same product variant in the same company', async () => {
    await expect(
      createInventoryItem(companyId, {
        productVariantId: stockableVariantId.toString(),
        inventoryCode: `INV-DUP-${testRunSuffix}`,
        stockUomId: uomId.toString(),
      })
    ).rejects.toThrow(/Duplicate inventory item/)
  })

  it('rejects inventory item creation for a non-stock SERVICE product variant', async () => {
    await expect(
      createInventoryItem(companyId, {
        productVariantId: serviceVariantId.toString(),
        inventoryCode: `INV-SRV-${testRunSuffix}`,
        stockUomId: uomId.toString(),
      })
    ).rejects.toThrow(/Non-stock product variant/)
  })

  it('lists and filters inventory items and retrieves item detail', async () => {
    const list = await listInventoryItems(companyId, {
      search: `INV-STK-${testRunSuffix}`,
      page: 1,
      pageSize: 10,
    })

    expect(list.total).toBeGreaterThanOrEqual(1)
    expect(list.items.some((i) => i.id === createdItemId)).toBe(true)

    const detail = await getInventoryItemById(companyId, BigInt(createdItemId))
    expect(detail.inventoryCode).toBe(`INV-STK-${testRunSuffix}`)
  })

  it('transitions status between ACTIVE and INACTIVE and archives item when no open dependencies exist', async () => {
    const deactivated = await updateInventoryItem(companyId, {
      id: createdItemId,
      status: 'INACTIVE',
      description: 'Temporarily deactivated for seasonal cycle',
      changeReason: 'Seasonal pause',
    })
    expect(deactivated.status).toBe('INACTIVE')

    const archived = await archiveInventoryItem(
      companyId,
      BigInt(createdItemId),
      'Permanently retired test SKU'
    )
    expect(archived.status).toBe('ARCHIVED')
    expect(archived.archivedAt).not.toBeNull()

    // Verify archived item is read-only
    await expect(
      updateInventoryItem(companyId, {
        id: createdItemId,
        description: 'Attempt edit on archived item',
      })
    ).rejects.toThrow(/Archived inventory items are read-only/)
  })
})

