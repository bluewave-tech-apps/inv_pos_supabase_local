import { z } from 'zod'

export const orderItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().positive(),
  notes: z.string().optional(),
})

export const createOrderSchema = z.object({
  storeId: z.string().uuid().optional(),
  tableId: z.string().uuid().optional(),
  items: z.array(orderItemSchema).min(1, 'Order must contain at least one item'),
  totalAmount: z.number().positive(),
})

export const updateOrderStatusSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(['PENDING', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED']),
})

export const updateTableStatusSchema = z.object({
  tableId: z.string().uuid(),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING']),
})

export type CreateOrderInput = z.infer<typeof createOrderSchema>
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>
export type UpdateTableStatusInput = z.infer<typeof updateTableStatusSchema>
