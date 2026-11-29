import 'dotenv/config'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
const pool = new pg.Pool({ connectionString })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

export async function seedFoundation() {
  console.log('Seeding Foundation Reference Data...')

  // 1. Countries
  const countriesData = [
    { iso2: 'EG', iso3: 'EGY', name: 'Egypt', phoneCode: '+20' },
    { iso2: 'AE', iso3: 'ARE', name: 'United Arab Emirates', phoneCode: '+971' },
    { iso2: 'SA', iso3: 'SAU', name: 'Saudi Arabia', phoneCode: '+966' },
    { iso2: 'US', iso3: 'USA', name: 'United States', phoneCode: '+1' },
    { iso2: 'DE', iso3: 'DEU', name: 'Germany', phoneCode: '+49' },
    { iso2: 'GB', iso3: 'GBR', name: 'United Kingdom', phoneCode: '+44' },
    { iso2: 'KW', iso3: 'KWT', name: 'Kuwait', phoneCode: '+965' },
    { iso2: 'JP', iso3: 'JPN', name: 'Japan', phoneCode: '+81' },
  ]

  for (const c of countriesData) {
    await prisma.country.upsert({
      where: { iso2: c.iso2 },
      update: { name: c.name, iso3: c.iso3, phoneCode: c.phoneCode },
      create: c,
    })
  }
  console.log(`✓ Seeded ${countriesData.length} Countries`)

  // 2. Currencies
  const currenciesData = [
    { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', decimalPlaces: 2 },
    { code: 'USD', name: 'US Dollar', symbol: '$', decimalPlaces: 2 },
    { code: 'EUR', name: 'Euro', symbol: '€', decimalPlaces: 2 },
    { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', decimalPlaces: 2 },
    { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', decimalPlaces: 2 },
    { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD', decimalPlaces: 3 },
    { code: 'GBP', name: 'British Pound', symbol: '£', decimalPlaces: 2 },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimalPlaces: 0 },
  ]

  for (const cur of currenciesData) {
    await prisma.currency.upsert({
      where: { code: cur.code },
      update: { name: cur.name, symbol: cur.symbol, decimalPlaces: cur.decimalPlaces },
      create: cur,
    })
  }
  console.log(`✓ Seeded ${currenciesData.length} Currencies`)

  // 3. Address Types
  const addressTypesData = [
    { code: 'HEAD_OFFICE', name: 'Head Office Address' },
    { code: 'BRANCH', name: 'Branch Operating Address' },
    { code: 'WAREHOUSE', name: 'Warehouse Facility Address' },
    { code: 'BILLING', name: 'Billing Address' },
    { code: 'SHIPPING', name: 'Shipping Address' },
    { code: 'OTHER', name: 'Other Address' },
  ]

  for (const at of addressTypesData) {
    await prisma.addressType.upsert({
      where: { code: at.code },
      update: { name: at.name },
      create: at,
    })
  }
  console.log(`✓ Seeded ${addressTypesData.length} Address Types`)

  // 4. Branch Types
  const branchTypesData = [
    { code: 'HEAD_OFFICE', name: 'Corporate Headquarters' },
    { code: 'RETAIL', name: 'Retail Store' },
    { code: 'DISTRIBUTION', name: 'Regional Distribution Center' },
    { code: 'SHOWROOM', name: 'Commercial Showroom' },
    { code: 'SERVICE_CENTER', name: 'Customer Service Center' },
  ]

  for (const bt of branchTypesData) {
    await prisma.branchType.upsert({
      where: { code: bt.code },
      update: { name: bt.name },
      create: bt,
    })
  }
  console.log(`✓ Seeded ${branchTypesData.length} Branch Types`)

  // 5. Business Activities
  const businessActivitiesData = [
    { code: 'WHOLESALE_TRADE', name: 'Wholesale Trade & Distribution' },
    { code: 'RETAIL_TRADE', name: 'Retail Store Operations' },
    { code: 'MANUFACTURING', name: 'Light Industrial & Manufacturing' },
    { code: 'LOGISTICS_WAREHOUSING', name: 'Warehousing & Freight Services' },
    { code: 'E_COMMERCE', name: 'Electronic Commerce Fulfillment' },
  ]

  for (const ba of businessActivitiesData) {
    await prisma.businessActivity.upsert({
      where: { code: ba.code },
      update: { name: ba.name },
      create: ba,
    })
  }
  console.log(`✓ Seeded ${businessActivitiesData.length} Business Activities`)

  // 6. Warehouse Types & Statuses
  const warehouseTypesData = [
    { code: 'MAIN', name: 'Primary Central Warehouse' },
    { code: 'BRANCH', name: 'Branch Storage Warehouse' },
    { code: 'DISTRIBUTION_CENTER', name: 'Regional Distribution Hub' },
    { code: 'TRANSIT', name: 'In-Transit Storage' },
    { code: 'RETURNS', name: 'Returns Processing Facility' },
    { code: 'QUARANTINE', name: 'Inspection & Quarantine Depot' },
    { code: 'COLD_STORAGE', name: 'Cold & Freezer Storage' },
  ]

  for (const wt of warehouseTypesData) {
    await prisma.warehouseType.upsert({
      where: { code: wt.code },
      update: { name: wt.name },
      create: wt,
    })
  }

  const warehouseStatusesData = [
    { code: 'DRAFT', name: 'Draft / Setup', isActive: true },
    { code: 'ACTIVE', name: 'Active Operational', isActive: true },
    { code: 'INACTIVE', name: 'Temporarily Inactive', isActive: true },
    { code: 'CLOSED', name: 'Permanently Closed', isActive: false },
    { code: 'DELETED', name: 'Deleted', isActive: false },
  ]

  for (const ws of warehouseStatusesData) {
    await prisma.warehouseStatus.upsert({
      where: { code: ws.code },
      update: { name: ws.name, isActive: ws.isActive },
      create: ws,
    })
  }
  console.log(`✓ Seeded Warehouse Types and Statuses`)

  // 7. Warehouse Zone Types & Location Types
  const zoneTypesData = [
    { code: 'GENERAL', name: 'General Storage Zone' },
    { code: 'RECEIVING', name: 'Inbound Receiving Zone' },
    { code: 'SHIPPING', name: 'Outbound Staging & Shipping' },
    { code: 'COLD', name: 'Cold Storage Zone' },
    { code: 'RETURNS', name: 'Returned Goods Zone' },
    { code: 'QUARANTINE', name: 'Quarantine & Inspection Zone' },
  ]

  for (const zt of zoneTypesData) {
    await prisma.warehouseZoneType.upsert({
      where: { code: zt.code },
      update: { name: zt.name },
      create: zt,
    })
  }

  const locationTypesData = [
    { code: 'RECEIVING', name: 'Receiving Dock / Area' },
    { code: 'SHIPPING', name: 'Shipping Bay' },
    { code: 'STAGING', name: 'Staging Floor' },
    { code: 'AISLE', name: 'Aisle' },
    { code: 'RACK', name: 'Storage Rack' },
    { code: 'SHELF', name: 'Rack Shelf Level' },
    { code: 'BIN', name: 'Pickable Bin' },
    { code: 'PALLET', name: 'Pallet Floor Position' },
    { code: 'FLOOR', name: 'Bulk Floor Space' },
  ]

  for (const lt of locationTypesData) {
    await prisma.locationType.upsert({
      where: { code: lt.code },
      update: { name: lt.name },
      create: lt,
    })
  }
  console.log(`✓ Seeded Zone Types and Location Types`)

  // 8. Storage Conditions
  const storageConditionsData = [
    { code: 'AMBIENT', name: 'Ambient Temperature (15°C - 25°C)' },
    { code: 'CHILLED', name: 'Refrigerated Chilled (2°C - 8°C)' },
    { code: 'FROZEN', name: 'Deep Frozen (-18°C or below)' },
    { code: 'DRY', name: 'Dry Storage (< 60% Humidity)' },
    { code: 'HUMIDITY_CONTROLLED', name: 'Climate & Humidity Controlled' },
  ]

  for (const sc of storageConditionsData) {
    await prisma.storageCondition.upsert({
      where: { code: sc.code },
      update: { name: sc.name },
      create: sc,
    })
  }
  console.log(`✓ Seeded ${storageConditionsData.length} Storage Conditions`)

  // 9. Unit Categories & Units of Measure
  const unitCategoriesData = [
    {
      code: 'COUNT',
      name: 'Item Discrete Count',
      baseUnit: { code: 'PCS', name: 'Piece', symbol: 'pcs', decimalPlaces: 0 },
      derivedUnits: [
        { code: 'DOZEN', name: 'Dozen (12 pcs)', symbol: 'dz', factorToBase: 12.0, decimalPlaces: 0 },
      ],
    },
    {
      code: 'MASS',
      name: 'Mass & Weight',
      baseUnit: { code: 'KG', name: 'Kilogram', symbol: 'kg', decimalPlaces: 3 },
      derivedUnits: [
        { code: 'G', name: 'Gram', symbol: 'g', factorToBase: 0.001, decimalPlaces: 3 },
        { code: 'MG', name: 'Milligram', symbol: 'mg', factorToBase: 0.000001, decimalPlaces: 3 },
        { code: 'TON', name: 'Metric Ton', symbol: 't', factorToBase: 1000.0, decimalPlaces: 3 },
      ],
    },
    {
      code: 'LENGTH',
      name: 'Length & Distance',
      baseUnit: { code: 'M', name: 'Meter', symbol: 'm', decimalPlaces: 3 },
      derivedUnits: [
        { code: 'CM', name: 'Centimeter', symbol: 'cm', factorToBase: 0.01, decimalPlaces: 2 },
        { code: 'MM', name: 'Millimeter', symbol: 'mm', factorToBase: 0.001, decimalPlaces: 2 },
        { code: 'KM', name: 'Kilometer', symbol: 'km', factorToBase: 1000.0, decimalPlaces: 3 },
      ],
    },
    {
      code: 'VOLUME',
      name: 'Liquid & Solid Volume',
      baseUnit: { code: 'L', name: 'Liter', symbol: 'L', decimalPlaces: 3 },
      derivedUnits: [
        { code: 'ML', name: 'Milliliter', symbol: 'mL', factorToBase: 0.001, decimalPlaces: 3 },
        { code: 'M3', name: 'Cubic Meter', symbol: 'm³', factorToBase: 1000.0, decimalPlaces: 3 },
      ],
    },
    {
      code: 'AREA',
      name: 'Surface Area',
      baseUnit: { code: 'M2', name: 'Square Meter', symbol: 'm²', decimalPlaces: 2 },
      derivedUnits: [
        { code: 'CM2', name: 'Square Centimeter', symbol: 'cm²', factorToBase: 0.0001, decimalPlaces: 2 },
      ],
    },
    {
      code: 'TIME',
      name: 'Time Duration',
      baseUnit: { code: 'SEC', name: 'Second', symbol: 's', decimalPlaces: 0 },
      derivedUnits: [
        { code: 'MIN', name: 'Minute', symbol: 'min', factorToBase: 60.0, decimalPlaces: 0 },
        { code: 'HR', name: 'Hour', symbol: 'h', factorToBase: 3600.0, decimalPlaces: 0 },
        { code: 'DAY', name: 'Day', symbol: 'd', factorToBase: 86400.0, decimalPlaces: 0 },
      ],
    },
  ]

  for (const cat of unitCategoriesData) {
    const category = await prisma.unitCategory.upsert({
      where: { code: cat.code },
      update: { name: cat.name },
      create: { code: cat.code, name: cat.name },
    })

    // Upsert Base Unit first (factor 1.0)
    await prisma.unitOfMeasure.upsert({
      where: { code: cat.baseUnit.code },
      update: {
        name: cat.baseUnit.name,
        symbol: cat.baseUnit.symbol,
        isBaseUnit: true,
        factorToBase: 1.0,
        decimalPlaces: cat.baseUnit.decimalPlaces,
      },
      create: {
        categoryId: category.id,
        code: cat.baseUnit.code,
        name: cat.baseUnit.name,
        symbol: cat.baseUnit.symbol,
        isBaseUnit: true,
        factorToBase: 1.0,
        decimalPlaces: cat.baseUnit.decimalPlaces,
      },
    })

    // Upsert Derived Units
    for (const d of cat.derivedUnits) {
      await prisma.unitOfMeasure.upsert({
        where: { code: d.code },
        update: {
          name: d.name,
          symbol: d.symbol,
          isBaseUnit: false,
          factorToBase: d.factorToBase,
          decimalPlaces: d.decimalPlaces,
        },
        create: {
          categoryId: category.id,
          code: d.code,
          name: d.name,
          symbol: d.symbol,
          isBaseUnit: false,
          factorToBase: d.factorToBase,
          decimalPlaces: d.decimalPlaces,
        },
      })
    }
  }
  console.log(`✓ Seeded Unit Categories and Base/Derived Units`)

  // 10. Tax Types & Tax Categories
  const taxTypesData = [
    { code: 'VAT', name: 'Value Added Tax (VAT)' },
    { code: 'SALES_TAX', name: 'Sales Tax' },
    { code: 'WITHHOLDING_TAX', name: 'Withholding Tax' },
    { code: 'EXCISE_TAX', name: 'Excise Tax' },
    { code: 'CUSTOMS_DUTY', name: 'Customs Duty Tariff' },
  ]

  for (const tt of taxTypesData) {
    await prisma.taxType.upsert({
      where: { code: tt.code },
      update: { name: tt.name },
      create: tt,
    })
  }

  const taxCategoriesData = [
    { code: 'STANDARD', name: 'Standard Rated Tax' },
    { code: 'ZERO_RATED', name: 'Zero-Rated (0%)' },
    { code: 'EXEMPT', name: 'Tax Exempt' },
    { code: 'OUT_OF_SCOPE', name: 'Out of Tax Scope' },
  ]

  for (const tc of taxCategoriesData) {
    await prisma.taxCategory.upsert({
      where: { code: tc.code },
      update: { name: tc.name },
      create: tc,
    })
  }
  console.log(`✓ Seeded Tax Types and Tax Categories`)

  // 11. Initial Tax Jurisdiction
  const egCountry = await prisma.country.findUniqueOrThrow({ where: { iso2: 'EG' } })
  await prisma.taxJurisdiction.upsert({
    where: {
      countryId_code: {
        countryId: egCountry.id,
        code: 'EGY-ETA',
      },
    },
    update: { name: 'Egyptian Tax Authority' },
    create: {
      countryId: egCountry.id,
      code: 'EGY-ETA',
      name: 'Egyptian Tax Authority',
    },
  })
  console.log(`✓ Seeded Tax Jurisdiction`)

  // 12. Enterprise Company Profile & Primary Branch
  const egpCurrency = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
  const wholesaleAct = await prisma.businessActivity.findUniqueOrThrow({ where: { code: 'WHOLESALE_TRADE' } })
  const hqBranchType = await prisma.branchType.findUniqueOrThrow({ where: { code: 'HEAD_OFFICE' } })
  const mainWhType = await prisma.warehouseType.findUniqueOrThrow({ where: { code: 'MAIN' } })
  const activeWhStatus = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'ACTIVE' } })

  const company = await prisma.company.upsert({
    where: { code: 'COMPANY-ENTERPRISE' },
    update: {
      legalName: 'Apex Inventory Solutions S.A.E.',
      commercialName: 'Apex Inventory',
      countryId: egCountry.id,
      defaultCurrencyId: egpCurrency.id,
    },
    create: {
      code: 'COMPANY-ENTERPRISE',
      legalName: 'Apex Inventory Solutions S.A.E.',
      commercialName: 'Apex Inventory',
      taxNumber: '100-200-300',
      registrationNumber: 'CR-987654',
      countryId: egCountry.id,
      defaultCurrencyId: egpCurrency.id,
      email: 'finance@apex-inventory.com',
      phone: '+20 2 2500 0000',
    },
  })

  // Primary Business Activity
  await prisma.companyBusinessActivity.upsert({
    where: {
      companyId_businessActivityId: {
        companyId: company.id,
        businessActivityId: wholesaleAct.id,
      },
    },
    update: { isPrimary: true },
    create: {
      companyId: company.id,
      businessActivityId: wholesaleAct.id,
      isPrimary: true,
    },
  })

  // Head Office Branch
  const branch = await prisma.branch.upsert({
    where: {
      companyId_branchCode: {
        companyId: company.id,
        branchCode: 'HQ-CAIRO',
      },
    },
    update: { name: 'Cairo Headquarters' },
    create: {
      companyId: company.id,
      branchCode: 'HQ-CAIRO',
      name: 'Cairo Headquarters',
      branchTypeId: hqBranchType.id,
      email: 'cairo-hq@apex-inventory.com',
      phone: '+20 2 2500 1111',
    },
  })

  // Main Warehouse
  const existingMainWh = await prisma.warehouse.findFirst({
    where: {
      branchId: branch.id,
      warehouseCode: 'WH-CENTRAL-01',
      deletedAt: null,
    },
  })
  if (existingMainWh) {
    await prisma.warehouse.update({
      where: { id: existingMainWh.id },
      data: { name: 'Central Logistics Hub' },
    })
  } else {
    await prisma.warehouse.create({
      data: {
        branchId: branch.id,
        warehouseCode: 'WH-CENTRAL-01',
        name: 'Central Logistics Hub',
        warehouseTypeId: mainWhType.id,
        warehouseStatusId: activeWhStatus.id,
        description: 'Primary automated logistics and pallet distribution warehouse',
        allowNegativeStock: false,
      },
    })
  }

  console.log(`✓ Seeded Enterprise Profile, Primary Branch, and Central Warehouse`)
  console.log('🎉 Foundation database seeding completed successfully!')
}

// Execute if run directly via node
if (process.argv[1]?.endsWith('seed-foundation.ts') || process.argv[1]?.endsWith('seed-foundation.js')) {
  seedFoundation()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seeding failed:', err)
      pool.end()
      process.exit(1)
    })
}
