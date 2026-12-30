import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import {
  SaveProductTaxAssignmentsSchema,
  SaveVariantTaxAssignmentsSchema,
} from '../schemas/tax.schema'
import { TaxManagementService } from '../services/tax-management.service'
import { TaxResolutionService } from '../services/tax-resolution.service'

export const getProductTaxesServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z.object({ productId: z.string().min(1), transactionDate: z.string().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_assignments.view' })
    const [assignments, taxes, groups] = await Promise.all([
      TaxResolutionService.getProductTaxAssignments(
        ctx.companyId,
        data.productId,
        data.transactionDate,
      ),
      TaxManagementService.listTaxes(ctx.companyId, { isActive: true }),
      TaxManagementService.listTaxGroups(ctx.companyId),
    ])
    return { ...assignments, availableTaxes: taxes, availableGroups: groups }
  })

export const saveProductTaxesServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        productId: z.string().min(1),
        data: SaveProductTaxAssignmentsSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_assignments.manage' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxResolutionService.saveProductTaxAssignments(
      ctx.companyId,
      data.productId,
      data.data,
      actorEmployeeId,
    )
  })

export const getVariantTaxesServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z.object({ variantId: z.string().min(1), transactionDate: z.string().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_assignments.view' })
    const [assignments, taxes, groups] = await Promise.all([
      TaxResolutionService.getVariantTaxAssignments(
        ctx.companyId,
        data.variantId,
        data.transactionDate,
      ),
      TaxManagementService.listTaxes(ctx.companyId, { isActive: true }),
      TaxManagementService.listTaxGroups(ctx.companyId),
    ])
    return { ...assignments, availableTaxes: taxes, availableGroups: groups }
  })

export const saveVariantTaxesServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({
        variantId: z.string().min(1),
        data: SaveVariantTaxAssignmentsSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'tax_assignments.manage' })
    const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
    return TaxResolutionService.saveVariantTaxAssignments(
      ctx.companyId,
      data.variantId,
      data.data,
      actorEmployeeId,
    )
  })
