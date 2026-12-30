import Decimal from 'decimal.js'
import type {
  PromotionCartLineInput,
  PromotionEvaluationContext,
} from '../types/promotions.types'
import { toPromoDecimal } from '../utils/promotion-math'

export interface ConditionEvalResult {
  matched: boolean
  matchingLineIds: string[]
  reasons: string[]
}

function compareScalar(
  actual: number | string | null | undefined,
  operator: string,
  expected: any,
  expectedMax?: any,
  jsonValues?: any[] | null
): boolean {
  if (actual === null || actual === undefined) {
    return operator === 'NOT_EQUALS' || operator === 'NOT_IN'
  }

  const list = Array.isArray(jsonValues)
    ? jsonValues.map(String)
    : expected != null
      ? [String(expected)]
      : []

  switch (operator) {
    case 'EQUALS':
      return String(actual) === String(expected)
    case 'NOT_EQUALS':
      return String(actual) !== String(expected)
    case 'IN':
      return list.includes(String(actual))
    case 'NOT_IN':
      return !list.includes(String(actual))
    case 'GREATER_THAN':
      return Number(actual) > Number(expected)
    case 'GREATER_THAN_OR_EQUAL':
      return Number(actual) >= Number(expected)
    case 'LESS_THAN':
      return Number(actual) < Number(expected)
    case 'LESS_THAN_OR_EQUAL':
      return Number(actual) <= Number(expected)
    case 'BETWEEN':
      return Number(actual) >= Number(expected) && Number(actual) <= Number(expectedMax)
    default:
      return false
  }
}

export class ConditionEvaluatorService {
  /**
   * Checks whether the transaction fits scope & channel constraints (including exclusions).
   */
  evaluateScopesAndChannels(
    scopes: Array<{
      scopeType: string
      branchId?: string | number | bigint | null
      storeId?: string | null
      warehouseId?: string | number | bigint | null
      posTerminalId?: string | null
      customerGroupId?: string | number | bigint | null
      customerId?: string | number | bigint | null
      priceListId?: string | number | bigint | null
      salesChannelId?: string | null
      isExcluded?: boolean
    }>,
    channels: Array<{ channel: string; isAllowed?: boolean }>,
    ctx: PromotionEvaluationContext
  ): { matched: boolean; reasons: string[] } {
    const reasons: string[] = []

    // 1. Channel check
    if (channels.length > 0) {
      const candidateChannels = [
        ctx.channel,
        ctx.salesChannelCode,
        ctx.salesChannelId,
      ].filter(Boolean) as string[]

      const explicitAllow = channels.some(
        (c) =>
          (c.isAllowed ?? true) &&
          (c.channel === 'ALL' || candidateChannels.includes(c.channel))
      )
      const explicitDeny = channels.some(
        (c) => c.isAllowed === false && candidateChannels.includes(c.channel)
      )
      if (!explicitAllow || explicitDeny) {
        reasons.push(`Channel ${ctx.channel} is not enabled for this promotion`)
      }
    }

    // 2. Scope checks: separate inclusions and exclusions
    const exclusions = scopes.filter((s) => s.isExcluded)
    const inclusions = scopes.filter((s) => !s.isExcluded)

    const scopeMatchesCtx = (s: (typeof scopes)[number]): boolean => {
      switch (s.scopeType) {
        case 'ALL_BRANCHES':
          return true
        case 'BRANCH':
          return s.branchId != null && String(s.branchId) === String(ctx.branchId)
        case 'STORE':
          return s.storeId != null && String(s.storeId) === String(ctx.storeId)
        case 'WAREHOUSE':
          return s.warehouseId != null && String(s.warehouseId) === String(ctx.warehouseId)
        case 'POS_TERMINAL':
          return (
            s.posTerminalId != null && String(s.posTerminalId) === String(ctx.posTerminalId)
          )
        case 'CUSTOMER_GROUP':
          return (
            s.customerGroupId != null &&
            ctx.customerGroupId != null &&
            String(s.customerGroupId) === String(ctx.customerGroupId)
          )
        case 'CUSTOMER':
          return (
            s.customerId != null &&
            ctx.customerId != null &&
            String(s.customerId) === String(ctx.customerId)
          )
        case 'PRICE_LIST':
          return (
            s.priceListId != null &&
            ctx.priceListId != null &&
            String(s.priceListId) === String(ctx.priceListId)
          )
        case 'SALES_CHANNEL':
          return (
            s.salesChannelId != null &&
            ctx.salesChannelId != null &&
            String(s.salesChannelId) === String(ctx.salesChannelId)
          )
        default:
          return false
      }
    }

    if (exclusions.some(scopeMatchesCtx)) {
      reasons.push('Transaction matches an excluded scope target')
    }

    if (inclusions.length > 0 && !inclusions.some((inc) => inc.scopeType === 'ALL_BRANCHES' || scopeMatchesCtx(inc))) {
      reasons.push('Transaction does not match any included scope')
    }

    return { matched: reasons.length === 0, reasons }
  }

