import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StoreWarehousesService } from '@/modules/organization/services/store-warehouses.service'
import { StoresService } from '@/modules/organization/services/stores.service'

describe('Store-Warehouse Assignment: Capabilities, Priority & Lifecycles (User Story 2)', () => {
  let companyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let storeId: string
  let localWarehouseId: bigint
  let crossBranchWarehouseId: bigint
  let actorEmployeeId: bigint

  beforeAll(async () => {
    const country = await prisma.country.findFirstOrThrow()
    const currency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })

    // 1. Company
    const company = await prisma.company.upsert({
      where: { code: 'CO-WH-ASSIGN-TEST' },
      update: {},
      create: {
        code: 'CO-WH-ASSIGN-TEST',
        legalName: 'Warehouse Assignment Enterprise',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    // 2. Branches A & B
    const bA = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-ASSIGN-A' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-ASSIGN-A',
        name: 'Branch A',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchAId = bA.id

    const bB = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-ASSIGN-B' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-ASSIGN-B',
        name: 'Branch B',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchBId = bB.id

    // 3. Warehouses: Local (Branch A) and Cross-Branch (Branch B)
    const existingWhLocal = await prisma.warehouse.findFirst({
      where: { branchId: branchAId, warehouseCode: 'WH-LOCAL-01', deletedAt: null },
    })
    const whLocal = existingWhLocal
      ? await prisma.warehouse.update({
          where: { id: existingWhLocal.id },
          data: { isCentral: false, warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId: branchAId,
            warehouseCode: 'WH-LOCAL-01',
            name: 'Local Distribution Warehouse',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
            isCentral: false,
          },
        })
    localWarehouseId = whLocal.id

    const existingWhCross = await prisma.warehouse.findFirst({
      where: { branchId: branchBId, warehouseCode: 'WH-CROSS-01', deletedAt: null },
    })
    const whCross = existingWhCross
      ? await prisma.warehouse.update({
          where: { id: existingWhCross.id },
          data: { isCentral: false, warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId: branchBId,
            warehouseCode: 'WH-CROSS-01',
            name: 'Branch B Regional Hub',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
            isCentral: false,
          },
        })
    crossBranchWarehouseId = whCross.id

    // 4. Employee
    const emp = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-WH-ASSIGN-01' },
      update: { primaryBranchId: branchAId },
      create: {
        employeeNumber: 'EMP-WH-ASSIGN-01',
        firstName: 'Logistics',
        lastName: 'Manager',
        email: 'logistics.mgr@example.com',
        primaryBranchId: branchAId,
      },
    })
    actorEmployeeId = emp.id

    // 5. Store under Branch A
    const store = await StoresService.createStore(
      {
        branchId: branchAId.toString(),
        storeCode: 'STR-ASSIGN-01',
        name: 'Store for Assignment Tests',
        currencyId: currency.id,
      },
      actorEmployeeId
    )
    storeId = store.id
  })

  afterAll(async () => {
    await prisma.storeWarehouse.deleteMany({
      where: { storeId },
    })
    await prisma.store.deleteMany({
      where: { id: storeId },
    })
    await prisma.warehouse.deleteMany({
      where: { id: { in: [localWarehouseId, crossBranchWarehouseId] } },
    })
    await prisma.employee.deleteMany({
      where: { id: actorEmployeeId },
    })
    await prisma.branch.deleteMany({
      where: { id: { in: [branchAId, branchBId] } },
    })
  })

  it('should auto-approve assignment of a local same-branch warehouse', async () => {
    const assignment = await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: localWarehouseId.toString(),
        canSell: true,
        canFulfill: true,
        canReplenish: true,
        canReceiveReturns: true,
        priority: 1,
      },
      actorEmployeeId
    )

    expect(assignment).toBeDefined()
    expect(assignment.approvalStatus).toBe('APPROVED')
    expect(assignment.canSell).toBe(true)
    expect(assignment.priority).toBe(1)
    expect(assignment.isActive).toBe(true)
  })

  it('should require approval (PENDING) for cross-branch warehouse assignment', async () => {
    const assignment = await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: crossBranchWarehouseId.toString(),
        canSell: true,
        canFulfill: true,
        canReplenish: false,
        canReceiveReturns: false,
        priority: 2,
      },
      actorEmployeeId
    )

    expect(assignment).toBeDefined()
    expect(assignment.approvalStatus).toBe('PENDING')
    expect(assignment.warehouseCode).toBe('WH-CROSS-01')
    expect(assignment.priority).toBe(2)
  })

  it('should reject duplicate assignment between same store and warehouse', async () => {
    await expect(
      StoreWarehousesService.assignWarehouse(
        {
          storeId,
          warehouseId: localWarehouseId.toString(),
          priority: 3,
        },
        actorEmployeeId
      )
    ).rejects.toThrow(/already assigned/i)
  })

  it('should reject invalid priority values less than 1', async () => {
    await expect(
      StoreWarehousesService.assignWarehouse(
        {
          storeId,
          warehouseId: localWarehouseId.toString(),
          priority: 0,
        },
        actorEmployeeId
      )
    ).rejects.toThrow()
  })

  it('should update assignment capabilities and priority', async () => {
    const assignments = await StoreWarehousesService.getStoreWarehouses(storeId)
    const local = assignments.find((a) => a.warehouseId === localWarehouseId.toString())!

    const updated = await StoreWarehousesService.updateAssignmentCapabilities(
      local.id,
      {
        canReplenish: false,
        priority: 5,
      },
      actorEmployeeId
    )

    expect(updated.canReplenish).toBe(false)
    expect(updated.priority).toBe(5)
  })

  it('should deactivate an active warehouse assignment', async () => {
    const assignments = await StoreWarehousesService.getStoreWarehouses(storeId)
    const cross = assignments.find((a) => a.warehouseId === crossBranchWarehouseId.toString())!

    const deactivated = await StoreWarehousesService.deactivateAssignment(
      cross.id,
      actorEmployeeId
    )

    expect(deactivated.isActive).toBe(false)
  })

  it('should list assignable active warehouses with real branch names', async () => {
    const warehouses = await StoreWarehousesService.listAssignableWarehouses()
    const local = warehouses.find((w) => w.id === localWarehouseId.toString())
    const cross = warehouses.find((w) => w.id === crossBranchWarehouseId.toString())

    expect(local).toBeDefined()
    expect(local?.branchName).toBe('Branch A')
    expect(cross).toBeDefined()
    expect(cross?.branchName).toBe('Branch B')
  })

  it('should reactivate a previously deactivated store-warehouse assignment', async () => {
    const reactivated = await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: crossBranchWarehouseId.toString(),
        canSell: true,
        canFulfill: false,
        canReplenish: true,
        canReceiveReturns: true,
        priority: 3,
      },
      actorEmployeeId
    )

    expect(reactivated.isActive).toBe(true)
    expect(reactivated.approvalStatus).toBe('PENDING')
    expect(reactivated.canFulfill).toBe(false)
    expect(reactivated.canReplenish).toBe(true)
    expect(reactivated.priority).toBe(3)
  })
})
