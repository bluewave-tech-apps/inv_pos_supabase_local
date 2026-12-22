import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getLocalizedPaymentMethodLabel,
  inferEffectivePaymentMethodEnum,
  resolveEffectivePaymentMethodsList,
} from '@/modules/pos/utils/pos-payment-methods'
import { prisma } from '@/lib/db/prisma'
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service'

describe('POS Sales Channel Payment Methods Utility & Precedence', () => {
  describe('inferEffectivePaymentMethodEnum', () => {
    it('returns explicit non-OTHER legacyEnumValue directly', () => {
      expect(inferEffectivePaymentMethodEnum('CUSTOM_CODE', 'CARD')).toBe('CARD')
      expect(inferEffectivePaymentMethodEnum('WHATEVER', 'CASH')).toBe('CASH')
      expect(inferEffectivePaymentMethodEnum('FOO', 'BANK_TRANSFER')).toBe('BANK_TRANSFER')
      expect(inferEffectivePaymentMethodEnum('BAR', 'MOBILE_WALLET')).toBe('MOBILE_WALLET')
    })

    it('infers CASH, CARD, MOBILE_WALLET, GIFT_CARD, STORE_CREDIT, BANK_TRANSFER when legacyEnumValue is OTHER', () => {
      expect(inferEffectivePaymentMethodEnum('CASH', 'OTHER')).toBe('CASH')
      expect(inferEffectivePaymentMethodEnum('CASH_EGP', 'OTHER')).toBe('CASH')
      expect(inferEffectivePaymentMethodEnum('MASTER-CARD', 'OTHER')).toBe('CARD')
      expect(inferEffectivePaymentMethodEnum('VISA', 'OTHER')).toBe('CARD')
      expect(inferEffectivePaymentMethodEnum('MADA_POS', 'OTHER')).toBe('CARD')
      expect(inferEffectivePaymentMethodEnum('VODAFONE_CASH', 'OTHER')).toBe('MOBILE_WALLET')
      expect(inferEffectivePaymentMethodEnum('INSTAPAY', 'OTHER')).toBe('MOBILE_WALLET')
      expect(inferEffectivePaymentMethodEnum('ORANGE_CASH', 'OTHER')).toBe('MOBILE_WALLET')
      expect(inferEffectivePaymentMethodEnum('GIFT_VOUCHER', 'OTHER')).toBe('GIFT_CARD')
      expect(inferEffectivePaymentMethodEnum('STORE_CREDIT_MAIN', 'OTHER')).toBe('STORE_CREDIT')
      expect(inferEffectivePaymentMethodEnum('BANK_WIRE', 'OTHER')).toBe('BANK_TRANSFER')
      expect(inferEffectivePaymentMethodEnum('TAMARA_BNPL', 'OTHER')).toBe('OTHER')
    })
  })

  describe('getLocalizedPaymentMethodLabel', () => {
    it('returns Arabic name when language is ar, falling back to English name or code', () => {
      expect(
        getLocalizedPaymentMethodLabel({ code: 'VISA', name: 'Visa', nameAr: 'فيزا' }, 'ar')
      ).toBe('فيزا')
      expect(
        getLocalizedPaymentMethodLabel({ code: 'VISA', name: 'Visa', nameAr: null }, 'ar-EG')
      ).toBe('Visa')
      expect(
        getLocalizedPaymentMethodLabel({ code: 'VISA', name: 'Visa', nameAr: 'فيزا' }, 'en')
      ).toBe('Visa')
    })
  })

  describe('resolveEffectivePaymentMethodsList', () => {
    const sampleChannelRows = [
      {
        id: 'scpm-cash',
        paymentMethodId: 'pm-cash',
        code: 'CASH',
        name: 'Cash',
        nameAr: 'كاش',
        legacyEnumValue: 'OTHER' as const,
        priority: 100,
        requiresReference: false,
        supportsRefund: true,
      },
      {
        id: 'scpm-mc',
        paymentMethodId: 'pm-mc',
        code: 'MASTER-CARD',
        name: 'Master Card',
        nameAr: 'ماستر كارد',
        legacyEnumValue: 'OTHER' as const,
        priority: 101,
        requiresReference: false,
        supportsRefund: true,
      },
      {
        id: 'scpm-visa',
        paymentMethodId: 'pm-visa',
        code: 'VISA',
        name: 'Visa',
        nameAr: 'فيزا',
        legacyEnumValue: 'OTHER' as const,
        priority: 102,
        requiresReference: true,
        supportsRefund: true,
      },
    ]

    it('uses active Sales Channel methods as primary source ordered by priority and infers effective enums', () => {
      const result = resolveEffectivePaymentMethodsList({
        channelMethods: [...sampleChannelRows].reverse(),
        channelTotalConfiguredCount: 3,
        terminalMethods: [],
        allowCashSales: true,
        allowCardSales: true,
      })

      expect(result.channelHasConfiguredMethods).toBe(true)
      expect(result.methods.map((m) => m.code)).toEqual(['CASH', 'MASTER-CARD', 'VISA'])
      expect(result.methods.map((m) => m.legacyEnumValue)).toEqual(['CASH', 'CARD', 'CARD'])
      expect(result.methods.every((m) => m.source === 'SALES_CHANNEL')).toBe(true)
      expect(result.methods[2].requiresReference).toBe(true)
    })

    it('intersects channel methods with explicit terminal rules and capability toggles', () => {
      const result = resolveEffectivePaymentMethodsList({
        channelMethods: sampleChannelRows,
        channelTotalConfiguredCount: 3,
        terminalMethods: [
          {
            paymentMethod: 'CARD',
            isEnabled: true,
            requiresReference: true,
            allowRefund: false,
            minAmount: '10.00',
            maxAmount: '5000.00',
            displayOrder: 2,
          },
        ],
        allowCashSales: false,
        allowCardSales: true,
      })

      // CASH excluded by allowCashSales: false
      expect(result.methods.map((m) => m.code)).toEqual(['MASTER-CARD', 'VISA'])
      // Terminal CARD rule merged onto both MASTER-CARD and VISA
      expect(result.methods[0].requiresReference).toBe(true)
      expect(result.methods[0].minAmount).toBe('10.00')
      expect(result.methods[0].maxAmount).toBe('5000.00')
      expect(result.methods[0].allowRefund).toBe(false)
    })

    it('excludes channel methods explicitly disabled in PosTerminalPaymentMethod', () => {
      const result = resolveEffectivePaymentMethodsList({
        channelMethods: sampleChannelRows,
        channelTotalConfiguredCount: 3,
        terminalMethods: [
          {
            paymentMethod: 'CARD',
            isEnabled: false,
            requiresReference: false,
            allowRefund: true,
            minAmount: null,
            maxAmount: null,
            displayOrder: 1,
          },
        ],
        allowCashSales: true,
        allowCardSales: true,
      })

      expect(result.methods.map((m) => m.code)).toEqual(['CASH'])
    })

    it('returns empty list with channelHasConfiguredMethods=true when all channel methods are disabled', () => {
      const result = resolveEffectivePaymentMethodsList({
        channelMethods: [],
        channelTotalConfiguredCount: 3,
        terminalMethods: [],
        allowCashSales: true,
        allowCardSales: true,
      })

      expect(result.channelHasConfiguredMethods).toBe(true)
      expect(result.methods).toEqual([])
    })

    it('falls back to terminal rules or default list only when channel has zero configured rows', () => {
      const withDefaults = resolveEffectivePaymentMethodsList({
        channelMethods: [],
        channelTotalConfiguredCount: 0,
        terminalMethods: [],
        allowCashSales: true,
        allowCardSales: false,
      })
      expect(withDefaults.channelHasConfiguredMethods).toBe(false)
      expect(withDefaults.methods.some((m) => m.code === 'CASH')).toBe(true)
      expect(withDefaults.methods.some((m) => m.code === 'CARD')).toBe(false)
      expect(withDefaults.methods.every((m) => m.source === 'DEFAULT')).toBe(true)

      const withTerminal = resolveEffectivePaymentMethodsList({
        channelMethods: [],
        channelTotalConfiguredCount: 0,
        terminalMethods: [
          {
            paymentMethod: 'MOBILE_WALLET',
            isEnabled: true,
            requiresReference: true,
            allowRefund: true,
            minAmount: '5',
            maxAmount: '1000',
            displayOrder: 1,
          },
        ],
        allowCashSales: true,
        allowCardSales: true,
      })
      expect(withTerminal.channelHasConfiguredMethods).toBe(false)
      expect(withTerminal.methods.map((m) => m.code)).toEqual(['MOBILE_WALLET'])
      expect(withTerminal.methods[0].source).toBe('TERMINAL')
    })
  })
})

