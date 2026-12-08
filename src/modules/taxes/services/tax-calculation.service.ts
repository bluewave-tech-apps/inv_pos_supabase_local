import { prisma } from '@/lib/db/prisma'
import { Decimal, toDecimal } from '@/lib/math/decimal'
import { TaxValidationError } from '../types/tax.errors'
import type {
  ResolvedTaxItem,
  TaxAssignmentMode,
  TaxCalculationLineResult,
  TaxCalculationRequest,
  TaxCalculationResult,
  TaxDocumentSummaryItem,
  TaxExemptionScope,
  TaxLineBreakdownItem,
  TaxPricingMode,
  TaxRoundingConfig,
  TaxZeroValueFixedPolicy,
} from '../types/tax.types'
import {
  allocateOrderDiscountProportionally,
  computeTaxOverrideContextHash,
  formatDecimal4,
  formatRate6,
  HUNDRED,
  parseDecimalStrict,
  roundTaxDecimal,
  ZERO,
} from '../utils/tax-math'
import type { PrismaTx } from './tax-audit.service'
import { TaxManagementService } from './tax-management.service'
import { TaxResolutionService } from './tax-resolution.service'
import { TaxRoundingService } from './tax-rounding.service'
import { TaxRuleEvaluationService } from './tax-rule-evaluation.service'

export const TAX_CALCULATION_VERSION = '1.0'

export interface ActiveTaxExemptionRecord {
  id: string
  customerId: string | null
  customerGroupId: string | null
  certificateNumber: string
  exemptionScope: TaxExemptionScope
  taxId: string | null
  taxCategoryId: number | null
}

export interface CalculateDocumentPureInput {
  request: TaxCalculationRequest
  defaultPricingMode: TaxPricingMode
  roundingConfig: TaxRoundingConfig
  zeroValueFixedTaxPolicy: TaxZeroValueFixedPolicy
  resolvedTaxesByLineId: Map<string, ResolvedTaxItem[]>
  assignmentModeByLineId: Map<string, TaxAssignmentMode>
  exemptions?: ActiveTaxExemptionRecord[]
  verifiedOverrideByLineId?: Map<
    string,
    { approvalId: string; overrideTaxRate?: string | null; overrideTaxAmount?: string | null }
  >
}

interface InternalLineState {
  lineIndex: number
  lineId: string
  productId: string
  productVariantId: string | null
  assignmentMode: TaxAssignmentMode
  pricingMode: TaxPricingMode
  quantity: Decimal
  unitPrice: Decimal
  grossLineAmount: Decimal
  lineDiscountAmount: Decimal
  allocatedOrderDiscountAmount: Decimal
  totalDiscountAmount: Decimal
  netLineInputAmount: Decimal
  taxableAmount: Decimal
  exemptedTaxAmount: Decimal
  components: Array<{
    item: ResolvedTaxItem
    unroundedTaxAmount: Decimal
    roundedTaxAmount: Decimal
    taxableAmountForComponent: Decimal
    exemptedAmount: Decimal
    isExempt: boolean
  }>
}

function applyExemptionToTaxes(
  taxes: ResolvedTaxItem[],
  exemptions: ActiveTaxExemptionRecord[],
): ResolvedTaxItem[] {
  if (exemptions.length === 0) return taxes
  return taxes.map((t) => {
    const matched = exemptions.find((ex) => {
      if (ex.exemptionScope === 'ALL_TAXES') return true
      if (ex.exemptionScope === 'SPECIFIC_TAX') return ex.taxId === t.taxId
      if (ex.exemptionScope === 'TAX_CATEGORY') return ex.taxCategoryId === t.taxCategoryId
      return false
    })
    if (!matched) return t
    return {
      ...t,
      isExempt: true,
      taxExemptionId: matched.id,
      exemptionCertificateNumber: matched.certificateNumber,
    }
  })
}

