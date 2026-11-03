import { prisma } from '@/lib/db/prisma'

export interface EffectiveTaxResultDto {
  hasTax: boolean
  taxId: string | null
  taxName: string | null
  taxRate: string | null
  isOverride: boolean
}

export interface StorageComplianceValidationInput {
  requiresRefrigeration: boolean
  minStorageTemp?: number | null
  maxStorageTemp?: number | null
  isFragile?: boolean
  trackExpiration?: boolean
  trackBatchLot?: boolean
  trackSerialNumber?: boolean
}

export class TaxStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TaxStorageError'
  }
}

export class TaxStorageService {
  /**
   * Resolve effective tax rate with hierarchical variant override precedence
   */
  static async resolveEffectiveTax(
    companyId: bigint,
    productId: string,
    variantId?: string | null
  ): Promise<EffectiveTaxResultDto> {
    const prodId = BigInt(productId)
    const varId = variantId ? BigInt(variantId) : null

    const product = await prisma.product.findUnique({
      where: { id: prodId },
      select: {
        id: true,
        companyId: true,
        defaultTaxId: true,
      },
    })

    if (!product || product.companyId !== companyId) {
      throw new TaxStorageError(`Product ID ${productId} not found.`)
    }

    let targetTaxId: bigint | null = product.defaultTaxId
    let isOverride = false

    if (varId) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: varId },
        select: {
          id: true,
          companyId: true,
          taxId: true,
        },
      })

      if (!variant || variant.companyId !== companyId) {
        throw new TaxStorageError(`Variant ID ${variantId} not found.`)
      }

      if (variant.taxId !== null) {
        targetTaxId = variant.taxId
        isOverride = true
      }
    }

    if (!targetTaxId) {
      return {
        hasTax: false,
        taxId: null,
        taxName: null,
        taxRate: null,
        isOverride: false,
      }
    }

    const tax = await prisma.tax.findUnique({
      where: { id: targetTaxId },
      include: {
        taxRates: {
          where: { effectiveFrom: { lte: new Date() } },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    })

    if (!tax) {
      return {
        hasTax: false,
        taxId: null,
        taxName: null,
        taxRate: null,
        isOverride,
      }
    }

    const currentRate = tax.taxRates[0]

    return {
      hasTax: true,
      taxId: tax.id.toString(),
      taxName: tax.name,
      taxRate: currentRate?.rate ? currentRate.rate.toString() : '0.000000',
      isOverride,
    }
  }

  /**
   * Validate storage condition temperatures and cold-chain constraints
   */
  static validateStorageCompliance(input: StorageComplianceValidationInput): void {
    if (input.requiresRefrigeration) {
      if (input.minStorageTemp === null || input.minStorageTemp === undefined) {
        throw new TaxStorageError('Minimum storage temperature is required for refrigerated items.')
      }
      if (input.maxStorageTemp === null || input.maxStorageTemp === undefined) {
        throw new TaxStorageError('Maximum storage temperature is required for refrigerated items.')
      }
      if (input.minStorageTemp > input.maxStorageTemp) {
        throw new TaxStorageError(
          `Minimum storage temperature (${input.minStorageTemp}°C) cannot exceed maximum storage temperature (${input.maxStorageTemp}°C).`
        )
      }
    } else if (
      input.minStorageTemp !== null &&
      input.minStorageTemp !== undefined &&
      input.maxStorageTemp !== null &&
      input.maxStorageTemp !== undefined
    ) {
      if (input.minStorageTemp > input.maxStorageTemp) {
        throw new TaxStorageError(
          `Minimum storage temperature (${input.minStorageTemp}°C) cannot exceed maximum storage temperature (${input.maxStorageTemp}°C).`
        )
      }
    }
  }
}