describe('salesChannelPaymentService.assertPaymentMethodAllowed', () => {
  const mockedRows = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      paymentMethodId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      paymentMethod: {
        code: 'CASH',
        name: 'Cash',
        nameAr: 'كاش',
        legacyEnumValue: 'OTHER',
        requiresReference: false,
      },
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      paymentMethodId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      paymentMethod: {
        code: 'VISA',
        name: 'Visa',
        nameAr: 'فيزا',
        legacyEnumValue: 'OTHER',
        requiresReference: true,
      },
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('matches by salesChannelPaymentMethodId, paymentMethodId, code, and legacyEnumValue', async () => {
    const fakeDb = {
      salesChannelPaymentMethod: {
        findMany: vi.fn().mockResolvedValue(mockedRows),
      },
    } as any

    const byScpmId = await salesChannelPaymentService.assertPaymentMethodAllowed({
      companyId: '1',
      salesChannelId: 'ch-1',
      salesChannelPaymentMethodId: '22222222-2222-4222-8222-222222222222',
      db: fakeDb,
    })
    expect(byScpmId.code).toBe('VISA')
    expect(byScpmId.requiresReference).toBe(true)

    const byPmId = await salesChannelPaymentService.assertPaymentMethodAllowed({
      companyId: '1',
      salesChannelId: 'ch-1',
      paymentMethodId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      db: fakeDb,
    })
    expect(byPmId.code).toBe('CASH')
    expect(byPmId.nameAr).toBe('كاش')

    const byCode = await salesChannelPaymentService.assertPaymentMethodAllowed({
      companyId: '1',
      salesChannelId: 'ch-1',
      paymentMethodCodeOrEnum: 'visa',
      db: fakeDb,
    })
    expect(byCode.paymentMethodId).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')

    await expect(
      salesChannelPaymentService.assertPaymentMethodAllowed({
        companyId: '1',
        salesChannelId: 'ch-1',
        paymentMethodCodeOrEnum: 'CARD',
        db: fakeDb,
      })
    ).rejects.toThrow('PAYMENT_METHOD_NOT_ALLOWED_FOR_CHANNEL')

    // Ensure it used the provided tx/db instead of global prisma
    expect(fakeDb.salesChannelPaymentMethod.findMany).toHaveBeenCalledTimes(4)
    expect(prisma.salesChannelPaymentMethod).toBeDefined()
  })
})
