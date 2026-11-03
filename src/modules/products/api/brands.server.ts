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
  .validator((data: unknown) => {
    const raw = data as any
    const companyId = raw?.companyId ? String(raw.companyId) : undefined
    const parsed = CreateBrandInputSchema.parse(raw)
    return { ...parsed, companyId }
  })
  .handler(async ({ data }): Promise<BrandDto> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return BrandsService.createBrand(targetCompanyId, data)
  })

export const updateBrandServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const raw = data as any
    const companyId = raw?.companyId ? String(raw.companyId) : undefined
    const parsed = UpdateBrandInputSchema.parse(raw)
    return { ...parsed, companyId }
  })
  .handler(async ({ data }): Promise<BrandDto> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return BrandsService.updateBrand(targetCompanyId, data)
  })

export const listBrandsServerFn = createServerFn({ method: 'GET' })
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
  .handler(async ({ data }): Promise<BrandDto[]> => {
    let targetCompanyId: bigint
    if (data.companyId) {
      targetCompanyId = BigInt(data.companyId)
    } else {
      const { companyId } = await getTenantContext()
      targetCompanyId = companyId
    }
    return BrandsService.listBrands(targetCompanyId, data.includeInactive)
  })

export const deleteBrandServerFn = createServerFn({ method: 'POST' })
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
    return BrandsService.deleteBrand(targetCompanyId, data.id)
  })
