import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  CreateTaxRateBodySchema,
  CreateTaxSchema,
  UpdateTaxRateBodySchema,
  UpdateTaxSchema,
  UpdateTaxSettingsSchema,
  UpsertTaxGroupSchema,
} from '../schemas/tax.schema'
import {
  TaxNotFoundError,
  TaxValidationError,
} from '../types/tax.errors'
import type {
  CreateTaxDto,
  CreateTaxRateDto,
  TaxApprovalStatus,
  TaxCalculationMethod,
  TaxExemptionScope,
  TaxPricingMode,
  TaxRoundingLevel,
  TaxRoundingMethod,
  TaxRuleActionType,
  TaxRuleConditions,
  TaxRuleConflictPolicy,
  TaxSettingsDto,
  TaxZeroValueFixedPolicy,
  UpdateTaxDto,
  UpdateTaxRateDto,
  UpdateTaxSettingsDto,
  UpsertTaxGroupDto,
} from '../types/tax.types'
import { formatDecimal4, formatRate6 } from '../utils/tax-math'
import { TaxAuditService, type PrismaTx } from './tax-audit.service'
import { TaxValidationService } from './tax-validation.service'

export interface TaxSummaryDto {
  id: string
  publicId: string
  companyId: string
  jurisdictionId: string | null
  jurisdictionName: string | null
  taxTypeId: number
  taxTypeCode: string
  taxTypeName: string
  taxCategoryId: number
  taxCategoryCode: string
  taxCategoryName: string
  code: string
  name: string
  description: string | null
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  calculationSequence: number
  isActive: boolean
  currentRate: string | null
  currentFixedAmount: string | null
  effectiveFrom: string | null
  effectiveTo: string | null
  createdAt: string
  updatedAt: string
}