  /**
   * Evaluates happy hour / day-of-week schedule windows if defined.
   */
  evaluateSchedules(
    schedules: Array<{
      dayOfWeek?: number | null
      startTimeLocal?: string | null
      endTimeLocal?: string | null
      specificDate?: string | Date | null
    }>,
    evaluatedAtIso?: string
  ): { matched: boolean; reasons: string[] } {
    if (!schedules.length) return { matched: true, reasons: [] }
    const dt = evaluatedAtIso ? new Date(evaluatedAtIso) : new Date()
    const dow = dt.getUTCDay()
    const hhmm = dt.toISOString().slice(11, 16)
    const ymd = dt.toISOString().slice(0, 10)

    const matchedAny = schedules.some((sc) => {
      if (sc.specificDate) {
        const scYmd =
          sc.specificDate instanceof Date
            ? sc.specificDate.toISOString().slice(0, 10)
            : String(sc.specificDate).slice(0, 10)
        if (scYmd !== ymd) return false
      }
      if (sc.dayOfWeek != null && sc.dayOfWeek !== dow) return false
      if (sc.startTimeLocal && hhmm < sc.startTimeLocal.slice(0, 5)) return false
      if (sc.endTimeLocal && hhmm > sc.endTimeLocal.slice(0, 5)) return false
      return true
    })

    return matchedAny
      ? { matched: true, reasons: [] }
      : { matched: false, reasons: ['Outside active promotion schedule / happy-hour window'] }
  }

