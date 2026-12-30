import { createServerFn } from '@tanstack/react-start'
import { PromotionCalculationRequestSchema } from '../schemas/calculation.schema'
import { serializeBigInts } from '../utils/api-response'

export const calculatePromotionsServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionCalculationRequestSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.calculation.execute', 'promotions.pos.apply', 'pos.sale.create'],
    })
    const { promotionCalculationService } = await import(
      '../services/promotion-calculation.service'
    )
    return serializeBigInts(
      await promotionCalculationService.calculate({
        ...data,
        companyId: ctx.companyId.toString(),
      })
    )
  })

export const simulatePromotionsServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionCalculationRequestSchema)
  .handler(async ({ data }) => {
    const { requireAuthenticatedContext } = await import(
      '@/modules/auth/services/request-guard.server'
    )
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['promotions.simulator.run', 'promotions.calculation.execute'],
    })
    const { promotionCalculationService } = await import(
      '../services/promotion-calculation.service'
    )
    return serializeBigInts(
      await promotionCalculationService.calculate({
        ...data,
        companyId: ctx.companyId.toString(),
        isSimulation: true,
      })
    )
  })

