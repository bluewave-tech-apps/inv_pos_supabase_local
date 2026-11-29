/**
 * Policy & reason evaluation engine for Refund Management.
 * Resolves the most specific active rule for (companyId, branchId, salesChannelId, category, refundType)
 * and evaluates return windows, approval thresholds, physical return flags, and exception permissions.
 */

import Decimal from 'decimal.js'
import type { Prisma, RefundType } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { refundAuthorizationService, type RefundActorContext } from './refund-authorization.service'

export class RefundPolicyViolationError extends Error {
  readonly code = 'POLICY_VIOLATION'
  readonly status = 422
  readonly violationType: string

  constructor(violationType: string, message: string) {
    super(message)
    this.name = 'RefundPolicyViolationError'
    this.violationType = violationType
  }
}

export interface PolicyEvaluationInput {
  companyId: bigint
  branchId: bigint
  salesChannelId?: string | null
  productCategoryIds?: bigint[]
  refundType: RefundType
  invoiceDate?: Date | null
  requestedTotalAmount: string | number
  isWithoutInvoice?: boolean
  isWithoutReturn?: boolean
  reasonRequiresApproval?: boolean
  reasonRequiresPhysicalReturn?: boolean
  reasonRequiresInspection?: boolean
  hasPolicyOverride?: boolean
  overrideReason?: string | null
  actor?: RefundActorContext
}

export interface EvaluatedRefundPolicy {
  policyRuleId: string | null
  requiresApproval: boolean
  approvalLevelsRequired: number
  requiresPhysicalReturn: boolean
  requiresInspection: boolean
  withinReturnWindow: boolean
  daysSinceInvoice: number | null
  maxReturnDays: number
  maxAmountWithoutApproval: string
  allowSplitRefundPayments: boolean
  allowedPaymentMethods: string[]
  promotionClawbackMode: string
  appliedOverride: boolean
  reasonsRequiringApproval: string[]
}

export interface PolicyPreviewViolation {
  code: string
  message: string
  canOverride: boolean
}

export interface EvaluatedRefundPolicyPreview extends EvaluatedRefundPolicy {
  violations: PolicyPreviewViolation[]
}