export interface TaxRateDto {
  id: string
  publicId: string
  companyId: string
  taxId: string
  taxCode: string
  taxName: string
  calculationMethod: TaxCalculationMethod
  rate: string
  fixedAmount: string | null
  currencyId: number | null
  currencyCode: string | null
  effectiveFrom: string
  effectiveTo: string | null
  isActive: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface TaxGroupItemDto {
  id: string
  taxId: string
  taxCode: string
  taxName: string
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  sequence: number
  isActive: boolean
}

export interface TaxGroupDto {
  id: string
  companyId: string
  code: string
  name: string
  description: string | null
  isActive: boolean
  items: TaxGroupItemDto[]
  createdAt: string
  updatedAt: string
}

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function serializeTax(
  row: {
    id: bigint
    publicId: string
    companyId: bigint
    jurisdictionId: bigint | null
    taxTypeId: number
    taxCategoryId: number
    code: string
    name: string
    description: string | null
    calculationMethod: string
    isCompound: boolean
    calculationSequence: number
    isActive: boolean
    createdAt: Date
    updatedAt: Date
    jurisdiction?: { name: string } | null
    taxType: { code: string; name: string }
    taxCategory: { code: string; name: string }
    taxRates?: Array<{
      rate: Prisma.Decimal
      fixedAmount: Prisma.Decimal | null
      effectiveFrom: Date
      effectiveTo: Date | null
    }>
  },
): TaxSummaryDto {
  const activeRate = row.taxRates?.[0]
  return {
    id: row.id.toString(),
    publicId: row.publicId,
    companyId: row.companyId.toString(),
    jurisdictionId: row.jurisdictionId ? row.jurisdictionId.toString() : null,
    jurisdictionName: row.jurisdiction?.name ?? null,
    taxTypeId: row.taxTypeId,
    taxTypeCode: row.taxType.code,
    taxTypeName: row.taxType.name,
    taxCategoryId: row.taxCategoryId,
    taxCategoryCode: row.taxCategory.code,
    taxCategoryName: row.taxCategory.name,
    code: row.code,
    name: row.name,
    description: row.description,
    calculationMethod: row.calculationMethod as TaxCalculationMethod,
    isCompound: row.isCompound,
    calculationSequence: row.calculationSequence,
    isActive: row.isActive,
    currentRate: activeRate ? formatRate6(activeRate.rate.toString()) : null,
    currentFixedAmount:
      activeRate?.fixedAmount != null ? formatDecimal4(activeRate.fixedAmount.toString()) : null,
    effectiveFrom: activeRate ? toDateOnly(activeRate.effectiveFrom) : null,
    effectiveTo: activeRate?.effectiveTo ? toDateOnly(activeRate.effectiveTo) : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function serializeTaxRate(
  row: {
    id: bigint
    publicId: string
    companyId: bigint
    taxId: bigint
    rate: Prisma.Decimal
    fixedAmount: Prisma.Decimal | null
    currencyId: number | null
    effectiveFrom: Date
    effectiveTo: Date | null
    isActive: boolean
    notes: string | null
    createdAt: Date
    updatedAt: Date
    tax: { code: string; name: string; calculationMethod: string }
    currency?: { code: string } | null
  },
): TaxRateDto {
  return {
    id: row.id.toString(),
    publicId: row.publicId,
    companyId: row.companyId.toString(),
    taxId: row.taxId.toString(),
    taxCode: row.tax.code,
    taxName: row.tax.name,
    calculationMethod: row.tax.calculationMethod as TaxCalculationMethod,
    rate: formatRate6(row.rate.toString()),
    fixedAmount: row.fixedAmount != null ? formatDecimal4(row.fixedAmount.toString()) : null,
    currencyId: row.currencyId,
    currencyCode: row.currency?.code ?? null,
    effectiveFrom: toDateOnly(row.effectiveFrom),
    effectiveTo: row.effectiveTo ? toDateOnly(row.effectiveTo) : null,
    isActive: row.isActive,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function serializeTaxGroup(row: {
  id: string
  companyId: bigint
  code: string
  name: string
  description: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  items: Array<{
    id: string
    taxId: bigint
    sequence: number
    isActive: boolean
    tax: { code: string; name: string; calculationMethod: string; isCompound: boolean }
  }>
}): TaxGroupDto {
  return {
    id: row.id,
    companyId: row.companyId.toString(),
    code: row.code,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    items: row.items.map((item) => ({
      id: item.id,
      taxId: item.taxId.toString(),
      taxCode: item.tax.code,
      taxName: item.tax.name,
      calculationMethod: item.tax.calculationMethod as TaxCalculationMethod,
      isCompound: item.tax.isCompound,
      sequence: item.sequence,
      isActive: item.isActive,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function serializeTaxSettings(row: {
  id: string
  companyId: bigint
  defaultPricingMode: string
  roundingMethod: string
  roundingPrecision: number
  roundingLevel: string
  zeroValueFixedTaxPolicy: string
  ruleConflictPolicy: string
  allowManualTaxOverride: boolean
  requireOverrideApproval: boolean
  requireExemptionApproval: boolean
  allowSelfApprovalExemption: boolean
  allowSelfApprovalOverride: boolean
  defaultTaxGroupId: string | null
  updatedByEmployeeId: bigint | null
  createdAt: Date
  updatedAt: Date
}): TaxSettingsDto {
  return {
    id: row.id,
    companyId: row.companyId.toString(),
    defaultPricingMode: row.defaultPricingMode as TaxPricingMode,
    roundingMethod: row.roundingMethod as TaxRoundingMethod,
    roundingPrecision: row.roundingPrecision,
    roundingLevel: row.roundingLevel as TaxRoundingLevel,
    zeroValueFixedTaxPolicy: row.zeroValueFixedTaxPolicy as TaxZeroValueFixedPolicy,
    ruleConflictPolicy: row.ruleConflictPolicy as TaxRuleConflictPolicy,
    allowManualTaxOverride: row.allowManualTaxOverride,
    requireOverrideApproval: row.requireOverrideApproval,
    requireExemptionApproval: row.requireExemptionApproval,
    allowSelfApprovalExemption: row.allowSelfApprovalExemption,
    allowSelfApprovalOverride: row.allowSelfApprovalOverride,
    defaultTaxGroupId: row.defaultTaxGroupId,
    updatedByEmployeeId: row.updatedByEmployeeId ? row.updatedByEmployeeId.toString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export class TaxManagementService {
  static async listLookups() {
    const [taxTypes, taxCategories, jurisdictions, currencies] = await Promise.all([
      prisma.taxType.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.taxCategory.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.taxJurisdiction.findMany({
        where: { isActive: true },
        include: { country: { select: { id: true, iso2: true, name: true } } },
        orderBy: { name: 'asc' },
      }),
      prisma.currency.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    ])
    return {
      taxTypes,
      taxCategories,
      jurisdictions: jurisdictions.map((j) => ({
        id: j.id.toString(),
        countryId: j.countryId,
        code: j.code,
        name: j.name,
        country: {
          id: j.country.id,
          code: j.country.iso2,
          iso2: j.country.iso2,
          name: j.country.name,
        },
      })),
      currencies,
    }
  }

  static async listTaxes(
    companyId: bigint,
    filters?: { isActive?: boolean; search?: string; date?: string },
  ): Promise<TaxSummaryDto[]> {
    const asOfDate = filters?.date ? new Date(filters.date) : new Date()
    const rows = await prisma.tax.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
        ...(filters?.search?.trim()
          ? {
              OR: [
                { code: { contains: filters.search.trim(), mode: 'insensitive' } },
                { name: { contains: filters.search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        jurisdiction: { select: { name: true } },
        taxType: { select: { code: true, name: true } },
        taxCategory: { select: { code: true, name: true } },
        taxRates: {
          where: {
            isActive: true,
            effectiveFrom: { lte: asOfDate },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: asOfDate } }],
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ calculationSequence: 'asc' }, { code: 'asc' }],
    })
    return rows.map(serializeTax)
  }

  static async getTax(companyId: bigint, taxIdOrPublicId: string): Promise<TaxSummaryDto> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      taxIdOrPublicId,
    )
    const row = await prisma.tax.findFirst({
      where: {
        ...(isUuid ? { publicId: taxIdOrPublicId } : { id: BigInt(taxIdOrPublicId) }),
        deletedAt: null,
      },
      include: {
        jurisdiction: { select: { name: true } },
        taxType: { select: { code: true, name: true } },
        taxCategory: { select: { code: true, name: true } },
        taxRates: {
          where: {
            isActive: true,
            effectiveFrom: { lte: new Date() },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    })
    if (!row) throw new TaxNotFoundError(`Tax ${taxIdOrPublicId} not found`)
    await TaxValidationService.assertTaxBelongsToCompany(prisma, companyId, row.id)
    return serializeTax(row)
  }

  static async createTax(
    companyId: bigint,
    rawInput: CreateTaxDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxSummaryDto> {
    const parsed = CreateTaxSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data

    const existingCode = await prisma.tax.findFirst({
      where: { companyId, code: input.code, deletedAt: null },
      select: { id: true },
    })
    if (existingCode) {
      throw new TaxValidationError(`Tax code "${input.code}" already exists for this company`)
    }

    const createdId = await prisma.$transaction(async (tx) => {
      const created = await tx.tax.create({
        data: {
          companyId,
          jurisdictionId: input.jurisdictionId ? BigInt(input.jurisdictionId) : null,
          taxTypeId: input.taxTypeId,
          taxCategoryId: input.taxCategoryId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          calculationMethod: input.calculationMethod,
          isCompound: input.isCompound,
          calculationSequence: input.calculationSequence,
          isActive: input.isActive,
          createdByEmployeeId: actorEmployeeId ?? null,
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
      })

      if (input.initialRate) {
        const effFrom = new Date(input.initialRate.effectiveFrom)
        const effTo = input.initialRate.effectiveTo ? new Date(input.initialRate.effectiveTo) : null
        await tx.taxRate.create({
          data: {
            companyId,
            taxId: created.id,
            rate: input.initialRate.rate,
            fixedAmount: input.initialRate.fixedAmount ?? null,
            currencyId: input.initialRate.currencyId ?? null,
            effectiveFrom: effFrom,
            effectiveTo: effTo,
            notes: input.initialRate.notes ?? null,
            isActive: true,
            createdByEmployeeId: actorEmployeeId ?? null,
          },
        })
      }

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'CREATE',
        entityType: 'TAX',
        entityId: created.id.toString(),
        afterState: {
          code: created.code,
          name: created.name,
          calculationMethod: created.calculationMethod,
          isCompound: created.isCompound,
          calculationSequence: created.calculationSequence,
          initialRate: input.initialRate ?? null,
        },
      })

      return created.id
    })

    return this.getTax(companyId, createdId.toString())
  }

  static async updateTax(
    companyId: bigint,
    taxId: string,
    rawInput: UpdateTaxDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxSummaryDto> {
    const parsed = UpdateTaxSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const id = BigInt(taxId)

    await prisma.$transaction(async (tx) => {
      const before = await TaxValidationService.assertTaxBelongsToCompany(tx, companyId, id)

      if (input.code && input.code !== before.code) {
        const dup = await tx.tax.findFirst({
          where: { companyId, code: input.code, deletedAt: null, id: { not: id } },
          select: { id: true },
        })
        if (dup) {
          throw new TaxValidationError(`Tax code "${input.code}" already exists for this company`)
        }
      }

      const updated = await tx.tax.update({
        where: { id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.taxTypeId !== undefined ? { taxTypeId: input.taxTypeId } : {}),
          ...(input.taxCategoryId !== undefined ? { taxCategoryId: input.taxCategoryId } : {}),
          ...(input.jurisdictionId !== undefined
            ? { jurisdictionId: input.jurisdictionId ? BigInt(input.jurisdictionId) : null }
            : {}),
          ...(input.calculationMethod !== undefined
            ? { calculationMethod: input.calculationMethod }
            : {}),
          ...(input.isCompound !== undefined ? { isCompound: input.isCompound } : {}),
          ...(input.calculationSequence !== undefined
            ? { calculationSequence: input.calculationSequence }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'UPDATE',
        entityType: 'TAX',
        entityId: id.toString(),
        beforeState: before,
        afterState: updated,
      })
    })

    return this.getTax(companyId, taxId)
  }

  static async deactivateTax(
    companyId: bigint,
    taxId: string,
    reason?: string | null,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxSummaryDto> {
    const id = BigInt(taxId)
    await prisma.$transaction(async (tx) => {
      const before = await TaxValidationService.assertTaxBelongsToCompany(tx, companyId, id)
      const updated = await tx.tax.update({
        where: { id },
        data: {
          isActive: false,
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
      })
      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'DEACTIVATE',
        entityType: 'TAX',
        entityId: id.toString(),
        beforeState: { isActive: before.isActive },
        afterState: { isActive: updated.isActive },
        reason: reason ?? 'Deactivated tax definition',
      })
    })
    return this.getTax(companyId, taxId)
  }

  static async deleteTax(
    companyId: bigint,
    taxId: string,
    actorEmployeeId?: bigint | null,
  ): Promise<void> {
    const id = BigInt(taxId)
    await prisma.$transaction(async (tx) => {
      const before = await TaxValidationService.assertTaxBelongsToCompany(tx, companyId, id)
      await TaxValidationService.assertTaxCanBeDeleted(tx, id)
      await tx.taxRate.deleteMany({ where: { taxId: id } })
      await tx.tax.delete({ where: { id } })
      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'DEACTIVATE',
        entityType: 'TAX',
        entityId: id.toString(),
        beforeState: before,
        reason: 'Deleted unreferenced tax',
      })
    })
  }

  // ==========================================================================
  // Tax Rates
  // ==========================================================================

  static async listTaxRates(companyId: bigint, taxId?: string): Promise<TaxRateDto[]> {
    const rows = await prisma.taxRate.findMany({
      where: {
        companyId,
        ...(taxId ? { taxId: BigInt(taxId) } : {}),
      },
      include: {
        tax: { select: { code: true, name: true, calculationMethod: true } },
        currency: { select: { code: true } },
      },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
    })
    return rows.map(serializeTaxRate)
  }

  static async getEffectiveRateOnDate(
    companyId: bigint,
    taxId: string,
    transactionDate: string,
  ): Promise<TaxRateDto | null> {
    const dt = new Date(transactionDate)
    const row = await prisma.taxRate.findFirst({
      where: {
        companyId,
        taxId: BigInt(taxId),
        isActive: true,
        effectiveFrom: { lte: dt },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: dt } }],
      },
      include: {
        tax: { select: { code: true, name: true, calculationMethod: true } },
        currency: { select: { code: true } },
      },
      orderBy: { effectiveFrom: 'desc' },
    })
    return row ? serializeTaxRate(row) : null
  }

  static async createTaxRate(
    companyId: bigint,
    rawInput: CreateTaxRateDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxRateDto> {
    const parsed = CreateTaxRateBodySchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    if (!input.taxId) throw new TaxValidationError('taxId is required')
    const taxId = BigInt(input.taxId)

    const createdId = await prisma.$transaction(async (tx) => {
      const tax = await TaxValidationService.assertTaxBelongsToCompany(tx, companyId, taxId)
      if (tax.calculationMethod === 'FIXED' && (input.fixedAmount == null)) {
        throw new TaxValidationError('fixedAmount is required for FIXED calculation method taxes')
      }

      const effectiveFrom = new Date(input.effectiveFrom)
      const effectiveTo = input.effectiveTo ? new Date(input.effectiveTo) : null

      if (input.isActive !== false) {
        await TaxValidationService.assertNoActiveRateOverlap(tx, {
          taxId,
          effectiveFrom,
          effectiveTo,
        })
      }

      const created = await tx.taxRate.create({
        data: {
          companyId,
          taxId,
          rate: input.rate,
          fixedAmount: input.fixedAmount ?? null,
          currencyId: input.currencyId ?? null,
          effectiveFrom,
          effectiveTo,
          isActive: input.isActive ?? true,
          notes: input.notes ?? null,
          createdByEmployeeId: actorEmployeeId ?? null,
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'RATE_ADD',
        entityType: 'TAX_RATE',
        entityId: created.id.toString(),
        afterState: created,
      })

      return created.id
    })

    const row = await prisma.taxRate.findUniqueOrThrow({
      where: { id: createdId },
      include: {
        tax: { select: { code: true, name: true, calculationMethod: true } },
        currency: { select: { code: true } },
      },
    })
    return serializeTaxRate(row)
  }

  static async updateTaxRate(
    companyId: bigint,
    rateId: string,
    rawInput: UpdateTaxRateDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxRateDto> {
    const parsed = UpdateTaxRateBodySchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const id = BigInt(rateId)

    await prisma.$transaction(async (tx) => {
      const existing = await tx.taxRate.findUnique({ where: { id } })
      if (!existing) throw new TaxNotFoundError(`Tax rate ${rateId} not found`)
      await TaxValidationService.assertTaxBelongsToCompany(tx, companyId, existing.taxId)

      const nextFrom = input.effectiveFrom ? new Date(input.effectiveFrom) : existing.effectiveFrom
      const nextTo =
        input.effectiveTo !== undefined
          ? input.effectiveTo
            ? new Date(input.effectiveTo)
            : null
          : existing.effectiveTo
      const nextActive = input.isActive ?? existing.isActive

      if (nextActive) {
        await TaxValidationService.assertNoActiveRateOverlap(tx, {
          taxId: existing.taxId,
          effectiveFrom: nextFrom,
          effectiveTo: nextTo,
          excludeRateId: id,
        })
      }

      const updated = await tx.taxRate.update({
        where: { id },
        data: {
          ...(input.rate !== undefined ? { rate: input.rate } : {}),
          ...(input.fixedAmount !== undefined ? { fixedAmount: input.fixedAmount } : {}),
          ...(input.currencyId !== undefined ? { currencyId: input.currencyId } : {}),
          ...(input.effectiveFrom !== undefined ? { effectiveFrom: nextFrom } : {}),
          ...(input.effectiveTo !== undefined ? { effectiveTo: nextTo } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'RATE_UPDATE',
        entityType: 'TAX_RATE',
        entityId: id.toString(),
        beforeState: existing,
        afterState: updated,
      })
    })

    const row = await prisma.taxRate.findUniqueOrThrow({
      where: { id },
      include: {
        tax: { select: { code: true, name: true, calculationMethod: true } },
        currency: { select: { code: true } },
      },
    })
    return serializeTaxRate(row)
  }

  // ==========================================================================
  // Tax Groups
  // ==========================================================================

  static async listTaxGroups(companyId: bigint): Promise<TaxGroupDto[]> {
    const rows = await prisma.taxGroup.findMany({
      where: { companyId },
      include: {
        items: {
          include: {
            tax: {
              select: { code: true, name: true, calculationMethod: true, isCompound: true },
            },
          },
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    })
    return rows.map(serializeTaxGroup)
  }

  static async getTaxGroup(companyId: bigint, groupId: string): Promise<TaxGroupDto> {
    await TaxValidationService.assertTaxGroupBelongsToCompany(prisma, companyId, groupId)
    const row = await prisma.taxGroup.findUniqueOrThrow({
      where: { id: groupId },
      include: {
        items: {
          include: {
            tax: {
              select: { code: true, name: true, calculationMethod: true, isCompound: true },
            },
          },
          orderBy: { sequence: 'asc' },
        },
      },
    })
    return serializeTaxGroup(row)
  }

  static async createTaxGroup(
    companyId: bigint,
    rawInput: UpsertTaxGroupDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxGroupDto> {
    const parsed = UpsertTaxGroupSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const taxIds = input.items.map((i) => BigInt(i.taxId))

    const groupId = await prisma.$transaction(async (tx) => {
      await TaxValidationService.assertTaxesBelongToCompany(tx, companyId, taxIds)

      const dup = await tx.taxGroup.findUnique({
        where: { companyId_code: { companyId, code: input.code } },
        select: { id: true },
      })
      if (dup) {
        throw new TaxValidationError(`Tax group code "${input.code}" already exists`)
      }

      const group = await tx.taxGroup.create({
        data: {
          companyId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isActive: input.isActive,
          createdByEmployeeId: actorEmployeeId ?? null,
          updatedByEmployeeId: actorEmployeeId ?? null,
          items: {
            create: input.items.map((item) => ({
              companyId,
              taxId: BigInt(item.taxId),
              sequence: item.sequence,
              isActive: item.isActive,
            })),
          },
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'GROUP_UPDATE',
        entityType: 'TAX_GROUP',
        entityId: group.id,
        afterState: input,
      })

      return group.id
    })

    return this.getTaxGroup(companyId, groupId)
  }

  static async updateTaxGroup(
    companyId: bigint,
    groupId: string,
    rawInput: UpsertTaxGroupDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxGroupDto> {
    const parsed = UpsertTaxGroupSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data
    const taxIds = input.items.map((i) => BigInt(i.taxId))

    await prisma.$transaction(async (tx) => {
      const before = await TaxValidationService.assertTaxGroupBelongsToCompany(
        tx,
        companyId,
        groupId,
      )
      await TaxValidationService.assertTaxesBelongToCompany(tx, companyId, taxIds)

      if (input.code !== before.code) {
        const dup = await tx.taxGroup.findUnique({
          where: { companyId_code: { companyId, code: input.code } },
          select: { id: true },
        })
        if (dup && dup.id !== groupId) {
          throw new TaxValidationError(`Tax group code "${input.code}" already exists`)
        }
      }

      await tx.taxGroup.update({
        where: { id: groupId },
        data: {
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isActive: input.isActive,
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
      })

      await tx.taxGroupItem.deleteMany({ where: { taxGroupId: groupId } })
      await tx.taxGroupItem.createMany({
        data: input.items.map((item) => ({
          companyId,
          taxGroupId: groupId,
          taxId: BigInt(item.taxId),
          sequence: item.sequence,
          isActive: item.isActive,
        })),
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'GROUP_UPDATE',
        entityType: 'TAX_GROUP',
        entityId: groupId,
        beforeState: before,
        afterState: input,
      })
    })

    return this.getTaxGroup(companyId, groupId)
  }

  // ==========================================================================
  // Company Tax Settings
  // ==========================================================================

  static async getTaxSettings(companyId: bigint, tx: PrismaTx = prisma): Promise<TaxSettingsDto> {
    let row = await tx.taxSetting.findUnique({
      where: { companyId },
    })
    if (!row) {
      row = await tx.taxSetting.create({
        data: {
          companyId,
          defaultPricingMode: 'EXCLUSIVE',
          roundingMethod: 'HALF_UP',
          roundingPrecision: 2,
          roundingLevel: 'LINE',
          zeroValueFixedTaxPolicy: 'WAIVE',
          ruleConflictPolicy: 'USE_HIGHEST_PRIORITY',
          allowManualTaxOverride: false,
          requireOverrideApproval: true,
          requireExemptionApproval: true,
          allowSelfApprovalExemption: false,
          allowSelfApprovalOverride: false,
        },
      })
    }
    return serializeTaxSettings(row)
  }

  static async updateTaxSettings(
    companyId: bigint,
    rawInput: UpdateTaxSettingsDto,
    actorEmployeeId?: bigint | null,
  ): Promise<TaxSettingsDto> {
    const parsed = UpdateTaxSettingsSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new TaxValidationError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      )
    }
    const input = parsed.data

    const updated = await prisma.$transaction(async (tx) => {
      if (input.defaultTaxGroupId) {
        await TaxValidationService.assertTaxGroupBelongsToCompany(
          tx,
          companyId,
          input.defaultTaxGroupId,
        )
      }

      const before = await this.getTaxSettings(companyId, tx)

      const row = await tx.taxSetting.upsert({
        where: { companyId },
        create: {
          companyId,
          ...input,
          defaultTaxGroupId: input.defaultTaxGroupId ?? null,
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
        update: {
          ...input,
          defaultTaxGroupId: input.defaultTaxGroupId ?? null,
          updatedByEmployeeId: actorEmployeeId ?? null,
        },
      })

      await TaxAuditService.record(tx, {
        companyId,
        actorEmployeeId,
        action: 'SETTINGS_UPDATE',
        entityType: 'TAX_SETTINGS',
        entityId: row.id,
        beforeState: before,
        afterState: serializeTaxSettings(row),
      })

      return row
    })

    return serializeTaxSettings(updated)
  }
}

export type { TaxApprovalStatus, TaxExemptionScope, TaxRuleActionType, TaxRuleConditions }
