/**
 * Products Module API Contract — Categories & Brands
 * Feature: 004-products-module
 * @module specs/004-products-module/contracts/categories-brands-api.contract
 */

import { z } from 'zod'

// =============================================================================
// CATEGORY SCHEMAS & TYPES
// =============================================================================

export const CreateCategoryInputSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  nameAr: z.string().max(150).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  parentCategoryId: z.string().regex(/^\d+$/).optional().nullable(),
  imageUrl: z.string().url().max(500).optional().nullable(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
})
export type CreateCategoryInput = z.infer<typeof CreateCategoryInputSchema>

export const UpdateCategoryInputSchema = CreateCategoryInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})
export type UpdateCategoryInput = z.infer<typeof UpdateCategoryInputSchema>

export interface CategoryTreeNodeDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  parentCategoryId?: string | null
  imageUrl?: string | null
  sortOrder: number
  isActive: boolean
  productCount: number
  children: CategoryTreeNodeDto[]
}

// =============================================================================
// BRAND SCHEMAS & TYPES
// =============================================================================

export const CreateBrandInputSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  nameAr: z.string().max(150).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  logoUrl: z.string().url().max(500).optional().nullable(),
  website: z.string().url().max(255).optional().nullable(),
  isActive: z.boolean().default(true),
})
export type CreateBrandInput = z.infer<typeof CreateBrandInputSchema>

export const UpdateBrandInputSchema = CreateBrandInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})
export type UpdateBrandInput = z.infer<typeof UpdateBrandInputSchema>

export interface BrandDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  logoUrl?: string | null
  website?: string | null
  isActive: boolean
  productCount: number
  createdAt: string
  updatedAt: string
}

// =============================================================================
// SERVICE INTERFACE CONTRACT
// =============================================================================

export interface ICategoriesBrandsApiService {
  /** Create a new category with loop prevention check */
  createCategory(input: CreateCategoryInput): Promise<CategoryTreeNodeDto>

  /** Update category, preventing circular hierarchy loops */
  updateCategory(input: UpdateCategoryInput): Promise<CategoryTreeNodeDto>

  /** Delete a category; throws error if child categories or products exist */
  deleteCategory(id: string): Promise<{ success: boolean; message: string }>

  /** Retrieve the complete hierarchical category tree for the tenant */
  getCategoryTree(includeInactive?: boolean): Promise<CategoryTreeNodeDto[]>

  /** Create a new brand */
  createBrand(input: CreateBrandInput): Promise<BrandDto>

  /** Update brand attributes */
  updateBrand(input: UpdateBrandInput): Promise<BrandDto>

  /** List all brands for current tenant */
  listBrands(search?: string, includeInactive?: boolean): Promise<BrandDto[]>

  /** Delete brand; prohibited if products are assigned */
  deleteBrand(id: string): Promise<{ success: boolean }>
}

