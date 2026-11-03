/**
 * Products Module API Contract — Product Master & Lifecycle Operations
 * Feature: 004-products-module
 * @module specs/004-products-module/contracts/products-api.contract
 */

import { z } from 'zod'

// =============================================================================
// ENUMS & SCHEMAS
// =============================================================================

export const ProductTypeEnum = z.enum([
  'STOCKABLE',
  'CONSUMABLE',
  'SERVICE',
  'DIGITAL',
  'BUNDLE',
  'KIT',
])
export type ProductType = z.infer<typeof ProductTypeEnum>

export const ProductStatusEnum = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'ACTIVE',
  'INACTIVE',
  'ARCHIVED',
  'REJECTED',
])
export type ProductStatus = z.infer<typeof ProductStatusEnum>

export const CreateProductInputSchema = z.object({
  productCode: z.string().min(2).max(40),
  name: z.string().min(2).max(200),
  nameAr: z.string().max(200).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  categoryId: z.string().regex(/^\d+$/, 'Invalid category ID'),
  brandId: z.string().regex(/^\d+$/, 'Invalid brand ID').optional().nullable(),
  productType: ProductTypeEnum.default('STOCKABLE'),
  hasVariants: z.boolean().default(false),
  baseUomId: z.string().regex(/^\d+$/, 'Invalid base UOM ID'),
  defaultTaxId: z.string().regex(/^\d+$/, 'Invalid tax ID').optional().nullable(),
  storageConditionId: z.number().int().optional().nullable(),
  isFragile: z.boolean().default(false),
  requiresRefrigeration: z.boolean().default(false),
  minStorageTemp: z.number().optional().nullable(),
  maxStorageTemp: z.number().optional().nullable(),
  trackExpiration: z.boolean().default(false),
  trackBatchLot: z.boolean().default(false),
  trackSerialNumber: z.boolean().default(false),
  primarySku: z.string().min(2).max(50),
  imageUrl: z.string().url().max(500).optional().nullable(),
  galleryUrls: z.array(z.string().url().max(500)).default([]),
})
export type CreateProductInput = z.infer<typeof CreateProductInputSchema>

export const UpdateProductInputSchema = CreateProductInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})
export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>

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

// =============================================================================
// LIFECYCLE TRANSITION CONTRACTS
// =============================================================================

export const SubmitForApprovalSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  notes: z.string().max(500).optional(),
})

export const ApproveProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  notes: z.string().max(500).optional(),
})

export const RejectProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().min(5).max(500),
})

export const ActivateProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
})

export const DeactivateProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().max(500).optional(),
})

export const ArchiveProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().max(500).optional(),
})

// =============================================================================
// SERVICE INTERFACE CONTRACT
// =============================================================================

export interface ProductDetailDto {
  id: string
  companyId: string
  productCode: string
  name: string
  nameAr?: string | null
  description?: string | null
  categoryId: string
  categoryName: string
  brandId?: string | null
  brandName?: string | null
  productType: ProductType
  status: ProductStatus
  hasVariants: boolean
  baseUomId: string
  baseUomName: string
  baseUomCode: string
  defaultTaxId?: string | null
  defaultTaxRate?: string | null
  storageConditionId?: number | null
  isFragile: boolean
  requiresRefrigeration: boolean
  minStorageTemp?: number | null
  maxStorageTemp?: number | null
  trackExpiration: boolean
  trackBatchLot: boolean
  trackSerialNumber: boolean
  primarySku: string
  imageUrl?: string | null
  galleryUrls: string[]
  createdByEmployeeId?: string | null
  createdByName?: string | null
  createdAt: string
  updatedAt: string
  variantCount: number
}

export interface ProductListResultDto {
  items: ProductDetailDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface IProductsApiService {
  /** Create a new product in DRAFT status */
  createProduct(input: CreateProductInput): Promise<ProductDetailDto>

  /** Update master attributes (permitted when DRAFT or ACTIVE) */
  updateProduct(input: UpdateProductInput): Promise<ProductDetailDto>

  /** Retrieve full product details by ID */
  getProductById(id: string): Promise<ProductDetailDto>

  /** Filter and paginate products catalog */
  listProducts(filter: ProductFilter): Promise<ProductListResultDto>

  /** Submit product for review: DRAFT -> PENDING_APPROVAL */
  submitForApproval(productId: string, notes?: string): Promise<ProductDetailDto>

  /** Approve pending product: PENDING_APPROVAL -> ACTIVE (Anti-Self-Approval enforced) */
  approveProduct(productId: string, notes?: string): Promise<ProductDetailDto>

  /** Reject pending product: PENDING_APPROVAL -> REJECTED */
  rejectProduct(productId: string, reason: string): Promise<ProductDetailDto>

  /** Activate product directly when approval workflow disabled: DRAFT -> ACTIVE */
  activateProduct(productId: string): Promise<ProductDetailDto>

  /** Deactivate active product: ACTIVE -> INACTIVE */
  deactivateProduct(productId: string, reason?: string): Promise<ProductDetailDto>

  /** Archive inactive product: INACTIVE -> ARCHIVED */
  archiveProduct(productId: string, reason?: string): Promise<ProductDetailDto>
}