export class TaxCalculationService {
  /**
   * Authoritative batched database-backed document tax calculation.
   */
  static async calculateDocument(
    request: TaxCalculationRequest,
    tx: PrismaTx = prisma,
  ): Promise<TaxCalculationResult> {
    const companyId = BigInt(request.companyId)
    const txDate = new Date(request.transactionDate)

    // 1. Batched metadata & settings load (zero N+1)
    const [settings, resolutionMap, activeRules, customerRow] = await Promise.all([
      TaxManagementService.getTaxSettings(companyId, tx),
      TaxResolutionService.resolveBatch(
        companyId,
        request.lines.map((l) => ({
          key: l.lineId,
          productId: l.productId,
          productVariantId: l.productVariantId ?? null,
        })),
        request.transactionDate,
        tx,
      ),
      TaxRuleEvaluationService.loadActiveApprovedRules(
        companyId,
        request.transactionDate,
        tx,
      ),
      request.customerId
        ? tx.customer.findUnique({
            where: { id: BigInt(request.customerId) },
            select: { id: true, companyId: true, customerGroupId: true },
          })
        : Promise.resolve(null),
    ])

    if (customerRow && customerRow.companyId !== companyId) {
      throw new TaxValidationError('Customer belongs to another company')
    }

    const effectiveCustomerGroupId =
      request.customerGroupId ??
      (customerRow?.customerGroupId ? customerRow.customerGroupId.toString() : null)

    // 2. Load active approved customer / customer-group exemptions
    const exemptionWhereConditions: Array<{
      customerId?: bigint
      customerGroupId?: bigint
    }> = []
    if (request.customerId) {
      exemptionWhereConditions.push({ customerId: BigInt(request.customerId) })
    }
    if (effectiveCustomerGroupId) {
      exemptionWhereConditions.push({ customerGroupId: BigInt(effectiveCustomerGroupId) })
    }

    const dbExemptions =
      exemptionWhereConditions.length > 0
        ? await tx.taxExemption.findMany({
            where: {
              companyId,
              isActive: true,
              approvalStatus: 'APPROVED',
              validFrom: { lte: txDate },
              OR: [{ validTo: null }, { validTo: { gt: txDate } }],
              AND: [{ OR: exemptionWhereConditions }],
            },
            orderBy: { createdAt: 'desc' },
          })
        : []

    const exemptions: ActiveTaxExemptionRecord[] = dbExemptions.map((e) => ({
      id: e.id,
      customerId: e.customerId ? e.customerId.toString() : null,
      customerGroupId: e.customerGroupId ? e.customerGroupId.toString() : null,
      certificateNumber: e.certificateNumber,
      exemptionScope: e.exemptionScope as TaxExemptionScope,
      taxId: e.taxId ? e.taxId.toString() : null,
      taxCategoryId: e.taxCategoryId,
    }))

    // 3. Load product categories if missing from line input (for rule conditions)
    const missingCategoryProductIds = Array.from(
      new Set(
        request.lines
          .filter((l) => !l.productCategoryId)
          .map((l) => BigInt(l.productId)),
      ),
    )
    const productCategories =
      missingCategoryProductIds.length > 0
        ? await tx.product.findMany({
            where: { id: { in: missingCategoryProductIds } },
            select: { id: true, categoryId: true },
          })
        : []
    const categoryByProductId = new Map(
      productCategories.map((p) => [p.id.toString(), p.categoryId.toString()]),
    )

    // 4. Verify any manual tax overrides against SalesOrderApproval / PosActionApproval
    const verifiedOverrideByLineId = new Map<
      string,
      { approvalId: string; overrideTaxRate?: string | null; overrideTaxAmount?: string | null }
    >()
    for (const line of request.lines) {
      if (!line.manualTaxOverride) continue
      if (!settings.allowManualTaxOverride) {
        throw new TaxValidationError('Manual tax overrides are disabled by company Tax Settings')
      }

      const ov = line.manualTaxOverride
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        ov.approvalId,
      )

      if (isUuid) {
        const posApproval = await tx.posActionApproval.findUnique({
          where: { id: ov.approvalId },
        })
        if (
          !posApproval ||
          posApproval.companyId !== companyId ||
          posApproval.operationType !== 'TAX_OVERRIDE' ||
          posApproval.status !== 'APPROVED'
        ) {
          throw new TaxValidationError(`POS tax override approval ${ov.approvalId} is not valid`)
        }
        const expectedHash = computeTaxOverrideContextHash({
          companyId: request.companyId,
          targetType: 'POS_ACTION',
          lineId: line.lineId,
          productId: line.productId,
          productVariantId: line.productVariantId ?? null,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          overrideTaxRate: ov.overrideTaxRate ?? null,
          overrideTaxAmount: ov.overrideTaxAmount ?? null,
        })
        if (posApproval.approvalContextHash && posApproval.approvalContextHash !== expectedHash) {
          throw new TaxValidationError('Manual tax override payload does not match approved context')
        }
      } else {
        const soApproval = await tx.salesOrderApproval.findUnique({
          where: { id: BigInt(ov.approvalId) },
        })
        if (
          !soApproval ||
          soApproval.companyId !== companyId ||
          soApproval.approvalType !== 'TAX_OVERRIDE' ||
          soApproval.decision !== 'APPROVED'
        ) {
          throw new TaxValidationError(
            `Sales order tax override approval ${ov.approvalId} is not valid`,
          )
        }
        const expectedHash = computeTaxOverrideContextHash({
          companyId: request.companyId,
          targetType: 'SALES_ORDER',
          lineId: line.lineId,
          productId: line.productId,
          productVariantId: line.productVariantId ?? null,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          overrideTaxRate: ov.overrideTaxRate ?? null,
          overrideTaxAmount: ov.overrideTaxAmount ?? null,
        })
        if (soApproval.approvalContextHash && soApproval.approvalContextHash !== expectedHash) {
          throw new TaxValidationError('Manual tax override payload does not match approved context')
        }
      }

      verifiedOverrideByLineId.set(line.lineId, {
        approvalId: ov.approvalId,
        overrideTaxRate: ov.overrideTaxRate ?? null,
        overrideTaxAmount: ov.overrideTaxAmount ?? null,
      })
    }

