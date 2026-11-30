/**
 * Multi-Currency Resolution & SPOT Conversion Service
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/services/dashboard-currency.service
 */

import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import type {
  CurrencyBreakdownItem,
  CurrencyConversionStatus,
} from '../types/dashboard.types'

export interface BaseCurrencyInfo {
  currencyId: number
  currencyCode: string
  decimalPlaces: number
}

export interface CurrencyConversionInput {
  currencyId: number
  currencyCode: string
  amount: number | string | Decimal
  exchangeRateHint?: number | string | Decimal | null
  effectiveDate?: Date | string | null
}

export interface CurrencyAggregationResult {
  baseCurrencyCode: string
  totalConvertedAmount: string | null
  status: CurrencyConversionStatus
  byCurrency: CurrencyBreakdownItem[]
}

export class DashboardCurrencyService {
  async getCompanyBaseCurrency(companyId: bigint): Promise<BaseCurrencyInfo> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        defaultCurrencyId: true,
        defaultCurrency: {
          select: { id: true, code: true, decimalPlaces: true },
        },
      },
    })

    if (!company?.defaultCurrency) {
      return { currencyId: 1, currencyCode: 'EGP', decimalPlaces: 2 }
    }

    return {
      currencyId: company.defaultCurrency.id,
      currencyCode: company.defaultCurrency.code,
      decimalPlaces: company.defaultCurrency.decimalPlaces,
    }
  }

  async resolveSpotRate(
    fromCurrencyId: number,
    toCurrencyId: number,
    asOfDate?: Date | string | null,
  ): Promise<Decimal | null> {
    if (fromCurrencyId === toCurrencyId) {
      return new Decimal(1)
    }

    const refDate = asOfDate ? new Date(asOfDate) : new Date()
    const direct = await prisma.currencyRate.findFirst({
      where: {
        fromCurrencyId,
        toCurrencyId,
        rateType: 'SPOT',
        effectiveFrom: { lte: refDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: refDate } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
      select: { rate: true },
    })

    if (direct?.rate) {
      return new Decimal(direct.rate.toString())
    }

    const inverse = await prisma.currencyRate.findFirst({
      where: {
        fromCurrencyId: toCurrencyId,
        toCurrencyId: fromCurrencyId,
        rateType: 'SPOT',
        effectiveFrom: { lte: refDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: refDate } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
      select: { rate: true },
    })

    if (inverse?.rate) {
      const invDec = new Decimal(inverse.rate.toString())
      if (invDec.gt(0)) {
        return new Decimal(1).div(invDec)
      }
    }

    return null
  }

  /**
   * Aggregates multi-currency monetary entries into the company's base currency.
   * Never blindly adds unconvertible foreign currencies together: if any foreign entry
   * lacks a valid SPOT rate or document exchange rate, status is PARTIAL_UNCONVERTED
   * and totalConvertedAmount is null while byCurrency preserves per-currency totals.
   */
  async aggregateToBaseCurrency(
    companyId: bigint,
    entries: CurrencyConversionInput[],
  ): Promise<CurrencyAggregationResult> {
    const base = await this.getCompanyBaseCurrency(companyId)

    if (entries.length === 0) {
      return {
        baseCurrencyCode: base.currencyCode,
        totalConvertedAmount: new Decimal(0).toFixed(base.decimalPlaces),
        status: 'NOT_APPLICABLE',
        byCurrency: [],
      }
    }

    const uniqueCurrencies = new Set(entries.map((e) => e.currencyId))
    const isSingleCurrency =
      uniqueCurrencies.size === 1 && uniqueCurrencies.has(base.currencyId)

    const rateCache = new Map<string, Decimal | null>()
    const bucketMap = new Map<
      string,
      {
        currencyCode: string
        rawTotal: Decimal
        convertedTotal: Decimal
        rateUsed: Decimal | null
        allConverted: boolean
      }
    >()

    let totalBase = new Decimal(0)
    let hasUnconverted = false

    for (const entry of entries) {
      const amount = new Decimal(entry.amount?.toString() ?? '0')
      const code = entry.currencyCode || base.currencyCode

      let bucket = bucketMap.get(code)
      if (!bucket) {
        bucket = {
          currencyCode: code,
          rawTotal: new Decimal(0),
          convertedTotal: new Decimal(0),
          rateUsed: null,
          allConverted: true,
        }
        bucketMap.set(code, bucket)
      }
      bucket.rawTotal = bucket.rawTotal.plus(amount)

      if (entry.currencyId === base.currencyId) {
        bucket.convertedTotal = bucket.convertedTotal.plus(amount)
        bucket.rateUsed = new Decimal(1)
        totalBase = totalBase.plus(amount)
        continue
      }

      let rate: Decimal | null = null
      if (entry.exchangeRateHint !== undefined && entry.exchangeRateHint !== null) {
        const hint = new Decimal(entry.exchangeRateHint.toString())
        if (hint.gt(0)) {
          rate = hint
        }
      }

      if (!rate) {
        const dateKey = entry.effectiveDate
          ? new Date(entry.effectiveDate).toISOString().slice(0, 10)
          : 'latest'
        const cacheKey = `${entry.currencyId}:${dateKey}`
        if (rateCache.has(cacheKey)) {
          rate = rateCache.get(cacheKey) ?? null
        } else {
          rate = await this.resolveSpotRate(
            entry.currencyId,
            base.currencyId,
            entry.effectiveDate,
          )
          rateCache.set(cacheKey, rate)
        }
      }

      if (rate && rate.gt(0)) {
        const converted = amount.times(rate)
        bucket.convertedTotal = bucket.convertedTotal.plus(converted)
        bucket.rateUsed = rate
        totalBase = totalBase.plus(converted)
      } else {
        bucket.allConverted = false
        hasUnconverted = true
      }
    }

    const byCurrency: CurrencyBreakdownItem[] = Array.from(bucketMap.values()).map(
      (b) => ({
        currency_code: b.currencyCode,
        amount: b.rawTotal.toFixed(base.decimalPlaces),
        converted_amount: b.allConverted
          ? b.convertedTotal.toFixed(base.decimalPlaces)
          : null,
        rate_used: b.rateUsed ? b.rateUsed.toDecimalPlaces(6).toString() : null,
        converted: b.allConverted,
      }),
    )

    const status: CurrencyConversionStatus = hasUnconverted
      ? 'PARTIAL_UNCONVERTED'
      : isSingleCurrency
        ? 'SINGLE_CURRENCY'
        : 'CONVERTED'

    return {
      baseCurrencyCode: base.currencyCode,
      totalConvertedAmount: hasUnconverted
        ? null
        : totalBase.toFixed(base.decimalPlaces),
      status,
      byCurrency,
    }
  }
}

export const dashboardCurrencyService = new DashboardCurrencyService()
