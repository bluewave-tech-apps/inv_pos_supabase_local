import { z } from 'zod'

export const ProductTypeEnum = z.enum([
  'STOCKABLE',
  'CONSUMABLE',
  'SERVICE',
  'DIGITAL',
  'BUNDLE',
  'KIT',
])

export const ProductStatusEnum = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'ACTIVE',
  'INACTIVE',
  'ARCHIVED',
  'REJECTED',
])

export const CreateProductInputSchema = z.object({
  productCode: z.string().min(2).max(40),
  name: z.string().min(2).max(200),
  nameAr: z.string().max(200).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  categoryId: z.string().regex(/^\d+$/, 'Invalid category ID'),
  brandId: z.string().regex(/^\d+$/, 'Invalid brand ID').optional().nullable(),
  productType: ProductTypeEnum.optional().default('STOCKABLE'),
  hasVariants: z.boolean().optional().default(false),
  baseUomId: z.string().regex(/^\d+$/, 'Invalid base UOM ID'),
  defaultTaxId: z.string().regex(/^\d+$/, 'Invalid tax ID').optional().nullable(),
  storageConditionId: z.number().int().optional().nullable(),
  isFragile: z.boolean().optional().default(false),
  requiresRefrigeration: z.boolean().optional().default(false),
  minStorageTemp: z.number().optional().nullable(),
  maxStorageTemp: z.number().optional().nullable(),
  trackExpiration: z.boolean().optional().default(false),
  trackBatchLot: z.boolean().optional().default(false),
  trackSerialNumber: z.boolean().optional().default(false),
  primarySku: z.string().min(2).max(50),
  imageUrl: z.string().url().max(500).or(z.literal('')).optional().nullable(),
  galleryUrls: z.array(z.string().url().max(500)).max(5).optional().default([]),
  configuredAttributes: z
    .array(
      z.object({
        attributeId: z.string().regex(/^\d+$/),
        sortOrder: z.number().int().default(0),
        attributeValueIds: z.array(z.string().regex(/^\d+$/)),
      })
    )
    .optional(),
})

export type CreateProductInput = z.input<typeof CreateProductInputSchema>
export type CreateProductOutput = z.output<typeof CreateProductInputSchema>

export const UpdateProductInputSchema = CreateProductInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})

export type UpdateProductInput = z.input<typeof UpdateProductInputSchema>
export type UpdateProductOutput = z.output<typeof UpdateProductInputSchema>

export const ProductFilterSchema = z.object({
  search: z.string().optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  productType: ProductTypeEnum.optional(),
  status: ProductStatusEnum.optional(),
  hasVariants: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(50),
  sortBy: z.enum(['name', 'productCode', 'createdAt', 'status']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

export type ProductFilter = z.infer<typeof ProductFilterSchema>
