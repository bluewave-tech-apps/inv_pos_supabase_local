import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RefundRequestDTO } from '@/modules/refunds/types/refund.types'

const hookCallLog: Array<{ hook: string; arg?: unknown }> = []

const mockDetailState: {
  data: RefundRequestDTO | undefined
  isLoading: boolean
  error: Error | null
} = {
  data: undefined,
  isLoading: true,
  error: null,
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, defaultValue?: string) => defaultValue ?? _key,
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) =>
    React.createElement('a', null, children),
}))

vi.mock('@/modules/rbac/hooks/useAuthorization', () => ({
  useAuthorization: () => ({
    hasPermission: () => true,
  }),
}))

vi.mock('@/modules/refunds/api/useRefunds', () => ({
  useRefundDetail: (refundId: string) => {
    hookCallLog.push({ hook: 'useRefundDetail', arg: refundId })
    return mockDetailState
  },
  useSubmitRefund: (refundId: string) => {
    hookCallLog.push({ hook: 'useSubmitRefund', arg: refundId })
    return { mutate: vi.fn(), isPending: false }
  },
  useCancelRefund: (refundId: string) => {
    hookCallLog.push({ hook: 'useCancelRefund', arg: refundId })
    return { mutate: vi.fn(), isPending: false }
  },
  useReverseCompletedRefund: (refundId: string) => {
    hookCallLog.push({ hook: 'useReverseCompletedRefund', arg: refundId })
    return { mutate: vi.fn(), isPending: false }
  },
  useExecuteExchangeRefund: (refundId: string) => {
    hookCallLog.push({ hook: 'useExecuteExchangeRefund', arg: refundId })
    return { mutate: vi.fn(), isPending: false }
  },
  usePreviewRefundEvaluation: (_payload: unknown, enabled?: boolean) => {
    hookCallLog.push({ hook: 'usePreviewRefundEvaluation', arg: enabled })
    return { data: undefined }
  },
}))

import { RefundDetailsPage } from '@/modules/refunds/components/pages/RefundDetailsPage'

function buildMockRefund(overrides: Partial<RefundRequestDTO> = {}): RefundRequestDTO {
  return {
    id: '154',
    companyId: '1',
    refundNumber: 'RF-2026-0154',
    salesInvoiceId: '99',
    invoiceNumber: 'INV-0099',
    salesInvoiceNumber: 'INV-0099',
    salesOrderId: null,
    orderNumber: null,
    customerId: null,
    customerName: 'Walk-in',
    branchId: '1',
    branchName: 'Main Branch',
    storeId: null,
    storeName: null,
    posTerminalId: null,
    cashSessionId: null,
    registerSessionId: null,
    salesChannelId: null,
    salesReturnId: null,
    exchangeId: null,
    replacementInvoiceId: null,
    replacementInvoiceNumber: null,
    refundSource: 'MANAGEMENT',
    refundType: 'FULL_REFUND',
    status: 'COMPLETED',
    paymentStatus: 'REFUNDED',
    inventoryStatus: 'PROCESSED',
    requiresPhysicalReturn: true,
    requiresInspection: true,
    isWithoutInvoice: false,
    policyOverrideApplied: false,
    policyOverrideReason: null,
    currencyId: 1,
    currencyCode: 'EGP',
    exchangeRate: '1',
    subtotal: '100.00',
    discountAmount: '0.00',
    promotionClawbackAmount: '0.00',
    taxAmount: '14.00',
    totalAmount: '114.00',
    approvedAmount: '114.00',
    refundedAmount: '114.00',
    reasonId: '1',
    reasonCode: 'DAMAGED',
    reasonNameEn: 'Damaged',
    reasonNameAr: 'تالف',
    notes: null,
    createdBy: '10',
    createdByName: 'Cashier',
    submittedAt: null,
    approvedBy: null,
    approvedByName: null,
    approvedAt: null,
    completedAt: null,
    cancelledAt: null,
    closedAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    items: [
      {
        id: '1',
        refundId: '154',
        salesItemId: '1',
        salesOrderLineId: null,
        productId: '50',
        productName: 'Sample Product',
        sku: 'SKU-50',
        variantId: null,
        inventoryItemId: '500',
        unitId: '1',
        quantity: '1.00',
        receivedQuantity: '1.00',
        disposedQuantity: '1.00',
        unitPrice: '100.00',
        discountAmount: '0.00',
        promotionClawbackAmount: '0.00',
        taxAmount: '14.00',
        refundAmount: '114.00',
        reasonId: '1',
        condition: 'GOOD',
        batchId: null,
        serialNumbers: null,
        notes: null,
      },
    ],
    approvals: [],
    statusHistory: [],
    ...overrides,
  }
}

describe('RefundDetailsPage Rules of Hooks regression', () => {
  beforeEach(() => {
    hookCallLog.length = 0
  })

  it('calls the exact same ordered hooks across loading, error, and loaded states', () => {
    mockDetailState.isLoading = true
    mockDetailState.error = null
    mockDetailState.data = undefined
    const loadingHtml = renderToStaticMarkup(React.createElement(RefundDetailsPage, { refundId: '154' }))
    expect(loadingHtml).toContain('Loading...')
    const loadingHooks = hookCallLog.map((c) => c.hook)

    hookCallLog.length = 0
    mockDetailState.isLoading = false
    mockDetailState.error = new Error('Fetch failed')
    mockDetailState.data = undefined
    const errorHtml = renderToStaticMarkup(React.createElement(RefundDetailsPage, { refundId: '154' }))
    expect(errorHtml).toContain('Fetch failed')
    const errorHooks = hookCallLog.map((c) => c.hook)

    hookCallLog.length = 0
    mockDetailState.isLoading = false
    mockDetailState.error = null
    mockDetailState.data = buildMockRefund()
    const loadedHtml = renderToStaticMarkup(React.createElement(RefundDetailsPage, { refundId: '154' }))
    expect(loadedHtml).toContain('RF-2026-0154')
    const loadedHooks = hookCallLog.map((c) => c.hook)

    expect(loadingHooks).toEqual([
      'useRefundDetail',
      'useSubmitRefund',
      'useCancelRefund',
      'useReverseCompletedRefund',
      'useExecuteExchangeRefund',
      'usePreviewRefundEvaluation',
    ])
    expect(errorHooks).toEqual(loadingHooks)
    expect(loadedHooks).toEqual(loadingHooks)

    const reverseCall = hookCallLog.find((c) => c.hook === 'useReverseCompletedRefund')
    const exchangeCall = hookCallLog.find((c) => c.hook === 'useExecuteExchangeRefund')
    expect(reverseCall?.arg).toBe('154')
    expect(exchangeCall?.arg).toBe('154')
  })
})
