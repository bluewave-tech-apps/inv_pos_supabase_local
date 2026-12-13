import { prisma } from '@/lib/db/prisma'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import {
  CreateTaxInput,
  CreateTaxJurisdictionInput,
  CreateTaxRateInput,
  GetEffectiveTaxRateInput,
} from '../schemas/tax.schema'
import { EffectiveTaxRateResult } from '../types/tax.types'

export class NoTaxRateFoundError extends Error {
  constructor(taxCode: string, date: string) {
    super(`No valid tax rate found for tax ${taxCode} on date ${date}`)
    this.name = 'NoTaxRateFoundError'
  }
}

async function resolveFallbackCompanyId(companyId?: bigint): Promise<bigint> {
  if (companyId) return companyId
  const company = await prisma.company.findFirst({
    where: { isActive: true },
    orderBy: { id: 'asc' },
    select: { id: true },
  })
  if (!company) {
    throw new Error('No active company found for tax operation')
  }
  return company.id
}

export class TaxService {
  /**
   * Create tax jurisdiction
   */
  static async createJurisdiction(input: CreateTaxJurisdictionInput) {
    const country = await prisma.country.findUnique({ where: { id: input.countryId } })
    if (!country || !country.isActive) {
      throw new Error(`Country ID ${input.countryId} not found or inactive`)
    }

    return prisma.taxJurisdiction.create({
      data: input,
    })
  }

  /**
   * List tax jurisdictions
   */
  static async listJurisdictions(countryId?: number) {
    return prisma.taxJurisdiction.findMany({
      where: countryId ? { countryId, isActive: true } : { isActive: true },
      include: { country: true },
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create statutory tax definition (delegates to centralized TaxManagementService)
   */
  static async createTax(
    input: CreateTaxInput & { companyId?: bigint; actorEmployeeId?: bigint | null },
  ) {
    const jurisdiction = await prisma.taxJurisdiction.findUnique({
      where: { id: input.jurisdictionId },
    })
    if (!jurisdiction || !jurisdiction.isActive) {
      throw new Error(`Tax jurisdiction ID ${input.jurisdictionId} not found or inactive`)
    }

    const companyId = await resolveFallbackCompanyId(input.companyId)
    const created = await TaxManagementService.createTax(
      companyId,
      {
        code: input.code,
        name: input.name,
        taxTypeId: input.taxTypeId,
        taxCategoryId: input.taxCategoryId,
        jurisdictionId: input.jurisdictionId.toString(),
        calculationMethod: 'PERCENTAGE',
        isCompound: input.isCompound,
        calculationSequence: 100,
        isActive: input.isActive,
      },
      input.actorEmployeeId ?? null,
    )

    return prisma.tax.findUniqueOrThrow({ where: { id: BigInt(created.id) } })
  }

  /**
   * Record effective tax rate over date interval (delegates to TaxManagementService)
   */
  static async createTaxRate(
    input: CreateTaxRateInput & { companyId?: bigint; actorEmployeeId?: bigint | null },
  ) {
    const tax = await prisma.tax.findUnique({ where: { id: input.taxId } })
    if (!tax || !tax.isActive) {
      throw new Error(`Tax ID ${input.taxId} not found or inactive`)
    }

    const created = await TaxManagementService.createTaxRate(
      input.companyId ?? tax.companyId,
      {
        taxId: tax.id.toString(),
        rate: input.rate,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
      },
      input.actorEmployeeId ?? null,
    )

    return prisma.taxRate.findUniqueOrThrow({ where: { id: BigInt(created.id) } })
  }

  /**
   * Retrieve applicable tax rate for a specific document transaction date
   */
  static async getEffectiveTaxRate(
    input: GetEffectiveTaxRateInput & { companyId?: bigint },
  ): Promise<EffectiveTaxRateResult> {
    const docDate = new Date(input.documentDate)

    const tax = await prisma.tax.findFirst({
      where: {
        code: input.taxCode,
        deletedAt: null,
        ...(input.companyId ? { companyId: input.companyId } : {}),
      },
      include: { jurisdiction: true },
    })

    if (!tax) {
      throw new Error(`Tax with code ${input.taxCode} not found`)
    }

    const rateRecord = await prisma.taxRate.findFirst({
      where: {
        taxId: tax.id,
        isActive: true,
        effectiveFrom: { lte: docDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: docDate } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    })

    if (!rateRecord) {
      throw new NoTaxRateFoundError(input.taxCode, input.documentDate)
    }

    return {
      tax: { id: tax.id.toString(), code: tax.code, name: tax.name },
      jurisdiction: {
        id: tax.jurisdiction ? tax.jurisdiction.id.toString() : '',
        code: tax.jurisdiction ? tax.jurisdiction.code : 'LOCAL',
      },
      rate: rateRecord.rate.toString(),
      documentDate: input.documentDate,
      effectiveFrom: rateRecord.effectiveFrom.toISOString().split('T')[0],
      effectiveTo: rateRecord.effectiveTo
        ? rateRecord.effectiveTo.toISOString().split('T')[0]
        : null,
    }
  }

  /**
   * List Tax Types
   */
  static async listTaxTypes(isActive?: boolean) {
    return prisma.taxType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createTaxType(input: {
    code: string
    name: string
    description?: string | null
    isActive?: boolean
  }) {
    return prisma.taxType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Tax Categories
   */
  static async listTaxCategories(isActive?: boolean) {
    return prisma.taxCategory.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  static async createTaxCategory(input: {
    code: string
    name: string
    description?: string | null
    isActive?: boolean
  }) {
    return prisma.taxCategory.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Taxes with relation details and current effective rate
   */
  static async listTaxes(jurisdictionId?: string | bigint, companyId?: bigint) {
    const resolvedCompanyId = companyId ?? (await resolveFallbackCompanyId())
    const rows = await TaxManagementService.listTaxes(resolvedCompanyId)
    const filtered = jurisdictionId
      ? rows.filter((r) => r.jurisdictionId === jurisdictionId.toString())
      : rows

    return filtered.map((t) => ({
      id: t.id,
      jurisdictionId: t.jurisdictionId ?? '',
      jurisdictionName: t.jurisdictionName ?? 'Local / Company',
      taxTypeId: t.taxTypeId,
      taxTypeName: t.taxTypeName,
      taxCategoryId: t.taxCategoryId,
      taxCategoryName: t.taxCategoryName,
      code: t.code,
      name: t.name,
      isCompound: t.isCompound,
      isActive: t.isActive,
      effectiveRate: t.currentRate ? `${Number(t.currentRate).toFixed(2)}%` : null,
      rateDecimal: t.currentRate,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }))
  }

  /**
   * List Tax Rates
   */
  static async listTaxRates(taxId?: string | bigint, companyId?: bigint) {
    const resolvedCompanyId = companyId ?? (await resolveFallbackCompanyId())
    const rows = await TaxManagementService.listTaxRates(
      resolvedCompanyId,
      taxId ? taxId.toString() : undefined,
    )
    return rows.map((r) => ({
      id: r.id,
      taxId: r.taxId,
      taxCode: r.taxCode,
      taxName: r.taxName,
      rate: r.rate,
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo,
      createdAt: r.createdAt,
    }))
  }
}
