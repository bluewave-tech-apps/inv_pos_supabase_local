import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { PromotionSettingsUpdateSchema } from '../services/promotion-settings.service'
import { serializeBigInts } from '../utils/api-response'

export const getPromotionSettingsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().optional().default('1') }))
  .handler(async () => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.settings.view',
    })
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    return serializeBigInts(await promotionSettingsService.getSettings(ctx.companyId.toString()))
  })

export const updatePromotionSettingsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      actorEmployeeId: z.string().optional().nullable(),
      settings: PromotionSettingsUpdateSchema,
    })
  )
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.settings.manage',
    })
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    return serializeBigInts(
      await promotionSettingsService.updateSettings(
        ctx.companyId.toString(),
        ctx.employeeId.toString(),
        data.settings
      )
    )
  })

export const resetPromotionSettingsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async () => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'promotions.settings.manage',
    })
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    return serializeBigInts(
      await promotionSettingsService.resetDefaults(
        ctx.companyId.toString(),
        ctx.employeeId.toString()
      )
    )
  })

