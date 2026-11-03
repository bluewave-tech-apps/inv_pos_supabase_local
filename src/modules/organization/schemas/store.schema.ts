/**
 * Store Management Zod Schemas
 * Feature: 005-store-warehouse-assignment
 */

import { z } from 'zod'

export const StoreTypeSchema = z.enum(['RETAIL', 'ONLINE', 'WHOLESALE'])

export const StoreFilterSchema = z.object({
  branchId: z.string().optional(),
  storeType: StoreTypeSchema.optional(),
  isActive: z.boolean().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['storeCode', 'name', 'createdAt', 'branch']).default('storeCode'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
})

export const CreateStoreSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  storeCode: z
    .string()
    .min(2, 'Store code must be at least 2 characters')
    .max(40, 'Store code cannot exceed 40 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Store code must be alphanumeric with hyphens or underscores'),
  name: z.string().min(2, 'Store name must be at least 2 characters').max(150),
  storeType: StoreTypeSchema.default('RETAIL'),
  description: z.string().max(1000).optional(),
  addressId: z.string().optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email('Invalid email address').max(150).optional().or(z.literal('')),
  currencyId: z.coerce.number().int().positive('Valid currency is required'),
  allowPosSales: z.boolean().default(true),
  allowOnlineOrders: z.boolean().default(false),
  allowReturns: z.boolean().default(true),
  allowNegativeStock: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const UpdateStoreSchema = CreateStoreSchema.partial().omit({
  branchId: true,
  storeCode: true,
})

export const StoreStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().min(5, 'Reason is required for status changes').max(500),
})

