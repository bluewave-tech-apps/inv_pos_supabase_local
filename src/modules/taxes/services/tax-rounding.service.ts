import { Decimal, toDecimal } from '@/lib/math/decimal'
import type { TaxRoundingConfig } from '../types/tax.types'
import { roundTaxDecimal, ZERO } from '../utils/tax-math'

export interface SummaryRoundingLineComponent {
  lineIndex: number
  taxCode: string
  taxId: string | null
  unroundedTaxAmount: Decimal
  roundedTaxAmount: Decimal
}

export class TaxRoundingService {
  static roundValue(value: Decimal | string | number, config: TaxRoundingConfig): Decimal {
    return roundTaxDecimal(toDecimal(value), config.roundingMethod, config.roundingPrecision)
  }

  /**
   * When `roundingLevel === 'DOCUMENT_TAX_SUMMARY'`, sums unrounded tax amounts
   * per tax code across all lines, rounds the summary total, and deterministically
   * allocates any penny residual back onto the largest contributing line (tie-broken
   * by earliest lineIndex) so line snapshots always sum to the document tax summary.
   */
  static reconcileDocumentTaxSummary(
    components: SummaryRoundingLineComponent[],
    config: TaxRoundingConfig,
  ): SummaryRoundingLineComponent[] {
    if (config.roundingLevel === 'LINE' || components.length === 0) {
      return components.map((c) => ({
        ...c,
        roundedTaxAmount: this.roundValue(c.unroundedTaxAmount, config),
      }))
    }

    const result = components.map((c) => ({
      ...c,
      roundedTaxAmount: this.roundValue(c.unroundedTaxAmount, config),
    }))

    // Group indices by taxCode
    const byTaxCode = new Map<string, number[]>()
    result.forEach((c, idx) => {
      const list = byTaxCode.get(c.taxCode) ?? []
      list.push(idx)
      byTaxCode.set(c.taxCode, list)
    })

    for (const indices of byTaxCode.values()) {
      const unroundedSum = indices.reduce(
        (acc, idx) => acc.plus(result[idx].unroundedTaxAmount),
        ZERO,
      )
      const targetSummary = this.roundValue(unroundedSum, config)
      const currentLineSum = indices.reduce(
        (acc, idx) => acc.plus(result[idx].roundedTaxAmount),
        ZERO,
      )
      const residual = targetSummary.minus(currentLineSum)

      if (!residual.isZero()) {
        // Assign residual to the largest contributing line (tie-broken by earliest index)
        let targetIdx = indices[0]
        let maxAbs = new Decimal(-1)
        for (const idx of indices) {
          const absVal = result[idx].unroundedTaxAmount.abs()
          if (absVal.gt(maxAbs)) {
            maxAbs = absVal
            targetIdx = idx
          }
        }
        result[targetIdx] = {
          ...result[targetIdx],
          roundedTaxAmount: Decimal.max(
            ZERO,
            result[targetIdx].roundedTaxAmount.plus(residual),
          ),
        }
      }
    }

    return result
  }
}
