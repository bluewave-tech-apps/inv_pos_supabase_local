import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { WarehouseService } from '@/modules/warehouse/services/warehouse.service'

describe('Foundation: Warehouse Topology & Locations (User Story 3)', () => {
  let branchId: bigint
  let warehouseTypeId: number
  let activeStatusId: number
  let closedStatusId: number
  let zoneTypeId: number
  let aisleTypeId: number
  let rackTypeId: number
  let shelfTypeId: number
  let binTypeId: number
  let storageConditionId: number

  let warehouseAId: bigint
  let warehouseBId: bigint

  beforeAll(async () => {
    const branch = await prisma.branch.findFirstOrThrow({ where: { branchCode: 'HQ-CAIRO' } })
    const wt = await prisma.warehouseType.findUniqueOrThrow({ where: { code: 'MAIN' } })
    const wsActive = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'ACTIVE' } })
    const wsClosed = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'CLOSED' } })
    const zt = await prisma.warehouseZoneType.findUniqueOrThrow({ where: { code: 'GENERAL' } })
    const ltAisle = await prisma.locationType.findUniqueOrThrow({ where: { code: 'AISLE' } })
    const ltRack = await prisma.locationType.findUniqueOrThrow({ where: { code: 'RACK' } })
    const ltShelf = await prisma.locationType.findUniqueOrThrow({ where: { code: 'SHELF' } })
    const ltBin = await prisma.locationType.findUniqueOrThrow({ where: { code: 'BIN' } })
    const sc = await prisma.storageCondition.findUniqueOrThrow({ where: { code: 'CHILLED' } })

    branchId = branch.id
    warehouseTypeId = wt.id
    activeStatusId = wsActive.id
    closedStatusId = wsClosed.id
    zoneTypeId = zt.id
    aisleTypeId = ltAisle.id
    rackTypeId = ltRack.id
    shelfTypeId = ltShelf.id
    binTypeId = ltBin.id
    storageConditionId = sc.id

    // Clean up previous test warehouses for idempotent test execution
    const existingWhs = await prisma.warehouse.findMany({
      where: { warehouseCode: { in: ['WH-TEST-A', 'WH-TEST-B'] } },
    })
    const whIds = existingWhs.map((w) => w.id)
    if (whIds.length > 0) {
      await prisma.warehouseLocation.deleteMany({ where: { warehouseId: { in: whIds } } })
      await prisma.warehouseZone.deleteMany({ where: { warehouseId: { in: whIds } } })
      await prisma.warehouseStorageCondition.deleteMany({ where: { warehouseId: { in: whIds } } })
      await prisma.warehouse.deleteMany({ where: { id: { in: whIds } } })
    }

    const whA = await WarehouseService.createWarehouse({
      branchId,
      warehouseCode: 'WH-TEST-A',
      name: 'Warehouse Alpha',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
      allowNegativeStock: false,
    })
    warehouseAId = whA.id

    const whB = await WarehouseService.createWarehouse({
      branchId,
      warehouseCode: 'WH-TEST-B',
      name: 'Warehouse Beta',
      warehouseTypeId,
      warehouseStatusId: activeStatusId,
      allowNegativeStock: false,
    })
    warehouseBId = whB.id
  })

  it('should enforce unique warehouse codes per branch', async () => {
    await expect(
      WarehouseService.createWarehouse({
        branchId,
        warehouseCode: 'WH-TEST-A',
        name: 'Duplicate Alpha',
        warehouseTypeId,
        warehouseStatusId: activeStatusId,
      })
    ).rejects.toThrow()
  })

  it('should build hierarchical storage location tree (Aisle -> Rack -> Shelf -> Bin)', async () => {
    const zone = await WarehouseService.createWarehouseZone({
      warehouseId: warehouseAId,
      zoneTypeId,
      code: 'ZONE-A1',
      name: 'Zone Alpha 1',
    })

    const aisle = await WarehouseService.createWarehouseLocation({
      warehouseId: warehouseAId,
      zoneId: zone.id,
      locationTypeId: aisleTypeId,
      locationCode: 'A01',
      name: 'Aisle 01',
    })

    const rack = await WarehouseService.createWarehouseLocation({
      warehouseId: warehouseAId,
      zoneId: zone.id,
      parentLocationId: aisle.id,
      locationTypeId: rackTypeId,
      locationCode: 'A01-R01',
      name: 'Rack 01',
    })

    const shelf = await WarehouseService.createWarehouseLocation({
      warehouseId: warehouseAId,
      zoneId: zone.id,
      parentLocationId: rack.id,
      locationTypeId: shelfTypeId,
      locationCode: 'A01-R01-S01',
      name: 'Shelf Level 01',
    })

    const bin = await WarehouseService.createWarehouseLocation({
      warehouseId: warehouseAId,
      zoneId: zone.id,
      parentLocationId: shelf.id,
      locationTypeId: binTypeId,
      locationCode: 'A01-R01-S01-B01',
      name: 'Bin 01',
      maxWeight: 25.5,
      maxVolume: 0.125,
    })

    expect(bin.parentLocationId).toBe(shelf.id)

    const tree = await WarehouseService.getLocationTree(warehouseAId, zone.id)
    const aisleNode = tree.find((l) => l.locationCode === 'A01')
    expect(aisleNode).toBeDefined()
    expect(aisleNode?.children[0]?.locationCode).toBe('A01-R01')
    expect(aisleNode?.children[0]?.children[0]?.locationCode).toBe('A01-R01-S01')
    expect(aisleNode?.children[0]?.children[0]?.children[0]?.locationCode).toBe('A01-R01-S01-B01')
  })

  it('should reject location parenting when parent belongs to a different warehouse (Boundary Isolation)', async () => {
    // Create aisle in Warehouse A
    const aisleInA = await WarehouseService.createWarehouseLocation({
      warehouseId: warehouseAId,
      locationTypeId: aisleTypeId,
      locationCode: 'A-ISLE-A',
      name: 'Aisle in A',
    })

    // Attempt to create rack in Warehouse B with parent in Warehouse A
    await expect(
      WarehouseService.createWarehouseLocation({
        warehouseId: warehouseBId, // In Warehouse B
        parentLocationId: aisleInA.id, // Parent belongs to Warehouse A
        locationTypeId: rackTypeId,
        locationCode: 'B-RACK-01',
        name: 'Rack in B',
      })
    ).rejects.toThrow(/Parent location must belong to the identical warehouse/)
  })

  it('should reject location zone assignment when zone belongs to a different warehouse', async () => {
    const zoneInA = await WarehouseService.createWarehouseZone({
      warehouseId: warehouseAId,
      zoneTypeId,
      code: 'ZONE-CROSS-A',
      name: 'Zone Cross A',
    })

    // Attempt to create location in Warehouse B with zone from Warehouse A
    await expect(
      WarehouseService.createWarehouseLocation({
        warehouseId: warehouseBId,
        zoneId: zoneInA.id,
        locationTypeId: aisleTypeId,
        locationCode: 'B-CROSS-AISLE',
      })
    ).rejects.toThrow(/Zone must belong to the identical warehouse/)
  })

  it('should update warehouse operational status to CLOSED', async () => {
    const updated = await WarehouseService.updateWarehouseStatus({
      warehouseId: warehouseBId,
      warehouseStatusId: closedStatusId,
    })

    expect(updated.warehouseStatusId).toBe(closedStatusId)
  })

  it('should configure warehouse environmental storage conditions', async () => {
    const cond = await WarehouseService.configureStorageCondition({
      warehouseId: warehouseAId,
      storageConditionId,
      minTemperature: 2.0,
      maxTemperature: 8.0,
      minHumidity: 30.0,
      maxHumidity: 60.0,
      notes: 'Cold chain compliance verified',
    })

    expect(cond.warehouseId).toBe(warehouseAId)
    expect(Number(cond.minTemperature)).toBeCloseTo(2.0, 1)
    expect(Number(cond.maxTemperature)).toBeCloseTo(8.0, 1)
  })

  it('should reject storage conditions when minimum temperature exceeds maximum temperature', async () => {
    await expect(
      WarehouseService.configureStorageCondition({
        warehouseId: warehouseAId,
        storageConditionId,
        minTemperature: 15.0,
        maxTemperature: 5.0, // Invalid: min > max
      })
    ).rejects.toThrow()
  })
})
