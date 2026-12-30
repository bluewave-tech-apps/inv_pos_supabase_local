import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { serializeBigInts } from '../utils/api-response'

const SIMULATOR_PERMISSIONS = ['promotions.simulator.run', 'promotions.calculation.execute']

const SimulatorProductSearchSchema = z.object({
  search: z.string().optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().int().min(1).max(300).optional(),
})

const SimulatorProductVariantsSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid productId'),
  search: z.string().optional(),
  onlyActive: z.boolean().optional(),
})

const SimulatorLinePriceSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid productId'),
  variantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string().min(1),
  branchId: z.string().optional().nullable(),
  channel: z.string().optional(),
  customerGroupId: z.string().optional().nullable(),
  quantity: z.string().optional(),
  evaluatedAt: z.string().optional(),
})

export const getSimulatorBootstrapServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthenticatedContext } = await import(
    '@/modules/auth/services/request-guard.server'
  )
  const ctx = await requireAuthenticatedContext({
    requiredPermission: SIMULATOR_PERMISSIONS,
  })
  const { promotionSimulatorLookupService } = await import(
    '../services/promotion-simulator-lookup.service'
  )
  return serializeBigInts(
    await promotionSimulatorLookupService.getBootstrapData(ctx.companyId.toString()),
  )
})

export const searchSimulatorProductsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SimulatorProductSearchSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: SIMULATOR_PERMISSIONS,
    })
    const { promotionSimulatorLookupService } = await import(
      '../services/promotion-simulator-lookup.service'
    )
    return serializeBigInts(
      await promotionSimulatorLookupService.searchProducts(ctx.companyId.toString(), data),
    )
  })

export const listSimulatorProductVariantsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => SimulatorProductVariantsSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: SIMULATOR_PERMISSIONS,
    })
    const { promotionSimulatorLookupService } = await import(
      '../services/promotion-simulator-lookup.service'
    )
    return serializeBigInts(
      await promotionSimulatorLookupService.listProductVariants(ctx.companyId.toString(), data),
    )
  })

export const resolveSimulatorLinePriceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SimulatorLinePriceSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: SIMULATOR_PERMISSIONS,
    })
    const { promotionSimulatorLookupService } = await import(
      '../services/promotion-simulator-lookup.service'
    )
    return serializeBigInts(
      await promotionSimulatorLookupService.resolveLinePrice(ctx.companyId.toString(), data),
    )
  })
