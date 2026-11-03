import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateBrandInputSchema,
  UpdateBrandInputSchema,
} from '../schemas/brand.schema'
import { BrandsService } from '../services/brands.service'
import { getTenantContext } from './tenant-context.server'
import type { BrandDto } from '../types/products.types'

export const createBrandServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateBrandInputSchema.parse(data))
  .handler(async ({ data }): Promise<BrandDto> => {
    const { companyId } = await getTenantContext()
    return BrandsService.createBrand(companyId, data)
  })

export const updateBrandServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateBrandInputSchema.parse(data))
  .handler(async ({ data }): Promise<BrandDto> => {
    const { companyId } = await getTenantContext()
    return BrandsService.updateBrand(companyId, data)
  })

export const listBrandsServerFn = createServerFn({ method: 'GET' })
  .validator((includeInactive: unknown) => Boolean(includeInactive))
  .handler(async ({ data }): Promise<BrandDto[]> => {
    const { companyId } = await getTenantContext()
    return BrandsService.listBrands(companyId, data)
  })

export const deleteBrandServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().regex(/^\d+$/).parse(id))
  .handler(async ({ data }): Promise<{ success: boolean; message: string }> => {
    const { companyId } = await getTenantContext()
    return BrandsService.deleteBrand(companyId, data)
  })

