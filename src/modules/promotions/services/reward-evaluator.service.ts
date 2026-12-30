import Decimal from 'decimal.js'
import {
  calculateFixedAmountDiscount,
  calculatePercentageDiscount,
  selectMatchingVolumeTier,
  toPromoDecimal,
  type VolumeTierInput,
} from '../utils/promotion-math'
import type {
  PromotionCartLineInput,
  PromotionEvaluationContext,
} from '../types/promotions.types'

export interface EvaluatedGiftDescriptor {
  giftProductId?: string | null
  giftVariantId?: string | null
  giftInventoryItemId?: string | null
  giftWarehouseId?: string | null
  giftQuantity: string
}

export interface EvaluatedRewardOutput {
  totalDiscount: string
  uncappedDiscount?: string
  wasCapped?: boolean
  capAmount?: string | null
  eligibleLineIds: string[]
  perLineDirectDiscounts?: Record<string, string>
  gifts: EvaluatedGiftDescriptor[]
  notes: string[]
}

export class RewardEvaluatorService {
  private selectTargetLines(
    reward: any,
    ctx: PromotionEvaluationContext,
    matchingLineIds: string[]
  ): PromotionCartLineInput[] {
    const targetType = reward.targetType ?? 'ENTIRE_CART'
    switch (targetType) {
      case 'ENTIRE_CART':
        return ctx.lines
      case 'MATCHING_CONDITION_ITEMS':
        return matchingLineIds.length
          ? ctx.lines.filter((l) => matchingLineIds.includes(l.lineId))
          : ctx.lines
      case 'SPECIFIC_PRODUCTS':
        return ctx.lines.filter(
          (l) => reward.targetProductId != null && String(l.productId) === String(reward.targetProductId)
        )
      case 'SPECIFIC_CATEGORIES':
        return ctx.lines.filter(
          (l) => reward.targetCategoryId != null && String(l.categoryId) === String(reward.targetCategoryId)
        )
      case 'SPECIFIC_BRANDS':
        return ctx.lines.filter(
          (l) => reward.targetBrandId != null && String(l.brandId) === String(reward.targetBrandId)
        )
      case 'CHEAPEST_ITEM': {
        if (!ctx.lines.length) return []
        const sorted = [...ctx.lines].sort(
          (a, b) => Number(a.unitPrice) - Number(b.unitPrice)
        )
        return [sorted[0]]
      }
      case 'MOST_EXPENSIVE_ITEM': {
        if (!ctx.lines.length) return []
        const sorted = [...ctx.lines].sort(
          (a, b) => Number(b.unitPrice) - Number(a.unitPrice)
        )
        return [sorted[0]]
      }
      default:
        return ctx.lines
    }
  }

