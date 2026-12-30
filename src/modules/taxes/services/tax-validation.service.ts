import { prisma } from '@/lib/db/prisma'
import { TaxRuleConditionsSchema } from '../schemas/tax.schema'
import {
  CrossCompanyTaxError,
  TaxInUseError,
  TaxNotFoundError,
  TaxValidationError,
} from '../types/tax.errors'
import type { PrismaTx } from './tax-audit.service'

export class TaxValidationService {
  static async assertTaxBelongsToCompany(
    tx: PrismaTx,
    companyId: bigint,
    taxId: bigint,
  ) {
    const tax = await tx.tax.findUnique({
      where: { id: taxId },
    })
    if (!tax || tax.deletedAt !== null) {
      throw new TaxNotFoundError(`Tax ${taxId.toString()} not found`)
    }
    if (tax.companyId !== companyId) {
      throw new CrossCompanyTaxError(
        `Tax ${taxId.toString()} belongs to another company and cannot be accessed`,
      )
    }
    return tax
  }

  static async assertTaxGroupBelongsToCompany(
    tx: PrismaTx,
    companyId: bigint,
    taxGroupId: string,
  ) {
    const group = await tx.taxGroup.findUnique({
      where: { id: taxGroupId },
    })
    if (!group) {
      throw new TaxNotFoundError(`Tax group ${taxGroupId} not found`)
    }
    if (group.companyId !== companyId) {
      throw new CrossCompanyTaxError(
        `Tax group ${taxGroupId} belongs to another company and cannot be accessed`,
      )
    }
    return group
  }

  static async assertTaxesBelongToCompany(
    tx: PrismaTx,
    companyId: bigint,
    taxIds: bigint[],
  ): Promise<void> {
    if (taxIds.length === 0) return
    const uniqueIds = Array.from(new Set(taxIds))
    const rows = await tx.tax.findMany({
      where: { id: { in: uniqueIds }, deletedAt: null },
      select: { id: true, companyId: true },
    })
    if (rows.length !== uniqueIds.length) {
      throw new TaxNotFoundError('One or more referenced taxes were not found')
    }
    const cross = rows.find((r) => r.companyId !== companyId)
    if (cross) {
      throw new CrossCompanyTaxError(
        `Cross-company tax reference rejected for tax ${cross.id.toString()}`,
      )
    }
  }

  static async assertTaxGroupsBelongToCompany(
    tx: PrismaTx,
    companyId: bigint,
    taxGroupIds: string[],
  ): Promise<void> {
    if (taxGroupIds.length === 0) return
    const uniqueIds = Array.from(new Set(taxGroupIds))
    const rows = await tx.taxGroup.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, companyId: true },
    })
    if (rows.length !== uniqueIds.length) {
      throw new TaxNotFoundError('One or more referenced tax groups were not found')
    }
    const cross = rows.find((r) => r.companyId !== companyId)
    if (cross) {
      throw new CrossCompanyTaxError(
        `Cross-company tax group reference rejected for group ${cross.id}`,
      )
    }
  }

  static async assertNoActiveRateOverlap(
    tx: PrismaTx,
    params: {
      taxId: bigint
      effectiveFrom: Date
      effectiveTo: Date | null
      excludeRateId?: bigint
    },
  ): Promise<void> {
    if (params.effectiveTo && params.effectiveTo <= params.effectiveFrom) {
      throw new TaxValidationError('effectiveTo must be strictly after effectiveFrom')
    }

    const existing = await tx.taxRate.findMany({
      where: {
        taxId: params.taxId,
        isActive: true,
        ...(params.excludeRateId ? { id: { not: params.excludeRateId } } : {}),
      },
      select: {
        id: true,
        effectiveFrom: true,
        effectiveTo: true,
      },
    })

    const startA = params.effectiveFrom.getTime()
    const endA = params.effectiveTo ? params.effectiveTo.getTime() : Number.POSITIVE_INFINITY

    for (const rate of existing) {
      const startB = rate.effectiveFrom.getTime()
      const endB = rate.effectiveTo ? rate.effectiveTo.getTime() : Number.POSITIVE_INFINITY
      if (startA < endB && startB < endA) {
        throw new TaxValidationError(
          `Effective date range overlaps with existing active tax rate #${rate.id.toString()}`,
        )
      }
    }
  }

  static async assertTaxCanBeDeleted(tx: PrismaTx, taxId: bigint): Promise<void> {
    const [snapshotRef, productRef, variantRef, groupRef, ruleRef, exemptionRef] =
      await Promise.all([
        tx.transactionLineTax.findFirst({ where: { taxId }, select: { id: true } }),
        tx.productTax.findFirst({ where: { taxId }, select: { id: true } }),
        tx.variantTax.findFirst({ where: { taxId }, select: { id: true } }),
        tx.taxGroupItem.findFirst({ where: { taxId }, select: { id: true } }),
        tx.taxRule.findFirst({ where: { targetTaxId: taxId }, select: { id: true } }),
        tx.taxExemption.findFirst({ where: { taxId }, select: { id: true } }),
      ])

    if (snapshotRef || productRef || variantRef || groupRef || ruleRef || exemptionRef) {
      throw new TaxInUseError(
        `Tax ${taxId.toString()} is referenced by products, groups, rules, exemptions, or transactions and cannot be deleted; deactivate it instead.`,
      )
    }
  }

  static validateRuleConditions(rawConditions: unknown) {
    const parsed = TaxRuleConditionsSchema.safeParse(rawConditions)
    if (!parsed.success) {
      throw new TaxValidationError(
        `Invalid tax rule conditions: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      )
    }
    return parsed.data
  }
}
