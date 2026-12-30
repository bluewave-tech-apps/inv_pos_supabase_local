import { prisma } from '@/lib/db/prisma'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'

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
    try {
      const resolved = await TaxResolutionService.resolveForLine({
        companyId: companyId.toString(),
        productId,
        productVariantId: variantId ?? null,
        transactionDate: new Date().toISOString().slice(0, 10),
        currencyCode: 'EGP',
        transactionType: 'POS_SALE',
      })

      const primary = resolved.effectiveTaxes[0]
      if (!primary) {
        return {
          hasTax: false,
          taxId: null,
          taxName: null,
          taxRate: null,
          isOverride: resolved.assignmentMode === 'OVERRIDE',
        }
      }

      return {
        hasTax: true,
        taxId: primary.taxId,
        taxName: primary.taxName,
        taxRate: primary.rate,
        isOverride: resolved.assignmentMode === 'OVERRIDE',
      }
    } catch (err) {
      throw new TaxStorageError(
        err instanceof Error ? err.message : `Failed to resolve effective tax for product ${productId}`,
      )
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

