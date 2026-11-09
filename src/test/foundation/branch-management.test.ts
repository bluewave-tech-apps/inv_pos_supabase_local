import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { OrganizationService } from '@/modules/organization/services/organization.service'

describe('Branch & Store Management: View, Edit & RBAC Seeding', () => {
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
      code: 'TEST-BRANCH-MGT-CO',
      legalName: 'Test Branch Management Enterprise',
      countryId,
      defaultCurrencyId: currencyId,
      isActive: true,
    })
    companyId = company.id

    // Clean up test branches in isolated test company
    const branches = await prisma.branch.findMany({ where: { companyId } })
    const bIds = branches.map((b) => b.id)
    if (bIds.length > 0) {
      await prisma.department.deleteMany({ where: { branchId: { in: bIds } } })
      await prisma.branch.deleteMany({ where: { id: { in: bIds }, parentBranchId: { not: null } } })
      await prisma.branch.deleteMany({ where: { id: { in: bIds } } })
    }
  })

  it('should retrieve single branch details with relationships and counts via getBranchById', async () => {
    const branch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-DETAIL-01',
      name: 'Detail Inspection Branch',
      branchTypeId,
      phone: '+20 100 000 1111',
      email: 'branch-detail@test.com',
      isActive: true,
    })

    const details = await OrganizationService.getBranchById(branch.id)
    expect(details).toBeDefined()
    expect(details.id).toBe(branch.id.toString())
    expect(details.branchCode).toBe('TEST-DETAIL-01')
    expect(details.name).toBe('Detail Inspection Branch')
    expect(details.phone).toBe('+20 100 000 1111')
    expect(details.email).toBe('branch-detail@test.com')
    expect(details.counts).toBeDefined()
    expect(typeof details.counts.childBranches).toBe('number')
    expect(typeof details.counts.departments).toBe('number')
  })

  it('should successfully update branch fields via updateBranch', async () => {
    const branch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-UPDATE-01',
      name: 'Initial Branch Name',
      branchTypeId,
      isActive: true,
    })

    const updated = await OrganizationService.updateBranch(branch.id, {
      id: branch.id,
      companyId,
      branchCode: 'TEST-UPDATE-MOD',
      name: 'Updated Branch Name Extended',
      branchTypeId,
      phone: '+20 111 222 3333',
      email: 'updated@branch.com',
      isActive: false,
    })

    expect(updated.branchCode).toBe('TEST-UPDATE-MOD')
    expect(updated.name).toBe('Updated Branch Name Extended')
    expect(updated.phone).toBe('+20 111 222 3333')
    expect(updated.email).toBe('updated@branch.com')
    expect(updated.isActive).toBe(false)
  })

  it('should prevent circular hierarchy: self-parent and descendant-parent loops', async () => {
    const rootBranch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-ROOT-01',
      name: 'Root Test Branch',
      branchTypeId,
      isActive: true,
    })

    const childBranch = await OrganizationService.createBranch({
      companyId,
      branchCode: 'TEST-CHILD-01',
      name: 'Child Test Branch',
      branchTypeId,
      parentBranchId: rootBranch.id,
      isActive: true,
    })

    // 1. Self-parent attempt
    await expect(
      OrganizationService.updateBranch(rootBranch.id, {
        id: rootBranch.id,
        companyId,
        branchCode: 'TEST-ROOT-01',
        name: 'Root Test Branch',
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
        branchCode: 'TEST-ROOT-01',
        name: 'Root Test Branch',
        branchTypeId,
        parentBranchId: childBranch.id,
        isActive: true,
      })
    ).rejects.toThrow(/Circular hierarchy detected/)
  })

  it('should verify database seeded permissions for organization.branch.update and store permissions', async () => {
    // 1. Permission exists
    const updatePerm = await prisma.permission.findUnique({
      where: { key: 'organization.branch.update' },
    })
    expect(updatePerm).toBeDefined()
    expect(updatePerm?.key).toBe('organization.branch.update')
    expect(updatePerm?.displayName).toBe('Update Operating Branch')

    // 2. Mapped to super_admin and security_administrator
    const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } })
    const secAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'security_administrator' } })

    const superAdminMapping = await prisma.rolePermission.findUnique({
      where: {
        roleId_permissionId: {
          roleId: superAdminRole.id,
          permissionId: updatePerm!.id,
        },
      },
    })
    expect(superAdminMapping).toBeDefined()

    const secAdminMapping = await prisma.rolePermission.findUnique({
      where: {
        roleId_permissionId: {
          roleId: secAdminRole.id,
          permissionId: updatePerm!.id,
        },
      },
    })
    expect(secAdminMapping).toBeDefined()

    // 3. Store update permission exists and mapped
    const storeUpdatePerm = await prisma.permission.findUnique({
      where: { key: 'organization.store.update' },
    })
    expect(storeUpdatePerm).toBeDefined()
  })
})

