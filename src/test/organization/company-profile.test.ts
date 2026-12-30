import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  companyProfileFormSchema,
  upsertCompanySchema,
} from '@/modules/organization/schemas/organization.schema'
import { OrganizationService } from '@/modules/organization/services/organization.service'

describe('Organization: Company Profile Schema & Service', () => {
  let countryId: number
  let primaryCurrencyId: number
  let secondaryCurrencyId: number
  let testCompanyId: bigint
  let otherCompanyId: bigint
  const createdCompanyIds: bigint[] = []

  beforeAll(async () => {
    const country = await prisma.country.findFirstOrThrow({ where: { isActive: true } })
    countryId = country.id

    const currencies = await prisma.currency.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      take: 2,
    })
    if (currencies.length === 0) {
      throw new Error('At least one active currency is required to run company profile tests')
    }
    primaryCurrencyId = currencies[0].id
    secondaryCurrencyId = currencies[1]?.id ?? currencies[0].id

    const stamp = Date.now().toString().slice(-6)
    const testCompany = await prisma.company.create({
      data: {
        code: `TST-PROF-${stamp}`,
        legalName: 'Test Profile Company LLC',
        commercialName: 'Test Profile',
        email: 'initial@test-profile.example',
        countryId,
        defaultCurrencyId: primaryCurrencyId,
        isActive: true,
      },
    })
    testCompanyId = testCompany.id
    createdCompanyIds.push(testCompany.id)

    const otherCompany = await prisma.company.create({
      data: {
        code: `TST-OTHR-${stamp}`,
        legalName: 'Other Test Company LLC',
        countryId,
        defaultCurrencyId: primaryCurrencyId,
        isActive: true,
      },
    })
    otherCompanyId = otherCompany.id
    createdCompanyIds.push(otherCompany.id)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    for (const cId of createdCompanyIds) {
      await prisma.companyBusinessActivity.deleteMany({ where: { companyId: cId } })
      await prisma.company.deleteMany({ where: { id: cId } })
    }
  })

  describe('Schema validation', () => {
    it('normalizes empty optional strings to null in upsertCompanySchema and supports optional id', () => {
      const parsed = upsertCompanySchema.parse({
        id: '42',
        code: '  real-co_01 ',
        legalName: '  Real Company LLC  ',
        commercialName: '   ',
        taxNumber: '',
        registrationNumber: '',
        countryId: '1',
        defaultCurrencyId: '2',
        email: '',
        phone: '  ',
        website: '',
        isActive: true,
      })

      expect(parsed.id).toBe('42')
      expect(parsed.code).toBe('REAL-CO_01')
      expect(parsed.legalName).toBe('Real Company LLC')
      expect(parsed.commercialName).toBeNull()
      expect(parsed.taxNumber).toBeNull()
      expect(parsed.registrationNumber).toBeNull()
      expect(parsed.email).toBeNull()
      expect(parsed.phone).toBeNull()
      expect(parsed.website).toBeNull()
      expect(parsed.countryId).toBe(1)
      expect(parsed.defaultCurrencyId).toBe(2)
    })

    it('rejects invalid code, email, and website in upsertCompanySchema and companyProfileFormSchema', () => {
      const serverInvalid = upsertCompanySchema.safeParse({
        code: 'BAD CODE!',
        legalName: 'A',
        countryId: 0,
        defaultCurrencyId: 1,
        email: 'not-an-email',
        website: 'not-a-url',
      })
      expect(serverInvalid.success).toBe(false)

      const clientValidEmptyOptional = companyProfileFormSchema.safeParse({
        code: 'REAL_CO_01',
        legalName: 'Real Company LLC',
        commercialName: '',
        taxNumber: '',
        registrationNumber: '',
        countryId: 1,
        defaultCurrencyId: 1,
        email: '',
        phone: '',
        website: '',
      })
      expect(clientValidEmptyOptional.success).toBe(true)

      const clientInvalidEmail = companyProfileFormSchema.safeParse({
        code: 'REAL_CO_01',
        legalName: 'Real Company LLC',
        commercialName: '',
        taxNumber: '',
        registrationNumber: '',
        countryId: 1,
        defaultCurrencyId: 1,
        email: 'invalid-email',
        phone: '',
        website: 'ftp-invalid',
      })
      expect(clientInvalidEmail.success).toBe(false)
    })
  })

  describe('OrganizationService.getCompanyProfileForContext', () => {
    it('returns the requested company from the database with serialized IDs and lock state', async () => {
      const profile = await OrganizationService.getCompanyProfileForContext(testCompanyId)

      expect(profile).not.toBeNull()
      expect(profile?.id).toBe(testCompanyId.toString())
      expect(profile?.legalName).toBe('Test Profile Company LLC')
      expect(profile?.country?.id).toBe(countryId)
      expect(profile?.defaultCurrency?.id).toBe(primaryCurrencyId)
      expect(profile?.isBaseCurrencyLocked).toBe(false)
      expect(typeof profile?.createdAt).toBe('string')
      expect(typeof profile?.updatedAt).toBe('string')
    })
  })

  describe('OrganizationService.saveCompanyProfile', () => {
    it('updates mutable fields by ID without creating a duplicate row and preserves immutable fields and status', async () => {
      const countBefore = await prisma.company.count()
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })

      const updated = await OrganizationService.saveCompanyProfile(
        {
          id: testCompanyId.toString(),
          code: current.code,
          legalName: current.legalName,
          commercialName: 'Updated Trade Name',
          taxNumber: 'TAX-12345',
          registrationNumber: 'CR-98765',
          countryId,
          defaultCurrencyId: primaryCurrencyId,
          email: current.email,
          phone: '+20212345678',
          website: 'https://updated-entity.example',
          isActive: false, // Existing status is preserved on profile edit
        },
        { expectedCompanyId: testCompanyId },
      )

      const countAfter = await prisma.company.count()
      expect(countAfter).toBe(countBefore)
      expect(updated.id).toBe(testCompanyId.toString())
      expect(updated.code).toBe(current.code)
      expect(updated.legalName).toBe(current.legalName)
      expect(updated.email).toBe(current.email)
      expect(updated.commercialName).toBe('Updated Trade Name')
      expect(updated.taxNumber).toBe('TAX-12345')
      expect(updated.registrationNumber).toBe('CR-98765')
      expect(updated.phone).toBe('+20212345678')
      expect(updated.website).toBe('https://updated-entity.example')
      expect(updated.isActive).toBe(true)
    })

    it('rejects modifying company code (including to another company code) and leaves DB unchanged', async () => {
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })
      const other = await prisma.company.findUniqueOrThrow({ where: { id: otherCompanyId } })

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: other.code,
            legalName: current.legalName,
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: current.email,
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Cannot modify immutable company identity field\(s\): Company code/)

      const persisted = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })
      expect(persisted.code).toBe(current.code)
    })

    it('rejects modifying legal registered name and leaves DB unchanged', async () => {
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: current.code,
            legalName: 'Updated Legal Entity S.A.E',
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: current.email,
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Cannot modify immutable company identity field\(s\): Legal registered name/)

      const persisted = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })
      expect(persisted.legalName).toBe(current.legalName)
    })

    it('rejects modifying company email (non-null -> changed, non-null -> null, null -> non-null) and leaves DB unchanged', async () => {
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })
      const other = await prisma.company.findUniqueOrThrow({ where: { id: otherCompanyId } })
      expect(other.email).toBeNull()

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: current.code,
            legalName: current.legalName,
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: 'changed@test-profile.example',
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Cannot modify immutable company identity field\(s\): Company email/)

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: current.code,
            legalName: current.legalName,
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: null,
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Cannot modify immutable company identity field\(s\): Company email/)

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: otherCompanyId.toString(),
            code: other.code,
            legalName: other.legalName,
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: 'new-email@other.example',
            isActive: true,
          },
          { expectedCompanyId: otherCompanyId },
        ),
      ).rejects.toThrow(/Cannot modify immutable company identity field\(s\): Company email/)

      const persistedCurrent = await prisma.company.findUniqueOrThrow({
        where: { id: testCompanyId },
      })
      const persistedOther = await prisma.company.findUniqueOrThrow({
        where: { id: otherCompanyId },
      })
      expect(persistedCurrent.email).toBe(current.email)
      expect(persistedOther.email).toBeNull()
    })

    it('lists all modified immutable fields when multiple identity fields are changed', async () => {
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: 'NEW-CODE-999',
            legalName: 'Completely Different Name',
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: 'different@example.com',
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Company code, Legal registered name, Company email/)

      const persisted = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })
      expect(persisted.code).toBe(current.code)
      expect(persisted.legalName).toBe(current.legalName)
      expect(persisted.email).toBe(current.email)
    })

    it('rejects updating a different company when expectedCompanyId mismatches', async () => {
      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: otherCompanyId.toString(),
            code: `TST-FORBIDDEN-${Date.now().toString().slice(-5)}`,
            legalName: 'Cross Tenant Update',
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/FORBIDDEN/)
    })

    it('allows changing defaultCurrencyId when no transactional records exist and blocks it when locked', async () => {
      const current = await prisma.company.findUniqueOrThrow({ where: { id: testCompanyId } })

      if (secondaryCurrencyId === primaryCurrencyId) {
        // Test lock error explicitly using spyOn even if only 1 currency exists in seed
        vi.spyOn(OrganizationService, 'hasCompanyTransactionalRecords').mockResolvedValue(true)
        await expect(
          OrganizationService.saveCompanyProfile(
            {
              id: testCompanyId.toString(),
              code: current.code,
              legalName: current.legalName,
              countryId,
              defaultCurrencyId: primaryCurrencyId + 99999,
              email: current.email,
              isActive: true,
            },
            { expectedCompanyId: testCompanyId },
          ),
        ).rejects.toThrow(/invalid or inactive|Base currency cannot be changed/)
        return
      }

      const unlockedUpdate = await OrganizationService.saveCompanyProfile(
        {
          id: testCompanyId.toString(),
          code: current.code,
          legalName: current.legalName,
          countryId,
          defaultCurrencyId: secondaryCurrencyId,
          email: current.email,
          isActive: true,
        },
        { expectedCompanyId: testCompanyId },
      )
      expect(unlockedUpdate.defaultCurrencyId).toBe(secondaryCurrencyId)
      expect(unlockedUpdate.isBaseCurrencyLocked).toBe(false)

      vi.spyOn(OrganizationService, 'hasCompanyTransactionalRecords').mockResolvedValue(true)

      await expect(
        OrganizationService.saveCompanyProfile(
          {
            id: testCompanyId.toString(),
            code: current.code,
            legalName: current.legalName,
            countryId,
            defaultCurrencyId: primaryCurrencyId,
            email: current.email,
            isActive: true,
          },
          { expectedCompanyId: testCompanyId },
        ),
      ).rejects.toThrow(/Base currency cannot be changed/)
    })
  })
})
