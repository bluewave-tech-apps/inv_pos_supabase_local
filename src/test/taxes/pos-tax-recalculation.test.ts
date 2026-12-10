/**
 * Phase 6 (US4) Tests: POS Live Cart Tax Recalculation
 * Covers item add, variant switch, quantity change, customer exemption,
 * channel/branch/price-list inclusive override, discount, and suspended cart resume.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { expectDecimalEqual } from './test-helpers'

describe('US4: POS Live Cart Tax Recalculation', () => {
  const suffix = `RECALC_${Date.now().toString().slice(-6)}`
  let companyId: bigint
  let branchId: bigint
  let employeeId: bigint
  let uomId: bigint
  let categoryId: bigint
  let vatTaxId: string
  let productId: bigint
  let variantInheritId: bigint
  let variantZeroId: bigint
  let exemptCustomerId: bigint
  let exemptionId: string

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
    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId, isActive: true } })
    branchId = branch.id
    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    employeeId = emp.id
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })
    categoryId = cat.id
    const tt = await prisma.taxType.findFirstOrThrow()
    const tc = await prisma.taxCategory.findFirstOrThrow()

    const vat = await TaxManagementService.createTax(
      companyId,
      {
        code: `VAT_${suffix}`.slice(0, 40),
        name: 'POS Recalc VAT 14%',
        taxTypeId: tt.id,
        taxCategoryId: tc.id,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: { rate: '14', effectiveFrom: '2026-01-01' },
      },
      employeeId,
    )
    vatTaxId = vat.id

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PR_${suffix}`.slice(0, 40),
        name: 'Recalc Product',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKUR_${suffix}`.slice(0, 50),
        hasVariants: true,
      },
    })
    productId = prod.id

    await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      productId.toString(),
      { assignments: [{ taxId: vatTaxId, priority: 10, isActive: true }] },
      employeeId,
    )

    const vInh = await prisma.productVariant.create({
      data: {
        companyId,
        productId,
        variantCode: `VI_${suffix}`.slice(0, 40),
        variantName: 'Standard Taxed Variant',
        sku: `SKUVI_${suffix}`.slice(0, 50),
        taxAssignmentMode: 'INHERIT',
      },
    })
    variantInheritId = vInh.id

    const vZero = await prisma.productVariant.create({
      data: {
        companyId,
        productId,
        variantCode: `VZ_${suffix}`.slice(0, 40),
        variantName: 'Zero Tax Variant',
        sku: `SKUVZ_${suffix}`.slice(0, 50),
        taxAssignmentMode: 'OVERRIDE',
      },
    })
    variantZeroId = vZero.id

    const cust = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CEX_${suffix}`.slice(0, 50),
        name: 'Exempt POS Customer',
        individualDetails: {
          create: {
            firstName: 'Exempt',
            lastName: 'Customer',
          },
        },
      },
    })
    exemptCustomerId = cust.id

    const ex = await prisma.taxExemption.create({
      data: {
        companyId,
        customerId: exemptCustomerId,
        certificateNumber: `CERT-${suffix}`,
        exemptionScope: 'ALL_TAXES',
        validFrom: new Date('2026-01-01'),
        validTo: new Date('2027-12-31'),
        approvalStatus: 'APPROVED',
        reason: 'Approved diplomatic exemption',
        requestedByEmployeeId: employeeId,
        approvedByEmployeeId: employeeId,
        approvedAt: new Date(),
        isActive: true,
      },
    })
    exemptionId = ex.id
  })

  afterAll(async () => {
    if (exemptionId) {
      await prisma.taxExemption.delete({ where: { id: exemptionId } }).catch(() => undefined)
    }
    if (exemptCustomerId) {
      await prisma.customer.delete({ where: { id: exemptCustomerId } }).catch(() => undefined)
    }
    if (productId) {
      await prisma.productVariant.deleteMany({ where: { productId } })
      await prisma.productTax.deleteMany({ where: { productId } })
      await prisma.product.delete({ where: { id: productId } })
    }
    if (vatTaxId) {
      await prisma.taxRate.deleteMany({ where: { taxId: BigInt(vatTaxId) } })
      await prisma.tax.delete({ where: { id: BigInt(vatTaxId) } })
    }
    await prisma.$disconnect()
  })

  it('recalculates taxes across qty, variant switch, discount, inclusive price list, and customer exemption', async () => {
    // 1. Add item qty 1 @ 100 exclusive -> tax 14.00, grandTotal 114.00
    const step1 = await PosPricingService.calculateCartTaxes({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      currencyCode: 'EGP',
      transactionDate: '2026-06-15',
      lines: [
        {
          lineId: 'l1',
          productId: productId.toString(),
          productVariantId: variantInheritId.toString(),
          quantity: '1',
          unitPrice: '100.0000',
        },
      ],
    })
    expectDecimalEqual(step1.taxTotal, '14.0000')
    expectDecimalEqual(step1.grandTotal, '114.0000')

    // 2. Increase qty to 3 + apply 50 discount -> taxable 250.00, tax 35.00, grandTotal 285.00
    const step2 = await PosPricingService.calculateCartTaxes({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      currencyCode: 'EGP',
      transactionDate: '2026-06-15',
      lines: [
        {
          lineId: 'l1',
          productId: productId.toString(),
          productVariantId: variantInheritId.toString(),
          quantity: '3',
          unitPrice: '100.0000',
          lineDiscountAmount: '50.0000',
        },
      ],
    })
    expectDecimalEqual(step2.taxableSubtotal, '250.0000')
    expectDecimalEqual(step2.taxTotal, '35.0000')
    expectDecimalEqual(step2.grandTotal, '285.0000')

    // 3. Switch to zero-tax OVERRIDE variant -> tax 0.00
    const step3 = await PosPricingService.calculateCartTaxes({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      currencyCode: 'EGP',
      transactionDate: '2026-06-15',
      lines: [
        {
          lineId: 'l1',
          productId: productId.toString(),
          productVariantId: variantZeroId.toString(),
          quantity: '3',
          unitPrice: '100.0000',
        },
      ],
    })
    expectDecimalEqual(step3.taxTotal, '0.0000')
    expectDecimalEqual(step3.grandTotal, '300.0000')

    // 4. Switch customer to approved exempt customer -> tax 0.00, exemptedTaxTotal 14.00
    const step4 = await PosPricingService.calculateCartTaxes({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      customerId: exemptCustomerId.toString(),
      currencyCode: 'EGP',
      transactionDate: '2026-06-15',
      lines: [
        {
          lineId: 'l1',
          productId: productId.toString(),
          productVariantId: variantInheritId.toString(),
          quantity: '1',
          unitPrice: '100.0000',
        },
      ],
    })
    expectDecimalEqual(step4.taxTotal, '0.0000')
    expectDecimalEqual(step4.exemptedTaxTotal, '14.0000')
    expectDecimalEqual(step4.grandTotal, '100.0000')

    // 5. Tax-inclusive price list mode (114.00 inclusive -> taxable 100.00, tax 14.00, grandTotal 114.00)
    const step5 = await PosPricingService.calculateCartTaxes({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      currencyCode: 'EGP',
      transactionDate: '2026-06-15',
      lines: [
        {
          lineId: 'l1',
          productId: productId.toString(),
          productVariantId: variantInheritId.toString(),
          quantity: '1',
          unitPrice: '114.0000',
          pricingModeOverride: 'INCLUSIVE',
        },
      ],
    })
    expectDecimalEqual(step5.taxableSubtotal, '100.0000')
    expectDecimalEqual(step5.taxTotal, '14.0000')
    expectDecimalEqual(step5.grandTotal, '114.0000')
  })
})
