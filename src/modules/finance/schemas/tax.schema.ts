import { z } from 'zod'

export const createTaxJurisdictionSchema = z.object({
  countryId: z.number().int().positive(),
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(150),
  isActive: z.boolean().default(true),
})

export const createTaxSchema = z.object({
  jurisdictionId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  taxTypeId: z.number().int().positive(),
  taxCategoryId: z.number().int().positive(),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(150),
  isCompound: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const createTaxRateSchema = z.object({
  taxId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  rate: z.union([z.number(), z.string()]).transform((v) => v.toString()),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional().nullable(),
}).refine(
  (data) => {
    const r = Number(data.rate)
    return !isNaN(r) && r >= 0.0 && r <= 100.0
  },
  { message: 'Tax rate percentage must be between 0.0 and 100.0', path: ['rate'] }
).refine(
  (data) => {
    if (data.effectiveTo) {
      return new Date(data.effectiveTo) > new Date(data.effectiveFrom)
    }
    return true
  },
  { message: 'effectiveTo must be after effectiveFrom', path: ['effectiveTo'] }
)

export const getEffectiveTaxRateSchema = z.object({
  taxCode: z.string().min(2).max(40),
  documentDate: z.union([z.string(), z.date()]).transform((v) => (typeof v === 'string' ? v : v.toISOString().split('T')[0])),
})

export type CreateTaxJurisdictionInput = z.infer<typeof createTaxJurisdictionSchema>
export type CreateTaxInput = z.infer<typeof createTaxSchema>
export type CreateTaxRateInput = z.infer<typeof createTaxRateSchema>
export type GetEffectiveTaxRateInput = z.infer<typeof getEffectiveTaxRateSchema>

