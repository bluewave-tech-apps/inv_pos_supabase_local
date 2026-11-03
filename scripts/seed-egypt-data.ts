import 'dotenv/config'
import { seedProductCategories } from './seed-product-categories.ts'
import { seedEgyptBranches } from './seed-egypt-branches.ts'
import { seedEgyptBrands } from './seed-egypt-brands.ts'
import { prisma } from '../src/lib/db/prisma.ts'

export async function runEgyptSeed() {
  console.log('===================================================================')
  console.log('🇪🇬 EGYPT ERP MASTER SEED: 100 BRANCHES, 100 BRANDS & 100+ CATEGORIES')
  console.log('===================================================================')

  const startTime = Date.now()

  // 1. Seed Product Categories
  await seedProductCategories()

  // 2. Seed Egyptian Brands
  await seedEgyptBrands()

  // 3. Seed Egyptian Branches & Addresses
  await seedEgyptBranches()

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2)

  // Verification counts
  const totalBranches = await prisma.branch.count({
    where: { company: { code: 'COMPANY-ENTERPRISE' } },
  })

  const totalCategories = await prisma.productCategory.count({
    where: { company: { code: 'COMPANY-ENTERPRISE' }, deletedAt: null },
  })

  const totalBrands = await prisma.brand.count({
    where: { company: { code: 'COMPANY-ENTERPRISE' }, deletedAt: null },
  })

  console.log('\n===================================================================')
  console.log('✅ MASTER EGYPT SEED COMPLETED SUCCESSFULLY!')
  console.log(`⏱️ Duration: ${elapsed}s`)
  console.log(`🏢 Enterprise Branches (Apex): ${totalBranches}`)
  console.log(`🏷️ Enterprise Categories (Apex): ${totalCategories}`)
  console.log(`🏷️ Enterprise Brands (Apex): ${totalBrands}`)
  console.log('===================================================================')
}

runEgyptSeed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Master seed failed:', err)
    process.exit(1)
  })
