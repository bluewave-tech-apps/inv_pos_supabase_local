import { prisma } from '@/lib/db/prisma'
import {
  CreateCurrencyInput,
  CreateCurrencyRateInput,
  GetEffectiveRateInput,
} from '../schemas/currency.schema'
import { EffectiveExchangeRateResult } from '../types/currency.types'

export class NoExchangeRateFoundError extends Error {
  constructor(from: string, to: string, date: string, rateType: string) {
    super(`No valid exchange rate found for ${from} to ${to} on date ${date} (Rate type: ${rateType})`)
    this.name = 'NoExchangeRateFoundError'
  }
}

export class CurrencyService {
  /**
   * Create standard ISO 4217 Currency
   */
  static async createCurrency(input: CreateCurrencyInput) {
    return prisma.currency.create({
      data: input,
    })
  }

  /**
   * List currencies
   */
  static async listCurrencies(isActive: boolean = true) {
    return prisma.currency.findMany({
      where: { isActive },
      orderBy: { code: 'asc' },
    })
  }

  /**
   * Record historical exchange rate with effective period
   */
  static async createRate(input: CreateCurrencyRateInput) {
    const from = await prisma.currency.findUnique({ where: { id: input.fromCurrencyId } })
    const to = await prisma.currency.findUnique({ where: { id: input.toCurrencyId } })

    if (!from || !from.isActive) {
      throw new Error(`Source currency ID ${input.fromCurrencyId} not found or inactive`)
    }
    if (!to || !to.isActive) {
      throw new Error(`Target currency ID ${input.toCurrencyId} not found or inactive`)
    }

    return prisma.currencyRate.create({
      data: {
        fromCurrencyId: input.fromCurrencyId,
        toCurrencyId: input.toCurrencyId,
        rate: input.rate,
        rateType: input.rateType,
        source: input.source,
        effectiveFrom: new Date(input.effectiveFrom),
        effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
      },
    })
  }

  /**
   * Retrieve effective rate for a specific document transaction date
   */
  static async getEffectiveRate(input: GetEffectiveRateInput): Promise<EffectiveExchangeRateResult> {
    const docDate = new Date(input.documentDate)

    if (input.fromCurrencyCode === input.toCurrencyCode) {
      const cur = await prisma.currency.findUnique({ where: { code: input.fromCurrencyCode } })
      if (!cur) throw new Error(`Currency ${input.fromCurrencyCode} not found`)
      return {
        fromCurrency: { id: cur.id, code: cur.code },
        toCurrency: { id: cur.id, code: cur.code },
        rate: '1.000000000000',
        rateType: input.rateType,
        documentDate: input.documentDate,
        effectiveFrom: '1970-01-01',
      }
    }

    const [fromCur, toCur] = await Promise.all([
      prisma.currency.findUnique({ where: { code: input.fromCurrencyCode } }),
      prisma.currency.findUnique({ where: { code: input.toCurrencyCode } }),
    ])

    if (!fromCur || !toCur) {
      throw new Error(`Invalid currency pair: ${input.fromCurrencyCode} -> ${input.toCurrencyCode}`)
    }

    const rateRecord = await prisma.currencyRate.findFirst({
      where: {
        fromCurrencyId: fromCur.id,
        toCurrencyId: toCur.id,
        rateType: input.rateType,
        effectiveFrom: { lte: docDate },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gt: docDate } },
        ],
      },
      orderBy: { effectiveFrom: 'desc' },
    })

    if (!rateRecord) {
      throw new NoExchangeRateFoundError(
        input.fromCurrencyCode,
        input.toCurrencyCode,
        input.documentDate,
        input.rateType
      )
    }

    return {
      fromCurrency: { id: fromCur.id, code: fromCur.code },
      toCurrency: { id: toCur.id, code: toCur.code },
      rate: rateRecord.rate.toString(),
      rateType: rateRecord.rateType,
      documentDate: input.documentDate,
      effectiveFrom: rateRecord.effectiveFrom.toISOString().split('T')[0],
      effectiveTo: rateRecord.effectiveTo ? rateRecord.effectiveTo.toISOString().split('T')[0] : null,
    }
  }

  /**
   * List all Currency Exchange Rates with currency codes
   */
  static async listCurrencyRates(fromCurrencyId?: number, toCurrencyId?: number) {
    const rates = await prisma.currencyRate.findMany({
      where: {
        fromCurrencyId: fromCurrencyId || undefined,
        toCurrencyId: toCurrencyId || undefined,
      },
      include: {
        fromCurrency: true,
        toCurrency: true,
      },
      orderBy: { effectiveFrom: 'desc' },
    })

    return rates.map((r) => ({
      id: r.id.toString(),
      fromCurrencyId: r.fromCurrencyId,
      fromCurrencyCode: r.fromCurrency.code,
      toCurrencyId: r.toCurrencyId,
      toCurrencyCode: r.toCurrency.code,
      rate: r.rate.toString(),
      rateType: r.rateType,
      source: r.source,
      effectiveFrom: r.effectiveFrom.toISOString().split('T')[0],
      effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString().split('T')[0] : null,
      createdAt: r.createdAt.toISOString(),
    }))
  }
}

