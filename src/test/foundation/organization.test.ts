import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { OrganizationService } from '@/modules/organization/services/organization.service'

describe('Foundation: Organization & Branches (User Story 1)', () => {
  let countryId: number
  let currencyId: number
  let companyId: bigint
  let branchTypeId: number

  beforeAll(async () => {
    const egCountry = await prisma.country.findUniqueOrThrow({ where: { iso2: 'EG' } })
    const egpCurrency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    const hqType = await prisma.branchType.findUniqueOrThrow({ where: { code: 'HEAD_OFFICE' } })

    countryId = egCountry.id
    currencyId = egpCurrency.id
    branchTypeId = hqType.id

    const company = await OrganizationService.upsertCompany({
      code: 'TEST-ORG-CO',
      legalName: 'Test Organization Holdings',
      countryId,
      defaultCurrencyId: currencyId,
      isActive: true,
    })
    companyId = company.id

    // Clean up only test branches for idempotent test execution
    const testBranches = await prisma.branch.findMany({
      where: { companyId, branchCode: { startsWith: 'TEST-' } },
    })
    const branchIds = testBranches.map((b) => b.id)
    if (branchIds.length > 0) {
      await prisma.employee.deleteMany({ where: { primaryBranchId: { in: branchIds } } })
      await prisma.department.deleteMany({ where: { branchId: { in: branchIds } } })
      await prisma.branchAddress.deleteMany({ where: { branchId: { in: branchIds } } })
      await prisma.branch.deleteMany({ where: { id: { in: branchIds }, parentBranchId: { not: null } } })
      await prisma.branch.deleteMany({ where: { id: { in: branchIds } } })
    }
  })

  it('should successfully create and retrieve company profile with base currency', async () => {
    const company = await OrganizationService.getCompany(companyId)
    expect(company).toBeDefined()
    expect(company?.code).toBe('TEST-ORG-CO')
    expect(company?.defaultCurrency.code).toBe('EGP')
  })

  it('should reject company creation with invalid currency ID', async () => {
    await expect(
      OrganizationService.upsertCompany({
        code: 'INVALID-CURR-CO',
        legalName: 'Invalid Currency Co',
        countryId,
        defaultCurrencyId: 9999, // non-existent
        isActive: true,
      })
    ).rejects.toThrow(/Default currency with ID 9999 is invalid/)
  })

  it('should enforce unique branch codes within the same company', async () => {
    await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-BR-01',
      name: 'Test Branch 01',
      branchTypeId,
      isActive: true,
    })

    // Attempt duplicate branchCode for same company
    await expect(
      OrganizationService.createBranch({
        companyId,
        branchCode: 'TEST-BR-01',
        name: 'Duplicate Branch',
        branchTypeId,
        isActive: true,
      })
    ).rejects.toThrow()
  })

  it('should build hierarchical branch tree with parent-child linkage', async () => {
    const parent = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-PARENT-HUB',
      name: 'Parent Regional Hub',
      branchTypeId,
      isActive: true,
    })

    const child = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-CHILD-STORE',
      name: 'Child Retail Store',
      branchTypeId,
      parentBranchId: parent.id,
      isActive: true,
    })

    expect(child.parentBranchId).toBe(parent.id)

    const tree = await OrganizationService.getBranchTree(companyId)
    const parentNode = tree.find((n) => n.branchCode === 'TEST-PARENT-HUB')
    expect(parentNode).toBeDefined()
    expect(parentNode?.children.some((c) => c.branchCode === 'TEST-CHILD-STORE')).toBe(true)
  })

  it('should enforce unique department codes per branch', async () => {
    const branch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-DEPT-BR',
      name: 'Department Branch',
      branchTypeId,
      isActive: true,
    })

    await OrganizationService.createDepartment({
      branchId: branch.id,
      code: 'LOGISTICS',
      name: 'Logistics Department',
      isActive: true,
    })

    // Duplicate department in same branch
    await expect(
      OrganizationService.createDepartment({
        branchId: branch.id,
        code: 'LOGISTICS',
        name: 'Another Logistics',
        isActive: true,
      })
    ).rejects.toThrow()
  })

  it('should enforce at most one primary business activity per company', async () => {
    const wholesale = await prisma.businessActivity.findUniqueOrThrow({ where: { code: 'WHOLESALE_TRADE' } })
    const retail = await prisma.businessActivity.findUniqueOrThrow({ where: { code: 'RETAIL_TRADE' } })

    await OrganizationService.assignCompanyActivity({
      companyId,
      businessActivityId: wholesale.id,
      isPrimary: true,
    })

    // Assign retail as primary; wholesale must be demoted
    await OrganizationService.assignCompanyActivity({
      companyId,
      businessActivityId: retail.id,
      isPrimary: true,
    })

    const activities = await prisma.companyBusinessActivity.findMany({
      where: { companyId },
    })

    const primaryCount = activities.filter((a) => a.isPrimary).length
    expect(primaryCount).toBe(1)
    const primaryAct = activities.find((a) => a.isPrimary)
    expect(primaryAct?.businessActivityId).toBe(retail.id)
  })

  it('should list all companies with their business activities and branch counts', async () => {
    const list = await OrganizationService.listCompanies()
    expect(list.length).toBeGreaterThan(0)
    const found = list.find((c) => c.code === 'TEST-ORG-CO')
    expect(found).toBeDefined()
    expect(found?.businessActivities.length).toBeGreaterThan(0)
    expect(typeof found?.branchesCount).toBe('number')
  })

  it('should retrieve related users for a company with pagination and filters', async () => {
    // Fetch enterprise company or test company
    const companies = await OrganizationService.listCompanies()
    const targetCompany = companies[0]

    const result = await OrganizationService.getCompanyRelatedUsers({
      companyId: targetCompany.id,
      limit: 10,
      offset: 0,
    })

    expect(result).toBeDefined()
    expect(Array.isArray(result.users)).toBe(true)
    expect(typeof result.total).toBe('number')
    expect(result.limit).toBe(10)
    expect(result.page).toBe(1)
  })

  it('should retrieve single branch details with relationships and counts via getBranchById', async () => {
    const branch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-DETAIL-BR',
      name: 'Detail Inspection Branch',
      branchTypeId,
      phone: '+20 100 000 1111',
      email: 'branch-detail@test.com',
      isActive: true,
    })

    const details = await OrganizationService.getBranchById(branch.id)
    expect(details).toBeDefined()
    expect(details.id).toBe(branch.id.toString())
    expect(details.branchCode).toBe('TEST-DETAIL-BR')
    expect(details.phone).toBe('+20 100 000 1111')
    expect(details.email).toBe('branch-detail@test.com')
    expect(details.counts).toBeDefined()
    expect(typeof details.counts.childBranches).toBe('number')
  })

  it('should successfully update branch fields via updateBranch', async () => {
    const branch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-UP-BR',
      name: 'Initial Name',
      branchTypeId,
      isActive: true,
    })

    const updated = await OrganizationService.updateBranch(branch.id, {
      id: branch.id,
      companyId,
      branchCode: 'TEST-UP-BR-MOD',
      name: 'Updated Name Extended',
      branchTypeId,
      phone: '+20 111 222 3333',
      email: 'updated@branch.com',
      isActive: false,
    })

    expect(updated.branchCode).toBe('TEST-UP-BR-MOD')
    expect(updated.name).toBe('Updated Name Extended')
    expect(updated.phone).toBe('+20 111 222 3333')
    expect(updated.isActive).toBe(false)
  })

  it('should prevent circular hierarchy: self-parent and descendant-parent loops', async () => {
    const rootBranch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-ROOT-LOOP',
      name: 'Root Loop Branch',
      branchTypeId,
      isActive: true,
    })

    const childBranch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-CHILD-LOOP',
      name: 'Child Loop Branch',
      branchTypeId,
      parentBranchId: rootBranch.id,
      isActive: true,
    })

    // 1. Self-parent attempt
    await expect(
      OrganizationService.updateBranch(rootBranch.id, {
        id: rootBranch.id,
        companyId,
        branchCode: 'TEST-ROOT-LOOP',
        name: 'Root Loop Branch',
        branchTypeId,
        parentBranchId: rootBranch.id,
        isActive: true,
      })
    ).rejects.toThrow(/A branch cannot be designated as its own parent/)

    // 2. Descendant-parent attempt (setting root's parent to child)
    await expect(
      OrganizationService.updateBranch(rootBranch.id, {
        id: rootBranch.id,
        companyId,
        branchCode: 'TEST-ROOT-LOOP',
        name: 'Root Loop Branch',
        branchTypeId,
        parentBranchId: childBranch.id,
        isActive: true,
      })
    ).rejects.toThrow(/Circular hierarchy detected/)
  })
})