  private evaluateSingleCondition(
    cond: any,
    ctx: PromotionEvaluationContext
  ): { matched: boolean; matchedLineIds: string[]; reason?: string } {
    const subtotal = ctx.lines.reduce(
      (acc, l) => acc.plus(toPromoDecimal(l.lineSubtotal)),
      new Decimal(0)
    )
    const totalQty = ctx.lines.reduce(
      (acc, l) => acc.plus(toPromoDecimal(l.quantity)),
      new Decimal(0)
    )
    const allLineIds = ctx.lines.map((l) => l.lineId)
    let rawMatched = false
    let matchedLineIds: string[] = allLineIds

    const matchLineField = (
      extractor: (l: PromotionCartLineInput) => string | number | null | undefined,
      targetVal: any
    ) => {
      const hits = ctx.lines.filter((l) =>
        compareScalar(extractor(l), cond.operator, targetVal, cond.numericMaxValue, cond.jsonValues)
      )
      matchedLineIds = hits.map((l) => l.lineId)
      return hits.length > 0
    }

    switch (cond.conditionType) {
      case 'PRODUCT':
        rawMatched = matchLineField((l) => l.productId, cond.productId ?? cond.stringValue)
        break
      case 'VARIANT':
        rawMatched = matchLineField((l) => l.variantId, cond.variantId ?? cond.stringValue)
        break
      case 'CATEGORY':
        rawMatched = matchLineField((l) => l.categoryId, cond.categoryId ?? cond.stringValue)
        break
      case 'BRAND':
        rawMatched = matchLineField((l) => l.brandId, cond.brandId ?? cond.stringValue)
        break
      case 'CART_SUBTOTAL':
        rawMatched = compareScalar(
          subtotal.toNumber(),
          cond.operator,
          cond.numericValue ?? cond.minAmount,
          cond.numericMaxValue
        )
        break
      case 'MIN_QUANTITY':
        rawMatched = compareScalar(
          totalQty.toNumber(),
          cond.operator,
          cond.numericValue ?? cond.minQuantity,
          cond.numericMaxValue
        )
        break
      case 'CUSTOMER':
        rawMatched = compareScalar(
          ctx.customerId,
          cond.operator,
          cond.entityId ?? cond.stringValue ?? cond.numericValue,
          cond.numericMaxValue,
          cond.jsonValues
        )
        break
      case 'CUSTOMER_GROUP':
        rawMatched = compareScalar(
          ctx.customerGroupId,
          cond.operator,
          cond.entityId ?? cond.stringValue ?? cond.numericValue,
          cond.numericMaxValue,
          cond.jsonValues
        )
        break
      case 'CUSTOMER_TAG': {
        const expectedValues = Array.isArray(cond.jsonValues)
          ? cond.jsonValues.map(String)
          : cond.entityId != null
            ? [String(cond.entityId)]
            : cond.stringValue != null
              ? [String(cond.stringValue)]
              : []
        const actualTags = new Set([
          ...(ctx.customerTagIds ?? []).map(String),
          ...(ctx.customerTagCodes ?? []).map((c) => c.toUpperCase()),
        ])
        const anyHit = expectedValues.some(
          (v: string) => actualTags.has(v) || actualTags.has(v.toUpperCase())
        )
        rawMatched =
          cond.operator === 'NOT_IN' || cond.operator === 'NOT_EQUALS' ? !anyHit : anyHit
        break
      }
      case 'BRANCH':
        rawMatched = compareScalar(
          ctx.branchId,
          cond.operator,
          cond.entityId ?? cond.stringValue ?? cond.numericValue,
          cond.numericMaxValue,
          cond.jsonValues
        )
        break
      case 'CHANNEL':
        rawMatched = compareScalar(
          ctx.channel,
          cond.operator,
          cond.stringValue,
          null,
          cond.jsonValues
        )
        break
      case 'PRICE_LIST':
        rawMatched = compareScalar(
          ctx.priceListId,
          cond.operator,
          cond.priceListId ?? cond.stringValue,
          null,
          cond.jsonValues
        )
        break
      default:
        rawMatched = true
    }

    const finalMatched = cond.isNegated ? !rawMatched : rawMatched
    let failureReason: string | undefined
    if (!finalMatched) {
      if (!cond.isNegated && cond.conditionType === 'CART_SUBTOTAL') {
        const expected = Number(cond.numericValue ?? cond.minAmount ?? 0)
        if (cond.operator === 'GREATER_THAN_OR_EQUAL') {
          failureReason = `Minimum cart subtotal of ${expected.toFixed(2)} required (current: ${subtotal.toFixed(2)})`
        } else if (cond.operator === 'GREATER_THAN') {
          failureReason = `Cart subtotal must exceed ${expected.toFixed(2)} (current: ${subtotal.toFixed(2)})`
        } else if (cond.operator === 'EQUALS') {
          failureReason = `Cart subtotal must equal ${expected.toFixed(2)} (current: ${subtotal.toFixed(2)})`
        } else if (cond.operator === 'BETWEEN') {
          failureReason = `Cart subtotal must be between ${expected.toFixed(2)} and ${Number(cond.numericMaxValue ?? 0).toFixed(2)} (current: ${subtotal.toFixed(2)})`
        }
      } else if (!cond.isNegated && cond.conditionType === 'MIN_QUANTITY') {
        const expected = Number(cond.numericValue ?? cond.minQuantity ?? 0)
        if (cond.operator === 'GREATER_THAN_OR_EQUAL') {
          failureReason = `Minimum cart quantity of ${expected} required (current: ${totalQty.toNumber()})`
        }
      }
      if (!failureReason) {
        failureReason = `Condition ${cond.conditionType} (${cond.operator}) failed`
      }
    }

    return {
      matched: finalMatched,
      matchedLineIds: finalMatched ? (cond.isNegated ? allLineIds : matchedLineIds) : [],
      reason: failureReason,
    }
  }

  /**
   * Recursive evaluator for nested condition groups (AND / OR + per-condition negation).
   */
  evaluateConditionTree(group: any, ctx: PromotionEvaluationContext): ConditionEvalResult {
    const conds: any[] = group?.conditions ?? []
    const children: any[] = group?.childGroups ?? []

    if (conds.length === 0 && children.length === 0) {
      return {
        matched: true,
        matchingLineIds: ctx.lines.map((l) => l.lineId),
        reasons: [],
      }
    }

    const condResults = conds.map((c) => this.evaluateSingleCondition(c, ctx))
    const childResults = children.map((cg) => this.evaluateConditionTree(cg, ctx))
    const allResults = [
      ...condResults.map((r) => ({
        matched: r.matched,
        lines: r.matchedLineIds,
        reasons: r.reason ? [r.reason] : [],
      })),
      ...childResults.map((r) => ({
        matched: r.matched,
        lines: r.matchingLineIds,
        reasons: r.reasons,
      })),
    ]

    const isOr = group.logicalOperator === 'OR'
    const matched = isOr
      ? allResults.some((r) => r.matched)
      : allResults.every((r) => r.matched)

    const lineSet = new Set<string>()
    for (const r of allResults) {
      if (r.matched) r.lines.forEach((id) => lineSet.add(id))
    }

    return {
      matched,
      matchingLineIds: matched ? Array.from(lineSet) : [],
      reasons: matched ? [] : allResults.flatMap((r) => r.reasons),
    }
  }
}

export const conditionEvaluatorService = new ConditionEvaluatorService()
