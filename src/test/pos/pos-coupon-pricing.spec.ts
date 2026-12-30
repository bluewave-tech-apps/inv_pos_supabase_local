import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  coupons: [] as any[],
  stockBalances: [] as any[],
  redemptions: [] as any[],
  applications: [] as any[],
  usages: [] as any[],
  createdInvoices: [] as any[],
}));

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({ allowed: true, reason: 'AUTHORIZED', employeeId: '10' })),
}));

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async () => ({})),
}));

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    generateDocumentNumber: vi.fn(async () => ({ documentNumber: 'INV-CPN-0001' })),
  },
}));

vi.mock('@/modules/transactions/services/transaction-audit.service', () => ({
  transactionAuditService: {
    logEvent: vi.fn(async () => ({})),
    enforceSeparationOfDuties: vi.fn(),
  },
}));

vi.mock('@/modules/transactions/services/transaction-posting-engine.service', () => ({
  transactionPostingEngine: {
    publishOutboxEvent: vi.fn(async () => ({})),
    postSalesIssue: vi.fn(async () => ({ transactionId: '777' })),
  },
}));

vi.mock('@/lib/db/prisma', () => {
  const txMock: any = {
    salesInvoice: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const inv = {
          id: 950n,
          ...data,
          lines: (data.lines?.create ?? []).map((l: any, i: number) => ({
            id: BigInt(9500 + i),
            ...l,
          })),
        };
        mockState.createdInvoices.push(inv);
        return inv;
      }),
      update: vi.fn(async ({ data }: any) => ({ id: 950n, ...data })),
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
        company: { commercialName: 'Demo', legalName: 'Demo', defaultCurrencyId: 1 },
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
        stockUomId: 1n,
        baseUnitId: 1n,
        productVariant: {
          productId: where.id,
          sku: `SKU-${where.id}`,
          product: { name: `Item ${where.id}` },
        },
      })),
    },
    inventoryCountOperationalLock: {
      findMany: vi.fn(async () => []),
    },
    inventoryLedgerEntry: { findFirst: vi.fn(async () => ({ unitCost: '10.0000' })) },
    customer: { findUnique: vi.fn(async () => null), update: vi.fn(async () => ({})) },
    paymentTransaction: { create: vi.fn(async ({ data }: any) => ({ id: 1n, ...data })) },
    paymentAllocation: { create: vi.fn(async () => ({})) },
    posSessionCashMovement: { create: vi.fn(async () => ({})) },
    coupon: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.coupons.find((c) => c.codeNormalized === where.codeNormalized) ?? null
      ),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const c = mockState.coupons.find(
          (x) => x.id === where.id && x.currentRedemptions === where.currentRedemptions
        );
        if (!c) return { count: 0 };
        if (data.currentRedemptions?.increment) c.currentRedemptions += data.currentRedemptions.increment;
        c.status = data.status ?? c.status;
        return { count: 1 };
      }),
    },
    couponRedemption: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.redemptions.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null
      ),
      create: vi.fn(async ({ data }: any) => {
        const r = { id: BigInt(mockState.redemptions.length + 1), ...data };
        mockState.redemptions.push(r);
        return r;
      }),
    },
    promotionApplication: {
      create: vi.fn(async ({ data }: any) => {
        const app = { id: BigInt(mockState.applications.length + 1), ...data };
        mockState.applications.push(app);
        return app;
      }),
    },
    promotionUsage: {
      findMany: vi.fn(async () => mockState.usages),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const u = { id: BigInt(mockState.usages.length + 1), ...data };
        mockState.usages.push(u);
        return u;
      }),
    },
  };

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
          giftOutOfStockBehavior: 'SKIP_GIFT',
          defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
          fallbackCalculationBehavior: 'USE_LAST_SYNCED_SNAPSHOT',
          requirePromotionApproval: true,
          autoExpireEnabled: true,
        })),
      },
      promotion: {
        findMany: vi.fn(async () => mockState.promotions),
      },
      coupon: txMock.coupon,
      stockBalance: {
        findFirst: vi.fn(async () => null),
      },
      currency: {
        findFirst: vi.fn(async () => ({ id: 1, code: 'USD', symbol: '$', decimalPlaces: 2, isActive: true })),
        findUnique: vi.fn(async () => ({ id: 1, code: 'USD', symbol: '$', decimalPlaces: 2, isActive: true })),
      },
      promotionCalculationLog: { create: vi.fn(async () => ({})) },
      salesInvoice: { findUnique: vi.fn(async () => null) },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  };
});

