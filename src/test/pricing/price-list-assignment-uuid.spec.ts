import { describe, it, expect, vi, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'

describe('PriceListAssignment & PosPricing SalesChannel UUID Safety', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('never passes non-UUID channel code "POS" to @db.Uuid salesChannelId filter when no SalesChannel row exists', async () => {
    const findChannelSpy = vi
      .spyOn(prisma.salesChannel, 'findFirst')
      .mockResolvedValue(null as any)

    const findManySpy = vi
      .spyOn((prisma as any).priceListAssignment, 'findMany')
      .mockResolvedValue([])

    const res = await PriceListAssignmentService.getCandidateAssignmentsForContext({
      companyId: '1',
      productId: '10',
      unitOfMeasureId: '1',
      quantity: '1',
      salesChannelId: 'POS',
    })

    expect(res).toEqual([])
    expect(findChannelSpy).toHaveBeenCalledWith({
      where: { companyId: 1n, code: 'POS', status: 'ACTIVE' },
      select: { id: true },
    })

    const callArg = findManySpy.mock.calls[0]?.[0] as any
    const scopeConditions = callArg?.where?.AND?.[0]?.OR as Array<Record<string, unknown>>
    expect(scopeConditions).toContainEqual({ scopeType: 'SALES_CHANNEL', targetId: 'POS' })
    expect(scopeConditions).not.toContainEqual({ salesChannelId: 'POS' })
  })

  it('resolves channel code "POS" to its SalesChannel UUID when an active channel exists', async () => {
    const channelUuid = '11111111-1111-4111-8111-111111111111'
    const findChannelSpy = vi
      .spyOn(prisma.salesChannel, 'findFirst')
      .mockResolvedValue({ id: channelUuid } as any)

    const findManySpy = vi
      .spyOn((prisma as any).priceListAssignment, 'findMany')
      .mockResolvedValue([])

    await PriceListAssignmentService.getCandidateAssignmentsForContext({
      companyId: '1',
      productId: '10',
      unitOfMeasureId: '1',
      quantity: '1',
      salesChannelId: 'POS',
    })

    expect(findChannelSpy).toHaveBeenCalledTimes(1)
    const callArg = findManySpy.mock.calls[0]?.[0] as any
    const scopeConditions = callArg?.where?.AND?.[0]?.OR as Array<Record<string, unknown>>
    expect(scopeConditions).toContainEqual({ scopeType: 'SALES_CHANNEL', targetId: 'POS' })
    expect(scopeConditions).toContainEqual({ scopeType: 'SALES_CHANNEL', targetId: channelUuid })
    expect(scopeConditions).toContainEqual({ salesChannelId: channelUuid })
  })

  it('queries @db.Uuid salesChannelId directly without extra lookup when valid UUID is provided', async () => {
    const channelUuid = '22222222-2222-4222-8222-222222222222'
    const findChannelSpy = vi.spyOn(prisma.salesChannel, 'findFirst')
    const findManySpy = vi
      .spyOn((prisma as any).priceListAssignment, 'findMany')
      .mockResolvedValue([])

    await PriceListAssignmentService.getCandidateAssignmentsForContext({
      companyId: '1',
      productId: '10',
      unitOfMeasureId: '1',
      quantity: '1',
      salesChannelId: channelUuid,
    })

    expect(findChannelSpy).not.toHaveBeenCalled()
    const callArg = findManySpy.mock.calls[0]?.[0] as any
    const scopeConditions = callArg?.where?.AND?.[0]?.OR as Array<Record<string, unknown>>
    expect(scopeConditions).toContainEqual({ scopeType: 'SALES_CHANNEL', targetId: channelUuid })
    expect(scopeConditions).toContainEqual({ salesChannelId: channelUuid })
  })

  it('PosPricingService.resolveEffectiveSalesChannelId resolves channel code to UUID when present and falls back safely', async () => {
    const channelUuid = '33333333-3333-4333-8333-333333333333'
    expect(
      await PosPricingService.resolveEffectiveSalesChannelId('1', null, channelUuid)
    ).toBe(channelUuid)

    vi.spyOn(prisma.salesChannel, 'findFirst').mockResolvedValueOnce({ id: channelUuid } as any)
    expect(await PosPricingService.resolveEffectiveSalesChannelId('1', null, 'POS')).toBe(
      channelUuid
    )

    vi.spyOn(prisma.salesChannel, 'findFirst').mockResolvedValueOnce(null as any)
    expect(await PosPricingService.resolveEffectiveSalesChannelId('1', null, 'POS')).toBe('POS')
  })
})
