import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StoresService } from '@/modules/organization/services/stores.service'
import { StoreWarehousesService } from '@/modules/organization/services/store-warehouses.service'

describe('Store Operational Lifecycle & Dependency-Aware Deactivation (User Story 5)', () => {
  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let actorEmployeeId: bigint
  let createdOrderId: string | null = null

  beforeAll(async () => {
    const country = await prisma.country.findFirstOrThrow()
    const currency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })

    // 1. Company & Branch
    const company = await prisma.company.upsert({
      where: { code: 'CO-LIFECYCLE-TEST' },
      update: {},
      create: {
        code: 'CO-LIFECYCLE-TEST',
        legalName: 'Lifecycle Test Corp',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    const branch = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-LIFECYCLE-01' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-LIFECYCLE-01',
        name: 'Giza Lifecycle Branch',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    // 2. Warehouse
    const existingWh = await prisma.warehouse.findFirst({
      where: { branchId, warehouseCode: 'WH-LIFE-01', deletedAt: null },
    })
    const wh = existingWh
      ? await prisma.warehouse.update({
          where: { id: existingWh.id },
          data: { isCentral: false, warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId,
            warehouseCode: 'WH-LIFE-01',
            name: 'Giza Local Warehouse',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
            isCentral: false,
          },
        })
    warehouseId = wh.id

    // 3. Employee
    const emp = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-LIFE-001' },
      update: { primaryBranchId: branchId },
      create: {
        employeeNumber: 'EMP-LIFE-001',
        firstName: 'Compliance',
        lastName: 'Auditor',
        email: 'compliance.life@example.com',
        primaryBranchId: branchId,
      },
    })
    actorEmployeeId = emp.id

    // 4. Store
    const store = await StoresService.createStore(
      {
        branchId: branchId.toString(),
        storeCode: 'STR-LIFE-01',
        name: 'Pyramids Retail Store',
        currencyId: currency.id,
        allowPosSales: true,
      },
      actorEmployeeId
    )
    storeId = store.id

    // Assign warehouse
    await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: warehouseId.toString(),
        canSell: true,
      },
      actorEmployeeId
    )
  })

  afterAll(async () => {
    if (createdOrderId) {
      await prisma.order.deleteMany({
        where: { id: createdOrderId },
      })
    }
    await prisma.storeWarehouse.deleteMany({
      where: { storeId },
    })
    await prisma.store.deleteMany({
      where: { id: storeId },
    })
    await prisma.warehouse.deleteMany({
      where: { id: warehouseId },
    })
    await prisma.employee.deleteMany({
      where: { id: actorEmployeeId },
    })
    await prisma.branch.deleteMany({
      where: { id: branchId },
    })
  })

  it('should validate store is initially active and ready for POS sales', async () => {
    const readiness = await StoresService.validateStoreForSales(storeId, 'POS')
    expect(readiness.isValid).toBe(true)
  })

  it('should block deactivation when open orders exist (BR-017)', async () => {
    // Simulate an in-progress customer order
    const order = await prisma.order.create({
      data: {
        storeId,
        orderNumber: 'ORD-LIFE-TEST-001',
        status: 'PREPARING',
        totalAmount: 150.0,
      },
    })
    createdOrderId = order.id

    // Attempt deactivation should fail with descriptive blocker message
    await expect(
      StoresService.updateStoreStatus(
        storeId,
        {
          isActive: false,
          reason: 'Closing store for seasonal maintenance',
        },
        actorEmployeeId
      )
    ).rejects.toThrow(/Cannot deactivate store: Store has 1 pending\/active customer orders/)
  })

  it('should safely deactivate store once open orders are completed and record audit trail', async () => {
    // Resolve order to COMPLETED
    if (createdOrderId) {
      await prisma.order.update({
        where: { id: createdOrderId },
        data: { status: 'COMPLETED' },
      })
    }

    const updated = await StoresService.updateStoreStatus(
      storeId,
      {
        isActive: false,
        reason: 'Store closed for scheduled floor renovation',
      },
      actorEmployeeId
    )

    expect(updated.isActive).toBe(false)

    // Verify audit log entry
    const auditLogs = await StoresService.getStoreAuditHistory(storeId)
    const deactLog = auditLogs.find((l) => l.eventType === 'STORE_DEACTIVATED')
    expect(deactLog).toBeDefined()
    expect(deactLog?.reason).toContain('renovation')
  })

  it('should strictly reject POS sales when store is inactive (BR-017, VAL-017)', async () => {
    const readiness = await StoresService.validateStoreForSales(storeId, 'POS')
    expect(readiness.isValid).toBe(false)
    expect(readiness.reason).toContain('is inactive and cannot process sales transactions')
  })

  it('should preserve historical records and store-warehouse associations intact (BR-016, BR-018)', async () => {
    const store = await StoresService.getStoreById(storeId)
    expect(store).toBeDefined()
    expect(store.storeCode).toBe('STR-LIFE-01')
    expect(store.assignedWarehouses.length).toBeGreaterThan(0)

    const historicalOrders = await prisma.order.findMany({
      where: { storeId },
    })
    expect(historicalOrders.length).toBe(1)
    expect(historicalOrders[0].status).toBe('COMPLETED')
  })

  it('should block reactivating store if parent branch is inactive', async () => {
    // Temporarily deactivate parent branch
    await prisma.branch.update({
      where: { id: branchId },
      data: { isActive: false },
    })

    await expect(
      StoresService.updateStoreStatus(
        storeId,
        {
          isActive: true,
          reason: 'Reopening store outlet',
        },
        actorEmployeeId
      )
    ).rejects.toThrow(/Cannot activate store because parent branch.*is inactive/)

    // Restore parent branch to active
    await prisma.branch.update({
      where: { id: branchId },
      data: { isActive: true },
    })
  })

  it('should successfully reactivate store and restore operational sales readiness', async () => {
    const reactivated = await StoresService.updateStoreStatus(
      storeId,
      {
        isActive: true,
        reason: 'Renovations complete; reopening store for customers',
      },
      actorEmployeeId
    )

    expect(reactivated.isActive).toBe(true)

    const readiness = await StoresService.validateStoreForSales(storeId, 'POS')
    expect(readiness.isValid).toBe(true)

    // Verify audit log entry
    const auditLogs = await StoresService.getStoreAuditHistory(storeId)
    const reactLog = auditLogs.find((l) => l.eventType === 'STORE_REACTIVATED')
    expect(reactLog).toBeDefined()
  })
})
