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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['taxes.create', 'system.settings.view'],
    })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    const res = await TaxService.createTax({
      ...data,
      companyId: ctx.companyId,
      actorEmployeeId,
    })
    return {
      ...res,
      id: res.id.toString(),
      companyId: res.companyId.toString(),
      jurisdictionId: res.jurisdictionId ? res.jurisdictionId.toString() : '',
      createdByEmployeeId: res.createdByEmployeeId ? res.createdByEmployeeId.toString() : null,
      updatedByEmployeeId: res.updatedByEmployeeId ? res.updatedByEmployeeId.toString() : null,
    }
  })

export const recordTaxRateServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createTaxRateSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['tax_rates.create', 'system.settings.view'],
    })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    const res = await TaxService.createTaxRate({
      ...data,
      companyId: ctx.companyId,
      actorEmployeeId,
    })
    return {
      ...res,
      id: res.id.toString(),
      companyId: res.companyId.toString(),
      taxId: res.taxId.toString(),
      rate: res.rate.toString(),
      fixedAmount: res.fixedAmount ? res.fixedAmount.toString() : null,
      createdByEmployeeId: res.createdByEmployeeId ? res.createdByEmployeeId.toString() : null,
    }
  })

export const getEffectiveTaxRateServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => getEffectiveTaxRateSchema.parse(params))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.view' })
    return TaxService.getEffectiveTaxRate({ ...data, companyId: ctx.companyId })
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
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.view' })
    return TaxService.listTaxes(data, ctx.companyId)
  })

export const listTaxRatesServerFn = createServerFn({ method: 'GET' })
  .validator((taxId: unknown) => (taxId ? String(taxId) : undefined))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_rates.view' })
    return TaxService.listTaxRates(data, ctx.companyId)
  })
