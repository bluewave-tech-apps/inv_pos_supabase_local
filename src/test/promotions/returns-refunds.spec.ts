import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  applications: [] as any[],
  adjustments: [] as any[],
  outbox: [] as any[],
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async (ev: any) => {
    mockState.outbox.push(ev)
    return ev
  }),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    promotionSetting: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        companyId: 1n,
        maxStackingDepth: 3,
        maxCombinedDiscountPercent: '50.00',
        allowManualDiscountWithPromo: false,
        manualDiscountRequiresApproval: true,
        maxManualDiscountPercent: '20.00',
        couponReservationTtlMinutes: 15,
        couponValidationRateLimitPerMin: 30,
        giftOutOfStockBehavior: 'SKIP_GIFT',
        defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
        fallbackCalculationBehavior: 'ALLOW_WITHOUT_PROMOS',
        requirePromotionApproval: true,
        autoExpireEnabled: true,
      })),
    },
  },
}))

import { promotionReturnEvaluatorService } from '@/modules/promotions/services/promotion-return-evaluator.service'

const makeTx = () => ({
  promotionApplication: {
    findMany: vi.fn(async () => mockState.applications),
  },
  promotionReturnAdjustment: {
    create: vi.fn(async ({ data }: any) => {
      mockState.adjustments.push(data)
      return { id: BigInt(mockState.adjustments.length), ...data }
    }),
  },
})

