/**
 * Vitest: Separation of Duties & Price Override Governance Tests (User Story 9)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { PriceListVersionService } from '@/modules/pricing/services/price-list-version.service'
import { PriceApprovalService } from '@/modules/pricing/services/price-approval.service'
import { PriceOverrideAuthorizerService } from '@/modules/pricing/services/price-override-authorizer.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'

describe('User Story 9: Separation of Duties & Price Override Governance', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('T077-1: should block submitter from self-approving their own price list version', async () => {
    const p = prisma as any

    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(50),
      priceListId: BigInt(1),
      versionNumber: 2,
      status: 'PENDING_APPROVAL',
      submittedByEmployeeId: BigInt(101), // Submitter is 101
      submittedAt: new Date(),
    })

    // Attempt self-approval by Employee 101
    await expect(
      PriceListVersionService.approveVersion(
        {
          versionId: '50',
          approvalNotes: 'Self approving my own prices',
        },
        '101' // Actor is 101
      )
    ).rejects.toThrow('SEPARATION_OF_DUTIES_VIOLATION')
  })

  it('T077-2: should allow independent manager to approve submitted price list version', async () => {
    const p = prisma as any

    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(50),
      priceListId: BigInt(1),
      versionNumber: 2,
      status: 'PENDING_APPROVAL',
      submittedByEmployeeId: BigInt(101),
      submittedAt: new Date(),
    })

    vi.spyOn(p.priceListVersion, 'update').mockResolvedValue({
      id: BigInt(50),
      status: 'APPROVED',
      approvedByEmployeeId: BigInt(202),
    })

    vi.spyOn(PriceListVersionService, 'getVersionById').mockResolvedValue({
      id: '50',
      priceListId: '1',
      versionNumber: 2,
      currencyId: '1',
      status: 'APPROVED',
      effectiveFrom: '2026-01-01T00:00:00Z',
      taxInclusive: false,
      approvedByEmployeeId: '202',
      createdAt: '',
      updatedAt: '',
    })

    const auditSpy = vi.spyOn(PricingAuditService, 'logAction').mockResolvedValue({} as any)

    const approved = await PriceListVersionService.approveVersion(
      {
        versionId: '50',
        approvalNotes: 'Reviewed and approved by Pricing Manager',
      },
      '202' // Different actor
    )

    expect(approved.status).toBe('APPROVED')
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPROVED',
        actorEmployeeId: BigInt(202),
      })
    )
  })

  it('T077-3: should authorize minor cashier price override (<= 10%) without supervisor PIN', async () => {
    vi.spyOn(PricingAuditService, 'logPriceAudit').mockResolvedValue()

    // 5% discount: Original $100 -> Proposed $95
    const result = await PriceOverrideAuthorizerService.evaluateAndAuthorizeOverride({
      companyId: '1',
      originalPrice: '100.0000',
      proposedPrice: '95.0000',
      cashierEmployeeId: 'cashier-1',
      reasonCode: 'VIP_COURTESY',
      maxCashierDiscountPercent: 10,
    })

    expect(result.authorized).toBe(true)
    expect(result.requiresSupervisor).toBe(false)
    expect(result.discountPercentage).toBe('5.00')
    expect(result.approvedByEmployeeId).toBe('cashier-1')
  })

  it('T077-4: should require and validate supervisor PIN for price override exceeding 10%', async () => {
    vi.spyOn(PricingAuditService, 'logPriceAudit').mockResolvedValue()

    // 25% discount: Original $100 -> Proposed $75 (Exceeds 10% threshold)
    // 1. Without supervisor PIN -> rejects
    await expect(
      PriceOverrideAuthorizerService.evaluateAndAuthorizeOverride({
        companyId: '1',
        originalPrice: '100.0000',
        proposedPrice: '75.0000',
        cashierEmployeeId: 'cashier-1',
        reasonCode: 'COMPETITOR_PRICE_MATCH',
        maxCashierDiscountPercent: 10,
      })
    ).rejects.toThrow('requires supervisor PIN authorization')

    // 2. With supervisor PIN -> authorizes and logs
    const result = await PriceOverrideAuthorizerService.evaluateAndAuthorizeOverride({
      companyId: '1',
      originalPrice: '100.0000',
      proposedPrice: '75.0000',
      cashierEmployeeId: 'cashier-1',
      reasonCode: 'COMPETITOR_PRICE_MATCH',
      supervisorPin: 'SPV-999',
      maxCashierDiscountPercent: 10,
    })

    expect(result.authorized).toBe(true)
    expect(result.requiresSupervisor).toBe(true)
    expect(result.discountPercentage).toBe('25.00')
    expect(result.approvedByEmployeeId).toContain('SUPERVISOR')
  })

  it('T077-5: should allow submitter self-approval when allowSelfApproval SoD bypass is authorized', async () => {
    const p = prisma as any

    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(51),
      priceListId: BigInt(1),
      versionNumber: 3,
      status: 'PENDING_APPROVAL',
      submittedByEmployeeId: BigInt(101),
      submittedAt: new Date(),
    })

    vi.spyOn(p.priceListVersion, 'update').mockResolvedValue({
      id: BigInt(51),
      status: 'APPROVED',
      approvedByEmployeeId: BigInt(101),
    })

    vi.spyOn(PriceListVersionService, 'getVersionById').mockResolvedValue({
      id: '51',
      priceListId: '1',
      versionNumber: 3,
      currencyId: '1',
      status: 'APPROVED',
      effectiveFrom: '2026-01-01T00:00:00Z',
      taxInclusive: false,
      approvedByEmployeeId: '101',
      createdAt: '',
      updatedAt: '',
    })

    const auditSpy = vi.spyOn(PricingAuditService, 'logAction').mockResolvedValue({} as any)

    const approved = await PriceListVersionService.approveVersion(
      {
        versionId: '51',
        approvalNotes: 'Urgent promo approval by admin',
      },
      '101',
      { allowSelfApproval: true }
    )

    expect(approved.status).toBe('APPROVED')
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPROVED',
        actorEmployeeId: BigInt(101),
        notes: '[SoD Bypass Authorized] Urgent promo approval by admin',
        diffPayload: { sodBypassed: true },
      })
    )
  })
})
