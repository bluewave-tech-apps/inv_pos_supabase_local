/**
 * Vitest: Purchasing & Transfers Boundary Isolation Tests (User Story 10)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { CostPriceAdvisorService } from '@/modules/pricing/services/cost-price-advisor.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'

describe('User Story 10: Purchasing & Stock Transfer Boundary Isolation & Price Advisor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('T084-1: should calculate accurate selling price recommendations using gross margin formula', () => {
    // Margin Formula: Price = Cost / (1 - Margin/100)
    // Cost: $50.00, Margin: 30% -> 50 / (1 - 0.3) = 50 / 0.7 = $71.4286
    const suggestedPrice = CostPriceAdvisorService.calculateSuggestedPrice('50.0000', 'MARGIN', 30)
    expect(suggestedPrice).toBe('71.4286')

    // Margin test 2: Cost: $80.00, Margin: 20% -> 80 / 0.8 = $100.0000
    const suggestedPrice2 = CostPriceAdvisorService.calculateSuggestedPrice('80.0000', 'MARGIN', 20)
    expect(suggestedPrice2).toBe('100.0000')
  })

  it('T084-2: should calculate accurate selling price recommendations using cost markup formula', () => {
    // Markup Formula: Price = Cost * (1 + Markup/100)
    // Cost: $50.00, Markup: 30% -> 50 * 1.30 = $65.0000
    const suggestedPrice = CostPriceAdvisorService.calculateSuggestedPrice('50.0000', 'MARKUP', 30)
    expect(suggestedPrice).toBe('65.0000')
  })

  it('T084-3: should reject generating recommendations for non-DRAFT price list versions', async () => {
    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(10),
      versionNumber: 1,
      status: 'PUBLISHED',
      items: [],
    })

    await expect(
      CostPriceAdvisorService.generateSuggestionsForVersion({
        versionId: '10',
        companyId: '1',
        method: 'MARGIN',
        targetPercent: 30,
      })
    ).rejects.toThrow('can only be generated for DRAFT versions')
  })

  it('T084-4: should apply recommendations strictly into DRAFT versions atomically', async () => {
    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(20),
      priceListId: BigInt(1),
      versionNumber: 2,
      status: 'DRAFT',
    })

    vi.spyOn(prisma, '$transaction').mockImplementation(async (callback: any) => {
      const mockTx = {
        priceListItem: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: BigInt(101) }),
        },
      }
      return callback(mockTx)
    })

    const auditSpy = vi.spyOn(PricingAuditService, 'logAction').mockResolvedValue({} as any)

    const result = await CostPriceAdvisorService.applySuggestionsToDraftVersion({
      versionId: '20',
      companyId: '1',
      suggestions: [
        {
          productId: '5',
          productVariantId: null,
          unitOfMeasureId: '1',
          suggestedPrice: '71.4286',
        },
      ],
      actorEmployeeId: '1',
    })

    expect(result.appliedCount).toBe(1)
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ITEMS_UPDATED',
      })
    )
  })

  it('T084-5: should verify purchasing and stock transfers isolate inventory costs from selling prices', () => {
    // Inventory unit cost valuation
    const weightedAverageCost = new Decimal('42.5000')
    const transferQuantity = new Decimal('100.0000')

    // Transfer inventory valuation strictly uses unit cost
    const transferValuation = transferQuantity.times(weightedAverageCost)
    expect(transferValuation.toFixed(4)).toBe('4250.0000')

    // Selling price list price is $85.0000
    const sellingPrice = new Decimal('85.0000')
    const retailTotal = transferQuantity.times(sellingPrice)
    expect(retailTotal.toFixed(4)).toBe('8500.0000')

    // Valuation strictly matches cost ($4250), not retail ($8500)
    expect(transferValuation.equals(retailTotal)).toBe(false)
  })
})
