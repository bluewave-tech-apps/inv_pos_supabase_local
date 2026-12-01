/**
 * Vitest: Price List Master Definition, Versioning & Immutable Publishing Lifecycle
 * User Story: US1
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  CreatePriceListRequestSchema,
  CreateVersionRequestSchema,
  SubmitVersionRequestSchema,
  ApproveVersionRequestSchema,
  RejectVersionRequestSchema,
  PublishVersionRequestSchema,
} from '@/modules/pricing/schemas/price-list.schema'
import { PriceListService } from '@/modules/pricing/services/price-list.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { PriceListVersionService } from '@/modules/pricing/services/price-list-version.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'
import { prisma } from '@/lib/db/prisma'

describe('User Story 1: Price List Master Definition & Versioning Lifecycle', () => {
  it('should validate CreatePriceListRequestSchema correctly', () => {
    // Valid request
    const valid = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'RETAIL_2026',
      name: 'Retail Selling Prices 2026',
      description: 'Standard retail store prices',
      type: 'RETAIL',
      allowManualOverride: true,
      currencyId: '1',
      initialEffectiveFrom: new Date().toISOString(),
    })
    expect(valid.success).toBe(true)

    // Invalid lowercase code
    const invalidCode = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'retail-2026-lowercase',
      name: 'Retail',
      type: 'RETAIL',
      currencyId: '1',
    })
    expect(invalidCode.success).toBe(false)

    // Invalid short name
    const invalidName = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'RETAIL',
      name: 'R',
      type: 'RETAIL',
      currencyId: '1',
    })
    expect(invalidName.success).toBe(false)
  })

  it('should validate version submission, approval, rejection, and publishing schemas', () => {
    // Submit with short notes should fail
    const submitInvalid = SubmitVersionRequestSchema.safeParse({
      versionId: '10',
      notes: 'ok',
    })
    expect(submitInvalid.success).toBe(false)

    // Submit with valid notes
    const submitValid = SubmitVersionRequestSchema.safeParse({
      versionId: '10',
      notes: 'Ready for commercial manager review',
    })
    expect(submitValid.success).toBe(true)

    // Reject without reason should fail
    const rejectInvalid = RejectVersionRequestSchema.safeParse({
      versionId: '10',
      rejectionReason: 'no',
    })
    expect(rejectInvalid.success).toBe(false)

    // Reject with reason
    const rejectValid = RejectVersionRequestSchema.safeParse({
      versionId: '10',
      rejectionReason: 'Markup on electronics is too low. Please revise.',
    })
    expect(rejectValid.success).toBe(true)

    // Publish
    const publishValid = PublishVersionRequestSchema.safeParse({
      versionId: '10',
      forceOverrideWarnings: false,
    })
    expect(publishValid.success).toBe(true)
  })

  it('should execute version lifecycle state transitions correctly', async () => {
    // Simulate lifecycle state machine logic
    const states = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'RETIRED']
    
    // Valid transitions
    expect(PriceListVersionService.isValidTransition('DRAFT', 'PENDING_APPROVAL')).toBe(true)
    expect(PriceListVersionService.isValidTransition('DRAFT', 'PUBLISHED')).toBe(true) // Direct publish allowed when approval disabled
    expect(PriceListVersionService.isValidTransition('PENDING_APPROVAL', 'APPROVED')).toBe(true)
    expect(PriceListVersionService.isValidTransition('PENDING_APPROVAL', 'DRAFT')).toBe(true) // Rejection returns to DRAFT
    expect(PriceListVersionService.isValidTransition('APPROVED', 'PUBLISHED')).toBe(true)
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'RETIRED')).toBe(true)

    // Prohibited transitions
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'DRAFT')).toBe(false) // Immutable!
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'PENDING_APPROVAL')).toBe(false)
    expect(PriceListVersionService.isValidTransition('RETIRED', 'PUBLISHED')).toBe(false)
    expect(PriceListVersionService.isValidTransition('RETIRED', 'DRAFT')).toBe(false)
  })

  it('should verify published version immutability check', () => {
    // Verifies helper function detecting published/retired version status
    expect(PriceListVersionService.isVersionImmutable('PUBLISHED')).toBe(true)
    expect(PriceListVersionService.isVersionImmutable('RETIRED')).toBe(true)
    expect(PriceListVersionService.isVersionImmutable('DRAFT')).toBe(false)
    expect(PriceListVersionService.isVersionImmutable('PENDING_APPROVAL')).toBe(false)
    expect(PriceListVersionService.isVersionImmutable('APPROVED')).toBe(false)
  })
})

describe('Master Price List Enable/Disable Safeguards & Active Assignment Guard', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('computes disable impact counts and blocks disabling company default price list', async () => {
    vi.spyOn((prisma as any).priceList, 'findUnique').mockResolvedValue({
      id: 10n,
      companyId: 1n,
      code: 'DEFAULT_LIST',
      name: 'Company Default List',
      status: 'ACTIVE',
      isDefault: true,
    })
    vi.spyOn((prisma as any).pricingSetting, 'findFirst').mockResolvedValue({ id: 1n })
    vi.spyOn((prisma as any).priceListAssignment, 'findMany').mockResolvedValue([
      { id: 1n, scopeType: 'SALES_CHANNEL', salesChannelId: 'uuid-1' },
      { id: 2n, scopeType: 'BRANCH', salesChannelId: null },
    ])
    vi.spyOn(prisma.posTerminal, 'count').mockResolvedValue(1)
    vi.spyOn(prisma.customerGroup, 'count').mockResolvedValue(2)

    const impact = await PriceListService.getDisableImpact('10')
    expect(impact.isCompanyDefault).toBe(true)
    expect(impact.canDisable).toBe(false)
    expect(impact.activeChannelAssignmentsCount).toBe(1)
    expect(impact.activeOtherAssignmentsCount).toBe(1)
    expect(impact.posTerminalDefaultsCount).toBe(1)
    expect(impact.customerGroupDefaultsCount).toBe(2)
    expect(impact.totalActiveReferences).toBe(5)

    await expect(PriceListService.deactivatePriceList('10', '99')).rejects.toThrow(
      /CANNOT_DISABLE_COMPANY_DEFAULT/
    )
  })

  it('transitions ACTIVE -> INACTIVE via deactivatePriceList and INACTIVE -> ACTIVE via activatePriceList', async () => {
    vi.spyOn(PriceListService, 'getDisableImpact').mockResolvedValue({
      priceListId: '20',
      code: 'PROMO_SUMMER',
      name: 'Summer Promo',
      status: 'ACTIVE',
      isCompanyDefault: false,
      activeChannelAssignmentsCount: 2,
      activeOtherAssignmentsCount: 0,
      posTerminalDefaultsCount: 0,
      customerGroupDefaultsCount: 0,
      totalActiveReferences: 2,
      canDisable: true,
      blockReason: null,
    })

    const updateSpy = vi.spyOn((prisma as any).priceList, 'update').mockResolvedValue({})
    const auditSpy = vi
      .spyOn(PricingAuditService, 'logAction')
      .mockResolvedValue({} as any)
    vi.spyOn(PriceListService, 'getPriceListById').mockResolvedValue({
      id: '20',
      companyId: '1',
      code: 'PROMO_SUMMER',
      name: 'Summer Promo',
      type: 'PROMOTION',
      status: 'INACTIVE',
      allowManualOverride: false,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const disabled = await PriceListService.deactivatePriceList('20', '5')
    expect(disabled.status).toBe('INACTIVE')
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 20n },
        data: expect.objectContaining({ status: 'INACTIVE', updatedByEmployeeId: 5n }),
      })
    )
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        priceListId: 20n,
        diffPayload: expect.objectContaining({ previousStatus: 'ACTIVE', newStatus: 'INACTIVE' }),
      })
    )

    vi.spyOn((prisma as any).priceList, 'findUnique').mockResolvedValue({
      id: 20n,
      status: 'INACTIVE',
    })
    vi.spyOn(PriceListService, 'getPriceListById').mockResolvedValue({
      id: '20',
      companyId: '1',
      code: 'PROMO_SUMMER',
      name: 'Summer Promo',
      type: 'PROMOTION',
      status: 'ACTIVE',
      allowManualOverride: false,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const enabled = await PriceListService.activatePriceList('20', '5')
    expect(enabled.status).toBe('ACTIVE')
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 20n },
        data: expect.objectContaining({ status: 'ACTIVE', archivedAt: null }),
      })
    )
  })

  it('rejects Scope Assignments targeting an INACTIVE or ARCHIVED price list', async () => {
    vi.spyOn(prisma as any, '$transaction').mockImplementation(async (cb: any) =>
      cb({
        priceList: {
          findFirst: vi.fn().mockResolvedValue({
            id: 30n,
            name: 'Disabled List',
            status: 'INACTIVE',
            archivedAt: null,
          }),
        },
      })
    )

    await expect(
      PriceListAssignmentService.createAssignment({
        companyId: '1',
        priceListId: '30',
        scopeType: 'COMPANY',
        targetId: null,
        isDefault: false,
        priority: 1,
        validFrom: new Date().toISOString(),
        validTo: null,
        isActive: true,
      })
    ).rejects.toThrow(/PRICE_LIST_NOT_ACTIVE/)
  })
})
