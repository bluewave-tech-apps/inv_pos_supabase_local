import { describe, it, expect } from 'vitest'
import { prisma } from '../../lib/db/prisma'
import { CATEGORIES_SEED_DATA } from '../../../scripts/seed-product-categories'
import { EGYPT_100_BRANDS_DATA } from '../../../scripts/seed-egypt-brands'

describe('Egypt Seed Data Verification: Branches, Product Categories & Brands', () => {
  it('should verify at least 100 enterprise branches in Egypt exist with proper hierarchy', async () => {
    const enterprise = await prisma.company.findUnique({
      where: { code: 'COMPANY-ENTERPRISE' },
      include: { branches: true },
    })

    expect(enterprise).toBeDefined()
    expect(enterprise?.branches.length).toBeGreaterThanOrEqual(100)

    // Check presence of Cairo HQ
    const hq = await prisma.branch.findFirst({
      where: {
        companyId: enterprise!.id,
        branchCode: 'HQ-CAIRO',
      },
    })
    expect(hq).toBeDefined()
    expect(hq?.name).toBe('Cairo Headquarters')

    // Check presence of Regional Hubs
    const hubs = await prisma.branch.findMany({
      where: {
        companyId: enterprise!.id,
        branchCode: { startsWith: 'HUB-' },
      },
    })
    expect(hubs.length).toBeGreaterThanOrEqual(6)

    // Check specific known branches across regions
    const nasrCity = await prisma.branch.findFirst({
      where: { companyId: enterprise!.id, branchCode: 'BR-CAI-NASR01' },
    })
    expect(nasrCity).toBeDefined()
    expect(nasrCity?.name).toContain('Nasr City')

    const smouha = await prisma.branch.findFirst({
      where: { companyId: enterprise!.id, branchCode: 'BR-ALX-SMO01' },
    })
    expect(smouha).toBeDefined()
    expect(smouha?.name).toContain('Smouha')

    const mansoura = await prisma.branch.findFirst({
      where: { companyId: enterprise!.id, branchCode: 'BR-DEL-MANS01' },
    })
    expect(mansoura).toBeDefined()
    expect(mansoura?.name).toContain('Mansoura')

    const zayed = await prisma.branch.findFirst({
      where: { companyId: enterprise!.id, branchCode: 'BR-GZA-ZYD01' },
    })
    expect(zayed).toBeDefined()
    expect(zayed?.name).toContain('Sheikh Zayed')
  })

  it('should verify at least 100 hierarchical categories with Arabic labels exist', async () => {
    const enterprise = await prisma.company.findUnique({
      where: { code: 'COMPANY-ENTERPRISE' },
    })
    expect(enterprise).toBeDefined()

    const allCategories = await prisma.productCategory.findMany({
      where: { companyId: enterprise!.id, deletedAt: null },
      include: { subcategories: true, parentCategory: true },
    })

    expect(allCategories.length).toBeGreaterThanOrEqual(100)

    // Verify root divisions from seed definitions
    const seededRootCodes = CATEGORIES_SEED_DATA.map((c) => c.code)
    const seededRoots = allCategories.filter((c) => seededRootCodes.includes(c.code))
    expect(seededRoots.length).toBe(CATEGORIES_SEED_DATA.length)

    // Verify Arabic translations exist on all seeded root categories
    for (const root of seededRoots) {
      expect(typeof root.nameAr).toBe('string')
      expect(root.nameAr!.length).toBeGreaterThan(0)
    }

    // Verify specific retail categories
    const foodGroc = allCategories.find((c) => c.code === 'CAT-FOOD-GROC')
    expect(foodGroc).toBeDefined()
    expect(foodGroc?.nameAr).toBe('المواد الغذائية والتموينية')
    expect(foodGroc?.subcategories.length).toBeGreaterThanOrEqual(5)

    const electronics = allCategories.find((c) => c.code === 'CAT-ELEC-APPL')
    expect(electronics).toBeDefined()
    expect(electronics?.nameAr).toBe('الأجهزة الإلكترونية والمنزلية')
    expect(electronics?.subcategories.length).toBeGreaterThanOrEqual(5)
  })

  it('should verify 100 prominent Egyptian brands exist with bilingual names and codes', async () => {
    const enterprise = await prisma.company.findUnique({
      where: { code: 'COMPANY-ENTERPRISE' },
    })
    expect(enterprise).toBeDefined()

    const brands = await prisma.brand.findMany({
      where: { companyId: enterprise!.id, deletedAt: null },
    })

    expect(brands.length).toBeGreaterThanOrEqual(100)

    // Verify presence of classic Egyptian brands
    const juhayna = brands.find((b) => b.code === 'BRD-JUHAYNA')
    expect(juhayna).toBeDefined()
    expect(juhayna?.name).toBe('Juhayna')
    expect(juhayna?.nameAr).toBe('جهينة')
    expect(juhayna?.website).toBe('https://www.juhayna.com')

    const elaraby = brands.find((b) => b.code === 'BRD-ELARABY')
    expect(elaraby).toBeDefined()
    expect(elaraby?.name).toBe('El-Araby Group')
    expect(elaraby?.nameAr).toBe('مجموعة العربي')

    const aldoha = brands.find((b) => b.code === 'BRD-ALDOHA')
    expect(aldoha).toBeDefined()
    expect(aldoha?.name).toBe('Al-Doha')
    expect(aldoha?.nameAr).toBe('الضحى')

    const cottonil = brands.find((b) => b.code === 'BRD-COTTONIL')
    expect(cottonil).toBeDefined()
    expect(cottonil?.name).toBe('Cottonil')
    expect(cottonil?.nameAr).toBe('قطونيل مصر')

    const eva = brands.find((b) => b.code === 'BRD-EVA')
    expect(eva).toBeDefined()
    expect(eva?.name).toBe('Eva Cosmetics')
    expect(eva?.nameAr).toBe('إيفا كوزماتكس')

    // Verify Arabic translations exist on all 100 seeded brands
    const seededCodes = EGYPT_100_BRANDS_DATA.map((b) => b.code)
    const seededBrandsInDb = brands.filter((b) => seededCodes.includes(b.code))
    expect(seededBrandsInDb.length).toBe(100)

    for (const b of seededBrandsInDb) {
      expect(typeof b.nameAr).toBe('string')
      expect(b.nameAr!.length).toBeGreaterThan(0)
      expect(b.code).toBeTruthy()
      expect(b.isActive).toBe(true)
    }
  })
})
