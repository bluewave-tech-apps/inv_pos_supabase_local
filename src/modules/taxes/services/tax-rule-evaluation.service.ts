import { prisma } from '@/lib/db/prisma'
import { toDecimal } from '@/lib/math/decimal'
import { TaxRuleConditionsSchema } from '../schemas/tax.schema'
import { NoEffectiveTaxRateError, TaxRuleConflictError } from '../types/tax.errors'
import type {
  ResolvedTaxItem,
  TaxCalculationMethod,
  TaxRuleActionType,
  TaxRuleConditions,
  TaxRuleConflictPolicy,
  TaxRuleEvaluationContext,
} from '../types/tax.types'
import { formatDecimal4, formatRate6 } from '../utils/tax-math'
import type { PrismaTx } from './tax-audit.service'

export interface LoadedTaxRule {
  id: string
  companyId: string
  code: string
  name: string
  priority: number
  actionType: TaxRuleActionType
  targetTaxId: string | null
  targetTaxGroupId: string | null
  overrideRate: string | null
  overrideFixedAmount: string | null
  conditions: TaxRuleConditions
  targetTaxes: ResolvedTaxItem[]
}

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export class TaxRuleEvaluationService {
  static async loadActiveApprovedRules(
    companyId: bigint,
    transactionDateStr: string,
    tx: PrismaTx = prisma,
  ): Promise<LoadedTaxRule[]> {
    const txDate = new Date(transactionDateStr)
    const rules = await tx.taxRule.findMany({
      where: {
        companyId,
        isActive: true,
        approvalStatus: 'APPROVED',
        effectiveFrom: { lte: txDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: txDate } }],
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    })

    if (rules.length === 0) return []

    const directTaxIds = new Set<bigint>()
    const groupIds = new Set<string>()
    for (const r of rules) {
      if (r.targetTaxId) directTaxIds.add(r.targetTaxId)
      if (r.targetTaxGroupId) groupIds.add(r.targetTaxGroupId)
    }

    const groups =
      groupIds.size > 0
        ? await tx.taxGroup.findMany({
            where: { id: { in: Array.from(groupIds) }, companyId, isActive: true },
            include: {
              items: {
                where: { isActive: true },
                orderBy: { sequence: 'asc' },
              },
            },
          })
        : []

    for (const g of groups) {
      for (const gi of g.items) {
        directTaxIds.add(gi.taxId)
      }
    }

    const taxes =
      directTaxIds.size > 0
        ? await tx.tax.findMany({
            where: {
              id: { in: Array.from(directTaxIds) },
              companyId,
              deletedAt: null,
              isActive: true,
            },
            include: {
              taxType: { select: { code: true } },
              taxRates: {
                where: {
                  isActive: true,
                  effectiveFrom: { lte: txDate },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gt: txDate } }],
                },
                orderBy: { effectiveFrom: 'desc' },
                take: 1,
              },
            },
          })
        : []

    const groupById = new Map(groups.map((g) => [g.id, g]))
    const taxById = new Map(taxes.map((t) => [t.id.toString(), t]))

    const toResolvedItem = (
      taxId: bigint,
      taxGroupId: string | null,
      ruleId: string,
      sequenceOverride?: number,
    ): ResolvedTaxItem | null => {
      const tax = taxById.get(taxId.toString())
      if (!tax) return null
      const rateRow = tax.taxRates[0]
      if (!rateRow) {
        throw new NoEffectiveTaxRateError(tax.code, transactionDateStr)
      }
      return {
        taxId: tax.id.toString(),
        taxRateId: rateRow.id.toString(),
        taxGroupId,
        taxRuleId: ruleId,
        taxExemptionId: null,
        taxCode: tax.code,
        taxName: tax.name,
        taxTypeCode: tax.taxType.code,
        taxCategoryId: tax.taxCategoryId,
        calculationMethod: tax.calculationMethod as TaxCalculationMethod,
        rate: formatRate6(rateRow.rate.toString()),
        fixedAmount:
          rateRow.fixedAmount != null ? formatDecimal4(rateRow.fixedAmount.toString()) : null,
        isCompound: tax.isCompound,
        calculationSequence: sequenceOverride ?? tax.calculationSequence,
        effectiveFrom: toDateOnly(rateRow.effectiveFrom),
        effectiveTo: rateRow.effectiveTo ? toDateOnly(rateRow.effectiveTo) : null,
        source: 'TAX_RULE',
        isExempt: false,
        exemptionCertificateNumber: null,
      }
    }

    return rules.map((r) => {
      const parsedCond = TaxRuleConditionsSchema.safeParse(r.conditions)
      const conditions: TaxRuleConditions = parsedCond.success ? parsedCond.data : {}

      const targetTaxes: ResolvedTaxItem[] = []
      if (r.targetTaxId) {
        const item = toResolvedItem(r.targetTaxId, null, r.id)
        if (item) targetTaxes.push(item)
      } else if (r.targetTaxGroupId) {
        const grp = groupById.get(r.targetTaxGroupId)
        if (grp) {
          for (const gi of grp.items) {
            const item = toResolvedItem(gi.taxId, grp.id, r.id, gi.sequence)
            if (item) targetTaxes.push(item)
          }
        }
      }

      return {
        id: r.id,
        companyId: r.companyId.toString(),
        code: r.code,
        name: r.name,
        priority: r.priority,
        actionType: r.actionType as TaxRuleActionType,
        targetTaxId: r.targetTaxId ? r.targetTaxId.toString() : null,
        targetTaxGroupId: r.targetTaxGroupId,
        overrideRate: r.overrideRate != null ? formatRate6(r.overrideRate.toString()) : null,
        overrideFixedAmount:
          r.overrideFixedAmount != null ? formatDecimal4(r.overrideFixedAmount.toString()) : null,
        conditions,
        targetTaxes,
      }
    })
  }

  static matchesConditions(
    conditions: TaxRuleConditions,
    ctx: TaxRuleEvaluationContext,
  ): boolean {
    if (conditions.productIds?.length) {
      if (!conditions.productIds.includes(ctx.productId)) return false
    }
    if (conditions.variantIds?.length) {
      if (!ctx.productVariantId || !conditions.variantIds.includes(ctx.productVariantId)) {
        return false
      }
    }
    if (conditions.categoryIds?.length) {
      if (!ctx.productCategoryId || !conditions.categoryIds.includes(ctx.productCategoryId)) {
        return false
      }
    }
    if (conditions.customerIds?.length) {
      if (!ctx.customerId || !conditions.customerIds.includes(ctx.customerId)) {
        return false
      }
    }
    if (conditions.customerGroupIds?.length) {
      if (!ctx.customerGroupId || !conditions.customerGroupIds.includes(ctx.customerGroupId)) {
        return false
      }
    }
    if (conditions.salesChannelIds?.length) {
      if (!ctx.salesChannelId || !conditions.salesChannelIds.includes(ctx.salesChannelId)) {
        return false
      }
    }
    if (conditions.branchIds?.length) {
      if (!ctx.branchId || !conditions.branchIds.includes(ctx.branchId)) {
        return false
      }
    }
    if (conditions.transactionTypes?.length) {
      if (!conditions.transactionTypes.includes(ctx.transactionType)) {
        return false
      }
    }
    if (conditions.minLineAmount !== undefined) {
      const amt = toDecimal(ctx.lineAmount ?? '0')
      if (amt.lt(toDecimal(conditions.minLineAmount))) return false
    }
    if (conditions.maxLineAmount !== undefined) {
      const amt = toDecimal(ctx.lineAmount ?? '0')
      if (amt.gt(toDecimal(conditions.maxLineAmount))) return false
    }
    if (conditions.requiresExemptionCertificate !== undefined) {
      const hasCert = Boolean(ctx.hasActiveExemptionCertificate)
      if (conditions.requiresExemptionCertificate !== hasCert) return false
    }
    return true
  }

  static evaluateRules(
    rules: LoadedTaxRule[],
    baseTaxes: ResolvedTaxItem[],
    ctx: TaxRuleEvaluationContext,
    conflictPolicy: TaxRuleConflictPolicy,
  ): {
    effectiveTaxes: ResolvedTaxItem[]
    appliedRules: Array<{
      ruleId: string
      code: string
      name: string
      actionType: TaxRuleActionType
      priority: number
    }>
  } {
    const matched = rules
      .filter((r) => this.matchesConditions(r.conditions, ctx))
      .sort((a, b) => b.priority - a.priority)

    if (matched.length === 0) {
      return { effectiveTaxes: baseTaxes, appliedRules: [] }
    }

    if (conflictPolicy === 'FAIL_ON_CONFLICT' && matched.length > 1) {
      const topPriority = matched[0].priority
      const equalPriorityMatches = matched.filter((m) => m.priority === topPriority)
      if (equalPriorityMatches.length > 1) {
        throw new TaxRuleConflictError(
          `Conflicting tax rules at priority ${topPriority}: ${equalPriorityMatches
            .map((m) => m.code)
            .join(', ')}`,
        )
      }
    }

    let rulesToApply: LoadedTaxRule[] = matched
    if (conflictPolicy === 'STOP_ON_FIRST_MATCH') {
      rulesToApply = [matched[0]]
    } else if (conflictPolicy === 'USE_HIGHEST_PRIORITY') {
      const topPriority = matched[0].priority
      rulesToApply = [matched.find((m) => m.priority === topPriority)!]
    }

    let working = [...baseTaxes]
    const appliedRules: Array<{
      ruleId: string
      code: string
      name: string
      actionType: TaxRuleActionType
      priority: number
    }> = []

    for (const rule of rulesToApply) {
      appliedRules.push({
        ruleId: rule.id,
        code: rule.code,
        name: rule.name,
        actionType: rule.actionType,
        priority: rule.priority,
      })

      switch (rule.actionType) {
        case 'EXEMPT_ALL': {
          working = working.map((item) => ({
            ...item,
            taxRuleId: rule.id,
            isExempt: true,
          }))
          break
        }
        case 'EXEMPT_TAX': {
          working = working.map((item) =>
            item.taxId === rule.targetTaxId
              ? { ...item, taxRuleId: rule.id, isExempt: true }
              : item,
          )
          break
        }
        case 'REPLACE_TAXES': {
          working = rule.targetTaxes.map((t) => ({ ...t, taxRuleId: rule.id }))
          break
        }
        case 'ADD_TAX': {
          const existingIds = new Set(working.map((w) => w.taxId))
          for (const t of rule.targetTaxes) {
            if (!existingIds.has(t.taxId)) {
              working.push({ ...t, taxRuleId: rule.id })
              existingIds.add(t.taxId)
            }
          }
          break
        }
        case 'OVERRIDE_RATE': {
          working = working.map((item) =>
            item.taxId === rule.targetTaxId
              ? {
                  ...item,
                  taxRuleId: rule.id,
                  rate: rule.overrideRate ?? item.rate,
                  fixedAmount:
                    rule.overrideFixedAmount !== null
                      ? rule.overrideFixedAmount
                      : item.fixedAmount,
                }
              : item,
          )
          break
        }
      }
    }

    working.sort((a, b) => {
      if (a.calculationSequence !== b.calculationSequence) {
        return a.calculationSequence - b.calculationSequence
      }
      if (a.taxCode !== b.taxCode) {
        return a.taxCode.localeCompare(b.taxCode)
      }
      return a.taxId.localeCompare(b.taxId)
    })

    return { effectiveTaxes: working, appliedRules }
  }
}
