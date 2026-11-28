import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CATALOG_100_BRANDS,
  CATALOG_100_CATEGORIES,
  validateCatalog100Datasets,
} from './data/catalog-100.data.ts'

export type CatalogSeedOnly = 'all' | 'categories' | 'brands'

export interface CatalogSeedOptions {
  companyCode?: string
  only: CatalogSeedOnly
  dryRun: boolean
}

export interface CompanySeedStats {
  companyId: string
  companyCode: string
  legalName: string
  categoriesToCreate: number
  categoriesToUpdate: number
  brandsToCreate: number
  brandsToUpdate: number
  activeCategoriesAfter: number
  activeBrandsAfter: number
}

export interface CatalogSeedResult {
  dryRun: boolean
  only: CatalogSeedOnly
  durationMs: number
  companies: CompanySeedStats[]
}

const VALID_ONLY_VALUES = new Set<CatalogSeedOnly>(['all', 'categories', 'brands'])

/**
 * Parses CLI flags (`--company`, `--only`, `--dry-run`) without side effects.
 */
export function parseCatalogSeedArgs(argv: readonly string[]): CatalogSeedOptions {
  let companyCode: string | undefined
  let only: CatalogSeedOnly = 'all'
  let dryRun = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--') {
      continue
    }

    if (arg === '--dry-run') {
      dryRun = true
      continue
    }

    if (arg === '--company' || arg.startsWith('--company=')) {
      const raw = arg === '--company' ? argv[++i] : arg.slice('--company='.length)
      const trimmed = raw?.trim().toUpperCase()
      if (!trimmed || trimmed.startsWith('--')) {
        throw new Error('Flag --company requires a non-empty company code (e.g. --company=COMPANY-ENTERPRISE).')
      }
      companyCode = trimmed
      continue
    }

    if (arg === '--only' || arg.startsWith('--only=')) {
      const raw = arg === '--only' ? argv[++i] : arg.slice('--only='.length)
      const normalized = raw?.trim().toLowerCase() as CatalogSeedOnly | undefined
      if (!normalized || !VALID_ONLY_VALUES.has(normalized) || normalized === 'all') {
        throw new Error('Flag --only must be either "categories" or "brands".')
      }
      only = normalized
      continue
    }

    throw new Error(
      `Unknown argument "${arg}". Supported flags: --company=<CODE>, --only=categories|brands, --dry-run.`,
    )
  }

  return {
    ...(companyCode ? { companyCode } : {}),
    only,
    dryRun,
  }
}

function collectAllCategoryCodes(): string[] {
  const codes: string[] = []
  for (const parent of CATALOG_100_CATEGORIES) {
    codes.push(parent.code)
    for (const leaf of parent.subcategories) {
      codes.push(leaf.code)
    }
  }
  return codes
}

/**
 * Idempotently seeds 100 bilingual categories (20 parents x 4 leaves) and 100 Egyptian brands.
 */