export class RefundPolicyService {
  private async resolvePolicyEvaluation(
    input: PolicyEvaluationInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EvaluatedRefundPolicyPreview> {
    const db = tx ?? prisma
    const now = new Date()

    const candidateRules = await db.refundPolicyRule.findMany({
      where: {
        companyId: input.companyId,
        isActive: true,
        policy: {
          companyId: input.companyId,
          isActive: true,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
      },
      include: {
        policy: { select: { isDefault: true } },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    })

    const catIds = input.productCategoryIds ?? []
    const matched = candidateRules
      .filter((r) => {
        if (r.branchId !== null && r.branchId !== input.branchId) return false
        if (r.salesChannelId !== null && r.salesChannelId !== (input.salesChannelId ?? null)) {
          return false
        }
        if (r.productCategoryId !== null && !catIds.includes(r.productCategoryId)) return false
        if (r.refundType !== null && r.refundType !== input.refundType) return false
        return true
      })
      .sort((a, b) => {
        const score = (r: typeof a) =>
          (r.branchId !== null ? 8 : 0) +
          (r.salesChannelId !== null ? 4 : 0) +
          (r.productCategoryId !== null ? 2 : 0) +
          (r.refundType !== null ? 1 : 0)
        const diff = score(b) - score(a)
        if (diff !== 0) return diff
        return a.priority - b.priority
      })

    const rule = matched[0] ?? null

    const maxReturnDays = rule?.maxReturnDays ?? 14
    const maxAmountWithoutApproval = new Decimal(rule?.maxAmountWithoutApproval?.toString() ?? '0')
    const baseApprovalLevels = rule?.approvalLevelsRequired ?? 1
    const allowWithoutInvoice = rule?.allowRefundWithoutInvoice ?? false
    const allowWithoutReturn = rule?.allowRefundWithoutReturn ?? false
    const requireInspectionByRule = rule?.requireReturnInspection ?? true
    const allowSplitRefundPayments = rule?.allowSplitRefundPayments ?? true
    const promotionClawbackMode = rule?.promotionClawbackMode ?? 'PROPORTIONAL_ALLOCATION'
    const allowedPaymentMethods = Array.isArray(rule?.allowedPaymentMethods)
      ? (rule.allowedPaymentMethods as string[])
      : ['CASH', 'CARD', 'STORE_CREDIT']

    const requestedTotal = new Decimal(input.requestedTotalAmount)
    const violations: PolicyPreviewViolation[] = []

    // 1. Return window check
    let daysSinceInvoice: number | null = null
    let withinReturnWindow = true
    if (input.invoiceDate) {
      daysSinceInvoice = Math.max(
        0,
        Math.floor((now.getTime() - input.invoiceDate.getTime()) / (1000 * 60 * 60 * 24)),
      )
      withinReturnWindow = daysSinceInvoice <= maxReturnDays
    }

    if (!withinReturnWindow) {
      if (!input.hasPolicyOverride) {
        violations.push({
          code: 'RETURN_WINDOW_EXCEEDED',
          message: `Return window of ${maxReturnDays} days exceeded (${daysSinceInvoice} days since sale). Override required.`,
          canOverride: true,
        })
      } else if (!input.overrideReason?.trim()) {
        violations.push({
          code: 'OVERRIDE_REASON_REQUIRED',
          message: 'A policy override justification is required when bypassing the return window.',
          canOverride: false,
        })
      }
    }

    // 2. Exception type checks (without invoice / without return / reason conflict)
    if (input.isWithoutInvoice && !allowWithoutInvoice && !input.hasPolicyOverride) {
      violations.push({
        code: 'WITHOUT_INVOICE_NOT_ALLOWED',
        message: 'Refund without original invoice requires policy override or authorized policy rule.',
        canOverride: true,
      })
    }

    const effectiveWithoutReturn =
      Boolean(input.isWithoutReturn) || input.refundType === 'REFUND_WITHOUT_RETURN'
    if (effectiveWithoutReturn) {
      if (input.reasonRequiresPhysicalReturn === true && !input.hasPolicyOverride) {
        violations.push({
          code: 'REASON_REQUIRES_PHYSICAL_RETURN',
          message:
            'Selected refund reason requires physical return. Enable Policy Override or select a different refund type.',
          canOverride: true,
        })
      } else if (!allowWithoutReturn && !input.hasPolicyOverride) {
        violations.push({
          code: 'WITHOUT_RETURN_NOT_ALLOWED',
          message: 'Refund without physical return requires policy authorization.',
          canOverride: true,
        })
      }
    }

    // 3. Determine approval requirement & reasons
    const exceedsAutoThreshold = requestedTotal.gt(maxAmountWithoutApproval)
    const highValueThreshold = maxAmountWithoutApproval.gt(0)
      ? maxAmountWithoutApproval.mul(5)
      : new Decimal(10000)

    const reasonsRequiringApproval: string[] = []
    if (input.reasonRequiresApproval) reasonsRequiringApproval.push('REASON_REQUIRES_APPROVAL')
    if (exceedsAutoThreshold) reasonsRequiringApproval.push('AMOUNT_EXCEEDS_AUTO_LIMIT')
    if (input.isWithoutInvoice) reasonsRequiringApproval.push('WITHOUT_INVOICE_EXCEPTION')
    if (effectiveWithoutReturn) reasonsRequiringApproval.push('WITHOUT_RETURN_EXCEPTION')
    if (!withinReturnWindow) reasonsRequiringApproval.push('RETURN_WINDOW_EXCEEDED')
    if (input.hasPolicyOverride) reasonsRequiringApproval.push('POLICY_OVERRIDE_APPLIED')

    const requiresApproval = reasonsRequiringApproval.length > 0

    let approvalLevelsRequired = 0
    if (requiresApproval) {
      approvalLevelsRequired = Math.max(1, baseApprovalLevels)
      if (requestedTotal.gt(highValueThreshold) && approvalLevelsRequired < 2) {
        approvalLevelsRequired = 2
      }
    }

    const requiresPhysicalReturn =
      input.refundType === 'ORDER_CANCELLATION' || effectiveWithoutReturn
        ? false
        : (input.reasonRequiresPhysicalReturn ?? true)

    const requiresInspection =
      requiresPhysicalReturn &&
      (requireInspectionByRule || Boolean(input.reasonRequiresInspection))

    return {
      policyRuleId: rule?.id ?? null,
      requiresApproval,
      approvalLevelsRequired,
      requiresPhysicalReturn,
      requiresInspection,
      withinReturnWindow,
      daysSinceInvoice,
      maxReturnDays,
      maxAmountWithoutApproval: maxAmountWithoutApproval.toFixed(4),
      allowSplitRefundPayments,
      allowedPaymentMethods,
      promotionClawbackMode,
      appliedOverride: Boolean(input.hasPolicyOverride),
      reasonsRequiringApproval,
      violations,
    }
  }

  /**
   * Non-throwing policy evaluation for live UI preview before submission.
   */
  async evaluatePolicyPreview(
    input: PolicyEvaluationInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EvaluatedRefundPolicyPreview> {
    return this.resolvePolicyEvaluation(input, tx)
  }

  /**
   * Matches the highest-precedence active rule for the given context and evaluates policy gates.
   */
  async evaluatePolicy(
    input: PolicyEvaluationInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EvaluatedRefundPolicy> {
    const preview = await this.resolvePolicyEvaluation(input, tx)

    if (preview.violations.length > 0) {
      const first = preview.violations[0]
      throw new RefundPolicyViolationError(first.code, first.message)
    }

    if (!preview.withinReturnWindow && input.actor) {
      await refundAuthorizationService.assertPermission(
        input.actor,
        'refunds.exception.override_return_period',
        { branchId: input.branchId },
      )
    }

    if (input.isWithoutInvoice && input.actor) {
      await refundAuthorizationService.assertPermission(
        input.actor,
        'refunds.exception.without_invoice',
        { branchId: input.branchId },
      )
    }

    const effectiveWithoutReturn =
      Boolean(input.isWithoutReturn) || input.refundType === 'REFUND_WITHOUT_RETURN'
    if (effectiveWithoutReturn && input.actor) {
      await refundAuthorizationService.assertPermission(
        input.actor,
        'refunds.exception.without_return',
        { branchId: input.branchId },
      )
    }

    const { violations: _violations, ...evaluated } = preview
    return evaluated
  }

  async listReasons(companyId: bigint, activeOnly = true) {
    return prisma.refundReason.findMany({
      where: {
        companyId,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    })
  }

  async upsertReason(
    companyId: bigint,
    data: {
      code: string
      nameEn: string
      nameAr: string
      description?: string | null
      requiresApproval?: boolean
      requiresPhysicalReturn?: boolean
      requiresInspection?: boolean
      isActive?: boolean
      sortOrder?: number
    },
  ) {
    return prisma.refundReason.upsert({
      where: {
        companyId_code: { companyId, code: data.code.toUpperCase() },
      },
      create: {
        companyId,
        code: data.code.toUpperCase(),
        nameEn: data.nameEn,
        nameAr: data.nameAr,
        description: data.description ?? null,
        requiresApproval: data.requiresApproval ?? false,
        requiresPhysicalReturn: data.requiresPhysicalReturn ?? true,
        requiresInspection: data.requiresInspection ?? true,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
      },
      update: {
        nameEn: data.nameEn,
        nameAr: data.nameAr,
        description: data.description ?? null,
        requiresApproval: data.requiresApproval ?? false,
        requiresPhysicalReturn: data.requiresPhysicalReturn ?? true,
        requiresInspection: data.requiresInspection ?? true,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
      },
    })
  }

  async listPolicies(companyId: bigint) {
    return prisma.refundPolicy.findMany({
      where: { companyId },
      include: {
        rules: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    })
  }

  async upsertPolicy(
    companyId: bigint,
    createdBy: bigint,
    input: {
      policyCode: string
      nameEn: string
      nameAr: string
      description?: string | null
      isDefault?: boolean
      isActive?: boolean
      rules?: Array<{
        branchId?: string | number | null
        salesChannelId?: string | null
        productCategoryId?: string | number | null
        refundType?: RefundType | null
        maxReturnDays?: number
        maxAmountWithoutApproval?: string | number
        approvalLevelsRequired?: number
        allowSelfApproval?: boolean
        allowRefundWithoutInvoice?: boolean
        allowRefundWithoutReturn?: boolean
        requireReturnInspection?: boolean
        allowSplitRefundPayments?: boolean
        allowedPaymentMethods?: string[]
        promotionClawbackMode?: string
        priority?: number
        isActive?: boolean
      }>
    },
  ) {
    return prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.refundPolicy.updateMany({
          where: { companyId, isDefault: true },
          data: { isDefault: false },
        })
      }

      const policy = await tx.refundPolicy.upsert({
        where: {
          companyId_policyCode: { companyId, policyCode: input.policyCode.toUpperCase() },
        },
        create: {
          companyId,
          policyCode: input.policyCode.toUpperCase(),
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          isDefault: input.isDefault ?? false,
          isActive: input.isActive ?? true,
          createdBy,
        },
        update: {
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          isDefault: input.isDefault ?? false,
          isActive: input.isActive ?? true,
        },
      })

      if (input.rules) {
        await tx.refundPolicyRule.deleteMany({ where: { policyId: policy.id } })
        for (const r of input.rules) {
          await tx.refundPolicyRule.create({
            data: {
              policyId: policy.id,
              companyId,
              branchId: r.branchId != null ? BigInt(r.branchId) : null,
              salesChannelId: r.salesChannelId ?? null,
              productCategoryId: r.productCategoryId != null ? BigInt(r.productCategoryId) : null,
              refundType: r.refundType ?? null,
              maxReturnDays: r.maxReturnDays ?? 14,
              maxAmountWithoutApproval: new Decimal(r.maxAmountWithoutApproval ?? 0).toFixed(4),
              approvalLevelsRequired: r.approvalLevelsRequired ?? 1,
              allowSelfApproval: false, // Hard-locked per Segregation of Duties policy
              allowRefundWithoutInvoice: r.allowRefundWithoutInvoice ?? false,
              allowRefundWithoutReturn: r.allowRefundWithoutReturn ?? false,
              requireReturnInspection: r.requireReturnInspection ?? true,
              allowSplitRefundPayments: r.allowSplitRefundPayments ?? true,
              allowedPaymentMethods: r.allowedPaymentMethods ?? ['CASH', 'CARD', 'STORE_CREDIT'],
              promotionClawbackMode: r.promotionClawbackMode ?? 'PROPORTIONAL_ALLOCATION',
              priority: r.priority ?? 100,
              isActive: r.isActive ?? true,
            },
          })
        }
      }

      return tx.refundPolicy.findUniqueOrThrow({
        where: { id: policy.id },
        include: { rules: { orderBy: { priority: 'asc' } } },
      })
    })
  }
}

export const refundPolicyService = new RefundPolicyService()