  evaluateRewards(
    rewards: any[],
    ctx: PromotionEvaluationContext,
    matchingLineIds: string[],
    versionDiscountCap?: string | number | null
  ): EvaluatedRewardOutput {
    let accumulatedDiscount = new Decimal(0)
    let accumulatedUncapped = new Decimal(0)
    const eligibleSet = new Set<string>()
    const gifts: EvaluatedGiftDescriptor[] = []
    const notes: string[] = []
    const perLineDirectDiscounts: Record<string, Decimal> = {}

    for (const reward of rewards) {
      const targetLines = this.selectTargetLines(reward, ctx, matchingLineIds)
      targetLines.forEach((l) => eligibleSet.add(l.lineId))
      const eligibleSubtotal = targetLines.reduce(
        (acc, l) => acc.plus(toPromoDecimal(l.lineSubtotal)),
        new Decimal(0)
      )
      const eligibleQty = targetLines.reduce(
        (acc, l) => acc.plus(toPromoDecimal(l.quantity)),
        new Decimal(0)
      )

      let rewardDiscount = new Decimal(0)
      let rawRewardDiscount = new Decimal(0)

      switch (reward.rewardType) {
        case 'PERCENTAGE': {
          rawRewardDiscount = calculatePercentageDiscount({
            eligibleAmount: eligibleSubtotal,
            discountPercent: reward.discountPercent ?? 0,
            maxDiscountAmount: null,
          })
          rewardDiscount = calculatePercentageDiscount({
            eligibleAmount: eligibleSubtotal,
            discountPercent: reward.discountPercent ?? 0,
            maxDiscountAmount: reward.maxDiscountCap ?? versionDiscountCap,
          })
          break
        }
        case 'FIXED_AMOUNT': {
          rewardDiscount = calculateFixedAmountDiscount({
            eligibleAmount: eligibleSubtotal,
            discountAmount: reward.discountAmount ?? 0,
          })
          rawRewardDiscount = rewardDiscount
          break
        }
        case 'FIXED_UNIT_PRICE': {
          const promoPrice = toPromoDecimal(reward.fixedUnitPrice ?? 0)
          for (const line of targetLines) {
            const unitDiff = Decimal.max(
              0,
              toPromoDecimal(line.unitPrice).minus(promoPrice)
            )
            const lineDisc = unitDiff.mul(toPromoDecimal(line.quantity))
            if (lineDisc.gt(0)) {
              rewardDiscount = rewardDiscount.plus(lineDisc)
              perLineDirectDiscounts[line.lineId] = (
                perLineDirectDiscounts[line.lineId] ?? new Decimal(0)
              ).plus(lineDisc)
            }
          }
          rawRewardDiscount = rewardDiscount
          break
        }
        case 'BUY_X_GET_Y_FREE':
        case 'BUY_X_GET_PERCENT_OFF':
        case 'FREE_QUANTITY': {
          const buyQ = Math.max(1, Number(reward.buyQuantity ?? 1))
          const getQ = Math.max(0, Number(reward.getQuantity ?? 1))
          const bundleSize = buyQ + getQ
          const freeSets = Math.floor(eligibleQty.toNumber() / bundleSize)
          let freeUnitsRemaining = freeSets * getQ
          const offPct =
            reward.rewardType === 'BUY_X_GET_PERCENT_OFF'
              ? Number(reward.discountPercent ?? 100)
              : 100

          if (freeUnitsRemaining > 0) {
            // Retail best practice: discount lowest-priced qualifying units first
            const unitSorted = [...targetLines].sort(
              (a, b) => Number(a.unitPrice) - Number(b.unitPrice)
            )
            for (const line of unitSorted) {
              if (freeUnitsRemaining <= 0) break
              const lineQty = toPromoDecimal(line.quantity).toNumber()
              const take = Math.min(freeUnitsRemaining, lineQty)
              const disc = toPromoDecimal(line.unitPrice)
                .mul(take)
                .mul(offPct)
                .div(100)
              rewardDiscount = rewardDiscount.plus(disc)
              perLineDirectDiscounts[line.lineId] = (
                perLineDirectDiscounts[line.lineId] ?? new Decimal(0)
              ).plus(disc)
              freeUnitsRemaining -= take
            }
          }
          rawRewardDiscount = rewardDiscount
          break
        }
        case 'VOLUME_TIER': {
          const tiers: VolumeTierInput[] = (reward.tiers ??
            reward.tierDefinitionJson ??
            []) as VolumeTierInput[]
          const tier = selectMatchingVolumeTier(tiers, eligibleQty)
          if (tier) {
            if (tier.discountPercent != null) {
              rawRewardDiscount = calculatePercentageDiscount({
                eligibleAmount: eligibleSubtotal,
                discountPercent: tier.discountPercent,
                maxDiscountAmount: null,
              })
              rewardDiscount = calculatePercentageDiscount({
                eligibleAmount: eligibleSubtotal,
                discountPercent: tier.discountPercent,
                maxDiscountAmount: reward.maxDiscountCap ?? versionDiscountCap,
              })
            } else if (tier.discountAmount != null) {
              rewardDiscount = calculateFixedAmountDiscount({
                eligibleAmount: eligibleSubtotal,
                discountAmount: tier.discountAmount,
              })
              rawRewardDiscount = rewardDiscount
            }
            notes.push(`Matched volume tier >= ${tier.minQuantity}`)
          }
          break
        }
        case 'FREE_GIFT':
        case 'FREE_GIFT_ITEM': {
          gifts.push({
            giftProductId: reward.giftProductId ? String(reward.giftProductId) : null,
            giftVariantId: reward.giftVariantId ? String(reward.giftVariantId) : null,
            giftInventoryItemId: reward.giftInventoryItemId
              ? String(reward.giftInventoryItemId)
              : null,
            giftWarehouseId: reward.giftWarehouseId ? String(reward.giftWarehouseId) : null,
            giftQuantity: String(reward.giftQuantity ?? '1.0000'),
          })
          break
        }
      }

      if (reward.maxDiscountCap != null) {
        rewardDiscount = Decimal.min(rewardDiscount, toPromoDecimal(reward.maxDiscountCap))
      }

      accumulatedUncapped = accumulatedUncapped.plus(rawRewardDiscount)
      accumulatedDiscount = accumulatedDiscount.plus(rewardDiscount)
    }

    if (versionDiscountCap != null) {
      accumulatedDiscount = Decimal.min(
        accumulatedDiscount,
        toPromoDecimal(versionDiscountCap)
      )
    }

    const totalCartSubtotal = ctx.lines.reduce(
      (acc, l) => acc.plus(toPromoDecimal(l.lineSubtotal)),
      new Decimal(0)
    )
    accumulatedUncapped = Decimal.min(accumulatedUncapped, totalCartSubtotal)
    accumulatedDiscount = Decimal.min(accumulatedDiscount, totalCartSubtotal)

    const wasCapped = accumulatedDiscount.lt(accumulatedUncapped)
    const capAmount = wasCapped
      ? accumulatedDiscount.toDecimalPlaces(4).toFixed(4)
      : null

    const formattedPerLine: Record<string, string> = {}
    for (const [k, v] of Object.entries(perLineDirectDiscounts)) {
      formattedPerLine[k] = v.toDecimalPlaces(4).toFixed(4)
    }

    return {
      totalDiscount: accumulatedDiscount.toDecimalPlaces(4).toFixed(4),
      uncappedDiscount: accumulatedUncapped.toDecimalPlaces(4).toFixed(4),
      wasCapped,
      capAmount,
      eligibleLineIds: Array.from(eligibleSet),
      perLineDirectDiscounts: Object.keys(formattedPerLine).length
        ? formattedPerLine
        : undefined,
      gifts,
      notes,
    }
  }
}

export const rewardEvaluatorService = new RewardEvaluatorService()
