/**
 * Unit Tests: Price Override Policy Precedence, Hard-Cap Monotonicity & Increase vs Decrease Math (T034)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { PriceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service'
import { calculateOverrideDelta } from '@/modules/pricing/utils/pricing-governance-math'
import { prisma } from '@/lib/db/prisma'
import { buildOverridePolicyFixture, createTestUuid } from './test-helpers'

describe('US3: Price Override Policies & Hard-Cap Monotonicity (T034)', () => {
  const service = new PriceOverridePolicyService()

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('separates price increases from price decreases (discountPercent = 0 on increases)', () => {
    const inc = calculateOverrideDelta('1000.0000', '1150.0000')
    expect(inc.direction).toBe('INCREASE')
    expect(inc.discountPercent).toBe('0.0000')
    expect(inc.increasePercent).toBe('15.0000')
    expect(inc.varianceAmount).toBe('150.0000')

    const dec = calculateOverrideDelta('1000.0000', '960.0000')
    expect(dec.direction).toBe('DECREASE')
    expect(dec.discountPercent).toBe('4.0000')
    expect(dec.increasePercent).toBe('0.0000')
    expect(dec.absoluteReduction).toBe('40.0000')
  })

  it('enforces Product > User > Role > Channel > Company precedence and clamps hard caps', async () => {
    const roleId = createTestUuid()
    const channelId = createTestUuid()

    vi.spyOn(prisma.employeeRoleAssignment, 'findMany').mockResolvedValue([
      { roleId },
    ] as any)

    vi.spyOn(prisma.priceOverridePolicy, 'findMany').mockResolvedValue([
      {
        ...buildOverridePolicyFixture({
          id: '1',
          scopeType: 'COMPANY',
          maxDiscountPercent: '10.0000',
          isHardCap: true, // Hard cap at 10%
        }),
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: null,
      },
      {
        ...buildOverridePolicyFixture({
          id: '2',
          scopeType: 'SALES_CHANNEL',
          salesChannelId: channelId,
          maxDiscountPercent: '15.0000',
          isHardCap: false,
        }),
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: null,
      },
      {
        ...buildOverridePolicyFixture({
          id: '3',
          scopeType: 'ROLE',
          roleId,
          maxDiscountPercent: '12.0000',
          isHardCap: false,
        }),
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: null,
      },
      {
        ...buildOverridePolicyFixture({
          id: '4',
          scopeType: 'USER',
          employeeId: '10',
          maxDiscountPercent: '20.0000', // User limit 20%, but company hard cap 10% must clamp it!
          isHardCap: false,
        }),
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: null,
      },
    ] as any)

    const effective = await service.resolveEffectivePolicyForContext({
      companyId: '1',
      employeeId: '10',
      salesChannelId: channelId,
      productId: '500',
    })

    expect(effective.winningScopeType).toBe('USER')
    expect(effective.hardCapApplied).toBe(true)
    expect(effective.effectiveMaxDiscountPercent).toBe('10.0000')
  })

  it('allows 4% decrease within 5% limit with reason and requires approval for 10% decrease', async () => {
    vi.spyOn(prisma.employeeRoleAssignment, 'findMany').mockResolvedValue([])
    vi.spyOn(prisma.priceOverridePolicy, 'findMany').mockResolvedValue([
      {
        ...buildOverridePolicyFixture({
          id: '10',
          scopeType: 'USER',
          employeeId: '10',
          maxDiscountPercent: '5.0000',
          requireReason: true,
          requireApprovalAboveLimit: true,
        }),
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: null,
      },
    ] as any)

    const within = await service.validateLineOverride({
      companyId: '1',
      employeeId: '10',
      productId: '500',
      quantity: '1',
      unitOfMeasureId: '1',
      currencyId: 1,
      referenceUnitPrice: '1000.0000',
      requestedUnitPrice: '960.0000', // 4%
      overrideReason: 'Loyalty courtesy',
    })
    expect(within.status).toBe('WITHIN_LIMIT')
    expect(within.requiresApproval).toBe(false)

    const missingReason = await service.validateLineOverride({
      companyId: '1',
      employeeId: '10',
      productId: '500',
      quantity: '1',
      unitOfMeasureId: '1',
      currencyId: 1,
      referenceUnitPrice: '1000.0000',
      requestedUnitPrice: '960.0000',
      overrideReason: '',
    })
    expect(missingReason.status).toBe('BLOCKED')

    const above = await service.validateLineOverride({
      companyId: '1',
      employeeId: '10',
      productId: '500',
      quantity: '1',
      unitOfMeasureId: '1',
      currencyId: 1,
      referenceUnitPrice: '1000.0000',
      requestedUnitPrice: '900.0000', // 10%
      overrideReason: 'Bulk VIP match',
    })
    expect(above.status).toBe('APPROVAL_REQUIRED')
    expect(above.requiresApproval).toBe(true)
  })
})
