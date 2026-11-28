import { describe, expect, it } from 'vitest'
import {
  CATALOG_100_BRANDS,
  CATALOG_100_CATEGORIES,
  validateCatalog100Datasets,
} from '../../../scripts/data/catalog-100.data.ts'
import { parseCatalogSeedArgs } from '../../../scripts/seed-catalog-100.ts'
import { CreateBrandInputSchema } from '../../modules/products/schemas/brand.schema'
import { CreateCategoryInputSchema } from '../../modules/products/schemas/category.schema'

const EXISTING_MANUAL_CATEGORY_CODES = new Set([
  'FOOD',
  'DRINKS',
  'MEAT',
  'HOT_DRINKS',
  'COLD_DRINKS',
])

describe('Catalog 100 Seed Datasets', () => {
  it('validates exact 20 parents x 4 leaves = 100 categories and 100 brands', () => {
    const summary = validateCatalog100Datasets()
    expect(summary).toEqual({
      parentCategoryCount: 20,
      leafCategoryCount: 80,
      totalCategoryCount: 100,
      brandCount: 100,
    })

    for (const parent of CATALOG_100_CATEGORIES) {
      expect(parent.subcategories).toHaveLength(4)
    }
  })

  it('uses unique uppercase codes (2-40 chars) with zero collision against manual categories', () => {
    const categoryCodes = new Set<string>()
    for (const parent of CATALOG_100_CATEGORIES) {
      expect(parent.code).toBe(parent.code.trim().toUpperCase())
      expect(parent.code.length).toBeGreaterThanOrEqual(2)
      expect(parent.code.length).toBeLessThanOrEqual(40)
      expect(EXISTING_MANUAL_CATEGORY_CODES.has(parent.code)).toBe(false)
      categoryCodes.add(parent.code)

      for (const leaf of parent.subcategories) {
        expect(leaf.code).toBe(leaf.code.trim().toUpperCase())
        expect(leaf.code.length).toBeGreaterThanOrEqual(2)
        expect(leaf.code.length).toBeLessThanOrEqual(40)
        expect(EXISTING_MANUAL_CATEGORY_CODES.has(leaf.code)).toBe(false)
        categoryCodes.add(leaf.code)
      }
    }
    expect(categoryCodes.size).toBe(100)

    const brandCodes = new Set<string>()
    for (const brand of CATALOG_100_BRANDS) {
      expect(brand.code).toBe(brand.code.trim().toUpperCase())
      expect(brand.code.length).toBeGreaterThanOrEqual(2)
      expect(brand.code.length).toBeLessThanOrEqual(40)
      brandCodes.add(brand.code)
    }
    expect(brandCodes.size).toBe(100)
  })

  it('passes CreateCategoryInputSchema and CreateBrandInputSchema with bilingual EN/AR names', () => {
    for (const parent of CATALOG_100_CATEGORIES) {
      expect(parent.name.trim().length).toBeGreaterThan(0)
      expect(parent.nameAr.trim().length).toBeGreaterThan(0)
      expect(
        CreateCategoryInputSchema.safeParse({
          code: parent.code,
          name: parent.name,
          nameAr: parent.nameAr,
          description: parent.description,
          imageUrl: null,
          sortOrder: parent.sortOrder,
          isActive: true,
        }).success,
      ).toBe(true)

      for (const leaf of parent.subcategories) {
        expect(leaf.name.trim().length).toBeGreaterThan(0)
        expect(leaf.nameAr.trim().length).toBeGreaterThan(0)
        expect(
          CreateCategoryInputSchema.safeParse({
            code: leaf.code,
            name: leaf.name,
            nameAr: leaf.nameAr,
            description: leaf.description,
            imageUrl: null,
            sortOrder: leaf.sortOrder,
            isActive: true,
          }).success,
        ).toBe(true)
      }
    }

    for (const brand of CATALOG_100_BRANDS) {
      expect(brand.name.trim().length).toBeGreaterThan(0)
      expect(brand.nameAr.trim().length).toBeGreaterThan(0)
      expect(
        CreateBrandInputSchema.safeParse({
          code: brand.code,
          name: brand.name,
          nameAr: brand.nameAr,
          description: brand.description,
          logoUrl: null,
          website: brand.website ?? null,
          isActive: true,
        }).success,
      ).toBe(true)
    }
  })
})

describe('parseCatalogSeedArgs', () => {
  it('returns default options when no flags are passed', () => {
    expect(parseCatalogSeedArgs([])).toEqual({
      only: 'all',
      dryRun: false,
    })
  })

  it('parses --company, --only, --dry-run, and ignores bare --', () => {
    expect(
      parseCatalogSeedArgs(['--', '--company=company-enterprise', '--only=categories', '--dry-run']),
    ).toEqual({
      companyCode: 'COMPANY-ENTERPRISE',
      only: 'categories',
      dryRun: true,
    })

    expect(parseCatalogSeedArgs(['--company', 'corp-hq', '--only', 'brands'])).toEqual({
      companyCode: 'CORP-HQ',
      only: 'brands',
      dryRun: false,
    })
  })

  it('rejects invalid --only, missing --company value, and unknown flags', () => {
    expect(() => parseCatalogSeedArgs(['--only=products'])).toThrow(/--only/)
    expect(() => parseCatalogSeedArgs(['--company='])).toThrow(/--company/)
    expect(() => parseCatalogSeedArgs(['--unknown'])).toThrow(/Unknown argument/)
  })
})
