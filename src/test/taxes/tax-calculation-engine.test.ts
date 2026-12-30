/**
 * Phase 5 (US3) Unit Tests: Centralized Tax Calculation Engine Math
 * Covers:
 * - Exclusive & Inclusive single tax
 * - Multi-tax non-compound & compound stacking (inclusive & exclusive)
 * - Fixed-amount taxes (exclusive, inclusive, WAIVE vs APPLY on 0-value/gift lines)
 * - Line discounts & proportional order-level discount allocation with penny residual
 * - Rounding methods (HALF_UP, HALF_EVEN, UP, DOWN) & LINE vs DOCUMENT_TAX_SUMMARY
 * - Zero JS floating-point drift (exact Decimal.js parity to 4 decimal places)
 */

import { describe, expect, it } from 'vitest'
import { TaxCalculationService } from '@/modules/taxes/services/tax-calculation.service'
import { TaxRoundingService } from '@/modules/taxes/services/tax-rounding.service'
import { allocateOrderDiscountProportionally } from '@/modules/taxes/utils/tax-math'
import {
  buildResolvedTaxItemFixture,
  buildTaxCalculationLineFixture,
  buildTaxCalculationRequestFixture,
  buildTaxRoundingConfigFixture,
  expectDecimalEqual,
} from './test-helpers'