describe('Promotion Return Policies, Historical Snapshots, Gift Restock & Over-Refund Blocking', () => {
  beforeEach(() => {
    mockState.applications = []
    mockState.adjustments = []
    mockState.outbox = []
  })

  it('enforces RECALCULATE_ELIGIBILITY from historical snapshot even after promotion is expired', async () => {
    // Original sale: Item A ($600, disc $60) + Item B ($500, disc $50? say Spend 1000 Get 100 -> A $54.55, B $45.45)
    // Promo now EXPIRED in catalog, but snapshot preserves minSpendThreshold: '1000'
    mockState.applications = [
      {
        id: 1n,
        promotionId: 10n,
        discountAmount: '100.0000',
        giftValueAmount: '0.0000',
        promotion: { id: 10n, code: 'SPEND1K', status: 'EXPIRED', returnPolicy: 'RECALCULATE_ELIGIBILITY' },
        snapshotJson: { minSpendThreshold: '1000.0000' },
        lines: [
          { salesInvoiceLineId: 101n, quantity: '1.0000', discountAllocated: '60.0000', isGiftLine: false },
          { salesInvoiceLineId: 102n, quantity: '1.0000', discountAllocated: '40.0000', isGiftLine: false },
        ],
        returnAdjustments: [],
      },
    ]

    // Return Item B ($400 orig - $40 alloc = $360 net refund). Remaining Item A = $600 < 1000 => clawback remaining $60!
    const summary = await promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(
      makeTx(),
      {
        companyId: '1',
        salesInvoiceId: '500',
        originalInvoiceGrandTotal: '900.0000',
        alreadyRefundedTotal: '0.0000',
        grossReturnRefundTotal: '360.0000',
        returnedLines: [
          {
            salesInvoiceLineId: '102',
            inventoryItemId: '2',
            returnQuantity: '1.0000',
            soldQuantity: '1.0000',
            unitPrice: '400.0000',
          },
        ],
        invoiceLinesSnapshot: [
          { id: '101', inventoryItemId: '1', quantity: '1.0000', unitPrice: '600.0000' },
          { id: '102', inventoryItemId: '2', quantity: '1.0000', unitPrice: '400.0000' },
        ],
      }
    )

    expect(summary.totalDiscountClawback).toBe('60.0000')
    expect(summary.adjustedRefundTotal).toBe('300.0000') // 360 - 60 clawback = 300
  })

  it('handles RETURN_ALL, KEEP_GIFT, DEDUCT_GIFT_VALUE, and persists adjustment + outbox event', async () => {
    mockState.applications = [
      {
        id: 2n,
        promotionId: 20n,
        discountAmount: '50.0000',
        giftValueAmount: '40.0000',
        promotion: { id: 20n, code: 'GIFT_DEAL', returnPolicy: 'RETURN_ALL' },
        snapshotJson: { giftLines: [{ giftInventoryItemId: '999', giftQuantity: '1.0000' }] },
        lines: [
          { salesInvoiceLineId: 201n, quantity: '1.0000', discountAllocated: '25.0000', isGiftLine: false },
          { salesInvoiceLineId: 202n, quantity: '1.0000', discountAllocated: '25.0000', isGiftLine: false },
          { salesInvoiceLineId: 203n, quantity: '1.0000', discountAllocated: '0.0000', isGiftLine: true },
        ],
        returnAdjustments: [],
      },
    ]

    const tx = makeTx()

    // RETURN_ALL blocks if gift is not returned
    await expect(
      promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(tx, {
        companyId: '1',
        salesInvoiceId: '600',
        originalInvoiceGrandTotal: '150.0000',
        grossReturnRefundTotal: '75.0000',
        returnedLines: [
          {
            salesInvoiceLineId: '201',
            inventoryItemId: '1',
            returnQuantity: '1.0000',
            soldQuantity: '1.0000',
            unitPrice: '100.0000',
          },
        ],
        invoiceLinesSnapshot: [
          { id: '201', inventoryItemId: '1', quantity: '1.0000', unitPrice: '100.0000' },
          { id: '202', inventoryItemId: '2', quantity: '1.0000', unitPrice: '100.0000' },
          { id: '203', inventoryItemId: '999', quantity: '1.0000', unitPrice: '0.0000', isGiftLine: true },
        ],
        giftReturned: false,
      })
    ).rejects.toThrow(/gift.*must be returned/i)

    // KEEP_GIFT leaves zero gift deduction
    const keepSummary = await promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(tx, {
      companyId: '1',
      salesInvoiceId: '600',
      originalInvoiceGrandTotal: '150.0000',
      grossReturnRefundTotal: '75.0000',
      returnedLines: [
        {
          salesInvoiceLineId: '201',
          inventoryItemId: '1',
          returnQuantity: '1.0000',
          soldQuantity: '1.0000',
          unitPrice: '100.0000',
        },
      ],
      invoiceLinesSnapshot: [
        { id: '201', inventoryItemId: '1', quantity: '1.0000', unitPrice: '100.0000' },
        { id: '202', inventoryItemId: '2', quantity: '1.0000', unitPrice: '100.0000' },
      ],
      policyOverride: 'KEEP_GIFT',
      giftReturned: false,
    })
    expect(keepSummary.totalGiftDeduction).toBe('0.0000')
    expect(keepSummary.adjustedRefundTotal).toBe('75.0000')

    // DEDUCT_GIFT_VALUE deducts $40 gift value when unreturned
    const deductSummary = await promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(tx, {
      companyId: '1',
      salesInvoiceId: '600',
      originalInvoiceGrandTotal: '150.0000',
      grossReturnRefundTotal: '75.0000',
      returnedLines: [
        {
          salesInvoiceLineId: '201',
          inventoryItemId: '1',
          returnQuantity: '1.0000',
          soldQuantity: '1.0000',
          unitPrice: '100.0000',
        },
      ],
      invoiceLinesSnapshot: [
        { id: '201', inventoryItemId: '1', quantity: '1.0000', unitPrice: '100.0000' },
        { id: '202', inventoryItemId: '2', quantity: '1.0000', unitPrice: '100.0000' },
      ],
      policyOverride: 'DEDUCT_GIFT_VALUE',
      giftReturned: false,
    })
    expect(deductSummary.totalGiftDeduction).toBe('40.0000')
    expect(deductSummary.adjustedRefundTotal).toBe('35.0000')

    await promotionReturnEvaluatorService.persistReturnAdjustmentsInTx(tx, {
      companyId: '1',
      salesReturnId: '888',
      processedByEmployeeId: '10',
      summary: deductSummary,
    })

    expect(mockState.adjustments.length).toBe(1)
    expect(mockState.outbox.some((e) => e.eventType === 'promotion.returned')).toBe(true)
  })

  it('blocks duplicate or over-refund attempts exceeding original invoice paid cap', async () => {
    await expect(
      promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(makeTx(), {
        companyId: '1',
        salesInvoiceId: '700',
        originalInvoiceGrandTotal: '100.0000',
        alreadyRefundedTotal: '80.0000',
        grossReturnRefundTotal: '30.0000',
        returnedLines: [],
        invoiceLinesSnapshot: [],
      })
    ).rejects.toThrow(/over-refund blocked/i)
  })
})

