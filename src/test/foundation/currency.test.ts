import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { CurrencyService, NoExchangeRateFoundError } from '@/modules/finance/services/currency.service'

describe('Foundation: Currencies & Historical Rates (User Story 5)', () => {
  let usdId: number
  let egpId: number
  let eurId: number

  beforeAll(async () => {
    const usd = await prisma.currency.findUniqueOrThrow({ where: { code: 'USD' } })
    const egp = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    const eur = await prisma.currency.findUniqueOrThrow({ where: { code: 'EUR' } })

    usdId = usd.id
    egpId = egp.id
    eurId = eur.id

    // Clean up test rates for idempotent test execution
    await prisma.currencyRate.deleteMany({
      where: {
        fromCurrencyId: usdId,
        toCurrencyId: egpId,
      },
    })
  })

  it('should list standard seeded ISO currencies', async () => {
    const currencies = await CurrencyService.listCurrencies()
    expect(currencies.length).toBeGreaterThanOrEqual(8)
    expect(currencies.some((c) => c.code === 'USD')).toBe(true)
    expect(currencies.some((c) => c.code === 'EGP')).toBe(true)
  })

  it('should insert historical exchange rate and retrieve exact rate for document date', async () => {
    await CurrencyService.createRate({
      fromCurrencyId: usdId,
      toCurrencyId: egpId,
      rate: '48.500000000000',
      rateType: 'SPOT',
      effectiveFrom: '2025-01-01',
      effectiveTo: '2025-06-30',
      source: 'Central Bank of Egypt',
    })

    const rateResult = await CurrencyService.getEffectiveRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'EGP',
      rateType: 'SPOT',
      documentDate: '2025-03-15',
    })

    expect(Number(rateResult.rate)).toBeCloseTo(48.5, 2)
    expect(rateResult.fromCurrency.code).toBe('USD')
    expect(rateResult.toCurrency.code).toBe('EGP')
  })

  it('should return rate 1.0 when converting currency to itself', async () => {
    const result = await CurrencyService.getEffectiveRate({
      fromCurrencyCode: 'EGP',
      toCurrencyCode: 'EGP',
      rateType: 'SPOT',
      documentDate: '2025-03-15',
    })

    expect(result.rate).toBe('1.000000000000')
  })

  it('should enforce GiST exclusion constraint rejecting overlapping date ranges for same pair', async () => {
    // Already created [2025-01-01, 2025-06-30) for USD -> EGP SPOT
    // Attempt overlapping period [2025-05-01, 2025-08-01)
    await expect(
      CurrencyService.createRate({
        fromCurrencyId: usdId,
        toCurrencyId: egpId,
        rate: '49.000000000000',
        rateType: 'SPOT',
        effectiveFrom: '2025-05-01', // Overlaps!
        effectiveTo: '2025-08-01',
      })
    ).rejects.toThrow()
  })

  it('should allow consecutive non-overlapping rate period [2025-06-30, 2025-12-31)', async () => {
    // Because [) is used, effectiveTo 2025-06-30 is exclusive, so starting at 2025-06-30 is non-overlapping
    const nextRate = await CurrencyService.createRate({
      fromCurrencyId: usdId,
      toCurrencyId: egpId,
      rate: '50.250000000000',
      rateType: 'SPOT',
      effectiveFrom: '2025-06-30',
      effectiveTo: '2025-12-31',
    })

    expect(nextRate.id).toBeDefined()

    // Query on 2025-08-15 returns 50.25
    const result = await CurrencyService.getEffectiveRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'EGP',
      rateType: 'SPOT',
      documentDate: '2025-08-15',
    })

    expect(Number(result.rate)).toBeCloseTo(50.25, 2)
  })

  it('should throw NoExchangeRateFoundError when no rate covers the queried document date', async () => {
    await expect(
      CurrencyService.getEffectiveRate({
        fromCurrencyCode: 'EUR',
        toCurrencyCode: 'USD',
        rateType: 'SPOT',
        documentDate: '2010-01-01',
      })
    ).rejects.toThrow(NoExchangeRateFoundError)
  })
})
