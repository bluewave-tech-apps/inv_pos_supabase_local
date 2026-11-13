import { describe, it, expect } from 'vitest'
import { ConditionGroupInputSchema } from '@/modules/promotions/schemas/condition.schema'
import { RewardInputSchema } from '@/modules/promotions/schemas/reward.schema'
import { conditionEvaluatorService } from '@/modules/promotions/services/condition-evaluator.service'
import { rewardEvaluatorService } from '@/modules/promotions/services/reward-evaluator.service'
import type { PromotionEvaluationContext } from '@/modules/promotions/types/promotions.types'

describe('Promotion Conditions AST, Scopes, Channels & Rewards Evaluators', () => {
  const sampleCart: PromotionEvaluationContext = {
    companyId: '1',
    branchId: '10',
    storeId: 'store-1',
    warehouseId: '100',
    channel: 'POS',
    customerId: '501',
    customerGroupId: '5',
    priceListId: '2',
    evaluatedAt: '2026-07-15T15:30:00Z',
    lines: [
      {
        lineId: 'l1',
        inventoryItemId: '1001',
        productId: '201',
        variantId: '301',
        categoryId: '11',
        brandId: '1',
        quantity: '2',
        unitPrice: '50.0000',
        lineSubtotal: '100.0000',
      },
      {
        lineId: 'l2',
        inventoryItemId: '1002',
        productId: '202',
        variantId: '302',
        categoryId: '12',
        brandId: '2',
        quantity: '3',
        unitPrice: '20.0000',
        lineSubtotal: '60.0000',
      },
    ],
  }

  it('rejects overlapping volume tiers via Zod schema', () => {
    const res = RewardInputSchema.safeParse({
      rewardType: 'VOLUME_TIER',
      targetType: 'ENTIRE_CART',
      tiers: [
        { minQuantity: 1, maxQuantity: 5, discountPercent: 5 },
        { minQuantity: 4, maxQuantity: 10, discountPercent: 10 },
      ],
    })
    expect(res.success).toBe(false)
  })

  it('evaluates nested AND / OR / NOT condition groups and identifies matching lines', () => {
    const group = ConditionGroupInputSchema.parse({
      logicalOperator: 'AND',
      conditions: [
        {
          conditionType: 'CART_SUBTOTAL',
          operator: 'GREATER_THAN_OR_EQUAL',
          numericValue: 100,
        },
      ],
      childGroups: [
        {
          logicalOperator: 'OR',
          conditions: [
            { conditionType: 'CATEGORY', operator: 'EQUALS', categoryId: '11' },
            { conditionType: 'BRAND', operator: 'EQUALS', brandId: '999' },
          ],
          childGroups: [],
        },
        {
          logicalOperator: 'AND',
          conditions: [
            { conditionType: 'CHANNEL', operator: 'EQUALS', stringValue: 'ONLINE_STORE', isNegated: true },
          ],
          childGroups: [],
        },
      ],
    })

    const evalRes = conditionEvaluatorService.evaluateConditionTree(group, sampleCart)
    expect(evalRes.matched).toBe(true)
    expect(evalRes.matchingLineIds).toContain('l1')
  })

  it('enforces scope and channel restrictions with explicit rejection reasons', () => {
    const scopeFail = conditionEvaluatorService.evaluateScopesAndChannels(
      [{ scopeType: 'BRANCH', branchId: '99', isExcluded: false }],
      [{ channel: 'ONLINE_STORE', isAllowed: true }],
      sampleCart
    )
    expect(scopeFail.matched).toBe(false)
    expect(scopeFail.reasons.length).toBeGreaterThanOrEqual(1)

    const scopePass = conditionEvaluatorService.evaluateScopesAndChannels(
      [{ scopeType: 'BRANCH', branchId: '10', isExcluded: false }],
      [{ channel: 'POS', isAllowed: true }],
      sampleCart
    )
    expect(scopePass.matched).toBe(true)
  })

  it('calculates Buy X Get Y Free selecting cheapest eligible item and Volume Tiers accurately', () => {
    const bxgyResult = rewardEvaluatorService.evaluateRewards(
      [
        {
          rewardType: 'BUY_X_GET_Y_FREE',
          targetType: 'ENTIRE_CART',
          buyQuantity: '2',
          getQuantity: '1',
        },
      ],
      sampleCart,
      ['l1', 'l2']
    )
    // Total units = 2 + 3 = 5. For Buy 2 Get 1 Free (group of 3): 1 free unit. Cheapest item costs $20.0000
    expect(bxgyResult.totalDiscount).toBe('20.0000')

    const tierResult = rewardEvaluatorService.evaluateRewards(
      [
        {
          rewardType: 'VOLUME_TIER',
          targetType: 'ENTIRE_CART',
          tiers: [
            { minQuantity: 1, maxQuantity: 4, discountPercent: 5 },
            { minQuantity: 5, maxQuantity: 10, discountPercent: 10 },
          ],
        },
      ],
      sampleCart,
      ['l1', 'l2']
    )
    // Cart qty = 5 -> matches 10% of $160 = $16.0000
    expect(tierResult.totalDiscount).toBe('16.0000')
  })
})

