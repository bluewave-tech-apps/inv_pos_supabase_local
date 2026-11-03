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
  .validator((data: unknown) => {
    const raw = data as any
    const companyId = raw?.companyId ? String(raw.companyId) : undefined
    const parsed = CreateCategoryInputSchema.parse(raw)
    return { ...parsed, companyId }
  })
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return CategoriesService.createCategory(targetCompanyId, data)
  })

export const updateCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const companyId = raw?.companyId ? String(raw.companyId) : undefined
    const parsed = UpdateCategoryInputSchema.parse(raw)
    return { ...parsed, companyId }
  })
  .handler(async ({ data }): Promise<ProductCategoryDto> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return CategoriesService.updateCategory(targetCompanyId, data)
  })

export const deleteCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (typeof input === 'object' && input !== null) {
      const obj = input as any
      return {
        id: z.string().regex(/^\d+$/).parse(obj.id),
        companyId: obj.companyId ? String(obj.companyId) : undefined,
      }
    }
    return {
      id: z.string().regex(/^\d+$/).parse(input),
      companyId: undefined,
    }
  })
  .handler(async ({ data }): Promise<{ success: boolean; message: string }> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return CategoriesService.deleteCategory(targetCompanyId, data.id)
  })

export const getCategoryTreeServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => {
    if (typeof input === 'object' && input !== null) {
      const obj = input as any
      return {
        includeInactive: Boolean(obj.includeInactive),
        companyId: obj.companyId ? String(obj.companyId) : undefined,
      }
    }
    return {
      includeInactive: Boolean(input),
      companyId: undefined,
    }
  })
  .handler(async ({ data }): Promise<ProductCategoryDto[]> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return CategoriesService.getCategoryTree(targetCompanyId, data.includeInactive)
  })
