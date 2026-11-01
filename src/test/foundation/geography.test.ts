import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { GeographyService } from '@/modules/geography/services/geography.service'

describe('Foundation: Geography & Addresses (User Story 2)', () => {
  let egCountryId: number
  let saCountryId: number
  let addressTypeId: number
  let branchId: bigint

  beforeAll(async () => {
    const eg = await prisma.country.findUniqueOrThrow({ where: { iso2: 'EG' } })
    const sa = await prisma.country.findUniqueOrThrow({ where: { iso2: 'SA' } })
    const at = await prisma.addressType.findUniqueOrThrow({ where: { code: 'HEAD_OFFICE' } })
    const branch = await prisma.branch.findFirstOrThrow({ where: { branchCode: 'HQ-CAIRO' } })

    egCountryId = eg.id
    saCountryId = sa.id
    addressTypeId = at.id
    branchId = branch.id
  })

  it('should list standard seeded countries', async () => {
    const countries = await GeographyService.listCountries()
    expect(countries.length).toBeGreaterThanOrEqual(8)
    expect(countries.some((c) => c.iso2 === 'EG')).toBe(true)
    expect(countries.some((c) => c.iso2 === 'US')).toBe(true)
  })

  it('should create administrative region and sub-region within same country', async () => {
    const governorate = await GeographyService.createRegion({
      countryId: egCountryId,
      code: 'CAI',
      name: 'Cairo Governorate',
      regionType: 'GOVERNORATE',
      isActive: true,
    })

    const city = await GeographyService.createRegion({
      countryId: egCountryId,
      parentRegionId: governorate.id,
      code: 'NASR_CITY',
      name: 'Nasr City District',
      regionType: 'DISTRICT',
      isActive: true,
    })

    expect(city.parentRegionId).toBe(governorate.id)

    const tree = await GeographyService.getRegionTree(egCountryId)
    const govNode = tree.find((r) => r.code === 'CAI')
    expect(govNode).toBeDefined()
    expect(govNode?.children.some((c) => c.code === 'NASR_CITY')).toBe(true)
  })

  it('should reject parent region linkage across different countries', async () => {
    // Attempt to make a Saudi region child of an Egyptian governorate
    const egGov = await prisma.region.findFirstOrThrow({ where: { code: 'CAI' } })

    await expect(
      GeographyService.createRegion({
        countryId: saCountryId, // Saudi Arabia
        parentRegionId: egGov.id, // Egyptian parent
        code: 'RIYADH_DIST',
        name: 'Riyadh District',
        regionType: 'DISTRICT',
        isActive: true,
      })
    ).rejects.toThrow(/Parent region must belong to the identical country/)
  })

  it('should reject address creation when region does not belong to selected country', async () => {
    const egGov = await prisma.region.findFirstOrThrow({ where: { code: 'CAI' } })

    await expect(
      GeographyService.createAddress({
        countryId: saCountryId, // Saudi Arabia selected
        regionId: egGov.id, // Egyptian region referenced
        street: 'King Fahd Road',
      })
    ).rejects.toThrow(/Selected region does not belong to the selected country/)
  })

  it('should create valid normalized address with GPS coordinates', async () => {
    const egGov = await prisma.region.findFirstOrThrow({ where: { code: 'CAI' } })

    const addr = await GeographyService.createAddress({
      countryId: egCountryId,
      regionId: egGov.id,
      cityName: 'Cairo',
      district: 'Nasr City',
      street: 'Abbas El Akkad St',
      buildingNumber: '15',
      latitude: 30.0444,
      longitude: 31.2357,
    })

    expect(addr.id).toBeDefined()
    expect(Number(addr.latitude)).toBeCloseTo(30.0444, 4)
  })

  it('should assign primary branch address and enforce single primary per type', async () => {
    const addr1 = await GeographyService.createAddress({
      countryId: egCountryId,
      street: 'Primary Address St',
    })

    const addr2 = await GeographyService.createAddress({
      countryId: egCountryId,
      street: 'Secondary Address St',
    })

    await GeographyService.assignBranchAddress({
      entityId: branchId,
      addressId: addr1.id,
      addressTypeId,
      isPrimary: true,
    })

    // Assign addr2 as primary; addr1 must become false
    await GeographyService.assignBranchAddress({
      entityId: branchId,
      addressId: addr2.id,
      addressTypeId,
      isPrimary: true,
    })

    const branchAddrs = await prisma.branchAddress.findMany({
      where: { branchId, addressTypeId },
    })

    const primaryAddrs = branchAddrs.filter((a) => a.isPrimary)
    expect(primaryAddrs.length).toBe(1)
    expect(primaryAddrs[0].addressId).toBe(addr2.id)
  })
})