    // 5. Evaluate conditional rules + exemptions per line
    const resolvedTaxesByLineId = new Map<string, ResolvedTaxItem[]>()
    const assignmentModeByLineId = new Map<string, TaxAssignmentMode>()

    for (const line of request.lines) {
      const res = resolutionMap.get(line.lineId)!
      assignmentModeByLineId.set(line.lineId, res.assignmentMode)

      const grossLine = toDecimal(line.quantity).times(toDecimal(line.unitPrice))
      const netLineApprox = Decimal.max(ZERO, grossLine.minus(parseDecimalStrict(line.lineDiscountAmount)))
      const ruleEval = TaxRuleEvaluationService.evaluateRules(
        activeRules,
        res.effectiveTaxes,
        {
          companyId: request.companyId,
          productId: line.productId,
          productVariantId: line.productVariantId ?? null,
          productCategoryId:
            line.productCategoryId ?? categoryByProductId.get(line.productId) ?? null,
          customerId: request.customerId ?? null,
          customerGroupId: effectiveCustomerGroupId,
          salesChannelId: request.salesChannelId ?? null,
          branchId: request.branchId ?? null,
          transactionType: request.transactionType,
          transactionDate: request.transactionDate,
          lineAmount: netLineApprox.toFixed(4),
          hasActiveExemptionCertificate: exemptions.length > 0,
        },
        settings.ruleConflictPolicy,
      )

      const finalLineTaxes = applyExemptionToTaxes(ruleEval.effectiveTaxes, exemptions)
      resolvedTaxesByLineId.set(line.lineId, finalLineTaxes)
    }

