import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StoresService } from '@/modules/organization/services/stores.service'
import { StoreWarehousesService } from '@/modules/organization/services/store-warehouses.service'

describe('Assignment Audit History & Operational Visibility (User Story 6)', () => {
  let companyId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let actorEmployeeId: bigint
  let assignmentId: string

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
      where: { code: 'CO-AUDIT-TEST' },
      update: {},
      create: {
        code: 'CO-AUDIT-TEST',
        legalName: 'Audit Trail Enterprise Corp',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    const branch = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-AUDIT-01' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-AUDIT-01',
        name: 'Internal Audit Branch',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    // 2. Warehouse
    const existingWh = await prisma.warehouse.findFirst({
      where: { branchId, warehouseCode: 'WH-AUDIT-01', deletedAt: null },
    })
    const wh = existingWh
      ? await prisma.warehouse.update({
          where: { id: existingWh.id },
          data: { isCentral: false, warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId,
            warehouseCode: 'WH-AUDIT-01',
            name: 'Audit Target Warehouse',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
            isCentral: false,
          },
        })
    warehouseId = wh.id

    // 3. Employee
    const emp = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-AUDIT-001' },
      update: { primaryBranchId: branchId },
      create: {
        employeeNumber: 'EMP-AUDIT-001',
        firstName: 'Marcus',
        lastName: 'Auditor',
        email: 'marcus.audit@example.com',
        primaryBranchId: branchId,
      },
    })
    actorEmployeeId = emp.id

    // 4. Create Store (Emits STORE_CREATED audit log)
    const store = await StoresService.createStore(
      {
        branchId: branchId.toString(),
        storeCode: 'STR-AUDIT-01',
        name: 'Audited Outlet Store',
        currencyId: currency.id,
        allowPosSales: true,
      },
      actorEmployeeId
    )
    storeId = store.id

    // 5. Assign Warehouse (Emits STORE_WAREHOUSE_ASSIGNED audit log)
    const assignment = await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: warehouseId.toString(),
        canSell: true,
        canFulfill: true,
        priority: 1,
      },
      actorEmployeeId
    )
    assignmentId = assignment.id
  })

  afterAll(async () => {
    await prisma.storeWarehouse.deleteMany({
      where: { storeId },
    })
    await prisma.securityAuditLog.deleteMany({
      where: {
        OR: [
          { targetEntityType: 'STORE', targetEntityId: storeId },
          { targetEntityType: 'STORE_WAREHOUSE', targetEntityId: assignmentId },
        ],
      },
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

  it('should capture store creation in the security audit log', async () => {
    const history = await StoresService.getStoreAuditHistory(storeId)
    const createLog = history.find((l) => l.eventType === 'STORE_CREATED')

    expect(createLog).toBeDefined()
    expect(createLog?.actorEmployeeId).toBe(actorEmployeeId)
    expect(createLog?.targetEntityType).toBe('STORE')
    expect(createLog?.targetEntityId).toBe(storeId)
  })

  it('should capture warehouse capability updates with field diffs (BR-020)', async () => {
    await StoreWarehousesService.updateAssignmentCapabilities(
      assignmentId,
      {
        canFulfill: false,
        priority: 5,
      },
      actorEmployeeId
    )

    const history = await StoresService.getStoreAuditHistory(storeId)
    const updateLog = history.find((l) => l.eventType === 'STORE_WAREHOUSE_UPDATED')

    expect(updateLog).toBeDefined()
    expect(updateLog?.actorEmployeeId).toBe(actorEmployeeId)
    expect(updateLog?.oldValues).toBeDefined()
    expect(updateLog?.newValues).toBeDefined()

    const oldVals = updateLog?.oldValues as Record<string, any>
    const newVals = updateLog?.newValues as Record<string, any>
    expect(oldVals.canFulfill).toBe(true)
    expect(newVals.canFulfill).toBe(false)
    expect(newVals.priority).toBe(5)
  })

  it('should capture default sources promotion in audit log', async () => {
    await StoreWarehousesService.setDefaultSources(
      {
        storeId,
        defaultSalesWarehouseId: warehouseId.toString(),
      },
      actorEmployeeId
    )

    const history = await StoresService.getStoreAuditHistory(storeId)
    const defaultLog = history.find((l) => l.eventType === 'STORE_DEFAULT_SOURCES_CHANGED')

    expect(defaultLog).toBeDefined()
    expect(defaultLog?.targetEntityId).toBe(storeId)
    expect(defaultLog?.reason).toContain('Default operational supply sources')
  })

  it('should capture store deactivation reason in audit log', async () => {
    await StoresService.updateStoreStatus(
      storeId,
      {
        isActive: false,
        reason: 'Temporary regulatory review shutdown',
      },
      actorEmployeeId
    )

    const history = await StoresService.getStoreAuditHistory(storeId)
    const deactLog = history.find((l) => l.eventType === 'STORE_DEACTIVATED')

    expect(deactLog).toBeDefined()
    expect(deactLog?.reason).toBe('Temporary regulatory review shutdown')
  })

  it('should return chronologically ordered audit logs with actor employee details (FR-010)', async () => {
    const history = await StoresService.getStoreAuditHistory(storeId)
    expect(history.length).toBeGreaterThanOrEqual(4)

    // Verify ordering: newest first
    for (let i = 0; i < history.length - 1; i++) {
      expect(new Date(history[i].createdAt).getTime()).toBeGreaterThanOrEqual(
        new Date(history[i + 1].createdAt).getTime()
      )
    }

    // Verify actor employee is included
    const logWithActor = history.find((l) => l.actorEmployeeId === actorEmployeeId)
    expect(logWithActor?.actorEmployee).toBeDefined()
    expect(logWithActor?.actorEmployee?.firstName).toBe('Marcus')
    expect(logWithActor?.actorEmployee?.lastName).toBe('Auditor')
  })
})