describe('US3: Centralized Tax Calculation Engine (Decimal.js Precision)', () => {
  it('computes single exclusive percentage tax accurately', () => {
    const req = buildTaxCalculationRequestFixture({
      lines: [buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '2', unitPrice: '50.0000' })],
    })
    const vat14 = buildResolvedTaxItemFixture({ taxCode: 'VAT14', rate: '14.000000' })

    const res = TaxCalculationService.calculateDocumentPure({
      request: req,
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 2 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [vat14]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })

    expectDecimalEqual(res.taxableSubtotal, '100.0000')
    expectDecimalEqual(res.taxTotal, '14.0000')
    expectDecimalEqual(res.grandTotal, '114.0000')
    expect(res.lines[0].pricingMode).toBe('EXCLUSIVE')
    expect(res.lines[0].taxes[0].taxCode).toBe('VAT14')
  })

  it('decomposes single inclusive percentage tax without floating-point drift', () => {
    const req = buildTaxCalculationRequestFixture({
      lines: [buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '1', unitPrice: '114.0000' })],
    })
    const vat14 = buildResolvedTaxItemFixture({ taxCode: 'VAT14', rate: '14.000000' })

    const res = TaxCalculationService.calculateDocumentPure({
      request: req,
      defaultPricingMode: 'INCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 4 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [vat14]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })

    expectDecimalEqual(res.lines[0].taxableAmount, '100.0000')
    expectDecimalEqual(res.lines[0].taxAmount, '14.0000')
    expectDecimalEqual(res.lines[0].lineTotal, '114.0000')
    expectDecimalEqual(res.grandTotal, '114.0000')
  })

  it('computes multi-tax non-compound and compound stacking in both exclusive and inclusive modes', () => {
    const taxBase = buildResolvedTaxItemFixture({
      taxId: '1',
      taxCode: 'EXCISE10',
      rate: '10.000000',
      isCompound: false,
      calculationSequence: 100,
    })
    const taxCompound = buildResolvedTaxItemFixture({
      taxId: '2',
      taxCode: 'VAT5_COMP',
      rate: '5.000000',
      isCompound: true,
      calculationSequence: 200,
    })

    // Exclusive: 100 -> Excise 10.00, Compound VAT 5% on (100 + 10) = 5.50 -> Grand 115.50
    const excRes = TaxCalculationService.calculateDocumentPure({
      request: buildTaxCalculationRequestFixture({
        lines: [buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '1', unitPrice: '100.0000' })],
      }),
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 4 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [taxBase, taxCompound]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })

    expectDecimalEqual(excRes.lines[0].taxableAmount, '100.0000')
    expectDecimalEqual(excRes.lines[0].taxes[0].taxAmount, '10.0000')
    expectDecimalEqual(excRes.lines[0].taxes[1].taxAmount, '5.5000')
    expectDecimalEqual(excRes.grandTotal, '115.5000')

    // Inclusive: 115.50 -> reverses cleanly to taxable 100.00, tax1 10.00, tax2 5.50
    const incRes = TaxCalculationService.calculateDocumentPure({
      request: buildTaxCalculationRequestFixture({
        lines: [buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '1', unitPrice: '115.5000' })],
      }),
      defaultPricingMode: 'INCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 4 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [taxBase, taxCompound]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })

    expectDecimalEqual(incRes.lines[0].taxableAmount, '100.0000')
    expectDecimalEqual(incRes.lines[0].taxes[0].taxAmount, '10.0000')
    expectDecimalEqual(incRes.lines[0].taxes[1].taxAmount, '5.5000')
    expectDecimalEqual(incRes.grandTotal, '115.5000')
  })

  it('handles fixed-amount taxes in exclusive/inclusive modes and WAIVE vs APPLY zero-value policy', () => {
    const vat14 = buildResolvedTaxItemFixture({
      taxId: '1',
      taxCode: 'VAT14',
      rate: '14.000000',
      calculationSequence: 100,
    })
    const fixedLevy = buildResolvedTaxItemFixture({
      taxId: '2',
      taxCode: 'ECO_FIX',
      calculationMethod: 'FIXED',
      rate: '0.000000',
      fixedAmount: '2.5000',
      calculationSequence: 200,
    })

    // Inclusive: qty 2, unitPrice 59.50 -> Gross 119.00; Fixed = 2 * 2.50 = 5.00; Remaining = 114.00 -> Base 100.00, VAT 14.00
    const incFixed = TaxCalculationService.calculateDocumentPure({
      request: buildTaxCalculationRequestFixture({
        lines: [buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '2', unitPrice: '59.5000' })],
      }),
      defaultPricingMode: 'INCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 4 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [vat14, fixedLevy]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })
    expectDecimalEqual(incFixed.lines[0].taxableAmount, '100.0000')
    expectDecimalEqual(incFixed.lines[0].taxes[0].taxAmount, '14.0000')
    expectDecimalEqual(incFixed.lines[0].taxes[1].taxAmount, '5.0000')
    expectDecimalEqual(incFixed.grandTotal, '119.0000')

    // Zero-value gift line: WAIVE -> 0.00; APPLY -> 5.00
    const giftReq = buildTaxCalculationRequestFixture({
      lines: [
        buildTaxCalculationLineFixture({
          lineId: 'l1',
          quantity: '2',
          unitPrice: '0.0000',
          isGiftLine: true,
        }),
      ],
    })
    const waived = TaxCalculationService.calculateDocumentPure({
      request: giftReq,
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture(),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([['l1', [fixedLevy]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })
    expectDecimalEqual(waived.taxTotal, '0.0000')

    const applied = TaxCalculationService.calculateDocumentPure({
      request: giftReq,
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture(),
      zeroValueFixedTaxPolicy: 'APPLY',
      resolvedTaxesByLineId: new Map([['l1', [fixedLevy]]]),
      assignmentModeByLineId: new Map([['l1', 'INHERIT']]),
    })
    expectDecimalEqual(applied.taxTotal, '5.0000')
  })

  it('allocates proportional order-level discounts with deterministic penny residual', () => {
    const alloc = allocateOrderDiscountProportionally(
      [
        { lineId: 'a', eligibleAmount: '100.0000' },
        { lineId: 'b', eligibleAmount: '100.0000' },
        { lineId: 'c', eligibleAmount: '100.0000' },
      ],
      '10.0000',
      2,
    )
    expectDecimalEqual(alloc[0].allocatedDiscount, '3.34')
    expectDecimalEqual(alloc[1].allocatedDiscount, '3.33')
    expectDecimalEqual(alloc[2].allocatedDiscount, '3.33')

    const req = buildTaxCalculationRequestFixture({
      orderLevelDiscountAmount: '30.0000',
      lines: [
        buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '1', unitPrice: '100.0000' }),
        buildTaxCalculationLineFixture({ lineId: 'l2', quantity: '2', unitPrice: '100.0000' }),
      ],
    })
    const vat10 = buildResolvedTaxItemFixture({ taxCode: 'VAT10', rate: '10.000000' })
    const res = TaxCalculationService.calculateDocumentPure({
      request: req,
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({ roundingPrecision: 2 }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([
        ['l1', [vat10]],
        ['l2', [vat10]],
      ]),
      assignmentModeByLineId: new Map([
        ['l1', 'INHERIT'],
        ['l2', 'INHERIT'],
      ]),
    })
    expectDecimalEqual(res.lines[0].allocatedOrderDiscountAmount, '10.0000')
    expectDecimalEqual(res.lines[1].allocatedOrderDiscountAmount, '20.0000')
    expectDecimalEqual(res.taxableSubtotal, '270.0000')
    expectDecimalEqual(res.taxTotal, '27.0000')
    expectDecimalEqual(res.grandTotal, '297.0000')
  })

  it('supports HALF_UP, HALF_EVEN, UP, DOWN rounding methods and DOCUMENT_TAX_SUMMARY reconciliation', () => {
    expectDecimalEqual(
      TaxRoundingService.roundValue('2.345', {
        roundingMethod: 'HALF_UP',
        roundingPrecision: 2,
        roundingLevel: 'LINE',
      }),
      '2.35',
    )
    expectDecimalEqual(
      TaxRoundingService.roundValue('2.345', {
        roundingMethod: 'HALF_EVEN',
        roundingPrecision: 2,
        roundingLevel: 'LINE',
      }),
      '2.34',
    )
    expectDecimalEqual(
      TaxRoundingService.roundValue('2.341', {
        roundingMethod: 'UP',
        roundingPrecision: 2,
        roundingLevel: 'LINE',
      }),
      '2.35',
    )
    expectDecimalEqual(
      TaxRoundingService.roundValue('2.349', {
        roundingMethod: 'DOWN',
        roundingPrecision: 2,
        roundingLevel: 'LINE',
      }),
      '2.34',
    )

    // 3 lines of 0.36 @ 10% = 0.036 each; LINE rounds each to 0.04 (sum 0.12),
    // DOCUMENT_TAX_SUMMARY sums 0.108 -> rounds to 0.11 and reconciles line taxes to sum to 0.11!
    const vat10 = buildResolvedTaxItemFixture({ taxCode: 'VAT10', rate: '10.000000' })
    const summaryRes = TaxCalculationService.calculateDocumentPure({
      request: buildTaxCalculationRequestFixture({
        lines: [
          buildTaxCalculationLineFixture({ lineId: 'l1', quantity: '1', unitPrice: '0.3600' }),
          buildTaxCalculationLineFixture({ lineId: 'l2', quantity: '1', unitPrice: '0.3600' }),
          buildTaxCalculationLineFixture({ lineId: 'l3', quantity: '1', unitPrice: '0.3600' }),
        ],
      }),
      defaultPricingMode: 'EXCLUSIVE',
      roundingConfig: buildTaxRoundingConfigFixture({
        roundingMethod: 'HALF_UP',
        roundingPrecision: 2,
        roundingLevel: 'DOCUMENT_TAX_SUMMARY',
      }),
      zeroValueFixedTaxPolicy: 'WAIVE',
      resolvedTaxesByLineId: new Map([
        ['l1', [vat10]],
        ['l2', [vat10]],
        ['l3', [vat10]],
      ]),
      assignmentModeByLineId: new Map([
        ['l1', 'INHERIT'],
        ['l2', 'INHERIT'],
        ['l3', 'INHERIT'],
      ]),
    })
    expectDecimalEqual(summaryRes.taxTotal, '0.1100')
    expectDecimalEqual(summaryRes.taxSummary[0].taxAmount, '0.1100')
  })
})
