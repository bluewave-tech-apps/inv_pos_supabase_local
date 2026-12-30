import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import {
  TaxCalculationRequestSchema,
  TaxResolutionContextSchema,
} from '../schemas/tax.schema'
import { TaxCalculationService } from '../services/tax-calculation.service'
import { TaxResolutionService } from '../services/tax-resolution.service'

export const resolveTaxesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TaxResolutionContextSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.calculate' })
    return TaxResolutionService.resolveForLine({
      ...data,
      companyId: ctx.companyId.toString(),
    })
  })

export const calculateTaxesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TaxCalculationRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'taxes.calculate' })
    return TaxCalculationService.calculateDocument({
      ...data,
      companyId: ctx.companyId.toString(),
    })
  })