    return this.calculateDocumentPure({
      request,
      defaultPricingMode: settings.defaultPricingMode,
      roundingConfig: {
        roundingMethod: settings.roundingMethod,
        roundingPrecision: settings.roundingPrecision,
        roundingLevel: settings.roundingLevel,
      },
      zeroValueFixedTaxPolicy: settings.zeroValueFixedTaxPolicy,
      resolvedTaxesByLineId,
      assignmentModeByLineId,
      exemptions,
      verifiedOverrideByLineId,
    })
  }

  /**
   * Pure deterministic Decimal.js calculation core (used by both DB engine & exhaustive unit tests).
   */
  static calculateDocumentPure(params: CalculateDocumentPureInput): TaxCalculationResult {
    const {
      request,
      defaultPricingMode,
      roundingConfig,
      zeroValueFixedTaxPolicy,
      resolvedTaxesByLineId,
      assignmentModeByLineId,
      verifiedOverrideByLineId,
    } = params

    // 1. Allocate order-level discount proportionally across eligible lines
    const preOrderLines = request.lines.map((line) => {
      const qty = toDecimal(line.quantity)
      const unitPrice = toDecimal(line.unitPrice)
      const gross = qty.times(unitPrice)
      const lineDisc = Decimal.min(gross, Decimal.max(ZERO, parseDecimalStrict(line.lineDiscountAmount)))
      const eligible = Decimal.max(ZERO, gross.minus(lineDisc))
      return { line, qty, unitPrice, gross, lineDisc, eligible }
    })

    const orderDiscounts = allocateOrderDiscountProportionally(
      preOrderLines.map((p) => ({
        lineId: p.line.lineId,
        eligibleAmount: p.eligible,
      })),
      parseDecimalStrict(request.orderLevelDiscountAmount),
      4,
    )
    const orderDiscMap = new Map(orderDiscounts.map((d) => [d.lineId, d.allocatedDiscount]))

    const lineStates: InternalLineState[] = []

    for (let lineIdx = 0; lineIdx < preOrderLines.length; lineIdx++) {
      const { line, qty, unitPrice, gross, lineDisc } = preOrderLines[lineIdx]
      const allocOrderDisc = orderDiscMap.get(line.lineId) ?? ZERO
      const totalDisc = Decimal.min(gross, lineDisc.plus(allocOrderDisc))
      const netInput = Decimal.max(ZERO, gross.minus(totalDisc))
      const pricingMode: TaxPricingMode = line.pricingModeOverride ?? defaultPricingMode
      const assignmentMode = assignmentModeByLineId.get(line.lineId) ?? 'INHERIT'

      let resolvedTaxes = resolvedTaxesByLineId.get(line.lineId) ?? []

      // Apply verified manual tax override if present
      const verifiedOv = verifiedOverrideByLineId?.get(line.lineId)
      if (verifiedOv) {
        if (verifiedOv.overrideTaxAmount != null) {
          const ovAmt = toDecimal(verifiedOv.overrideTaxAmount)
          const singleAmt = roundTaxDecimal(
            ovAmt,
            roundingConfig.roundingMethod,
            roundingConfig.roundingPrecision,
          )
          const taxableAmount =
            pricingMode === 'INCLUSIVE' ? Decimal.max(ZERO, netInput.minus(singleAmt)) : netInput
          const ovItem: ResolvedTaxItem = {
            taxId: resolvedTaxes[0]?.taxId ?? '0',
            taxRateId: null,
            taxGroupId: null,
            taxRuleId: null,
            taxExemptionId: null,
            taxCode: resolvedTaxes[0]?.taxCode ?? 'MANUAL_OVERRIDE',
            taxName: 'Authorized Tax Override',
            taxTypeCode: resolvedTaxes[0]?.taxTypeCode ?? 'VAT',
            taxCategoryId: resolvedTaxes[0]?.taxCategoryId ?? 1,
            calculationMethod: 'FIXED',
            rate: '0.000000',
            fixedAmount: formatDecimal4(singleAmt),
            isCompound: false,
            calculationSequence: 100,
            effectiveFrom: request.transactionDate,
            effectiveTo: null,
            source: 'PRODUCT',
            isExempt: false,
          }
          lineStates.push({
            lineIndex: lineIdx,
            lineId: line.lineId,
            productId: line.productId,
            productVariantId: line.productVariantId ?? null,
            assignmentMode,
            pricingMode,
            quantity: qty,
            unitPrice,
            grossLineAmount: gross,
            lineDiscountAmount: lineDisc,
            allocatedOrderDiscountAmount: allocOrderDisc,
            totalDiscountAmount: totalDisc,
            netLineInputAmount: netInput,
            taxableAmount,
            exemptedTaxAmount: ZERO,
            components: [
              {
                item: ovItem,
                unroundedTaxAmount: ovAmt,
                roundedTaxAmount: singleAmt,
                taxableAmountForComponent: taxableAmount,
                exemptedAmount: ZERO,
                isExempt: false,
              },
            ],
          })
          continue
        }

        if (verifiedOv.overrideTaxRate != null) {
          resolvedTaxes = [
            {
              taxId: resolvedTaxes[0]?.taxId ?? '0',
              taxRateId: null,
              taxGroupId: null,
              taxRuleId: null,
              taxExemptionId: null,
              taxCode: resolvedTaxes[0]?.taxCode ?? 'MANUAL_OVERRIDE',
              taxName: 'Authorized Tax Override',
              taxTypeCode: resolvedTaxes[0]?.taxTypeCode ?? 'VAT',
              taxCategoryId: resolvedTaxes[0]?.taxCategoryId ?? 1,
              calculationMethod: 'PERCENTAGE',
              rate: formatRate6(verifiedOv.overrideTaxRate),
              fixedAmount: null,
              isCompound: false,
              calculationSequence: 100,
              effectiveFrom: request.transactionDate,
              effectiveTo: null,
              source: 'PRODUCT',
              isExempt: false,
            },
          ]
        }
      }

      const sortedTaxes = [...resolvedTaxes].sort((a, b) => {
        if (a.calculationSequence !== b.calculationSequence) {
          return a.calculationSequence - b.calculationSequence
        }
        if (a.taxCode !== b.taxCode) return a.taxCode.localeCompare(b.taxCode)
        return a.taxId.localeCompare(b.taxId)
      })

      const isZeroValueLine = netInput.isZero() || Boolean(line.isGiftLine)

      if (pricingMode === 'EXCLUSIVE') {
        const taxableBase = netInput
        let nonExemptRunningTaxSum = ZERO
        const comps: InternalLineState['components'] = []

        for (const item of sortedTaxes) {
          if (item.calculationMethod === 'FIXED') {
            const perUnit = toDecimal(item.fixedAmount ?? '0')
            const rawFixed =
              isZeroValueLine && zeroValueFixedTaxPolicy === 'WAIVE' ? ZERO : perUnit.times(qty)

            if (item.isExempt) {
              const exemptedRounded = TaxRoundingService.roundValue(rawFixed, roundingConfig)
              comps.push({
                item,
                unroundedTaxAmount: ZERO,
                roundedTaxAmount: ZERO,
                taxableAmountForComponent: taxableBase,
                exemptedAmount: exemptedRounded,
                isExempt: true,
              })
            } else {
              const rounded = TaxRoundingService.roundValue(rawFixed, roundingConfig)
              comps.push({
                item,
                unroundedTaxAmount: rawFixed,
                roundedTaxAmount: rounded,
                taxableAmountForComponent: taxableBase,
                exemptedAmount: ZERO,
                isExempt: false,
              })
            }
          } else {
            const rateFraction = toDecimal(item.rate).dividedBy(HUNDRED)
            const compBase = item.isCompound ? taxableBase.plus(nonExemptRunningTaxSum) : taxableBase
            const rawPctTax = compBase.times(rateFraction)

            if (item.isExempt) {
              const exemptedRounded = TaxRoundingService.roundValue(rawPctTax, roundingConfig)
              comps.push({
                item,
                unroundedTaxAmount: ZERO,
                roundedTaxAmount: ZERO,
                taxableAmountForComponent: compBase,
                exemptedAmount: exemptedRounded,
                isExempt: true,
              })
            } else {
              const rounded = TaxRoundingService.roundValue(rawPctTax, roundingConfig)
              nonExemptRunningTaxSum = nonExemptRunningTaxSum.plus(rawPctTax)
              comps.push({
                item,
                unroundedTaxAmount: rawPctTax,
                roundedTaxAmount: rounded,
                taxableAmountForComponent: compBase,
                exemptedAmount: ZERO,
                isExempt: false,
              })
            }
          }
        }

        lineStates.push({
          lineIndex: lineIdx,
          lineId: line.lineId,
          productId: line.productId,
          productVariantId: line.productVariantId ?? null,
          assignmentMode,
          pricingMode,
          quantity: qty,
          unitPrice,
          grossLineAmount: gross,
          lineDiscountAmount: lineDisc,
          allocatedOrderDiscountAmount: allocOrderDisc,
          totalDiscountAmount: totalDisc,
          netLineInputAmount: netInput,
          taxableAmount: taxableBase,
          exemptedTaxAmount: comps.reduce((a, c) => a.plus(c.exemptedAmount), ZERO),
          components: comps,
        })
      } else {
        // INCLUSIVE decomposition:
        // 1. Subtract non-exempt fixed taxes F to obtain G_p = max(0, netInput - F)
        let activeFixedTotal = ZERO
        const fixedPerItem = new Map<string, Decimal>()

        for (const item of sortedTaxes) {
          if (item.calculationMethod === 'FIXED') {
            const perUnit = toDecimal(item.fixedAmount ?? '0')
            const rawFixed =
              isZeroValueLine && zeroValueFixedTaxPolicy === 'WAIVE' ? ZERO : perUnit.times(qty)
            fixedPerItem.set(item.taxId, rawFixed)
            if (!item.isExempt) {
              activeFixedTotal = activeFixedTotal.plus(rawFixed)
            }
          }
        }

        const effectiveFixedTotal = Decimal.min(netInput, activeFixedTotal)
        const gp = Decimal.max(ZERO, netInput.minus(effectiveFixedTotal))

        // 2. Compute cumulative compound multiplier across non-exempt percentage taxes
        let runningM = new Decimal(1)
        const factorByTaxId = new Map<string, Decimal>()
        for (const item of sortedTaxes) {
          if (item.calculationMethod === 'PERCENTAGE' && !item.isExempt) {
            const r = toDecimal(item.rate).dividedBy(HUNDRED)
            const factor = item.isCompound ? runningM.times(r) : r
            factorByTaxId.set(item.taxId, factor)
            runningM = runningM.plus(factor)
          }
        }

        const unroundedBase = runningM.gt(0) ? gp.dividedBy(runningM) : gp
        const comps: InternalLineState['components'] = []

        for (const item of sortedTaxes) {
          if (item.calculationMethod === 'FIXED') {
            const rawFixed = fixedPerItem.get(item.taxId) ?? ZERO
            if (item.isExempt) {
              comps.push({
                item,
                unroundedTaxAmount: ZERO,
                roundedTaxAmount: ZERO,
                taxableAmountForComponent: unroundedBase,
                exemptedAmount: TaxRoundingService.roundValue(rawFixed, roundingConfig),
                isExempt: true,
              })
            } else {
              comps.push({
                item,
                unroundedTaxAmount: rawFixed,
                roundedTaxAmount: TaxRoundingService.roundValue(rawFixed, roundingConfig),
                taxableAmountForComponent: unroundedBase,
                exemptedAmount: ZERO,
                isExempt: false,
              })
            }
          } else {
            if (item.isExempt) {
              const r = toDecimal(item.rate).dividedBy(HUNDRED)
              const hypothetical = unroundedBase.times(r)
              comps.push({
                item,
                unroundedTaxAmount: ZERO,
                roundedTaxAmount: ZERO,
                taxableAmountForComponent: unroundedBase,
                exemptedAmount: TaxRoundingService.roundValue(hypothetical, roundingConfig),
                isExempt: true,
              })
            } else {
              const factor = factorByTaxId.get(item.taxId) ?? ZERO
              const rawTax = unroundedBase.times(factor)
              comps.push({
                item,
                unroundedTaxAmount: rawTax,
                roundedTaxAmount: TaxRoundingService.roundValue(rawTax, roundingConfig),
                taxableAmountForComponent: unroundedBase,
                exemptedAmount: ZERO,
                isExempt: false,
              })
            }
          }
        }

        const roundedTaxSum = comps.reduce((a, c) => a.plus(c.roundedTaxAmount), ZERO)
        const reconciledTaxable = Decimal.max(ZERO, netInput.minus(roundedTaxSum))

        lineStates.push({
          lineIndex: lineIdx,
          lineId: line.lineId,
          productId: line.productId,
          productVariantId: line.productVariantId ?? null,
          assignmentMode,
          pricingMode,
          quantity: qty,
          unitPrice,
          grossLineAmount: gross,
          lineDiscountAmount: lineDisc,
          allocatedOrderDiscountAmount: allocOrderDisc,
          totalDiscountAmount: totalDisc,
          netLineInputAmount: netInput,
          taxableAmount: reconciledTaxable,
          exemptedTaxAmount: comps.reduce((a, c) => a.plus(c.exemptedAmount), ZERO),
          components: comps,
        })
      }
    }

    // 2. Apply Document Summary Rounding reconciliation if configured
    if (roundingConfig.roundingLevel === 'DOCUMENT_TAX_SUMMARY') {
      const flatComponents: Array<{
        lineIndex: number
        compIndex: number
        taxCode: string
        taxId: string | null
        unroundedTaxAmount: Decimal
        roundedTaxAmount: Decimal
      }> = []

      for (const ls of lineStates) {
        ls.components.forEach((comp, cIdx) => {
          if (!comp.isExempt) {
            flatComponents.push({
              lineIndex: ls.lineIndex,
              compIndex: cIdx,
              taxCode: comp.item.taxCode,
              taxId: comp.item.taxId,
              unroundedTaxAmount: comp.unroundedTaxAmount,
              roundedTaxAmount: comp.roundedTaxAmount,
            })
          }
        })
      }

      const reconciled = TaxRoundingService.reconcileDocumentTaxSummary(
        flatComponents,
        roundingConfig,
      )

      for (let i = 0; i < flatComponents.length; i++) {
        const fc = flatComponents[i]
        const ls = lineStates[fc.lineIndex]
        ls.components[fc.compIndex].roundedTaxAmount = reconciled[i].roundedTaxAmount
      }

      // Keep inclusive line totals invariant after summary residual reconciliation
      for (const ls of lineStates) {
        if (ls.pricingMode === 'INCLUSIVE') {
          const newTaxSum = ls.components.reduce((a, c) => a.plus(c.roundedTaxAmount), ZERO)
          ls.taxableAmount = Decimal.max(ZERO, ls.netLineInputAmount.minus(newTaxSum))
        }
      }
    }

    // 3. Build deterministic TaxCalculationResult & TaxSummary
    const lineResults: TaxCalculationLineResult[] = []
    const summaryMap = new Map<
      string,
      {
        taxId: string | null
        taxCode: string
        taxName: string
        taxTypeCode: string
        appliedRate: string
        calculationMethod: 'PERCENTAGE' | 'FIXED'
        isCompound: boolean
        taxableAmount: Decimal
        taxAmount: Decimal
        exemptedAmount: Decimal
      }
    >()

    let subtotal = ZERO
    let taxableSubtotal = ZERO
    let lineDiscountTotal = ZERO
    let orderDiscountTotal = ZERO
    let taxTotal = ZERO
    let exemptedTaxTotal = ZERO
    let grandTotal = ZERO

    for (const ls of lineStates) {
      const lineTaxAmount = ls.components.reduce((a, c) => a.plus(c.roundedTaxAmount), ZERO)
      const lineTotal =
        ls.pricingMode === 'INCLUSIVE'
          ? ls.netLineInputAmount
          : ls.taxableAmount.plus(lineTaxAmount)

      const effectiveRatePct = ls.taxableAmount.gt(0)
        ? lineTaxAmount.dividedBy(ls.taxableAmount).times(HUNDRED)
        : ZERO

      const taxes: TaxLineBreakdownItem[] = ls.components.map((c) => {
        const key = `${c.item.taxCode}:${c.item.rate}:${c.item.calculationMethod}`
        const existing = summaryMap.get(key)
        if (existing) {
          existing.taxableAmount = existing.taxableAmount.plus(ls.taxableAmount)
          existing.taxAmount = existing.taxAmount.plus(c.roundedTaxAmount)
          existing.exemptedAmount = existing.exemptedAmount.plus(c.exemptedAmount)
        } else {
          summaryMap.set(key, {
            taxId: c.item.taxId,
            taxCode: c.item.taxCode,
            taxName: c.item.taxName,
            taxTypeCode: c.item.taxTypeCode,
            appliedRate: c.item.rate,
            calculationMethod: c.item.calculationMethod,
            isCompound: c.item.isCompound,
            taxableAmount: ls.taxableAmount,
            taxAmount: c.roundedTaxAmount,
            exemptedAmount: c.exemptedAmount,
          })
        }

        return {
          taxId: c.item.taxId,
          taxRateId: c.item.taxRateId,
          taxGroupId: c.item.taxGroupId,
          taxRuleId: c.item.taxRuleId,
          taxExemptionId: c.item.taxExemptionId,
          taxCode: c.item.taxCode,
          taxName: c.item.taxName,
          taxTypeCode: c.item.taxTypeCode,
          appliedRate: c.item.rate,
          fixedAmount: c.item.fixedAmount,
          calculationMethod: c.item.calculationMethod,
          isCompound: c.item.isCompound,
          calculationSequence: c.item.calculationSequence,
          pricingMode: ls.pricingMode,
          currencyCode: request.currencyCode,
          taxableAmount: formatDecimal4(ls.taxableAmount),
          taxAmount: formatDecimal4(c.roundedTaxAmount),
          exemptedAmount: formatDecimal4(c.exemptedAmount),
          isExempt: c.isExempt,
        }
      })

      subtotal = subtotal.plus(ls.grossLineAmount)
      taxableSubtotal = taxableSubtotal.plus(ls.taxableAmount)
      lineDiscountTotal = lineDiscountTotal.plus(ls.lineDiscountAmount)
      orderDiscountTotal = orderDiscountTotal.plus(ls.allocatedOrderDiscountAmount)
      taxTotal = taxTotal.plus(lineTaxAmount)
      exemptedTaxTotal = exemptedTaxTotal.plus(ls.exemptedTaxAmount)
      grandTotal = grandTotal.plus(lineTotal)

      lineResults.push({
        lineId: ls.lineId,
        productId: ls.productId,
        productVariantId: ls.productVariantId,
        assignmentMode: ls.assignmentMode,
        pricingMode: ls.pricingMode,
        quantity: formatDecimal4(ls.quantity),
        unitPrice: formatDecimal4(ls.unitPrice),
        grossLineAmount: formatDecimal4(ls.grossLineAmount),
        lineDiscountAmount: formatDecimal4(ls.lineDiscountAmount),
        allocatedOrderDiscountAmount: formatDecimal4(ls.allocatedOrderDiscountAmount),
        totalDiscountAmount: formatDecimal4(ls.totalDiscountAmount),
        taxableAmount: formatDecimal4(ls.taxableAmount),
        taxAmount: formatDecimal4(lineTaxAmount),
        exemptedTaxAmount: formatDecimal4(ls.exemptedTaxAmount),
        lineTotal: formatDecimal4(lineTotal),
        effectiveTaxRatePercent: formatRate6(effectiveRatePct),
        taxes,
      })
    }

    const taxSummary: TaxDocumentSummaryItem[] = Array.from(summaryMap.values()).map((s) => ({
      taxId: s.taxId,
      taxCode: s.taxCode,
      taxName: s.taxName,
      taxTypeCode: s.taxTypeCode,
      appliedRate: s.appliedRate,
      calculationMethod: s.calculationMethod,
      isCompound: s.isCompound,
      taxableAmount: formatDecimal4(s.taxableAmount),
      taxAmount: formatDecimal4(s.taxAmount),
      exemptedAmount: formatDecimal4(s.exemptedAmount),
    }))

    return {
      calculationVersion: TAX_CALCULATION_VERSION,
      companyId: request.companyId,
      currencyCode: request.currencyCode,
      transactionDate: request.transactionDate,
      subtotal: formatDecimal4(subtotal),
      taxableSubtotal: formatDecimal4(taxableSubtotal),
      lineDiscountTotal: formatDecimal4(lineDiscountTotal),
      orderDiscountTotal: formatDecimal4(orderDiscountTotal),
      discountTotal: formatDecimal4(lineDiscountTotal.plus(orderDiscountTotal)),
      taxTotal: formatDecimal4(taxTotal),
      exemptedTaxTotal: formatDecimal4(exemptedTaxTotal),
      grandTotal: formatDecimal4(grandTotal),
      roundingConfig,
      lines: lineResults,
      taxSummary,
    }
  }
}
