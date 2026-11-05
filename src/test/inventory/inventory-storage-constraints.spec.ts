/**
 * Integration Tests: 3-Tier Storage & Environmental Constraints
 * Feature: 006-inventory-items-tracking (US4 / T035)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import {
  upsertStorageConstraint,
  resolveEffectiveStorageConstraints,
  deleteStorageConstraint,
  getStorageConstraintsForItem,
} from '@/modules/inventory/services/inventory-storage.service'

describe('US4: 3-Tier Storage & Environmental Constraints', () => {
  let companyId: bigint
  let uomId: bigint
  let productId: bigint
  let inventoryItemId: string
  let warehouseAId: bigint
  let warehouseBId: bigint
  let locationA1Id: bigint
  let locationB1Id: bigint

  const suffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })
    uomId = uom.id

    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, deletedAt: null },
    })

    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } })
    const wType = await prisma.warehouseType.findFirstOrThrow()
    const wStatus = await prisma.warehouseStatus.findFirstOrThrow({ where: { isActive: true } })

    const wA = await prisma.warehouse.create({
      data: {
        branchId: branch.id,
        warehouseTypeId: wType.id,
        warehouseStatusId: wStatus.id,
        warehouseCode: `WSTA-${suffix}`,
        name: `Storage Warehouse A ${suffix}`,
      },
    })
    const wB = await prisma.warehouse.create({
      data: {
        branchId: branch.id,
        warehouseTypeId: wType.id,
        warehouseStatusId: wStatus.id,
        warehouseCode: `WSTB-${suffix}`,
        name: `Storage Warehouse B ${suffix}`,
      },
    })
    warehouseAId = wA.id
    warehouseBId = wB.id

    let locType = await prisma.locationType.findFirst()
    if (!locType) {
      locType = await prisma.locationType.create({
        data: { code: `BIN-${suffix}`, name: 'Bin Location', isActive: true },
      })
    }

    const locA1 = await prisma.warehouseLocation.create({
      data: {
        warehouseId: warehouseAId,
        locationTypeId: locType.id,
        locationCode: `BIN-A1-${suffix}`,
        name: 'Freezer Bin A1',
      },
    })
    const locB1 = await prisma.warehouseLocation.create({
      data: {
        warehouseId: warehouseBId,
        locationTypeId: locType.id,
        locationCode: `BIN-B1-${suffix}`,
        name: 'Ambient Bin B1',
      },
    })
    locationA1Id = locA1.id
    locationB1Id = locB1.id

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-ST-${suffix}`,
        name: `Storage Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-ST-${suffix}`,
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-ST-${suffix}`,
        variantName: `Storage Variant ${suffix}`,
        sku: `VSKU-ST-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const item = await createInventoryItem(companyId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-ST-${suffix}`,
      stockUomId: uomId.toString(),
    })
    inventoryItemId = item.id
  })

  afterAll(async () => {
    try {
      if (inventoryItemId) {
        await prisma.inventoryItemStorageConstraint.deleteMany({
          where: { inventoryItemId: BigInt(inventoryItemId) },
        })
        await prisma.inventoryItem.deleteMany({
          where: { id: BigInt(inventoryItemId) },
        })
      }
      if (productId) {
        await prisma.productVariant.deleteMany({ where: { productId } })
        await prisma.product.deleteMany({ where: { id: productId } })
      }
      if (locationA1Id) {
        await prisma.warehouseLocation.deleteMany({
          where: { id: { in: [locationA1Id, locationB1Id] } },
        })
      }
      if (warehouseAId) {
        await prisma.warehouse.deleteMany({
          where: { id: { in: [warehouseAId, warehouseBId] } },
        })
      }
    } catch {
      // Ignore cleanup errors
    }
  })

  it('rejects invalid temperature/humidity ranges and cross-warehouse location mismatch', async () => {
    await expect(
      upsertStorageConstraint(companyId, {
        inventoryItemId,
        minTemperature: 10,
        maxTemperature: 2, // Invalid: min > max
      })
    ).rejects.toThrow(/Minimum temperature cannot exceed maximum temperature/i)

    await expect(
      upsertStorageConstraint(companyId, {
        inventoryItemId,
        minHumidity: 80,
        maxHumidity: 40, // Invalid: min > max
      })
    ).rejects.toThrow(/Minimum humidity cannot exceed maximum humidity/i)

    // Cross-warehouse mismatch: locationB1 belongs to warehouseB, not warehouseA
    await expect(
      upsertStorageConstraint(companyId, {
        inventoryItemId,
        warehouseId: warehouseAId.toString(),
        locationId: locationB1Id.toString(),
        maxWeight: 200,
      })
    ).rejects.toThrow(/Location does not belong to the specified warehouse/i)
  })

  it('resolves 3-tier storage hierarchy (LOCATION_OVERRIDE > WAREHOUSE_OVERRIDE > ITEM_DEFAULT) with field inheritance', async () => {
    // 1. Item Default: Temp 2..8C, Humidity 30..60%, MaxStack 6, MaxWeight 1000kg
    await upsertStorageConstraint(companyId, {
      inventoryItemId,
      warehouseId: null,
      locationId: null,
      minTemperature: 2,
      maxTemperature: 8,
      minHumidity: 30,
      maxHumidity: 60,
      maxStackHeight: 6,
      maxWeight: 1000,
      specialHandlingNotes: 'Keep upright away from sunlight',
    })

    // 2. Warehouse A Override: MaxStack 4, MaxWeight 500kg (inherits Temp 2..8C from ITEM_DEFAULT)
    await upsertStorageConstraint(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
      locationId: null,
      maxStackHeight: 4,
      maxWeight: 500,
    })

    // 3. Location A1 Override: Temp -20..-10C, MaxWeight 150kg (inherits MaxStack 4 from WAREHOUSE_OVERRIDE and Humidity 30..60% from ITEM_DEFAULT)
    const locConstraint = await upsertStorageConstraint(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
      locationId: locationA1Id.toString(),
      minTemperature: -20,
      maxTemperature: -10,
      maxWeight: 150,
    })

    // Verify resolution at Location A1
    const resolvedLocA1 = await resolveEffectiveStorageConstraints(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
      locationId: locationA1Id.toString(),
    })

    expect(resolvedLocA1.effectiveScope).toBe('LOCATION_OVERRIDE')
    expect(resolvedLocA1.minTemperature).toBe(-20)
    expect(resolvedLocA1.maxTemperature).toBe(-10)
    expect(resolvedLocA1.maxWeight).toBe(150)
    expect(resolvedLocA1.maxStackHeight).toBe(4) // Inherited from WAREHOUSE_OVERRIDE
    expect(resolvedLocA1.minHumidity).toBe(30) // Inherited from ITEM_DEFAULT
    expect(resolvedLocA1.appliedRulesOrigins.temperatureOrigin).toBe('LOCATION_OVERRIDE')
    expect(resolvedLocA1.appliedRulesOrigins.stackOrigin).toBe('WAREHOUSE_OVERRIDE')
    expect(resolvedLocA1.appliedRulesOrigins.humidityOrigin).toBe('ITEM_DEFAULT')

    // Verify resolution at Warehouse B (no override) -> falls back to ITEM_DEFAULT
    const resolvedWhB = await resolveEffectiveStorageConstraints(companyId, {
      inventoryItemId,
      warehouseId: warehouseBId.toString(),
    })
    expect(resolvedWhB.effectiveScope).toBe('ITEM_DEFAULT')
    expect(resolvedWhB.maxStackHeight).toBe(6)
    expect(resolvedWhB.maxWeight).toBe(1000)

    // Delete Location A1 Override -> falls back to WAREHOUSE_OVERRIDE
    await deleteStorageConstraint(companyId, BigInt(locConstraint.id))
    const resolvedAfterDelete = await resolveEffectiveStorageConstraints(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
      locationId: locationA1Id.toString(),
    })
    expect(resolvedAfterDelete.effectiveScope).toBe('WAREHOUSE_OVERRIDE')
    expect(resolvedAfterDelete.maxWeight).toBe(500)
    expect(resolvedAfterDelete.minTemperature).toBe(2)

    const allConstraints = await getStorageConstraintsForItem(
      companyId,
      BigInt(inventoryItemId)
    )
    expect(allConstraints.length).toBe(2)
  })
})

