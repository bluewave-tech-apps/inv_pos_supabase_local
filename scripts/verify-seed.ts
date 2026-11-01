import 'dotenv/config'
import { seedFoundation } from './seed-foundation.ts'
import { prisma } from '../src/lib/db/prisma.ts'

async function verifySeedIdempotency() {
  console.log('--- Verifying Seed Script Idempotency ---')

  // Run seed pass 1
  console.log('\n[Pass 1]: Executing seed...')
  await seedFoundation()
  const countriesCount1 = await prisma.country.count()
  const currenciesCount1 = await prisma.currency.count()
  const unitsCount1 = await prisma.unitOfMeasure.count()

  // Run seed pass 2
  console.log('\n[Pass 2]: Executing second seed run to test idempotency...')
  await seedFoundation()
  const countriesCount2 = await prisma.country.count()
  const currenciesCount2 = await prisma.currency.count()
  const unitsCount2 = await prisma.unitOfMeasure.count()

  if (
    countriesCount1 === countriesCount2 &&
    currenciesCount1 === currenciesCount2 &&
    unitsCount1 === unitsCount2
  ) {
    console.log('\n✅ PASS: Seed script is 100% idempotent!')
    console.log(`Countries: ${countriesCount1}, Currencies: ${currenciesCount1}, Units: ${unitsCount1}`)
  } else {
    console.error('\n❌ FAIL: Seed counts changed on second run!')
    process.exit(1)
  }
}

verifySeedIdempotency()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed verification failed:', err)
    process.exit(1)
  })

