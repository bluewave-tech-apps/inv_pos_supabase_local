import { z } from 'zod'

export const createUnitCategorySchema = z.object({
  code: z.string().min(1).max(30).regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(100),
  description: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
})

export const createUnitOfMeasureSchema = z.object({
  categoryId: z.number().int().positive(),
  code: z.string().min(1).max(20).regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(80),
  symbol: z.string().max(15).optional().nullable(),
  isBaseUnit: z.boolean().default(false),
  factorToBase: z.union([z.number(), z.string()]).transform((v) => v.toString()),
  decimalPlaces: z.number().int().min(0).max(6).default(2),
  isActive: z.boolean().default(true),
}).refine(
  (data) => {
    if (data.isBaseUnit && data.factorToBase !== '1' && data.factorToBase !== '1.0' && Number(data.factorToBase) !== 1.0) {
      return false
    }
    return true
  },
  { message: 'Base unit factor to base must equal 1.0', path: ['factorToBase'] }
)

export const unitIdSchema = z.object({
  unitId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
})

export const updateUnitOfMeasureSchema = z
  .object({
    unitId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
    categoryId: z.number().int().positive(),
    code: z.string().min(1).max(20).regex(/^[A-Z0-9_-]+$/),
    name: z.string().min(2).max(80),
    symbol: z.string().max(15).optional().nullable(),
    isBaseUnit: z.boolean(),
    factorToBase: z.union([z.number(), z.string()]).transform((v) => v.toString()),
    decimalPlaces: z.number().int().min(0).max(6),
    isActive: z.boolean(),
  })
  .refine(
    (data) => Number(data.factorToBase) > 0,
    { message: 'Factor to base must be strictly positive', path: ['factorToBase'] }
  )
  .refine(
    (data) => {
      if (data.isBaseUnit && Number(data.factorToBase) !== 1.0) {
        return false
      }
      return true
    },
    { message: 'Base unit factor to base must equal 1.0', path: ['factorToBase'] }
  )

export const convertQuantitySchema = z.object({
  sourceUnitId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  targetUnitId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  quantity: z.union([z.number(), z.string()]).transform((v) => v.toString()),
})

export const convertQuantityByCodeSchema = z.object({
  sourceCode: z.string().min(1).max(20),
  targetCode: z.string().min(1).max(20),
  quantity: z.union([z.number(), z.string()]).transform((v) => v.toString()),
})

export type CreateUnitCategoryInput = z.infer<typeof createUnitCategorySchema>
export type CreateUnitOfMeasureInput = z.infer<typeof createUnitOfMeasureSchema>
export type UpdateUnitOfMeasureInput = z.infer<typeof updateUnitOfMeasureSchema>
export type ConvertQuantityInput = z.infer<typeof convertQuantitySchema>
export type ConvertQuantityByCodeInput = z.infer<typeof convertQuantityByCodeSchema>

