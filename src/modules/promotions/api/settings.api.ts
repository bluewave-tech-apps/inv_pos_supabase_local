import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { PromotionSettingsUpdateSchema } from '../services/promotion-settings.service'
import { serializeBigInts } from '../utils/api-response'

export const getPromotionSettingsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1') }))
  .handler(async ({ data }) => {
    const { authorizePromotionOperation } = await import('../services/promotion-auth.service')
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    await authorizePromotionOperation({ permission: 'promotions.settings.view' })
    return serializeBigInts(await promotionSettingsService.getSettings(data.companyId))
  })

export const updatePromotionSettingsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      actorEmployeeId: z.string().optional().nullable(),
      settings: PromotionSettingsUpdateSchema,
    })
  )
  .handler(async ({ data }) => {
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    return serializeBigInts(
      await promotionSettingsService.updateSettings(
        data.companyId,
        data.actorEmployeeId ?? null,
        data.settings
      )
    )
  })

export const resetPromotionSettingsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { promotionSettingsService } = await import('../services/promotion-settings.service')
    return serializeBigInts(
      await promotionSettingsService.resetDefaults(data.companyId, data.actorEmployeeId ?? null)
    )
  })

