import { describe, it, expect } from 'vitest'
import { createProductSchema, adjustStockSchema } from '@/modules/inventory/schemas/inventory.schema'
import { createOrderSchema } from '@/modules/restaurant/schemas/restaurant.schema'
import { loginSchema } from '@/modules/auth/schemas/auth.schema'

describe('Domain Zod Schemas Validation', () => {
  it('should validate valid login credentials', () => {
    const valid = loginSchema.safeParse({
      email: 'operator@inventory.local',
      password: 'password123',
    })
    expect(valid.success).toBe(true)
  })

  it('should reject invalid product schema with negative price', () => {
    const invalid = createProductSchema.safeParse({
      name: 'Test Item',
      sku: 'SKU-01',
      price: -10,
      costPrice: 5,
    })
    expect(invalid.success).toBe(false)
  })

  it('should validate valid restaurant order payload', () => {
    const valid = createOrderSchema.safeParse({
      items: [
        {
          productId: '550e8400-e29b-41d4-a716-446655440000',
          quantity: 2,
          unitPrice: 5.5,
        },
      ],
      totalAmount: 11.0,
    })
    expect(valid.success).toBe(true)
  })
})
