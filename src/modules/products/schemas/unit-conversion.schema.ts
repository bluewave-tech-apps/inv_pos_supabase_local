import { z } from 'zod'

export const AddUnitConversionSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  fromUomId: z.string().regex(/^\d+$/, 'Invalid packaging UOM ID'),
  toUomId: z.string().regex(/^\d+$/, 'Invalid target UOM ID'),
  conversionFactor: z
    .string()
    .trim()
    .regex(
      /^(?!0(\.0+)?$)\d+(\.\d{1,12})?$/,
      'Conversion factor must be a positive decimal greater than 0 with up to 12 decimal places'
    ),
})
export type AddUnitConversion = z.infer<typeof AddUnitConversionSchema>

export const CalculateBaseQuantitySchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  fromUomId: z.string().regex(/^\d+$/, 'Invalid packaging UOM ID'),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,12})?$/, 'Quantity must be a non-negative decimal with up to 12 decimal places'),
})
export type CalculateBaseQuantity = z.infer<typeof CalculateBaseQuantitySchema>

export const RemoveUnitConversionSchema = z.object({
  conversionId: z.string().regex(/^\d+$/, 'Invalid conversion ID'),
})
export type RemoveUnitConversion = z.infer<typeof RemoveUnitConversionSchema>

