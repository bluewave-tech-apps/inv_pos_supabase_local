import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateCategoryInputSchema,
  UpdateCategoryInputSchema,
} from '../schemas/category.schema'
import { CategoriesService } from '../services/categories.service'
import { getTenantContext } from './tenant-context.server'
import type { ProductCategoryDto } from '../types/products.types'

export const createCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCategoryInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    const { companyId } = await getTenantContext()
    return CategoriesService.createCategory(companyId, data)
  })

export const updateCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateCategoryInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    const { companyId } = await getTenantContext()
    return CategoriesService.updateCategory(companyId, data)
  })

export const deleteCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().regex(/^\d+$/).parse(id))
  .handler(async ({ data }): Promise<{ success: boolean; message: string }> => {
    const { companyId } = await getTenantContext()
    return CategoriesService.deleteCategory(companyId, data)
  })

export const getCategoryTreeServerFn = createServerFn({ method: 'GET' })
  .validator((includeInactive: unknown) => Boolean(includeInactive))
  .handler(async ({ data }): Promise<ProductCategoryDto[]> => {
    const { companyId } = await getTenantContext()
    return CategoriesService.getCategoryTree(companyId, data)
  })

