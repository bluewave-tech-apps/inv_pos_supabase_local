/**
 * Integration Tests: POS Terminal Active Price List Selection, Resolution & Visible Product Pricing
 * Covers:
 * - listTerminalAdminLookups filters to ACTIVE, non-archived price lists with an effective PUBLISHED version
 * - createTerminalV2 / updateTerminal validate defaultPriceListId against active effective lists
 * - PricingResolutionService resolves PosTerminal.defaultPriceListId at Rank 500 (overridden by Customer scope 700)
 * - posSalesService.lookupProductsForPOS applies active price list prices, currency, taxInclusive, and tiers
 *   to visible products and returns UNPRICED ('0.0000', hasPublishedPrice: false) without $25 dummy fallback
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'

describe('POS Terminal Active Price List & Visible Product Pricing', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let actorEmployeeId: bigint
  let branchId: bigint
  let storeId: string
  let warehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let categoryId: bigint

  let pricedProductId: bigint
  let pricedVariantId: bigint
  let pricedInvId: bigint
  let unpricedProductId: bigint
  let unpricedVariantId: bigint
  let unpricedInvId: bigint

  let activeEffectiveListId: bigint
  let draftOnlyListId: bigint
  let inactiveListId: bigint
  let archivedListId: bigint
  let futurePublishedListId: bigint
  let customerOverrideListId: bigint
  let customerId: bigint
  let terminalId: string

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })
    const currency = await prisma.currency.findFirstOrThrow({ orderBy: { id: 'asc' } })
    currencyId = currency.id

    const employee = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    actorEmployeeId = employee.id

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id

    let cat = await prisma.productCategory.findFirst({ where: { companyId } })
    if (!cat) {
      cat = await prisma.productCategory.create({
        data: {
          companyId,
          code: `CAT-PL-${suffix}`,
          name: `Test Category ${suffix}`,
          isActive: true,
        },
      })
    }
    categoryId = cat.id

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-PL-${suffix}`,
        name: `PriceList Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-PL-${suffix}`,
        name: `PriceList Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId,
        isActive: true,
      },
    })
    storeId = store.id

    const wh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-PL-${suffix}`,
        name: `PriceList WH ${suffix}`,
      },
    })
    warehouseId = wh.id

    await prisma.storeWarehouse.create({
      data: {
        storeId,
        warehouseId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
    })

    // Create 2 active inventory items
    const p1 = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PL1-${suffix}`,
        name: `Priced Coffee ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-PL1-${suffix}`,
      },
    })
    pricedProductId = p1.id
    const v1 = await prisma.productVariant.create({
      data: {
        productId: p1.id,
        companyId,
        variantCode: `VAR-PL1-${suffix}`,
        variantName: '250g Roast',
        sku: `VSKU-PL1-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    pricedVariantId = v1.id
    const i1 = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: v1.id,
        inventoryCode: `INV-PL1-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    pricedInvId = i1.id

    const p2 = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PL2-${suffix}`,
        name: `Unpriced Mug ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-PL2-${suffix}`,
      },
    })
    unpricedProductId = p2.id
    const v2 = await prisma.productVariant.create({
      data: {
        productId: p2.id,
        companyId,
        variantCode: `VAR-PL2-${suffix}`,
        variantName: 'Ceramic White',
        sku: `VSKU-PL2-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    unpricedVariantId = v2.id
    const i2 = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: v2.id,
        inventoryCode: `INV-PL2-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    unpricedInvId = i2.id

    const now = Date.now()
    const past = new Date(now - 86_400_000)
    const future = new Date(now + 86_400_000 * 7)

    // 1) Active & Effective Published Price List (create DRAFT -> insert items/tiers -> PUBLISH)
    const activePl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-ACT-${suffix}`,
        name: `Suez Active Retail ${suffix}`,
        type: 'RETAIL',
        status: 'ACTIVE',
      },
    })
    activeEffectiveListId = activePl.id
    const activeVer = await prisma.priceListVersion.create({
      data: {
        priceListId: activePl.id,
        versionNumber: 1,
        currencyId,
        status: 'DRAFT',
        effectiveFrom: past,
        taxInclusive: true,
      },
    })
    const activeItem = await prisma.priceListItem.create({
      data: {
        priceListVersionId: activeVer.id,
        productId: pricedProductId,
        productVariantId: pricedVariantId,
        unitOfMeasureId: uomId,
        unitPrice: '149.5000',
        isActive: true,
      },
    })
    await prisma.priceListQuantityTier.create({
      data: {
        priceListItemId: activeItem.id,
        tierSequence: 1,
        minQuantity: '5.0000',
        unitPrice: '130.0000',
      },
    })
    await prisma.priceListVersion.update({
      where: { id: activeVer.id },
      data: { status: 'PUBLISHED' },
    })

    // 2) Draft-only Price List (status ACTIVE, no PUBLISHED version)
    const draftPl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-DRF-${suffix}`,
        name: `Draft Only List ${suffix}`,
        type: 'RETAIL',
        status: 'ACTIVE',
      },
    })
    draftOnlyListId = draftPl.id
    await prisma.priceListVersion.create({
      data: {
        priceListId: draftPl.id,
        versionNumber: 1,
        currencyId,
        status: 'DRAFT',
        effectiveFrom: past,
      },
    })

    // 3) Inactive Price List (even with PUBLISHED version)
    const inactPl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-INA-${suffix}`,
        name: `Inactive List ${suffix}`,
        type: 'RETAIL',
        status: 'INACTIVE',
      },
    })
    inactiveListId = inactPl.id
    await prisma.priceListVersion.create({
      data: {
        priceListId: inactPl.id,
        versionNumber: 1,
        currencyId,
        status: 'PUBLISHED',
        effectiveFrom: past,
      },
    })

    // 4) Archived Price List (even with status ACTIVE + archivedAt set)
    const archPl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-ARC-${suffix}`,
        name: `Archived List ${suffix}`,
        type: 'RETAIL',
        status: 'ACTIVE',
        archivedAt: past,
      },
    })
    archivedListId = archPl.id
    await prisma.priceListVersion.create({
      data: {
        priceListId: archPl.id,
        versionNumber: 1,
        currencyId,
        status: 'PUBLISHED',
        effectiveFrom: past,
      },
    })

    // 5) Future-dated Published Price List
    const futPl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-FUT-${suffix}`,
        name: `Future List ${suffix}`,
        type: 'RETAIL',
        status: 'ACTIVE',
      },
    })
    futurePublishedListId = futPl.id
    await prisma.priceListVersion.create({
      data: {
        priceListId: futPl.id,
        versionNumber: 1,
        currencyId,
        status: 'PUBLISHED',
        effectiveFrom: future,
      },
    })

    // 6) Customer-specific Price List (Rank 700 override)
    const custPl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-CUST-${suffix}`,
        name: `VIP Customer List ${suffix}`,
        type: 'CUSTOMER',
        status: 'ACTIVE',
      },
    })
    customerOverrideListId = custPl.id
    const custVer = await prisma.priceListVersion.create({
      data: {
        priceListId: custPl.id,
        versionNumber: 1,
        currencyId,
        status: 'DRAFT',
        effectiveFrom: past,
        taxInclusive: false,
      },
    })
    await prisma.priceListItem.create({
      data: {
        priceListVersionId: custVer.id,
        productId: pricedProductId,
        productVariantId: pricedVariantId,
        unitOfMeasureId: uomId,
        unitPrice: '120.0000',
        isActive: true,
      },
    })
    await prisma.priceListVersion.update({
      where: { id: custVer.id },
      data: { status: 'PUBLISHED' },
    })

    const customer = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST-PL-${suffix}`,
        name: `VIP Buyer ${suffix}`,
        customerType: 'INDIVIDUAL',
        status: 'ACTIVE',
        individualDetails: {
          create: {
            firstName: 'VIP',
            lastName: `Buyer ${suffix}`,
          },
        },
      },
    })
    customerId = customer.id

    await prisma.priceListAssignment.create({
      data: {
        companyId,
        priceListId: customerOverrideListId,
        scopeType: 'CUSTOMER',
        targetId: customerId.toString(),
        specificityRank: 700,
        priority: 1,
        validFrom: past,
        isActive: true,
      },
    })

    const createdTerm = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: `POS-PL-${suffix}`,
        name: `PriceList Terminal ${suffix}`,
        storeId,
        defaultWarehouseId: warehouseId.toString(),
        defaultPriceListId: activeEffectiveListId.toString(),
      },
    })
    terminalId = createdTerm.id
  })

  afterAll(async () => {
    try {
      await prisma.priceListAssignment.deleteMany({
        where: { companyId, targetId: customerId?.toString() },
      })
      if (terminalId) {
        await prisma.posTerminalWarehouse.deleteMany({ where: { posTerminalId: terminalId } })
        await prisma.posTerminal.deleteMany({ where: { id: terminalId } })
      }
      const listIds = [
        activeEffectiveListId,
        draftOnlyListId,
        inactiveListId,
        archivedListId,
        futurePublishedListId,
        customerOverrideListId,
      ].filter(Boolean)
      if (listIds.length > 0) {
        // Retire/archive test price lists cleanly (published versions cannot be deleted due to immutability trigger)
        await prisma.priceList.updateMany({
          where: { id: { in: listIds } },
          data: { status: 'ARCHIVED', archivedAt: new Date() },
        })
      }
      if (customerId) {
        await prisma.customer.updateMany({
          where: { id: customerId },
          data: { status: 'INACTIVE', isActive: false, deletedAt: new Date() },
        })
      }
      if (pricedInvId || unpricedInvId) {
        await prisma.inventoryItem.deleteMany({
          where: { id: { in: [pricedInvId, unpricedInvId].filter(Boolean) } },
        })
      }
      if (warehouseId) {
        await prisma.storeWarehouse.deleteMany({ where: { warehouseId } })
        await prisma.warehouse.deleteMany({ where: { id: warehouseId } })
      }
      if (storeId) {
        await prisma.store.deleteMany({ where: { id: storeId } })
      }
      if (branchId) {
        await prisma.branch.deleteMany({ where: { id: branchId } })
      }
    } catch {
      // Ignore best-effort cleanup errors
    }
  })

  it('listTerminalAdminLookups includes only ACTIVE non-archived price lists with an effective PUBLISHED version', async () => {
    const lookups = await posTerminalService.listTerminalAdminLookups(companyId)
    const ids = new Set(lookups.priceLists.map((pl) => pl.id))

    expect(ids.has(activeEffectiveListId.toString())).toBe(true)
    expect(ids.has(draftOnlyListId.toString())).toBe(false)
    expect(ids.has(inactiveListId.toString())).toBe(false)
    expect(ids.has(archivedListId.toString())).toBe(false)
    expect(ids.has(futurePublishedListId.toString())).toBe(false)

    const activeSummary = lookups.priceLists.find((pl) => pl.id === activeEffectiveListId.toString())
    expect(activeSummary?.isEffectiveActive).toBe(true)
    expect(activeSummary?.activeVersionNumber).toBe(1)
    expect(activeSummary?.taxInclusive).toBe(true)
    expect(activeSummary?.pricedItemsCount).toBe(1)
  })

  it('rejects draft-only, inactive, archived, and future-published price lists on terminal update', async () => {
    for (const invalidId of [
      draftOnlyListId,
      inactiveListId,
      archivedListId,
      futurePublishedListId,
    ]) {
      await expect(
        posTerminalService.updateTerminal({
          companyId,
          terminalId,
          actorEmployeeId,
          data: { defaultPriceListId: invalidId.toString() },
        })
      ).rejects.toThrow(/not active or has no effective published version/i)
    }

    const detail = await posTerminalService.getTerminalDetail(terminalId, companyId)
    expect(detail.defaultPriceListId).toBe(activeEffectiveListId.toString())
    expect(detail.defaultPriceListInfo?.isEffectiveActive).toBe(true)
    expect(detail.defaultPriceListInfo?.code).toBe(`PL-ACT-${suffix}`)
  })

  it('resolves PosTerminal.defaultPriceListId at Rank 500 and allows Customer scope (700) to override', async () => {
    PricingResolutionService.clearSettingsCache()

    const terminalPrice = await PosPricingService.resolveScannedItemPrice({
      companyId: companyId.toString(),
      productId: pricedProductId.toString(),
      productVariantId: pricedVariantId.toString(),
      unitOfMeasureId: uomId.toString(),
      quantity: '1',
      posTerminalId: terminalId,
      storeId,
      branchId: branchId.toString(),
    })

    expect(terminalPrice.status).toBe('RESOLVED')
    expect(terminalPrice.priceListId).toBe(activeEffectiveListId.toString())
    expect(terminalPrice.finalUnitPrice).toBe('149.5000')
    expect(terminalPrice.appliedScope).toBe('POS_TERMINAL')

    // Customer override (Rank 700) beats Terminal Default (Rank 500)
    const customerPrice = await PosPricingService.resolveScannedItemPrice({
      companyId: companyId.toString(),
      productId: pricedProductId.toString(),
      productVariantId: pricedVariantId.toString(),
      unitOfMeasureId: uomId.toString(),
      quantity: '1',
      customerId: customerId.toString(),
      posTerminalId: terminalId,
      storeId,
      branchId: branchId.toString(),
    })

    expect(customerPrice.status).toBe('RESOLVED')
    expect(customerPrice.priceListId).toBe(customerOverrideListId.toString())
    expect(customerPrice.finalUnitPrice).toBe('120.0000')
    expect(customerPrice.appliedScope).toBe('CUSTOMER')
  })

  it('lookupProductsForPOS applies active price list values to visible products and removes $25 dummy fallback', async () => {
    const visibleDefault = await posSalesService.lookupProductsForPOS({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      search: suffix,
      posTerminalId: terminalId,
      limit: 20,
    })

    const pricedItem = visibleDefault.find((p) => p.inventoryItemId === pricedInvId.toString())
    const unpricedItem = visibleDefault.find((p) => p.inventoryItemId === unpricedInvId.toString())

    expect(pricedItem).toBeDefined()
    expect(pricedItem?.hasPublishedPrice).toBe(true)
    expect(pricedItem?.pricingStatus).toBe('RESOLVED')
    expect(pricedItem?.unitPrice).toBe('149.5000')
    expect(pricedItem?.priceListCode).toBe(`PL-ACT-${suffix}`)
    expect(pricedItem?.taxInclusive).toBe(true)
    expect(pricedItem?.appliedScope).toBe('POS_TERMINAL')
    expect(pricedItem?.quantityTiers).toHaveLength(1)
    expect(pricedItem?.quantityTiers?.[0].unitPrice).toBe('130.0000')

    // Verify unpriced item no longer receives hardcoded '25.0000'
    expect(unpricedItem).toBeDefined()
    expect(unpricedItem?.hasPublishedPrice).toBe(false)
    expect(unpricedItem?.pricingStatus).toBe('UNPRICED')
    expect(unpricedItem?.unitPrice).toBe('0.0000')
    expect(unpricedItem?.activePriceListCode).toBe(`PL-ACT-${suffix}`)

    // With VIP customer selected, visible products immediately reflect VIP pricing (120.0000)
    const visibleCustomer = await posSalesService.lookupProductsForPOS({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      search: suffix,
      posTerminalId: terminalId,
      customerId: customerId.toString(),
      limit: 20,
    })
    const customerPricedItem = visibleCustomer.find(
      (p) => p.inventoryItemId === pricedInvId.toString()
    )
    expect(customerPricedItem?.unitPrice).toBe('120.0000')
    expect(customerPricedItem?.priceListCode).toBe(`PL-CUST-${suffix}`)
    expect(customerPricedItem?.appliedScope).toBe('CUSTOMER')
  })
})
