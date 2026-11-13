import { createServerFn } from '@tanstack/react-start'
import { PromotionCalculationRequestSchema } from '../schemas/calculation.schema'
import { serializeBigInts } from '../utils/api-response'

export const calculatePromotionsServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionCalculationRequestSchema)
  .handler(async ({ data }) => {
    const { promotionCalculationService } = await import(
      '../services/promotion-calculation.service'
    )
    return serializeBigInts(await promotionCalculationService.calculate(data))
  })

export const simulatePromotionsServerFn = createServerFn({ method: 'POST' })
  .validator(PromotionCalculationRequestSchema)
  .handler(async ({ data }) => {
    const { promotionCalculationService } = await import(
      '../services/promotion-calculation.service'
    )
    return serializeBigInts(
      await promotionCalculationService.calculate({ ...data, isSimulation: true })
    )
  })