export async function seedCatalog100(options: CatalogSeedOptions): Promise<CatalogSeedResult> {
  const startedAt = Date.now()
  const summary = validateCatalog100Datasets()

  await import('dotenv/config')
  const { prisma } = await import('../src/lib/db/prisma.ts')

  const companies = await prisma.company.findMany({
    where: {
      isActive: true,
      ...(options.companyCode ? { code: options.companyCode } : {}),
    },
    orderBy: { id: 'asc' },
  })

  if (companies.length === 0) {
    if (options.companyCode) {
      throw new Error(`No active company found matching code "${options.companyCode}".`)
    }
    throw new Error('No active companies found. Run seed-foundation first.')
  }

  const seedCategories = options.only !== 'brands'
  const seedBrands = options.only !== 'categories'
  const allCategoryCodes = seedCategories ? collectAllCategoryCodes() : []
  const allBrandCodes = seedBrands ? CATALOG_100_BRANDS.map((b) => b.code) : []

  console.log('===================================================================')
  console.log(
    `Catalog 100 Seed (${options.dryRun ? 'DRY RUN' : 'LIVE'}) | Scope: ${options.only} | Dataset: ${summary.totalCategoryCount} categories (${summary.parentCategoryCount}x4) + ${summary.brandCount} brands`,
  )
  console.log('===================================================================')

  const companyStats: CompanySeedStats[] = []

  for (const company of companies) {
    // Check existing codes across all rows (including soft-deleted) because @@unique([companyId, code]) spans both.
    const existingCategoryRows = seedCategories
      ? await prisma.productCategory.findMany({
          where: { companyId: company.id, code: { in: allCategoryCodes } },
          select: { code: true },
        })
      : []

    const existingBrandRows = seedBrands
      ? await prisma.brand.findMany({
          where: { companyId: company.id, code: { in: allBrandCodes } },
          select: { code: true },
        })
      : []

    const existingCatSet = new Set(existingCategoryRows.map((r) => r.code))
    const existingBrandSet = new Set(existingBrandRows.map((r) => r.code))

    const categoriesToUpdate = seedCategories ? existingCatSet.size : 0
    const categoriesToCreate = seedCategories ? allCategoryCodes.length - categoriesToUpdate : 0
    const brandsToUpdate = seedBrands ? existingBrandSet.size : 0
    const brandsToCreate = seedBrands ? allBrandCodes.length - brandsToUpdate : 0

    if (!options.dryRun) {
      await prisma.$transaction(
        async (tx) => {
          if (seedCategories) {
            const parentIdByCode = new Map<string, bigint>()

            for (const parentDef of CATALOG_100_CATEGORIES) {
              const parent = await tx.productCategory.upsert({
                where: {
                  companyId_code: {
                    companyId: company.id,
                    code: parentDef.code,
                  },
                },
                update: {
                  parentCategoryId: null,
                  name: parentDef.name,
                  nameAr: parentDef.nameAr,
                  description: parentDef.description,
                  imageUrl: null,
                  sortOrder: parentDef.sortOrder,
                  isActive: true,
                  deletedAt: null,
                },
                create: {
                  companyId: company.id,
                  parentCategoryId: null,
                  code: parentDef.code,
                  name: parentDef.name,
                  nameAr: parentDef.nameAr,
                  description: parentDef.description,
                  imageUrl: null,
                  sortOrder: parentDef.sortOrder,
                  isActive: true,
                },
              })
              parentIdByCode.set(parentDef.code, parent.id)
            }

            for (const parentDef of CATALOG_100_CATEGORIES) {
              const parentCategoryId = parentIdByCode.get(parentDef.code)
              if (!parentCategoryId) {
                throw new Error(`Missing resolved parent ID for category "${parentDef.code}".`)
              }

              for (const leafDef of parentDef.subcategories) {
                await tx.productCategory.upsert({
                  where: {
                    companyId_code: {
                      companyId: company.id,
                      code: leafDef.code,
                    },
                  },
                  update: {
                    parentCategoryId,
                    name: leafDef.name,
                    nameAr: leafDef.nameAr,
                    description: leafDef.description,
                    imageUrl: null,
                    sortOrder: leafDef.sortOrder,
                    isActive: true,
                    deletedAt: null,
                  },
                  create: {
                    companyId: company.id,
                    parentCategoryId,
                    code: leafDef.code,
                    name: leafDef.name,
                    nameAr: leafDef.nameAr,
                    description: leafDef.description,
                    imageUrl: null,
                    sortOrder: leafDef.sortOrder,
                    isActive: true,
                  },
                })
              }
            }
          }

          if (seedBrands) {
            for (const brandDef of CATALOG_100_BRANDS) {
              await tx.brand.upsert({
                where: {
                  companyId_code: {
                    companyId: company.id,
                    code: brandDef.code,
                  },
                },
                update: {
                  name: brandDef.name,
                  nameAr: brandDef.nameAr,
                  description: brandDef.description,
                  logoUrl: null,
                  website: brandDef.website ?? null,
                  isActive: true,
                  deletedAt: null,
                },
                create: {
                  companyId: company.id,
                  code: brandDef.code,
                  name: brandDef.name,
                  nameAr: brandDef.nameAr,
                  description: brandDef.description,
                  logoUrl: null,
                  website: brandDef.website ?? null,
                  isActive: true,
                },
              })
            }
          }
        },
        { timeout: 60000 },
      )
    }

    const [activeCategoriesAfter, activeBrandsAfter] = await Promise.all([
      prisma.productCategory.count({
        where: { companyId: company.id, deletedAt: null, isActive: true },
      }),
      prisma.brand.count({
        where: { companyId: company.id, deletedAt: null, isActive: true },
      }),
    ])

    const stats: CompanySeedStats = {
      companyId: company.id.toString(),
      companyCode: company.code,
      legalName: company.legalName,
      categoriesToCreate,
      categoriesToUpdate,
      brandsToCreate,
      brandsToUpdate,
      activeCategoriesAfter,
      activeBrandsAfter,
    }
    companyStats.push(stats)

    const catVerb = options.dryRun ? 'to create / to update' : 'created / updated'
    console.log(
      `[${company.code}] ${company.legalName} | Categories: ${categoriesToCreate} / ${categoriesToUpdate} (${catVerb}) -> active: ${activeCategoriesAfter} | Brands: ${brandsToCreate} / ${brandsToUpdate} (${catVerb}) -> active: ${activeBrandsAfter}`,
    )
  }

  const durationMs = Date.now() - startedAt
  console.log('===================================================================')
  console.log(
    `${options.dryRun ? 'Dry-run preview' : 'Seed'} completed in ${(durationMs / 1000).toFixed(2)}s across ${companyStats.length} company(ies).`,
  )
  console.log('===================================================================')

  return {
    dryRun: options.dryRun,
    only: options.only,
    durationMs,
    companies: companyStats,
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isDirectExecution) {
  ;(async () => {
    try {
      const options = parseCatalogSeedArgs(process.argv.slice(2))
      await seedCatalog100(options)
    } catch (err) {
      console.error('Catalog 100 seed failed:', err)
      process.exitCode = 1
    } finally {
      try {
        const { closePrismaPool } = await import('../src/lib/db/prisma.ts')
        await closePrismaPool()
      } catch {
        // Pool was never initialized (e.g. validation or arg-parse failure)
      }
    }
  })()
}
