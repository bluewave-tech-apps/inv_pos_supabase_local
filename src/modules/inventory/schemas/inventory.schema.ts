import { z } from 'zod'

export const createProductSchema = z.object({
  name: z.string().min(1, 'Product name is required'),
  sku: z.string().min(2, 'SKU is required'),
  barcode: z.string().optional(),
  category: z.string().default('General'),
  price: z.number().positive('Price must be greater than 0'),
  costPrice: z.number().nonnegative('Cost price cannot be negative'),
  stockQuantity: z.number().int().nonnegative().default(0),
  minStockThreshold: z.number().int().nonnegative().default(5),
  storeId: z.string().uuid().optional(),
})

export const adjustStockSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int(),
  type: z.enum(['INBOUND', 'OUTBOUND', 'ADJUSTMENT', 'RETURN']),
  reference: z.string().optional(),
  notes: z.string().optional(),
})

export type CreateProductInput = z.infer<typeof createProductSchema>
export type AdjustStockInput = z.infer<typeof adjustStockSchema>
