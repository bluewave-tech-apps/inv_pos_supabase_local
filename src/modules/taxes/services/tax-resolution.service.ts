import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  SaveProductTaxAssignmentsSchema,
  SaveVariantTaxAssignmentsSchema,
} from '../schemas/tax.schema'
import {
  CrossCompanyTaxError,
  NoEffectiveTaxRateError,
  TaxNotFoundError,
  TaxValidationError,
} from '../types/tax.errors'
import type {
  ResolvedTaxItem,
  SaveProductTaxAssignmentsDto,
  SaveVariantTaxAssignmentsDto,
  TaxAssignmentMode,
  TaxCalculationMethod,
  TaxResolutionContext,
  TaxResolutionResult,
} from '../types/tax.types'
import { formatDecimal4, formatRate6 } from '../utils/tax-math'
import { TaxAuditService, type PrismaTx } from './tax-audit.service'
import { TaxValidationService } from './tax-validation.service'

export interface AssignmentViewItem {
  id: string
  taxId: string | null
  taxGroupId: string | null
  label: string
  code: string
  priority: number
  isActive: boolean
}

export interface ProductTaxAssignmentsView {
  productId: string
  assignments: AssignmentViewItem[]
  effectiveTaxes: ResolvedTaxItem[]
}

export interface VariantTaxAssignmentsView {
  variantId: string
  productId: string
  taxAssignmentMode: TaxAssignmentMode
  inheritedTaxes: ResolvedTaxItem[]
  assignments: AssignmentViewItem[]
  effectiveTaxes: ResolvedTaxItem[]
}

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function sortResolvedTaxes(items: ResolvedTaxItem[]): ResolvedTaxItem[] {
  return [...items].sort((a, b) => {
    if (a.calculationSequence !== b.calculationSequence) {
      return a.calculationSequence - b.calculationSequence
    }
    if (a.taxCode !== b.taxCode) {
      return a.taxCode.localeCompare(b.taxCode)
    }
    return a.taxId.localeCompare(b.taxId)
  })
}

