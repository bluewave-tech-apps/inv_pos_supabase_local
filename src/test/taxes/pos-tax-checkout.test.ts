/**
 * Phase 6 (US4) Integration Tests: POS Authoritative Tax Checkout, Tamper Resistance,
 * Inclusive/Exclusive Checkout, Idempotency, Locked Snapshots, and Rate-Change Immutability.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { expectDecimalEqual } from './test-helpers'

describe('US4: POS Authoritative Tax Checkout & Immutable Snapshots', () => {
  const stockEngine = new StockPostingEngine()
  const suffix = `POSTAX_${Date.now().toString().slice(-6)}`

  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let cashierEmployeeId: bigint
  let uomId: bigint
  let vatTaxId: string
  let vatRateId: string
  let productId: bigint
  let invItemId: bigint
  let terminalId: string
  let sessionId: string

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: {
        isActive: true,
        productCategories: { some: {} },
        branches: { some: { isActive: true, employees: { some: { status: 'ACTIVE' } } } },
      },
      orderBy: { id: 'asc' },
    })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow({
      where: { code: { notIn: ['TRANSIT', 'RETURNS', 'QUARANTINE'] } },
    })
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    })
    const tt = await prisma.taxType.findFirstOrThrow()
    const tc = await prisma.taxCategory.findFirstOrThrow()
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-${suffix}`.slice(0, 30),
        name: `POS Tax Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchId = branch.id

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-${suffix}`.slice(0, 30),
        name: `POS Tax Store ${suffix}`,
        currencyId: company.defaultCurrencyId || 1,
        phone: '+201000000199',
        email: `${suffix}@store.local`,
      },
    })

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-${suffix}`.slice(0, 30),
        name: `POS Tax WH ${suffix}`,
      },
    })
    warehouseId = warehouse.id

    await prisma.storeWarehouse.create({
      data: {
        storeId: store.id,
        warehouseId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        priority: 1,
        isActive: true,
      },
    })

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    })
    cashierEmployeeId = emp.id

    const vat = await TaxManagementService.createTax(
      companyId,
      {
        code: `VAT14_${suffix}`.slice(0, 40),
        name: 'POS 14% VAT',
        taxTypeId: tt.id,
        taxCategoryId: tc.id,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: {
          rate: '14',
          effectiveFrom: '2026-01-01',
        },
      },
      cashierEmployeeId,
    )
    vatTaxId = vat.id
    const rates = await TaxManagementService.listTaxRates(companyId, vatTaxId)
    vatRateId = rates[0].id

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-${suffix}`.slice(0, 40),
        name: `POS Tax Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-${suffix}`.slice(0, 50),
      },
    })
    productId = prod.id

    await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      productId.toString(),
      { assignments: [{ taxId: vatTaxId, priority: 10, isActive: true }] },
      cashierEmployeeId,
    )

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        companyId,
        variantCode: `VAR-${suffix}`.slice(0, 40),
        variantName: 'Default',
        sku: `VSKU-${suffix}`.slice(0, 50),
        baseUomId: uomId,
        isActive: true,
      },
    })

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-${suffix}`.slice(0, 40),
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    invItemId = inv.id

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `SEED-${suffix}`,
        idempotencyKey: `SEED-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: invItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '50.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      cashierEmployeeId.toString(),
    )

    const terminal = await posTerminalService.createTerminal({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      storeId: store.id,
      defaultWarehouseId: warehouseId.toString(),
      code: `TM-${suffix}`.slice(0, 30),
      name: `POS Tax Terminal ${suffix}`,
      isActive: true,
    })
    terminalId = terminal.id

    const session = await prisma.posSession.create({
      data: {
        companyId,
        terminalId,
        cashierEmployeeId,
        openingFloat: 100.0,
        expectedCash: 100.0,
        status: 'OPEN',
      },
    })
    sessionId = session.id.toString()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('ignores tampered client tax values, persists locked transaction_line_taxes, replays idempotently, and remains immutable after rate change', async () => {
    const idempotencyKey = `CHK-TAMPER-${suffix}`

    const result = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: null,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey,
        items: [
          {
            inventoryItemId: invItemId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            // Tampered client tax values MUST be ignored!
            taxRatePercent: '99.00',
            taxAmount: '999.0000',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '228.0000' }],
      },
      cashierEmployeeId.toString(),
    )

    // Authoritative 14% VAT on 200.00 = 28.00, Grand Total = 228.00
    expect(result.success).toBe(true)
    expectDecimalEqual(result.taxAmount, '28.0000')
    expectDecimalEqual(result.totalAmount, '228.0000')

    const invoice = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(result.invoiceId) },
      include: {
        lines: {
          include: { lineTaxes: true },
        },
      },
    })
    expectDecimalEqual(invoice.taxAmount.toString(), '28.0000')
    expect(invoice.lines).toHaveLength(1)
    expectDecimalEqual(invoice.lines[0].taxableAmount.toString(), '200.0000')
    expectDecimalEqual(invoice.lines[0].taxRateEffective.toString(), '14.000000')
    expect(invoice.lines[0].lineTaxes).toHaveLength(1)
    expect(invoice.lines[0].lineTaxes[0].isLocked).toBe(true)
    expectDecimalEqual(invoice.lines[0].lineTaxes[0].appliedRate.toString(), '14.000000')
    expectDecimalEqual(invoice.lines[0].lineTaxes[0].taxAmount.toString(), '28.0000')

    // Locked snapshot mutation must fail at DB trigger level
    await expect(
      prisma.transactionLineTax.update({
        where: { id: invoice.lines[0].lineTaxes[0].id },
        data: { taxAmount: '99.0000' },
      }),
    ).rejects.toThrow(/Locked tax snapshot/i)

    // Duplicate checkout with same idempotencyKey replays safely
    const replay = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: null,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey,
        items: [
          {
            inventoryItemId: invItemId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxRatePercent: '99.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '228.0000' }],
      },
      cashierEmployeeId.toString(),
    )
    expect(replay.isIdempotentReplay).toBe(true)
    expect(replay.invoiceId).toBe(result.invoiceId)

    // Update tax rate to 18% -> historical posted invoice snapshots MUST remain 14% / 28.00
    await TaxManagementService.updateTaxRate(
      companyId,
      vatRateId,
      { effectiveTo: '2026-12-01' },
      cashierEmployeeId,
    )
    await TaxManagementService.createTaxRate(
      companyId,
      {
        taxId: vatTaxId,
        rate: '18',
        effectiveFrom: '2026-12-01',
      },
      cashierEmployeeId,
    )

    const historicalCheck = await prisma.transactionLineTax.findMany({
      where: { salesInvoiceLineId: invoice.lines[0].id },
    })
    expectDecimalEqual(historicalCheck[0].appliedRate.toString(), '14.000000')
    expectDecimalEqual(historicalCheck[0].taxAmount.toString(), '28.0000')
  })
})
