import { z } from 'zod'

export const createCurrencySchema = z.object({
  code: z.string().length(3).regex(/^[A-Z]{3}$/, 'Must be 3 uppercase ISO 4217 letters'),
  name: z.string().min(2).max(100),
  symbol: z.string().max(10).optional().nullable(),
  decimalPlaces: z.number().int().min(0).max(6).default(2),
  isActive: z.boolean().default(true),
})

export const createCurrencyRateSchema = z.object({
  fromCurrencyId: z.number().int().positive(),
  toCurrencyId: z.number().int().positive(),
  rate: z.union([z.number(), z.string()]).transform((v) => v.toString()),
  rateType: z.enum(['SPOT', 'CASH', 'ACCOUNTING', 'MANUAL']).default('SPOT'),
  source: z.string().max(100).optional().nullable(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional().nullable(),
}).refine(
  (data) => data.fromCurrencyId !== data.toCurrencyId,
  { message: 'Source and target currencies must differ', path: ['toCurrencyId'] }
).refine(
  (data) => {
    const r = Number(data.rate)
    return !isNaN(r) && r > 0
  },
  { message: 'Rate must be strictly positive', path: ['rate'] }
).refine(
  (data) => {
    if (data.effectiveTo) {
      return new Date(data.effectiveTo) > new Date(data.effectiveFrom)
    }
    return true
  },
  { message: 'effectiveTo must be after effectiveFrom', path: ['effectiveTo'] }
)

export const getEffectiveRateSchema = z.object({
  fromCurrencyCode: z.string().length(3),
  toCurrencyCode: z.string().length(3),
  rateType: z.enum(['SPOT', 'CASH', 'ACCOUNTING', 'MANUAL']).default('SPOT'),
  documentDate: z.union([z.string(), z.date()]).transform((v) => (typeof v === 'string' ? v : v.toISOString().split('T')[0])),
})

export type CreateCurrencyInput = z.infer<typeof createCurrencySchema>
export type CreateCurrencyRateInput = z.infer<typeof createCurrencyRateSchema>
export type GetEffectiveRateInput = z.infer<typeof getEffectiveRateSchema>

