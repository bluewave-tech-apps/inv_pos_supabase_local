import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateBrandInputSchema,
  UpdateBrandInputSchema,
} from '../schemas/brand.schema'
import { BrandsService } from '../services/brands.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { BrandDto } from '../types/products.types'

export const createBrandServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const parsed = CreateBrandInputSchema.parse(raw)
    return parsed
  })
  .handler(async ({ data }): Promise<BrandDto> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['products.product.create', 'products.product.update', 'products.brands'],
      isMutation: true,
    })
    return BrandsService.createBrand(ctx.companyId, data)
  })

export const updateBrandServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const parsed = UpdateBrandInputSchema.parse(raw)
    return parsed
  })
  .handler(async ({ data }): Promise<BrandDto> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['products.product.update', 'products.brands'],
      isMutation: true,
    })
    return BrandsService.updateBrand(ctx.companyId, data)
  })

export const listBrandsServerFn = createServerFn({ method: 'GET' })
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
  .handler(async ({ data }): Promise<BrandDto[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['products.product.view', 'products.brands'],
    })
    return BrandsService.listBrands(ctx.companyId, data.includeInactive)
  })

export const deleteBrandServerFn = createServerFn({ method: 'POST' })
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
      requiredPermission: ['products.product.delete', 'products.brands'],
      isMutation: true,
    })
    return BrandsService.deleteBrand(ctx.companyId, data.id)
  })
