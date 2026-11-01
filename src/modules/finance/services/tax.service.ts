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
}
