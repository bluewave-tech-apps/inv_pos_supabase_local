import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import {
  CreateTaxRateBodySchema,
  CreateTaxSchema,
  UpdateTaxRateBodySchema,
  UpdateTaxSchema,
  UpdateTaxSettingsSchema,
  UpsertTaxGroupSchema,
} from '../schemas/tax.schema'
import { TaxManagementService } from '../services/tax-management.service'

export const listTaxLookupsServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAuthenticatedContext({
    requiredPermission: ['taxes.view', 'tax_rates.view', 'tax_groups.view'],
  })
  return TaxManagementService.listLookups()
})

export const listTaxesServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z
      .object({
        isActive: z.boolean().optional(),
        search: z.string().optional(),
        date: z.string().optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.view' })
    return TaxManagementService.listTaxes(ctx.companyId, data)
  })

export const getTaxServerFn = createServerFn({ method: 'GET' })
  .validator((taxId: unknown) => z.string().min(1).parse(taxId))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.view' })
    return TaxManagementService.getTax(ctx.companyId, data)
  })

export const createTaxServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateTaxSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.create' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.createTax(ctx.companyId, data, actorEmployeeId)
  })

export const updateTaxServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ taxId: z.string().min(1), data: UpdateTaxSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.update' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.updateTax(ctx.companyId, data.taxId, data.data, actorEmployeeId)
  })

export const deactivateTaxServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ taxId: z.string().min(1), reason: z.string().optional().nullable() }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.deactivate' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.deactivateTax(
      ctx.companyId,
      data.taxId,
      data.reason,
      actorEmployeeId,
    )
  })

export const listTaxRatesServerFn = createServerFn({ method: 'GET' })
  .validator((taxId: unknown) => (taxId ? z.string().min(1).parse(taxId) : undefined))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_rates.view' })
    return TaxManagementService.listTaxRates(ctx.companyId, data)
  })

export const createTaxRateServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    CreateTaxRateBodySchema.and(z.object({ taxId: z.string().min(1) })).parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_rates.create' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.createTaxRate(ctx.companyId, data, actorEmployeeId)
  })

export const updateTaxRateServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ rateId: z.string().min(1), data: UpdateTaxRateBodySchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_rates.update' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.updateTaxRate(ctx.companyId, data.rateId, data.data, actorEmployeeId)
  })

export const listTaxGroupsServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_groups.view' })
  return TaxManagementService.listTaxGroups(ctx.companyId)
})

export const createTaxGroupServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertTaxGroupSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_groups.manage' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.createTaxGroup(ctx.companyId, data, actorEmployeeId)
  })

export const updateTaxGroupServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z.object({ groupId: z.string().uuid(), data: UpsertTaxGroupSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_groups.manage' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.updateTaxGroup(
      ctx.companyId,
      data.groupId,
      data.data,
      actorEmployeeId,
    )
  })

export const getTaxSettingsServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_settings.view' })
  return TaxManagementService.getTaxSettings(ctx.companyId)
})

export const updateTaxSettingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateTaxSettingsSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_settings.update' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxManagementService.updateTaxSettings(ctx.companyId, data, actorEmployeeId)
  })
