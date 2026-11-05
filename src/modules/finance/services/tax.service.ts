import { prisma } from '@/lib/db/prisma'
import {
  CreateTaxJurisdictionInput,
  CreateTaxInput,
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
   * Create statutory tax definition
   */
  static async createTax(input: CreateTaxInput) {
    const jurisdiction = await prisma.taxJurisdiction.findUnique({ where: { id: input.jurisdictionId } })
    if (!jurisdiction || !jurisdiction.isActive) {
      throw new Error(`Tax jurisdiction ID ${input.jurisdictionId} not found or inactive`)
    }

    return prisma.tax.create({
      data: {
        jurisdictionId: input.jurisdictionId,
        taxTypeId: input.taxTypeId,
        taxCategoryId: input.taxCategoryId,
        code: input.code,
        name: input.name,
        isCompound: input.isCompound,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Record effective tax rate over date interval
   */
  static async createTaxRate(input: CreateTaxRateInput) {
    const tax = await prisma.tax.findUnique({ where: { id: input.taxId } })
    if (!tax || !tax.isActive) {
      throw new Error(`Tax ID ${input.taxId} not found or inactive`)
    }

    return prisma.taxRate.create({
      data: {
        taxId: input.taxId,
        rate: input.rate,
        effectiveFrom: new Date(input.effectiveFrom),
        effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
      },
    })
  }

  /**
   * Retrieve applicable tax rate for a specific document transaction date
   */
  static async getEffectiveTaxRate(input: GetEffectiveTaxRateInput): Promise<EffectiveTaxRateResult> {
    const docDate = new Date(input.documentDate)

    const tax = await prisma.tax.findFirst({
      where: { code: input.taxCode },
      include: { jurisdiction: true },
    })

    if (!tax) {
      throw new Error(`Tax with code ${input.taxCode} not found`)
    }

    const rateRecord = await prisma.taxRate.findFirst({
      where: {
        taxId: tax.id,
        effectiveFrom: { lte: docDate },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gt: docDate } },
        ],
      },
      orderBy: { effectiveFrom: 'desc' },
    })

    if (!rateRecord) {
      throw new NoTaxRateFoundError(input.taxCode, input.documentDate)
    }

    return {
      tax: { id: tax.id.toString(), code: tax.code, name: tax.name },
      jurisdiction: { id: tax.jurisdiction.id.toString(), code: tax.jurisdiction.code },
      rate: rateRecord.rate.toString(),
      documentDate: input.documentDate,
      effectiveFrom: rateRecord.effectiveFrom.toISOString().split('T')[0],
      effectiveTo: rateRecord.effectiveTo ? rateRecord.effectiveTo.toISOString().split('T')[0] : null,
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

  static async createTaxType(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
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

  static async createTaxCategory(input: { code: string; name: string; description?: string | null; isActive?: boolean }) {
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
  static async listTaxes(jurisdictionId?: string | bigint) {
    const taxes = await prisma.tax.findMany({
      where: jurisdictionId ? { jurisdictionId: BigInt(jurisdictionId) } : undefined,
      include: {
        jurisdiction: true,
        taxType: true,
        taxCategory: true,
        taxRates: {
          where: {
            effectiveFrom: { lte: new Date() },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: new Date() } },
            ],
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    })

    return taxes.map((t) => {
      const activeRate = t.taxRates?.[0]
      const effectiveRate = activeRate
        ? `${Number(activeRate.rate).toFixed(2)}%`
        : null
      const rateDecimal = activeRate ? activeRate.rate.toString() : null

      return {
        id: t.id.toString(),
        jurisdictionId: t.jurisdictionId.toString(),
        jurisdictionName: t.jurisdiction.name,
        taxTypeId: t.taxTypeId,
        taxTypeName: t.taxType.name,
        taxCategoryId: t.taxCategoryId,
        taxCategoryName: t.taxCategory.name,
        code: t.code,
        name: t.name,
        isCompound: t.isCompound,
        isActive: t.isActive,
        effectiveRate,
        rateDecimal,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      }
    })
  }

  /**
   * List Tax Rates
   */
  static async listTaxRates(taxId?: string | bigint) {
    const rates = await prisma.taxRate.findMany({
      where: taxId ? { taxId: BigInt(taxId) } : undefined,
      include: {
        tax: true,
      },
      orderBy: { effectiveFrom: 'desc' },
    })

    return rates.map((r) => ({
      id: r.id.toString(),
      taxId: r.taxId.toString(),
      taxCode: r.tax.code,
      taxName: r.tax.name,
      rate: r.rate.toString(),
      effectiveFrom: r.effectiveFrom.toISOString().split('T')[0],
      effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString().split('T')[0] : null,
      createdAt: r.createdAt.toISOString(),
    }))
  }
}
