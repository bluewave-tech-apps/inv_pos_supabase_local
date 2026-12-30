import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateCategoryInputSchema,
  UpdateCategoryInputSchema,
} from '../schemas/category.schema'
import { CategoriesService } from '../services/categories.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { ProductCategoryDto } from '../types/products.types'

export const createCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const parsed = CreateCategoryInputSchema.parse(raw)
    return parsed
  })
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'products.category.manage',
      isMutation: true,
    })
    return CategoriesService.createCategory(ctx.companyId, data)
  })

export const updateCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const parsed = UpdateCategoryInputSchema.parse(raw)
    return parsed
  })
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'products.category.manage',
      isMutation: true,
    })
    return CategoriesService.updateCategory(ctx.companyId, data)
  })

export const deleteCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (typeof input === 'object' && input !== null) {
      const obj = input as any
      return {
        id: z.string().regex(/^\d+$/).parse(obj.id),
      }
    }
    return {
      id: z.string().regex(/^\d+$/).parse(input),
    }
  })
  .handler(async ({ data }): Promise<{ success: boolean; message: string }> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'products.category.manage',
      isMutation: true,
    })
    return CategoriesService.deleteCategory(ctx.companyId, data.id)
  })

export const getCategoryTreeServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => {
    if (typeof input === 'object' && input !== null) {
      const obj = input as any
      return {
        includeInactive: Boolean(obj.includeInactive),
      }
    }
    return {
      includeInactive: Boolean(input),
    }
  })
  .handler(async ({ data }): Promise<ProductCategoryDto[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['products.category.view', 'products.product.view'],
    })
    return CategoriesService.getCategoryTree(ctx.companyId, data.includeInactive)
  })
