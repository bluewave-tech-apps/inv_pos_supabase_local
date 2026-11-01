import { createServerFn } from '@tanstack/react-start'
import { TaxService } from '../services/tax.service'
import {
  createTaxJurisdictionSchema,
  createTaxSchema,
  createTaxRateSchema,
  getEffectiveTaxRateSchema,
} from '../schemas/tax.schema'

export const createTaxJurisdictionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxJurisdictionSchema.parse(data))
  .handler(async ({ data }) => {
    return TaxService.createJurisdiction(data)
  })

export const listTaxJurisdictionsServerFn = createServerFn({ method: 'GET' })
  .validator((countryId: unknown) => (countryId ? Number(countryId) : undefined))
  .handler(async ({ data }) => {
    return TaxService.listJurisdictions(data)
  })

export const createTaxServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxSchema.parse(data))
  .handler(async ({ data }) => {
    return TaxService.createTax(data)
  })

export const recordTaxRateServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxRateSchema.parse(data))
  .handler(async ({ data }) => {
    const res = await TaxService.createTaxRate(data)
    return {
      ...res,
      rate: res.rate.toString(),
    }
  })

export const getEffectiveTaxRateServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => getEffectiveTaxRateSchema.parse(params))
  .handler(async ({ data }) => {
    return TaxService.getEffectiveTaxRate(data)
  })
