/**
 * Unit Tests: 3-Track Refund State Machine & Policy Engine (T021)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  RefundInvalidTransitionError,
  assertInventoryTransition,
  assertPaymentTransition,
  assertWorkflowTransition,
  computeAggregateStatus,
} from '@/modules/refunds/services/refund-status.service'
import {
  RefundPolicyService,
  RefundPolicyViolationError,
} from '@/modules/refunds/services/refund-policy.service'

describe('Refund 3-Track State Machine', () => {
  it('enforces legal workflow transitions and rejects skipping directly to COMPLETED from DRAFT', () => {
    expect(() => assertWorkflowTransition('DRAFT', 'REQUESTED')).not.toThrow()
    expect(() => assertWorkflowTransition('PENDING_APPROVAL', 'APPROVED')).not.toThrow()
    expect(() => assertWorkflowTransition('DRAFT', 'COMPLETED')).toThrow(
      RefundInvalidTransitionError,
    )
    expect(() => assertWorkflowTransition('CLOSED', 'PROCESSING')).toThrow(
      RefundInvalidTransitionError,
    )
  })

  it('validates payment and inventory track transitions independently', () => {
    expect(() => assertPaymentTransition('NOT_STARTED', 'PROCESSING')).not.toThrow()
    expect(() => assertPaymentTransition('PROCESSING', 'FAILED')).not.toThrow()
    expect(() => assertPaymentTransition('FAILED', 'PROCESSING')).not.toThrow()
    expect(() => assertPaymentTransition('REFUNDED', 'PENDING')).toThrow(
      RefundInvalidTransitionError,
    )

    expect(() => assertInventoryTransition('NOT_RECEIVED', 'RECEIVED')).not.toThrow()
    expect(() => assertInventoryTransition('RECEIVED', 'INSPECTION_PENDING')).not.toThrow()
    expect(() => assertInventoryTransition('PROCESSED', 'RECEIVED')).toThrow(
      RefundInvalidTransitionError,
    )
  })

  it('derives aggregate COMPLETED only when both payment and required inventory finish', () => {
    expect(
      computeAggregateStatus({
        currentStatus: 'APPROVED',
        paymentStatus: 'REFUNDED',
        inventoryStatus: 'RECEIVED',
        requiresPhysicalReturn: true,
      }),
    ).toBe('PARTIALLY_COMPLETED')

    expect(
      computeAggregateStatus({
        currentStatus: 'PARTIALLY_COMPLETED',
        paymentStatus: 'REFUNDED',
        inventoryStatus: 'PROCESSED',
        requiresPhysicalReturn: true,
      }),
    ).toBe('COMPLETED')

    expect(
      computeAggregateStatus({
        currentStatus: 'APPROVED',
        paymentStatus: 'REFUNDED',
        inventoryStatus: 'NOT_RECEIVED',
        requiresPhysicalReturn: false,
      }),
    ).toBe('COMPLETED')
  })
})

describe('RefundPolicyService', () => {
  const policyService = new RefundPolicyService()

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects out-of-window returns without an override and allows them with overrideReason', async () => {
    const oldInvoiceDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) // 30 days ago
    const mockDb = {
      refundPolicyRule: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'rule-1',
            branchId: 1n,
            salesChannelId: null,
            productCategoryId: null,
            refundType: null,
            maxReturnDays: 14,
            maxAmountWithoutApproval: '500.0000',
            approvalLevelsRequired: 1,
            allowSelfApproval: false,
            allowRefundWithoutInvoice: false,
            allowRefundWithoutReturn: false,
            requireReturnInspection: true,
            allowSplitRefundPayments: true,
            allowedPaymentMethods: ['CASH', 'CARD'],
            promotionClawbackMode: 'PROPORTIONAL_ALLOCATION',
            priority: 10,
          },
        ]),
      },
    }

    await expect(
      policyService.evaluatePolicy(
        {
          companyId: 1n,
          branchId: 1n,
          refundType: 'PARTIAL_REFUND',
          invoiceDate: oldInvoiceDate,
          requestedTotalAmount: '100.0000',
        },
        mockDb as never,
      ),
    ).rejects.toThrow(RefundPolicyViolationError)

    const evaluated = await policyService.evaluatePolicy(
      {
        companyId: 1n,
        branchId: 1n,
        refundType: 'PARTIAL_REFUND',
        invoiceDate: oldInvoiceDate,
        requestedTotalAmount: '100.0000',
        hasPolicyOverride: true,
        overrideReason: 'VIP customer exception approved by branch manager',
      },
      mockDb as never,
    )

    expect(evaluated.withinReturnWindow).toBe(false)
    expect(evaluated.appliedOverride).toBe(true)
    expect(evaluated.requiresApproval).toBe(true)
  })
})
