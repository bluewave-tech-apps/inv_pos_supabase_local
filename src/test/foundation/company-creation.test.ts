import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { OrganizationService } from '@/modules/organization/services/organization.service'
import { createCompanyWithActivitiesSchema } from '@/modules/organization/schemas/organization.schema'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'

describe('Enterprise Administration: Company Creation & Business Activities', () => {
  let countryId: number
  let currencyId: number
  let branchTypeId: number
  let activity1Id: number
  let activity2Id: number
  let createdCompanyIds: bigint[] = []

  beforeAll(async () => {
    // 1. Get or create lookups
    const country = await prisma.country.findFirstOrThrow({ where: { isActive: true } })
    const currency = await prisma.currency.findFirstOrThrow({ where: { isActive: true } })
    const branchType = await prisma.branchType.findFirstOrThrow({ where: { isActive: true } })

    countryId = country.id
    currencyId = currency.id
    branchTypeId = branchType.id

    // 2. Ensure at least 2 active business activities exist
    let act1 = await prisma.businessActivity.findFirst({ where: { isActive: true } })
    if (!act1) {
      act1 = await prisma.businessActivity.create({
        data: {
          code: 'TEST_ACT_RETAIL',
          name: 'Retail Trade Services',
          isActive: true,
        },
      })
    }

    let act2 = await prisma.businessActivity.findFirst({
      where: { id: { not: act1.id }, isActive: true },
    })
    if (!act2) {
      act2 = await prisma.businessActivity.create({
        data: {
          code: 'TEST_ACT_LOGISTICS',
          name: 'Logistics and Warehousing Services',
          isActive: true,
        },
      })
    }

    activity1Id = act1.id
    activity2Id = act2.id
  })

  afterAll(async () => {
    // Cleanup any created test companies
    for (const cId of createdCompanyIds) {
      await prisma.companyBusinessActivity.deleteMany({ where: { companyId: cId } })
      await prisma.branch.deleteMany({ where: { companyId: cId } })
      await prisma.company.deleteMany({ where: { id: cId } })
    }
  })

  it('validates schema: rejects empty activityIds', () => {
    const invalidInput = {
      code: 'TEST-CORP-01',
      legalName: 'Test Corporation LLC',
      countryId,
      defaultCurrencyId: currencyId,
      activityIds: [],
      primaryActivityId: activity1Id,
    }

    const result = createCompanyWithActivitiesSchema.safeParse(invalidInput)
    expect(result.success).toBe(false)
  })

  it('validates schema: rejects primaryActivityId not present in activityIds', () => {
    const invalidInput = {
      code: 'TEST-CORP-02',
      legalName: 'Test Corporation LLC',
      countryId,
      defaultCurrencyId: currencyId,
      activityIds: [activity1Id],
      primaryActivityId: 99999, // not in activityIds
    }

    const result = createCompanyWithActivitiesSchema.safeParse(invalidInput)
    expect(result.success).toBe(false)
    if (!result.success) {
      const paths = result.error.errors.map((e) => e.path.join('.'))
      expect(paths).toContain('primaryActivityId')
    }
  })

  it('creates an enterprise company with multiple business activities and single primary activity', async () => {
    const code = `CORP-TEST-${Date.now().toString().slice(-6)}`
    const company = await OrganizationService.createCompanyWithActivities({
      code,
      legalName: 'Acme Nile Trading S.A.E',
      commercialName: 'Acme Nile',
      taxNumber: 'EG-TAX-778899',
      registrationNumber: 'CR-778899',
      countryId,
      defaultCurrencyId: currencyId,
      email: 'corp@acmenile.com',
      phone: '+20 2 3344 5566',
      website: 'https://acmenile.com',
      isActive: true,
      activityIds: [activity1Id, activity2Id],
      primaryActivityId: activity1Id,
    })

    createdCompanyIds.push(BigInt(company.id))

    expect(company.id).toBeDefined()
    expect(company.code).toBe(code)
    expect(company.legalName).toBe('Acme Nile Trading S.A.E')
    expect(company.businessActivities).toHaveLength(2)

    const primaryAct = company.businessActivities.find((a) => a.isPrimary)
    expect(primaryAct).toBeDefined()
    expect(primaryAct?.businessActivityId).toBe(activity1Id)

    const secondaryAct = company.businessActivities.find((a) => !a.isPrimary)
    expect(secondaryAct).toBeDefined()
    expect(secondaryAct?.businessActivityId).toBe(activity2Id)
  })

  it('rejects duplicate company code', async () => {
    const code = `DUP-${Date.now().toString().slice(-6)}`
    const company = await OrganizationService.createCompanyWithActivities({
      code,
      legalName: 'First Entity LLC',
      countryId,
      defaultCurrencyId: currencyId,
      activityIds: [activity1Id],
      primaryActivityId: activity1Id,
      isActive: true,
    })

    createdCompanyIds.push(BigInt(company.id))

    await expect(
      OrganizationService.createCompanyWithActivities({
        code, // duplicate
        legalName: 'Second Entity LLC',
        countryId,
        defaultCurrencyId: currencyId,
        activityIds: [activity1Id],
        primaryActivityId: activity1Id,
        isActive: true,
      })
    ).rejects.toThrow(/already in use/)
  })

  it('creates a branch facility under the newly created company and associates it', async () => {
    const code = `CORP-BR-${Date.now().toString().slice(-6)}`
    const company = await OrganizationService.createCompanyWithActivities({
      code,
      legalName: 'Delta Retail Group',
      countryId,
      defaultCurrencyId: currencyId,
      activityIds: [activity1Id],
      primaryActivityId: activity1Id,
      isActive: true,
    })

    createdCompanyIds.push(BigInt(company.id))

    // Create branch under this company
    const branch = await OrganizationService.createBranch({
      companyId: BigInt(company.id),
      branchCode: 'BR-DELTA-HQ',
      name: 'Delta Central Headquarters',
      branchTypeId,
      isActive: true,
    })

    expect(branch).toBeDefined()
    expect(branch.companyId.toString()).toBe(company.id)
    expect(branch.branchCode).toBe('BR-DELTA-HQ')

    // Fetch branches for this company
    const branches = await OrganizationService.listBranches(company.id)
    expect(branches).toHaveLength(1)
    expect(branches[0].branchCode).toBe('BR-DELTA-HQ')
  })

  it('verifies RBAC role catalog grants super_admin company and branch permissions', () => {
    const superAdminRole = DEFAULT_ROLES.find((r) => r.key === 'super_admin')
    expect(superAdminRole).toBeDefined()

    expect(superAdminRole?.defaultPermissionKeys).toContain('organization.company.view')
    expect(superAdminRole?.defaultPermissionKeys).toContain('organization.company.create')
    expect(superAdminRole?.defaultPermissionKeys).toContain('organization.company.update')
    expect(superAdminRole?.defaultPermissionKeys).toContain('organization.branch.view')
    expect(superAdminRole?.defaultPermissionKeys).toContain('organization.branch.create')

    const catalogKeys = STANDARD_PERMISSIONS.map((p) => p.key)
    expect(catalogKeys).toContain('organization.company.view')
    expect(catalogKeys).toContain('organization.company.create')
    expect(catalogKeys).toContain('organization.branch.create')
  })
})
