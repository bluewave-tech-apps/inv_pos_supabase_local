import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { WarehouseServiceBranchesService } from '@/modules/warehouse/services/service-branches.service'
import { StoreWarehousesService } from '@/modules/organization/services/store-warehouses.service'
import { StoresService } from '@/modules/organization/services/stores.service'

describe('Central Warehouse Authorization & Cross-Branch Approval Governance (User Story 4)', () => {
  let companyId: bigint
  let hqBranchId: bigint
  let regionalBranchId: bigint
  let centralWarehouseId: bigint
  let storeId: string
  let requesterEmployeeId: bigint
  let reviewerEmployeeId: bigint
  let createdServiceId: string
  let createdAssignmentId: string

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
      where: { code: 'CO-CENTRAL-APPROVAL-TEST' },
      update: {},
      create: {
        code: 'CO-CENTRAL-APPROVAL-TEST',
        legalName: 'Central Logistics Enterprise',
        countryId: country.id,
        defaultCurrencyId: currency.id,
        isActive: true,
      },
    })
    companyId = company.id

    // 2. Branches: HQ Branch (owns Central WH) and Regional Branch (operates Retail Store)
    const hq = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-HQ-CENTRAL' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-HQ-CENTRAL',
        name: 'Headquarters Logistics Hub',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    hqBranchId = hq.id

    const reg = await prisma.branch.upsert({
      where: { companyId_branchCode: { companyId, branchCode: 'BR-REGIONAL-ALEX' } },
      update: { isActive: true },
      create: {
        companyId,
        branchCode: 'BR-REGIONAL-ALEX',
        name: 'Alexandria Regional Branch',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    regionalBranchId = reg.id

    // 3. Central Warehouse under HQ
    const existingCentralWh = await prisma.warehouse.findFirst({
      where: { branchId: hqBranchId, warehouseCode: 'WH-CENTRAL-01', deletedAt: null },
    })
    const centralWh = existingCentralWh
      ? await prisma.warehouse.update({
          where: { id: existingCentralWh.id },
          data: { isCentral: true, warehouseStatusId: warehouseStatus.id },
        })
      : await prisma.warehouse.create({
          data: {
            branchId: hqBranchId,
            warehouseCode: 'WH-CENTRAL-01',
            name: 'Central Mega Distribution Center',
            warehouseTypeId: warehouseType.id,
            warehouseStatusId: warehouseStatus.id,
            isCentral: true,
          },
        })
    centralWarehouseId = centralWh.id

    // 4. Employees: Requester (Store Manager / Requester) & Reviewer (Logistics Director)
    const emp1 = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-REQ-001' },
      update: { primaryBranchId: regionalBranchId },
      create: {
        employeeNumber: 'EMP-REQ-001',
        firstName: 'Branch',
        lastName: 'Manager',
        email: 'branch.mgr@example.com',
        primaryBranchId: regionalBranchId,
      },
    })
    requesterEmployeeId = emp1.id

    const emp2 = await prisma.employee.upsert({
      where: { employeeNumber: 'EMP-REV-002' },
      update: { primaryBranchId: hqBranchId },
      create: {
        employeeNumber: 'EMP-REV-002',
        firstName: 'Logistics',
        lastName: 'Director',
        email: 'logistics.dir@example.com',
        primaryBranchId: hqBranchId,
      },
    })
    reviewerEmployeeId = emp2.id

    // 5. Retail Store in Alexandria Branch
    const store = await StoresService.createStore(
      {
        branchId: regionalBranchId.toString(),
        storeCode: 'STR-ALEX-01',
        name: 'Alexandria Flagship Outlet',
        currencyId: currency.id,
      },
      requesterEmployeeId
    )
    storeId = store.id
  })

  afterAll(async () => {
    await prisma.storeWarehouse.deleteMany({
      where: { storeId },
    })
    await prisma.warehouseServiceBranch.deleteMany({
      where: { warehouseId: centralWarehouseId },
    })
    await prisma.store.deleteMany({
      where: { id: storeId },
    })
    await prisma.warehouse.deleteMany({
      where: { id: centralWarehouseId },
    })
    await prisma.employee.deleteMany({
      where: { id: { in: [requesterEmployeeId, reviewerEmployeeId] } },
    })
    await prisma.branch.deleteMany({
      where: { id: { in: [hqBranchId, regionalBranchId] } },
    })
  })

  it('should block store assignment to a Central Warehouse if the branch is not authorized (VAL-009)', async () => {
    await expect(
      StoreWarehousesService.assignWarehouse(
        {
          storeId,
          warehouseId: centralWarehouseId.toString(),
          canSell: true,
        },
        requesterEmployeeId
      )
    ).rejects.toThrow(/not authorized to serve branch/)
  })

  it('should create a pending warehouse service authorization request (FR-009)', async () => {
    const serviceReq = await WarehouseServiceBranchesService.requestService(
      {
        warehouseId: centralWarehouseId.toString(),
        branchId: regionalBranchId.toString(),
      },
      requesterEmployeeId
    )

    expect(serviceReq).toBeDefined()
    expect(serviceReq.approvalStatus).toBe('PENDING')
    expect(serviceReq.warehouseCode).toBe('WH-CENTRAL-01')
    expect(serviceReq.branchCode).toBe('BR-REGIONAL-ALEX')
    expect(serviceReq.isCentral).toBe(true)

    createdServiceId = serviceReq.id
  })

  it('should enforce anti-self-approval on warehouse service requests', async () => {
    // Requester cannot approve their own service authorization request
    await expect(
      WarehouseServiceBranchesService.reviewService(
        {
          serviceId: createdServiceId,
          action: 'APPROVE',
        },
        requesterEmployeeId
      )
    ).rejects.toThrow(/Anti-Self-Approval Policy: Requester cannot approve their own/)
  })

  it('should enforce formal rejection reason when denying service authorization', async () => {
    await expect(
      WarehouseServiceBranchesService.reviewService(
        {
          serviceId: createdServiceId,
          action: 'REJECT',
          rejectionReason: '   ',
        },
        reviewerEmployeeId
      )
    ).rejects.toThrow(/A formal rejection reason is required/)
  })

  it('should approve warehouse service authorization by authorized reviewer', async () => {
    const approved = await WarehouseServiceBranchesService.reviewService(
      {
        serviceId: createdServiceId,
        action: 'APPROVE',
      },
      reviewerEmployeeId
    )

    expect(approved.approvalStatus).toBe('APPROVED')
    expect(approved.approvedById).toBe(reviewerEmployeeId.toString())
    expect(approved.approvedAt).not.toBeNull()
  })

  it('should allow assigning the Central Warehouse once branch authorization is APPROVED, placing assignment in PENDING', async () => {
    const assignment = await StoreWarehousesService.assignWarehouse(
      {
        storeId,
        warehouseId: centralWarehouseId.toString(),
        canSell: true,
        canFulfill: true,
        priority: 1,
      },
      requesterEmployeeId
    )

    expect(assignment).toBeDefined()
    expect(assignment.approvalStatus).toBe('PENDING')
    expect(assignment.warehouseName).toBe('Central Mega Distribution Center')

    createdAssignmentId = assignment.id
  })

  it('should enforce anti-self-approval on cross-branch store warehouse assignment', async () => {
    await expect(
      StoreWarehousesService.reviewAssignment(
        {
          assignmentId: createdAssignmentId,
          action: 'APPROVE',
        },
        requesterEmployeeId
      )
    ).rejects.toThrow(/Anti-Self-Approval Policy: Requester cannot approve their own/)
  })

  it('should approve cross-branch warehouse assignment by independent reviewer', async () => {
    const approved = await StoreWarehousesService.reviewAssignment(
      {
        assignmentId: createdAssignmentId,
        action: 'APPROVE',
      },
      reviewerEmployeeId
    )

    expect(approved.approvalStatus).toBe('APPROVED')
    expect(approved.approvedById).toBe(reviewerEmployeeId.toString())
    expect(approved.approvedAt).not.toBeNull()
  })

  it('should prevent deactivating warehouse service authorization while active store assignments depend on it (VAL-022)', async () => {
    await expect(
      WarehouseServiceBranchesService.deactivateService(createdServiceId, reviewerEmployeeId)
    ).rejects.toThrow(/Cannot deactivate warehouse service authorization.*active store\(s\).*depend on warehouse/)
  })

  it('should allow deactivation of warehouse service authorization once store assignments are deactivated', async () => {
    // 1. Deactivate store assignment first
    await StoreWarehousesService.deactivateAssignment(createdAssignmentId, requesterEmployeeId)

    // 2. Now deactivating service authorization must succeed
    const deactivatedService = await WarehouseServiceBranchesService.deactivateService(
      createdServiceId,
      reviewerEmployeeId
    )

    expect(deactivatedService.isActive).toBe(false)
  })
})

