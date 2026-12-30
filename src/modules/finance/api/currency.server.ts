import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { CurrencyService } from '../services/currency.service'
import {
  createCurrencySchema,
  createCurrencyRateSchema,
  getEffectiveRateSchema,
} from '../schemas/currency.schema'

export const createCurrencyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCurrencySchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return CurrencyService.createCurrency(data)
  })

export const listCurrenciesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : true))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return CurrencyService.listCurrencies(data)
  })

export const recordCurrencyRateServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCurrencyRateSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const res = await CurrencyService.createRate(data)
    return {
      ...res,
      rate: res.rate.toString(),
    }
  })

export const getEffectiveExchangeRateServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => getEffectiveRateSchema.parse(params))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return CurrencyService.getEffectiveRate(data)
  })

export const listCurrencyRatesServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => {
    const p = (params || {}) as { fromCurrencyId?: number; toCurrencyId?: number }
    return {
      fromCurrencyId: p.fromCurrencyId ? Number(p.fromCurrencyId) : undefined,
      toCurrencyId: p.toCurrencyId ? Number(p.toCurrencyId) : undefined,
    }
  })
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return CurrencyService.listCurrencyRates(data.fromCurrencyId, data.toCurrencyId)
  })