import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { promotionCacheService } from '@/modules/promotions/services/promotion-cache.service';

describe('POS Checkout Coupon & Post-Discount Tax Calculation', () => {
  beforeEach(() => {
    mockState.promotions = [
      {
        id: 40n,
        companyId: 1n,
        code: 'CPN20',
        name: '20 Off Coupon',
        promotionType: 'COUPON_BASED',
        status: 'ACTIVE',
        priority: 10,
        isStackable: true,
        isExclusive: false,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        activeVersionId: 140n,
        exclusions: [],
        couponCampaigns: [{ id: 1n }],
        versions: [
          {
            id: 140n,
            allocationType: 'PROPORTIONAL_INVOICE',
            conditionGroups: [],
            rewards: [{ rewardType: 'FIXED_AMOUNT', targetType: 'ENTIRE_CART', discountAmount: '20.0000' }],
            scopes: [{ scopeType: 'ALL_BRANCHES', isExcluded: false }],
            channels: [{ channel: 'POS', isAllowed: true }],
            schedules: [],
          },
        ],
      },
    ];
    mockState.coupons = [
      {
        id: 700n,
        companyId: 1n,
        codeNormalized: 'SAVE20NOW',
        status: 'CREATED',
        maxRedemptions: 5,
        currentRedemptions: 0,
        reservedCount: 0,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2027-01-01T00:00:00Z'),
        campaign: { promotionId: 40n, status: 'ACTIVE' },
      },
    ];
    mockState.redemptions = [];
    mockState.applications = [];
    mockState.usages = [];
    mockState.createdInvoices = [];
    promotionCacheService.invalidateCompany('1');
  });

  it('does not auto-apply COUPON_BASED promotion when no coupon code is supplied at checkout', async () => {
    const res = await posSalesService.executeCheckout(
      {
        posTerminalId: 'TERM-1',
        posSessionId: '1',
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        couponCodes: [],
        idempotencyKey: 'POS-NO-CPN-1',
        items: [
          {
            inventoryItemId: '101',
            quantity: '2.0000',
            unitOfMeasureId: '1',
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00',
            taxAmount: '10.0000',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '110.0000' }],
      },
      '10'
    );

    expect(res.subtotal).toBe('100.0000');
    expect(res.discountAmount).toBe('0.0000');
    expect(res.taxAmount).toBe('10.0000');
    expect(res.totalAmount).toBe('110.0000');
    expect(mockState.redemptions).toHaveLength(0);
  });

  it('recalculates tax on post-coupon taxable base even when client submits stale pre-coupon taxAmount', async () => {
    const res = await posSalesService.executeCheckout(
      {
        posTerminalId: 'TERM-1',
        posSessionId: '1',
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        couponCodes: ['SAVE20NOW'],
        idempotencyKey: 'POS-CPN-TAX-1',
        items: [
          {
            inventoryItemId: '101',
            quantity: '2.0000',
            unitOfMeasureId: '1',
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00',
            taxAmount: '10.0000',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '88.0000' }],
      },
      '10'
    );

    // Gross 100.00 - Coupon 20.00 = 80.00 taxable -> 10% tax = 8.00 -> Total = 88.00
    expect(res.subtotal).toBe('100.0000');
    expect(res.discountAmount).toBe('20.0000');
    expect(res.taxAmount).toBe('8.0000');
    expect(res.totalAmount).toBe('88.0000');
    expect(mockState.redemptions).toHaveLength(1);
    expect(mockState.applications).toHaveLength(1);
  });
});
