import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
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
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const res = await TaxService.createJurisdiction(data)
    return {
      ...res,
      id: res.id.toString(),
    }
  })

export const listTaxJurisdictionsServerFn = createServerFn({ method: 'GET' })
  .validator((countryId: unknown) => (countryId ? Number(countryId) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    const list = await TaxService.listJurisdictions(data)
    return list.map((item) => ({
      ...item,
      id: item.id.toString(),
    }))
  })

export const createTaxServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const res = await TaxService.createTax(data)
    return {
      ...res,
      id: res.id.toString(),
      jurisdictionId: res.jurisdictionId.toString(),
    }
  })

export const recordTaxRateServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxRateSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const res = await TaxService.createTaxRate(data)
    return {
      ...res,
      id: res.id.toString(),
      taxId: res.taxId.toString(),
      rate: res.rate.toString(),
    }
  })

export const getEffectiveTaxRateServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => getEffectiveTaxRateSchema.parse(params))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return TaxService.getEffectiveTaxRate(data)
  })

export const listTaxTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return TaxService.listTaxTypes(data)
  })

export const createTaxTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return TaxService.createTaxType(data)
  })

export const listTaxCategoriesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return TaxService.listTaxCategories(data)
  })

export const createTaxCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return TaxService.createTaxCategory(data)
  })

export const listTaxesServerFn = createServerFn({ method: 'GET' })
  .validator((jurisdictionId: unknown) => (jurisdictionId ? String(jurisdictionId) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return TaxService.listTaxes(data)
  })

export const listTaxRatesServerFn = createServerFn({ method: 'GET' })
  .validator((taxId: unknown) => (taxId ? String(taxId) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return TaxService.listTaxRates(data)
  })
