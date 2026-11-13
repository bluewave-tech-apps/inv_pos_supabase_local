import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { StoresService } from '@/modules/organization/services/stores.service'

describe('Store Management: Store CRUD & Branch Scoping (User Story 1)', () => {
  let companyId: bigint
  let activeBranch1Id: bigint
  let activeBranch2Id: bigint
  let inactiveBranchId: bigint
  let currencyId: number
  let testActorEmployeeId: bigint

  beforeAll(async () => {
    // 1. Fetch or create base company
    const country = await prisma.country.findFirstOrThrow()
    const currency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    currencyId = currency.id

    const company = await prisma.company.upsert({
      where: { code: 'STORE-TEST-CO' },
      update: {},
      create: {
        code: 'STORE-TEST-CO',
        legalName: 'Store Test Enterprise',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()

    // 2. Create Active Branch 1
    const b1 = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'B-STORE-01' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'B-STORE-01',
        name: 'Store Test Branch 1',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    activeBranch1Id = b1.id

    // 3. Create Active Branch 2
    const b2 = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'B-STORE-02' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'B-STORE-02',
        name: 'Store Test Branch 2',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    activeBranch2Id = b2.id

    // 4. Create Inactive Branch
    const bInactive = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'B-STORE-INACTIVE' } },
      update: { isActive: false },
      create: {
        companyId,
        branchCode: 'B-STORE-INACTIVE',
        name: 'Store Test Inactive Branch',
        branchTypeId: branchType.id,
        isActive: false,
      },
    })
    inactiveBranchId = bInactive.id

    // 5. Test Actor Employee
    const employee = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-STORE-TEST-01' },
      update: { primaryBranchId: activeBranch1Id },
      create: {
        employeeNumber: 'EMP-STORE-TEST-01',
        firstName: 'Store',
        lastName: 'Admin',
        email: 'store.admin@example.com',
        primaryBranchId: activeBranch1Id,
      },
    })
    testActorEmployeeId = employee.id

    // Clean up test stores created by this suite for these branches
    await prisma.storeWarehouse.deleteMany({
      where: {
        store: {
          branchId: { in: [activeBranch1Id, activeBranch2Id, inactiveBranchId] },
          storeCode: { in: ['STR-DOWNTOWN-01', 'STR-INACTIVE-01'] },
        },
      },
    })
    await prisma.store.deleteMany({
      where: {
        branchId: { in: [activeBranch1Id, activeBranch2Id, inactiveBranchId] },
        storeCode: { in: ['STR-DOWNTOWN-01', 'STR-INACTIVE-01'] },
      },
    })
  })

  afterAll(async () => {
    await prisma.storeWarehouse.deleteMany({
      where: {
        store: {
          branchId: { in: [activeBranch1Id, activeBranch2Id, inactiveBranchId] },
          storeCode: { in: ['STR-DOWNTOWN-01', 'STR-INACTIVE-01'] },
        },
      },
    })
    await prisma.store.deleteMany({
      where: {
        branchId: { in: [activeBranch1Id, activeBranch2Id, inactiveBranchId] },
        storeCode: { in: ['STR-DOWNTOWN-01', 'STR-INACTIVE-01'] },
      },
    })
  })

  it('should successfully create a store under an active branch', async () => {
    const store = await StoresService.createStore(
      {
        branchId: activeBranch1Id.toString(),
        storeCode: 'STR-DOWNTOWN-01',
        name: 'Downtown Flagship Store',
        storeType: 'RETAIL',
        description: 'Primary retail storefront in central district',
        currencyId,
        phone: '+201000000001',
        email: 'downtown@example.com',
        allowPosSales: true,
        allowOnlineOrders: true,
        allowReturns: true,
        allowNegativeStock: false,
      },
      testActorEmployeeId
    )

    expect(store).toBeDefined()
    expect(store.id).toBeDefined()
    expect(store.storeCode).toBe('STR-DOWNTOWN-01')
    expect(store.branchId).toBe(activeBranch1Id.toString())
    expect(store.storeType).toBe('RETAIL')
    expect(store.allowPosSales).toBe(true)
    expect(store.isActive).toBe(true)

    // Verify audit log
    const auditLog = await prisma.securityAuditLog.findFirst({
      where: {
        eventType: 'STORE_CREATED',
        targetEntityType: 'STORE',
        targetEntityId: store.id,
      },
    })
    expect(auditLog).toBeDefined()
  })

  it('should reject duplicate store code within the same branch', async () => {
    await expect(
      StoresService.createStore(
        {
          branchId: activeBranch1Id.toString(),
          storeCode: 'STR-DOWNTOWN-01', // Duplicate code
          name: 'Duplicate Downtown Store',
          currencyId,
        },
        testActorEmployeeId
      )
    ).rejects.toThrow(/already exists in this branch/i)
  })

  it('should allow the same store code under a different branch', async () => {
    const branch2Store = await StoresService.createStore(
      {
        branchId: activeBranch2Id.toString(),
        storeCode: 'STR-DOWNTOWN-01', // Same code, different branch
        name: 'Alexandria Downtown Store',
        storeType: 'RETAIL',
        currencyId,
      },
      testActorEmployeeId
    )

    expect(branch2Store).toBeDefined()
    expect(branch2Store.storeCode).toBe('STR-DOWNTOWN-01')
    expect(branch2Store.branchId).toBe(activeBranch2Id.toString())
  })

  it('should reject store creation under an inactive branch', async () => {
    await expect(
      StoresService.createStore(
        {
          branchId: inactiveBranchId.toString(),
          storeCode: 'STR-INACTIVE-01',
          name: 'Inactive Branch Store',
          currencyId,
        },
        testActorEmployeeId
      )
    ).rejects.toThrow(/cannot create store under inactive branch/i)
  })

  it('should update store operational settings and profile', async () => {
    // Find created store
    const store = await prisma.store.findFirstOrThrow({
      where: { branchId: activeBranch1Id, storeCode: 'STR-DOWNTOWN-01' },
    })

    const updated = await StoresService.updateStore(
      store.id,
      {
        name: 'Downtown Flagship Mega Store',
        allowOnlineOrders: false,
        allowNegativeStock: true,
        description: 'Updated store description',
      },
      testActorEmployeeId
    )

    expect(updated.name).toBe('Downtown Flagship Mega Store')
    expect(updated.allowOnlineOrders).toBe(false)
    expect(updated.allowNegativeStock).toBe(true)
    expect(updated.description).toBe('Updated store description')
  })

  it('should list and filter stores by branch, type, and search keyword', async () => {
    const result = await StoresService.getStores({
      branchId: activeBranch1Id.toString(),
      search: 'Flagship',
      page: 1,
      pageSize: 10,
    })

    expect(result.items.length).toBeGreaterThanOrEqual(1)
    expect(result.items[0].storeCode).toBe('STR-DOWNTOWN-01')
    expect(result.total).toBeGreaterThanOrEqual(1)
  })

  it('should retrieve comprehensive store details by ID', async () => {
    const store = await prisma.store.findFirstOrThrow({
      where: { branchId: activeBranch1Id, storeCode: 'STR-DOWNTOWN-01' },
    })

    const details = await StoresService.getStoreById(store.id)
    expect(details).toBeDefined()
    expect(details.id).toBe(store.id)
    expect(details.branchCode).toBe('B-STORE-01')
    expect(details.currencyCode).toBe('EGP')
    expect(Array.isArray(details.assignedWarehouses)).toBe(true)
  })
})
