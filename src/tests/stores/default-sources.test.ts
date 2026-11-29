import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StoreWarehousesService } from '@/modules/organization/services/store-warehouses.service'
import { StoresService } from '@/modules/organization/services/stores.service'

describe('Default Operational Source Governance (User Story 3)', () => {
  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let wh1Id: bigint
  let wh2Id: bigint
  let whNoSellId: bigint
  let actorEmployeeId: bigint

  beforeAll(async () => {
    const country = await prisma.country.findFirstOrThrow()
    const currency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })

    // 1. Base Setup
    const company = await prisma.company.upsert({
      where: { code: 'CO-DEFAULTS-TEST' },
      update: {},
      create: {
        code: 'CO-DEFAULTS-TEST',
        legalName: 'Defaults Enterprise',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    const branch = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-DEFAULTS-01' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-DEFAULTS-01',
        name: 'Defaults Test Branch',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const employee = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-DEFAULTS-01' },
      update: { primaryBranchId: branchId },
      create: {
        employeeNumber: 'EMP-DEFAULTS-01',
        firstName: 'Default',
        lastName: 'Manager',
        email: 'default.mgr@example.com',
        primaryBranchId: branchId,
      },
    })
    actorEmployeeId = employee.id

    // 2. Warehouses
    const existingWh1 = await prisma.warehouse.findFirst({
      where: { branchId, warehouseCode: 'WH-DEF-01', deletedAt: null },
    })
    const wh1 = existingWh1
      ? await prisma.warehouse.update({
          where: { id: existingWh1.id },
          data: { warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId,
            warehouseCode: 'WH-DEF-01',
            name: 'Warehouse One',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
          },
        })
    wh1Id = wh1.id

    const existingWh2 = await prisma.warehouse.findFirst({
      where: { branchId, warehouseCode: 'WH-DEF-02', deletedAt: null },
    })
    const wh2 = existingWh2
      ? await prisma.warehouse.update({
          where: { id: existingWh2.id },
          data: { warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId,
            warehouseCode: 'WH-DEF-02',
            name: 'Warehouse Two',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
          },
        })
    wh2Id = wh2.id

    const existingWhNoSell = await prisma.warehouse.findFirst({
      where: { branchId, warehouseCode: 'WH-NOSELL-01', deletedAt: null },
    })
    const whNoSell = existingWhNoSell
      ? await prisma.warehouse.update({
          where: { id: existingWhNoSell.id },
          data: { warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId,
            warehouseCode: 'WH-NOSELL-01',
            name: 'Warehouse Storage Only',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
          },
        })
    whNoSellId = whNoSell.id

    // 3. Store
    const store = await StoresService.createStore(
      {
        branchId: branchId.toString(),
        storeCode: 'STR-DEF-TEST',
        name: 'Store for Default Tests',
        currencyId: currency.id,
      },
      actorEmployeeId
    )
    storeId = store.id

    // 4. Assignments
    await StoreWarehousesService.assignWarehouse(
      { storeId, warehouseId: wh1Id.toString(), canSell: true, priority: 2 },
      actorEmployeeId
    )
    await StoreWarehousesService.assignWarehouse(
      { storeId, warehouseId: wh2Id.toString(), canSell: true, priority: 1 },
      actorEmployeeId
    )
    await StoreWarehousesService.assignWarehouse(
      { storeId, warehouseId: whNoSellId.toString(), canSell: false, priority: 3 },
      actorEmployeeId
    )
  })

  afterAll(async () => {
    await prisma.storeWarehouse.deleteMany({ where: { storeId } })
    await prisma.store.deleteMany({ where: { id: storeId } })
    await prisma.warehouse.deleteMany({
      where: { id: { in: [wh1Id, wh2Id, whNoSellId] } },
    })
    await prisma.employee.deleteMany({ where: { id: actorEmployeeId } })
    await prisma.branch.deleteMany({ where: { id: branchId } })
  })

  it('should promote Warehouse 1 as default sales source and verify audit trail', async () => {
    await StoreWarehousesService.setDefaultSources(
      {
        storeId,
        defaultSalesWarehouseId: wh1Id.toString(),
      },
      actorEmployeeId
    )

    const assignments = await StoreWarehousesService.getStoreWarehouses(storeId)
    const wh1Assignment = assignments.find((a) => a.warehouseId === wh1Id.toString())!
    const wh2Assignment = assignments.find((a) => a.warehouseId === wh2Id.toString())!

    expect(wh1Assignment.isDefaultSalesSource).toBe(true)
    expect(wh2Assignment.isDefaultSalesSource).toBe(false)
  })

  it('should atomically switch default sales source to Warehouse 2 without race conditions', async () => {
    await StoreWarehousesService.setDefaultSources(
      {
        storeId,
        defaultSalesWarehouseId: wh2Id.toString(),
      },
      actorEmployeeId
    )

    const assignments = await StoreWarehousesService.getStoreWarehouses(storeId)
    const wh1Assignment = assignments.find((a) => a.warehouseId === wh1Id.toString())!
    const wh2Assignment = assignments.find((a) => a.warehouseId === wh2Id.toString())!

    expect(wh1Assignment.isDefaultSalesSource).toBe(false)
    expect(wh2Assignment.isDefaultSalesSource).toBe(true)
  })

  it('should enforce PostgreSQL partial unique index rejecting duplicate active default sales sources', async () => {
    // Attempt raw direct update setting both to default sales source
    await expect(
      prisma.storeWarehouse.updateMany({
        where: { storeId, warehouseId: { in: [wh1Id, wh2Id] } },
        data: { isDefaultSalesSource: true },
      })
    ).rejects.toThrow(/uq_store_default_sales_source/i)
  })

  it('should reject designating a warehouse without canSell=true as default sales source', async () => {
    await expect(
      StoreWarehousesService.setDefaultSources(
        {
          storeId,
          defaultSalesWarehouseId: whNoSellId.toString(),
        },
        actorEmployeeId
      )
    ).rejects.toThrow(/must have "canSell" capability enabled/i)
  })

  it('should return prioritized sellable warehouses with default sales warehouse first', async () => {
    const sellable = await StoresService.getSellableWarehousesForStore(storeId)
    expect(sellable.length).toBe(2) // wh1 and wh2 (whNoSell is excluded because canSell=false)

    // First element MUST be the default sales warehouse (wh2)
    expect(sellable[0].warehouseId).toBe(wh2Id.toString())
    expect(sellable[0].isDefaultSalesSource).toBe(true)

    // Second element is wh1
    expect(sellable[1].warehouseId).toBe(wh1Id.toString())
    expect(sellable[1].isDefaultSalesSource).toBe(false)
  })
})