export class TaxResolutionService {
  static async getProductTaxAssignments(
    companyId: bigint,
    productIdStr: string,
    transactionDate?: string,
  ): Promise<ProductTaxAssignmentsView> {
    const productId = BigInt(productIdStr)
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, companyId: true },
    })
    if (!product) throw new TaxNotFoundError(`Product ${productIdStr} not found`)
    if (product.companyId !== companyId) {
      throw new CrossCompanyTaxError(`Product ${productIdStr} belongs to another company`)
    }

    const rows = await prisma.productTax.findMany({
      where: { companyId, productId },
      include: {
        tax: { select: { id: true, code: true, name: true } },
        taxGroup: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    })

    const dateStr = transactionDate ?? toDateOnly(new Date())
    const resolved = await this.resolveForLine(
      {
        companyId: companyId.toString(),
        productId: productIdStr,
        transactionDate: dateStr,
        currencyCode: 'EGP',
        transactionType: 'POS_SALE',
      },
      prisma,
      { failOnMissingRate: false },
    )

    return {
      productId: productIdStr,
      assignments: rows.map((r) => ({
        id: r.id,
        taxId: r.taxId ? r.taxId.toString() : null,
        taxGroupId: r.taxGroupId,
        label: r.tax ? r.tax.name : r.taxGroup ? r.taxGroup.name : '',
        code: r.tax ? r.tax.code : r.taxGroup ? r.taxGroup.code : '',
        priority: r.priority,
        isActive: r.isActive,
      })),
      effectiveTaxes: resolved.effectiveTaxes,
    }
  }

  static async saveProductTaxAssignments(
    companyId: bigint,
    productIdStr: string,
    rawInput: SaveProductTaxAssignmentsDto,
    actorEmployeeId?: bigint | null,
  ): Promise<ProductTaxAssignmentsView> {
    const parsed = SaveProductTaxAssignmentsSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const productId = BigInt(productIdStr)

    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { id: true, companyId: true, defaultTaxId: true },
      })
      if (!product) throw new TaxNotFoundError(`Product ${productIdStr} not found`)
      if (product.companyId !== companyId) {
        throw new CrossCompanyTaxError(`Product ${productIdStr} belongs to another company`)
      }

      const taxIds = input.assignments.filter((a) => a.taxId).map((a) => BigInt(a.taxId!))
      const groupIds = input.assignments.filter((a) => a.taxGroupId).map((a) => a.taxGroupId!)

      await TaxValidationService.assertTaxesBelongToCompany(tx, companyId, taxIds)
      await TaxValidationService.assertTaxGroupsBelongToCompany(tx, companyId, groupIds)

      // Reject assigning inactive taxes/groups when assignment itself is active
      const activeTaxIds = input.assignments
        .filter((a) => a.isActive && a.taxId)
        .map((a) => BigInt(a.taxId!))
      if (activeTaxIds.length > 0) {
        const inactiveTax = await tx.tax.findFirst({
          where: { id: { in: activeTaxIds }, isActive: false },
          select: { code: true },
        })
        if (inactiveTax) {
          throw new TaxValidationError(`Cannot assign inactive tax "${inactiveTax.code}"`)
        }
      }

      const before = await tx.productTax.findMany({ where: { productId } })
      await tx.productTax.deleteMany({ where: { productId } })

      if (input.assignments.length > 0) {
        await tx.productTax.createMany({
          data: input.assignments.map((a) => ({
            companyId,
            productId,
            taxId: a.taxId ? BigInt(a.taxId) : null,
            taxGroupId: a.taxGroupId ?? null,
            priority: a.priority,
            isActive: a.isActive,
            createdByEmployeeId: actorEmployeeId ?? null,
          })),
        })
      }

      // Sync legacy products.default_tax_id for backward compatibility
      const firstActiveDirectTax = input.assignments.find((a) => a.isActive && a.taxId)
      await tx.product.update({
        where: { id: productId },
        data: {
          defaultTaxId: firstActiveDirectTax?.taxId ? BigInt(firstActiveDirectTax.taxId) : null,
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'ASSIGNMENT_UPDATE',
        entityType: 'PRODUCT_TAX',
        entityId: productIdStr,
        beforeState: before,
        afterState: input.assignments,
      })
    })

    return this.getProductTaxAssignments(companyId, productIdStr)
  }

  static async getVariantTaxAssignments(
    companyId: bigint,
    variantIdStr: string,
    transactionDate?: string,
  ): Promise<VariantTaxAssignmentsView> {
    const variantId = BigInt(variantIdStr)
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      select: { id: true, companyId: true, productId: true, taxAssignmentMode: true },
    })
    if (!variant) throw new TaxNotFoundError(`Variant ${variantIdStr} not found`)
    if (variant.companyId !== companyId) {
      throw new CrossCompanyTaxError(`Variant ${variantIdStr} belongs to another company`)
    }

    const rows = await prisma.variantTax.findMany({
      where: { companyId, productVariantId: variantId },
      include: {
        tax: { select: { id: true, code: true, name: true } },
        taxGroup: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    })

    const dateStr = transactionDate ?? toDateOnly(new Date())
    const resolved = await this.resolveForLine(
      {
        companyId: companyId.toString(),
        productId: variant.productId.toString(),
        productVariantId: variantIdStr,
        transactionDate: dateStr,
        currencyCode: 'EGP',
        transactionType: 'POS_SALE',
      },
      prisma,
      { failOnMissingRate: false },
    )

    return {
      variantId: variantIdStr,
      productId: variant.productId.toString(),
      taxAssignmentMode: variant.taxAssignmentMode as TaxAssignmentMode,
      inheritedTaxes: resolved.inheritedTaxes,
      assignments: rows.map((r) => ({
        id: r.id,
        taxId: r.taxId ? r.taxId.toString() : null,
        taxGroupId: r.taxGroupId,
        label: r.tax ? r.tax.name : r.taxGroup ? r.taxGroup.name : '',
        code: r.tax ? r.tax.code : r.taxGroup ? r.taxGroup.code : '',
        priority: r.priority,
        isActive: r.isActive,
      })),
      effectiveTaxes: resolved.effectiveTaxes,
    }
  }

  static async saveVariantTaxAssignments(
    companyId: bigint,
    variantIdStr: string,
    rawInput: SaveVariantTaxAssignmentsDto,
    actorEmployeeId?: bigint | null,
  ): Promise<VariantTaxAssignmentsView> {
    const parsed = SaveVariantTaxAssignmentsSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const variantId = BigInt(variantIdStr)

    await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { id: true, companyId: true, taxAssignmentMode: true },
      })
      if (!variant) throw new TaxNotFoundError(`Variant ${variantIdStr} not found`)
      if (variant.companyId !== companyId) {
        throw new CrossCompanyTaxError(`Variant ${variantIdStr} belongs to another company`)
      }

      const taxIds = input.assignments.filter((a) => a.taxId).map((a) => BigInt(a.taxId!))
      const groupIds = input.assignments.filter((a) => a.taxGroupId).map((a) => a.taxGroupId!)

      await TaxValidationService.assertTaxesBelongToCompany(tx, companyId, taxIds)
      await TaxValidationService.assertTaxGroupsBelongToCompany(tx, companyId, groupIds)

      const activeTaxIds = input.assignments
        .filter((a) => a.isActive && a.taxId)
        .map((a) => BigInt(a.taxId!))
      if (activeTaxIds.length > 0) {
        const inactiveTax = await tx.tax.findFirst({
          where: { id: { in: activeTaxIds }, isActive: false },
          select: { code: true },
        })
        if (inactiveTax) {
          throw new TaxValidationError(`Cannot assign inactive tax "${inactiveTax.code}"`)
        }
      }

      const before = await tx.variantTax.findMany({ where: { productVariantId: variantId } })
      await tx.variantTax.deleteMany({ where: { productVariantId: variantId } })

      if (input.assignments.length > 0) {
        await tx.variantTax.createMany({
          data: input.assignments.map((a) => ({
            companyId,
            productVariantId: variantId,
            taxId: a.taxId ? BigInt(a.taxId) : null,
            taxGroupId: a.taxGroupId ?? null,
            priority: a.priority,
            isActive: a.isActive,
            createdByEmployeeId: actorEmployeeId ?? null,
          })),
        })
      }

      const firstActiveDirectTax =
        input.taxAssignmentMode === 'OVERRIDE'
          ? input.assignments.find((a) => a.isActive && a.taxId)
          : undefined

      await tx.productVariant.update({
        where: { id: variantId },
        data: {
          taxAssignmentMode: input.taxAssignmentMode,
          taxId: firstActiveDirectTax?.taxId ? BigInt(firstActiveDirectTax.taxId) : null,
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'ASSIGNMENT_UPDATE',
        entityType: 'VARIANT_TAX',
        entityId: variantIdStr,
        beforeState: { mode: variant.taxAssignmentMode, assignments: before },
        afterState: input,
      })
    })

    return this.getVariantTaxAssignments(companyId, variantIdStr)
  }

  static async resolveForLine(
    ctx: TaxResolutionContext,
    tx: PrismaTx = prisma,
    options?: { failOnMissingRate?: boolean },
  ): Promise<TaxResolutionResult> {
    const map = await this.resolveBatch(
      BigInt(ctx.companyId),
      [
        {
          key: 'single',
          productId: ctx.productId,
          productVariantId: ctx.productVariantId ?? null,
        },
      ],
      ctx.transactionDate,
      tx,
      options,
    )
    return map.get('single')!
  }

  /**
   * Batched zero-N+1 product/variant tax resolution for a document or cart.
   */
  static async resolveBatch(
    companyId: bigint,
    lines: Array<{
      key: string
      productId: string
      productVariantId?: string | null
    }>,
    transactionDateStr: string,
    tx: PrismaTx = prisma,
    options?: { failOnMissingRate?: boolean },
  ): Promise<Map<string, TaxResolutionResult>> {
    const failOnMissingRate = options?.failOnMissingRate ?? true
    const txDate = new Date(transactionDateStr)
    const productIds = Array.from(new Set(lines.map((l) => BigInt(l.productId))))
    const variantIds = Array.from(
      new Set(lines.filter((l) => l.productVariantId).map((l) => BigInt(l.productVariantId!))),
    )

    const [products, variants, settings] = await Promise.all([
      tx.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          companyId: true,
          defaultTaxId: true,
          productTaxes: {
            where: { isActive: true },
            orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          },
        },
      }),
      variantIds.length > 0
        ? tx.productVariant.findMany({
            where: { id: { in: variantIds } },
            select: {
              id: true,
              companyId: true,
              productId: true,
              taxId: true,
              taxAssignmentMode: true,
              variantTaxes: {
                where: { isActive: true },
                orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
              },
            },
          })
        : Promise.resolve([]),
      tx.taxSetting.findUnique({
        where: { companyId },
        select: { defaultTaxGroupId: true },
      }),
    ])

    const productById = new Map(products.map((p) => [p.id.toString(), p]))
    const variantById = new Map(variants.map((v) => [v.id.toString(), v]))

    // Collect all referenced taxGroupIds and direct taxIds
    const groupIds = new Set<string>()
    const directTaxIds = new Set<bigint>()

    if (settings?.defaultTaxGroupId) groupIds.add(settings.defaultTaxGroupId)
    for (const p of products) {
      if (p.companyId !== companyId) {
        throw new CrossCompanyTaxError(`Product ${p.id.toString()} belongs to another company`)
      }
      if (p.defaultTaxId) directTaxIds.add(p.defaultTaxId)
      for (const pt of p.productTaxes) {
        if (pt.taxId) directTaxIds.add(pt.taxId)
        if (pt.taxGroupId) groupIds.add(pt.taxGroupId)
      }
    }
    for (const v of variants) {
      if (v.companyId !== companyId) {
        throw new CrossCompanyTaxError(`Variant ${v.id.toString()} belongs to another company`)
      }
      if (v.taxId) directTaxIds.add(v.taxId)
      for (const vt of v.variantTaxes) {
        if (vt.taxId) directTaxIds.add(vt.taxId)
        if (vt.taxGroupId) groupIds.add(vt.taxGroupId)
      }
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

    const expandAssignments = (
      assignments: Array<{ taxId: bigint | null; taxGroupId: string | null }>,
      source: 'PRODUCT' | 'VARIANT_OVERRIDE' | 'COMPANY_DEFAULT',
    ): { items: ResolvedTaxItem[]; warnings: string[] } => {
      const deduped = new Map<string, ResolvedTaxItem>()
      const warnings: string[] = []

      const addTax = (
        taxId: bigint,
        taxGroupId: string | null,
        itemSource: 'PRODUCT' | 'VARIANT_OVERRIDE' | 'TAX_GROUP' | 'COMPANY_DEFAULT',
        sequenceOverride?: number,
      ) => {
        const key = taxId.toString()
        const tax = taxById.get(key)
        if (!tax) {
          warnings.push(`Assigned tax ${key} is inactive or unavailable`)
          return
        }
        const rateRow = tax.taxRates[0]
        if (!rateRow) {
          if (failOnMissingRate) {
            throw new NoEffectiveTaxRateError(tax.code, transactionDateStr)
          }
          warnings.push(`No effective tax rate found for ${tax.code} on ${transactionDateStr}`)
          return
        }
        if (deduped.has(key)) return

        deduped.set(key, {
          taxId: key,
          taxRateId: rateRow.id.toString(),
          taxGroupId,
          taxRuleId: null,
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
          source: itemSource,
          isExempt: false,
          exemptionCertificateNumber: null,
        })
      }

      for (const a of assignments) {
        if (a.taxId) {
          addTax(a.taxId, null, source)
        } else if (a.taxGroupId) {
          const grp = groupById.get(a.taxGroupId)
          if (!grp) continue
          for (const gi of grp.items) {
            addTax(gi.taxId, grp.id, source === 'COMPANY_DEFAULT' ? 'COMPANY_DEFAULT' : 'TAX_GROUP', gi.sequence)
          }
        }
      }

      return { items: sortResolvedTaxes(Array.from(deduped.values())), warnings }
    }

    const resultMap = new Map<string, TaxResolutionResult>()

    for (const line of lines) {
      const product = productById.get(line.productId)
      if (!product) {
        throw new TaxNotFoundError(`Product ${line.productId} not found`)
      }

      const prodAssignments: Array<{ taxId: bigint | null; taxGroupId: string | null }> =
        product.productTaxes.length > 0
          ? product.productTaxes.map((pt) => ({ taxId: pt.taxId, taxGroupId: pt.taxGroupId }))
          : product.defaultTaxId
            ? [{ taxId: product.defaultTaxId, taxGroupId: null }]
            : []

      const inheritedExpanded = expandAssignments(prodAssignments, 'PRODUCT')
      let assignmentMode: TaxAssignmentMode = 'INHERIT'
      let variantOverrideTaxes: ResolvedTaxItem[] = []
      let effectiveTaxes = inheritedExpanded.items
      const warnings = [...inheritedExpanded.warnings]

      if (line.productVariantId) {
        const variant = variantById.get(line.productVariantId)
        if (!variant) {
          throw new TaxNotFoundError(`Variant ${line.productVariantId} not found`)
        }
        assignmentMode =
          variant.taxAssignmentMode === 'OVERRIDE' || variant.taxId !== null
            ? 'OVERRIDE'
            : 'INHERIT'

        if (assignmentMode === 'OVERRIDE') {
          const varAssignments =
            variant.variantTaxes.length > 0
              ? variant.variantTaxes.map((vt) => ({ taxId: vt.taxId, taxGroupId: vt.taxGroupId }))
              : variant.taxId
                ? [{ taxId: variant.taxId, taxGroupId: null }]
                : []
          const varExpanded = expandAssignments(varAssignments, 'VARIANT_OVERRIDE')
          variantOverrideTaxes = varExpanded.items
          // Explicit OVERRIDE with 0 assignments MUST remain empty (zero-tax override)
          effectiveTaxes = variantOverrideTaxes
          warnings.push(...varExpanded.warnings)
        }
      }

      if (
        assignmentMode === 'INHERIT' &&
        effectiveTaxes.length === 0 &&
        settings?.defaultTaxGroupId
      ) {
        const defExpanded = expandAssignments(
          [{ taxId: null, taxGroupId: settings.defaultTaxGroupId }],
          'COMPANY_DEFAULT',
        )
        effectiveTaxes = defExpanded.items
        warnings.push(...defExpanded.warnings)
      }

      resultMap.set(line.key, {
        assignmentMode,
        inheritedTaxes: inheritedExpanded.items,
        variantOverrideTaxes,
        effectiveTaxes,
        appliedRules: [],
        appliedExemptions: [],
        warnings,
      })
    }

    return resultMap
  }
}
