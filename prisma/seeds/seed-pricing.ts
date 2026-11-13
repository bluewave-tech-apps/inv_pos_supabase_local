/**
 * Seed Script: Price Lists, Published Versions, Scopes & Company Pricing Settings
 * Feature: 012-price-list-engine (T093)
 */

import 'dotenv/config'
import { Prisma } from '../../src/generated/prisma/client'
import { prisma } from '../../src/lib/db/prisma'

export async function seedPricing() {
  console.log('Seeding Price Lists, Published Versions, Scopes & Pricing Settings...')

  const companies = await prisma.company.findMany({
    where: { isActive: true },
    include: { currencies: true },
    orderBy: { id: 'asc' },
  })

  const p = prisma as any

  for (const company of companies) {
    const companyId = company.id
    console.log(`\nInitializing pricing for Company [${companyId.toString()}] ${company.legalName}...`)

    // 1. Seed Pricing Settings
    const defaultCurrencyId = company.defaultCurrencyId || company.currencies[0]?.id || 1

    await p.pricingSetting.upsert({
      where: { companyId },
      create: {
        companyId,
        variantFallbackToProduct: true,
        missingPriceBehavior: 'BLOCK_SALE',
        customerGroupPricingEnabled: true,
        quantityTiersEnabled: true,
        requireCustomerChangeConfirmation: true,
        allowPriceOverride: true,
        requirePriceOverrideReason: true,
        allowZeroPrice: false,
        offlinePricingEnabled: true,
        offlinePricingTtlHours: 24,
      },
      update: {},
    })
    console.log('  ✓ Created/verified PricingSetting')

    // 2. Seed Master Retail Price List
    let retailList = await p.priceList.findFirst({
      where: { companyId, code: 'RETAIL' },
    })

    if (!retailList) {
      retailList = await p.priceList.create({
        data: {
          companyId,
          code: 'RETAIL',
          name: 'Master Retail Price List',
          description: 'Default retail consumer price catalogue across all channels and outlets',
          isTaxInclusive: false,
          isActive: true,
        },
      })
      console.log('  ✓ Created Master Retail Price List (RETAIL)')
    }

    // 3. Seed Published Version 1 for Retail
    let retailVersion = await p.priceListVersion.findFirst({
      where: { priceListId: retailList.id, versionNumber: 1 },
    })

    if (!retailVersion) {
      retailVersion = await p.priceListVersion.create({
        data: {
          priceListId: retailList.id,
          versionNumber: 1,
          currencyId: Number(defaultCurrencyId),
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          status: 'PUBLISHED',
          taxInclusive: false,
          publishedAt: new Date('2026-01-01T00:00:00Z'),
        },
      })
      console.log('  ✓ Created & Published Retail Version 1')
    }

    // 4. Seed Wholesale Price List
    let wholesaleList = await p.priceList.findFirst({
      where: { companyId, code: 'WHOLESALE' },
    })

    if (!wholesaleList) {
      wholesaleList = await p.priceList.create({
        data: {
          companyId,
          code: 'WHOLESALE',
          name: 'B2B Wholesale Price List',
          description: 'Tiered volume pricing catalogue for distributor and B2B accounts',
          isTaxInclusive: false,
          isActive: true,
        },
      })
      console.log('  ✓ Created B2B Wholesale Price List (WHOLESALE)')
    }

    // 5. Seed Published Version 1 for Wholesale
    let wholesaleVersion = await p.priceListVersion.findFirst({
      where: { priceListId: wholesaleList.id, versionNumber: 1 },
    })

    if (!wholesaleVersion) {
      wholesaleVersion = await p.priceListVersion.create({
        data: {
          priceListId: wholesaleList.id,
          versionNumber: 1,
          currencyId: Number(defaultCurrencyId),
          effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          status: 'PUBLISHED',
          taxInclusive: false,
          publishedAt: new Date('2026-01-01T00:00:00Z'),
        },
      })
      console.log('  ✓ Created & Published Wholesale Version 1')
    }

    // 6. Seed Items from Catalog
    const products = await p.product.findMany({
      where: { companyId },
      include: { variants: true },
      take: 10,
    })

    for (const prod of products) {
      // Retail Item
      const existingRetailItem = await p.priceListItem.findFirst({
        where: {
          priceListVersionId: retailVersion.id,
          productId: prod.id,
          productVariantId: null,
        },
      })

      if (!existingRetailItem) {
        await p.priceListItem.create({
          data: {
            priceListVersionId: retailVersion.id,
            productId: prod.id,
            unitOfMeasureId: BigInt(1),
            unitPrice: new Prisma.Decimal('100.0000'),
            isActive: true,
          },
        })
      }

      // Wholesale Item with Quantity Tiers
      const existingWholesaleItem = await p.priceListItem.findFirst({
        where: {
          priceListVersionId: wholesaleVersion.id,
          productId: prod.id,
          productVariantId: null,
        },
      })

      if (!existingWholesaleItem) {
        const item = await p.priceListItem.create({
          data: {
            priceListVersionId: wholesaleVersion.id,
            productId: prod.id,
            unitOfMeasureId: BigInt(1),
            unitPrice: new Prisma.Decimal('85.0000'),
            isActive: true,
            quantityTiers: {
              create: [
                {
                  minQuantity: new Prisma.Decimal('10.0000'),
                  maxQuantity: new Prisma.Decimal('50.0000'),
                  unitPrice: new Prisma.Decimal('75.0000'),
                },
                {
                  minQuantity: new Prisma.Decimal('50.0000'),
                  unitPrice: new Prisma.Decimal('65.0000'),
                },
              ],
            },
          },
        })
      }
    }
    console.log(`  ✓ Seeded price items and tiers for ${products.length} products`)

    // 7. Seed Scope Assignments
    // Retail -> COMPANY (Rank 100, Priority 1)
    const existingCompanyAssignment = await p.priceListAssignment.findFirst({
      where: {
        companyId,
        priceListId: retailList.id,
        scopeType: 'COMPANY',
      },
    })

    if (!existingCompanyAssignment) {
      await p.priceListAssignment.create({
        data: {
          companyId,
          priceListId: retailList.id,
          scopeType: 'COMPANY',
          scopeEntityId: companyId,
          specificityRank: 100,
          priority: 1,
          validFrom: new Date('2026-01-01T00:00:00Z'),
          isActive: true,
        },
      })
      console.log('  ✓ Assigned RETAIL to COMPANY scope (Rank 100)')
    }

    // Wholesale -> SALES_CHANNEL: WHOLESALE (Rank 200, Priority 1)
    const existingChannelAssignment = await p.priceListAssignment.findFirst({
      where: {
        companyId,
        priceListId: wholesaleList.id,
        scopeType: 'SALES_CHANNEL',
      },
    })

    if (!existingChannelAssignment) {
      await p.priceListAssignment.create({
        data: {
          companyId,
          priceListId: wholesaleList.id,
          scopeType: 'SALES_CHANNEL',
          scopeEntityCode: 'WHOLESALE',
          specificityRank: 200,
          priority: 1,
          validFrom: new Date('2026-01-01T00:00:00Z'),
          isActive: true,
        },
      })
      console.log('  ✓ Assigned WHOLESALE to SALES_CHANNEL scope (Rank 200)')
    }
  }

  console.log('\n✓ Pricing Seed script completed successfully.')
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed-pricing.ts')) {
  seedPricing()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to seed pricing:', err)
      process.exit(1)
    })
}
