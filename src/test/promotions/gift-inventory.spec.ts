import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  stockBalances: [] as any[],
  ledgerEntries: [] as any[],
  createdInvoices: [] as any[],
  giftOutOfStockBehavior: 'SKIP_GIFT' as 'SKIP_GIFT' | 'BLOCK_PROMO',
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({ allowed: true, reason: 'AUTHORIZED', employeeId: '10' })),
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async () => ({})),
}))

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    generateDocumentNumber: vi.fn(async () => ({ documentNumber: 'INV-2026-0001' })),
  },
}))

vi.mock('@/modules/transactions/services/transaction-audit.service', () => ({
  transactionAuditService: {
    logEvent: vi.fn(async () => ({})),
    enforceSeparationOfDuties: vi.fn(),
  },
}))

vi.mock('@/modules/transactions/services/transaction-posting-engine.service', () => ({
  transactionPostingEngine: {
    publishOutboxEvent: vi.fn(async () => ({})),
    postSalesIssue: vi.fn(async (input: any) => {
      for (const l of input.lines) {
        const bal = mockState.stockBalances.find(
          (s) => String(s.inventoryItemId) === String(l.inventoryItemId)
        )
        const avail = Number(bal?.quantityOnHand ?? 0) - Number(bal?.quantityReserved ?? 0)
        if (avail < Number(l.quantity)) {
          throw new Error(`Negative stock blocked for item ${l.inventoryItemId}`)
        }
        bal.quantityOnHand = (Number(bal.quantityOnHand) - Number(l.quantity)).toFixed(4)
        mockState.ledgerEntries.push({ inventoryItemId: l.inventoryItemId, qtyOut: l.quantity })
      }
      return { transactionId: '777' }
    }),
  },
}))

vi.mock('@/lib/db/prisma', () => {
  const txMock: any = {
    salesInvoice: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const inv = {
          id: 901n,
          ...data,
          lines: (data.lines?.create ?? []).map((l: any, i: number) => ({
            id: BigInt(9000 + i),
            ...l,
          })),
        }
        mockState.createdInvoices.push(inv)
        return inv
      }),
      update: vi.fn(async ({ data }: any) => ({ id: 901n, ...data })),
    },
    posTerminal: {
      findUnique: vi.fn(async () => ({
        id: 'TERM-1',
        terminalCode: 'T01',
        isActive: true,
        companyId: 1n,
        branchId: 1n,
        storeId: 'ST1',
        assignedWarehouseId: 5n,
        company: { name: 'Demo', defaultCurrencyId: 1 },
        branch: { name: 'Main' },
      })),
    },
    posSession: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        terminalId: 'TERM-1',
        status: 'OPEN',
        cashierEmployeeId: 10n,
        totalSales: '0.0000',
        expectedCash: '0.0000',
        cashierEmployee: { firstName: 'Jane', lastName: 'Doe' },
      })),
      update: vi.fn(async () => ({})),
    },
    inventoryItem: {
      findFirst: vi.fn(async ({ where }: any) => ({
        id: where.id,
        inventoryCode: `SKU-${where.id}`,
        baseUnitId: 1n,
        productVariant: { productId: where.id, sku: `SKU-${where.id}`, product: { name: `Item ${where.id}` } },
      })),
    },
    inventoryLedgerEntry: { findFirst: vi.fn(async () => ({ unitCost: '10.0000' })) },
    customer: { findUnique: vi.fn(async () => null), update: vi.fn(async () => ({})) },
    paymentTransaction: { create: vi.fn(async ({ data }: any) => ({ id: 1n, ...data })) },
    paymentAllocation: { create: vi.fn(async () => ({})) },
    posSessionCashMovement: { create: vi.fn(async () => ({})) },
    promotionApplication: { create: vi.fn(async ({ data }: any) => ({ id: 1n, ...data })) },
    promotionUsage: { findFirst: vi.fn(async () => null), create: vi.fn(async () => ({})) },
  }

  return {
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
          giftOutOfStockBehavior: mockState.giftOutOfStockBehavior,
          defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
          fallbackCalculationBehavior: 'ALLOW_WITHOUT_PROMOS',
          requirePromotionApproval: true,
          autoExpireEnabled: true,
        })),
      },
      promotion: { findMany: vi.fn(async () => mockState.promotions) },
      stockBalance: {
        findFirst: vi.fn(async ({ where }: any) =>
          mockState.stockBalances.find((s) => s.inventoryItemId === where.inventoryItemId) ?? null
        ),
      },
      promotionCalculationLog: { create: vi.fn(async () => ({})) },
      salesInvoice: txMock.salesInvoice,
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  }
})

import { promotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'

describe('Free Gift Inventory Verification, Materialization & Stock Protection', () => {
  beforeEach(() => {
    mockState.promotions = [
      {
        id: 77n,
        companyId: 1n,
        code: 'SPEND100_GIFT',
        name: 'Spend 100 Get Free Gift #999',
        promotionType: 'SPEND_X_GET_Y',
        status: 'ACTIVE',
        priority: 10,
        isStackable: true,
        isExclusive: false,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 177n,
        exclusions: [],
        versions: [
          {
            id: 177n,
            allocationType: 'PROPORTIONAL_INVOICE',
            conditionGroups: [
              {
                logicalOperator: 'AND',
                conditions: [
                  { conditionType: 'CART_SUBTOTAL', operator: 'GREATER_THAN_OR_EQUAL', numericValue: '100' },
                ],
                childGroups: [],
              },
            ],
            rewards: [
              { rewardType: 'FREE_GIFT', giftInventoryItemId: 999n, giftQuantity: '1' },
            ],
            scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
            channels: [{ channel: 'POS', isAllowed: true }],
            schedules: [],
          },
        ],
      },
    ]
    mockState.stockBalances = [
      { inventoryItemId: 101n, quantityOnHand: '10.0000', quantityReserved: '0.0000' },
      { inventoryItemId: 999n, quantityOnHand: '5.0000', quantityReserved: '0.0000' },
    ]
    mockState.ledgerEntries = []
    mockState.createdInvoices = []
    mockState.giftOutOfStockBehavior = 'SKIP_GIFT'
    promotionCacheService.invalidateCompany('1')
  })

  it('checks gift stock on preview without mutating StockBalance or ledger', async () => {
    const res = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '1',
      warehouseId: '5',
      channel: 'POS',
      isSimulation: true,
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '120.0000' }],
    })

    expect(res.giftLines.length).toBe(1)
    expect(res.giftLines[0].stockSufficient).toBe(true)
    expect(mockState.ledgerEntries.length).toBe(0)
    expect(mockState.stockBalances.find((s) => s.inventoryItemId === 999n)?.quantityOnHand).toBe('5.0000')
  })

  it('materializes real gift line on POS checkout & deducts gift inventory via TransactionPostingEngine', async () => {
    await posSalesService.executeCheckout({
      companyId: '1',
      posTerminalId: 'TERM-1',
      posSessionId: '1',
      exchangeRate: '1.000000',
      idempotencyKey: 'GIFT-CHK-1',
      items: [
        {
          inventoryItemId: '101',
          quantity: '1',
          unitOfMeasureId: '1',
          unitPrice: '120.0000',
          discountAmount: '0.0000',
          taxRatePercent: '0.00',
        },
      ],
      payments: [{ paymentMethod: 'CASH', amount: '120.0000' }],
    })

    const inv = mockState.createdInvoices[0]
    expect(inv.lines.length).toBe(2)
    const giftLine = inv.lines.find((l: any) => l.isGiftLine === true)
    expect(giftLine).toBeTruthy()
    expect(String(giftLine.inventoryItemId)).toBe('999')
    expect(String(giftLine.sourcePromotionId)).toBe('77')
    expect(mockState.stockBalances.find((s) => s.inventoryItemId === 999n)?.quantityOnHand).toBe('4.0000')
  })

  it('blocks promotion when gift stock = 0 and policy is BLOCK_PROMO (preventing negative stock)', async () => {
    mockState.giftOutOfStockBehavior = 'BLOCK_PROMO'
    mockState.stockBalances = [
      { inventoryItemId: 101n, quantityOnHand: '10.0000', quantityReserved: '0.0000' },
      { inventoryItemId: 999n, quantityOnHand: '0.0000', quantityReserved: '0.0000' },
    ]

    const calc = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '1',
      warehouseId: '5',
      channel: 'POS',
      lines: [{ lineId: 'l1', inventoryItemId: '101', quantity: '1', unitPrice: '120.0000' }],
    })

    expect(calc.appliedPromotions.length).toBe(0)
    expect(calc.rejectedPromotions.some((r) => /out of stock/i.test(r.reason))).toBe(true)
  })
})
