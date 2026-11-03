import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateAttributeInputSchema,
  GenerateMatrixInputSchema,
  BulkCreateVariantsInputSchema,
  ToggleVariantStatusInputSchema,
} from '../schemas/variant.schema'
import { VariantsService } from '../services/variants.service'
import { getTenantContext } from './tenant-context.server'
import type {
  ProductAttributeDto,
  ProductVariantDto,
  MatrixCombinationPreviewDto,
} from '../types/products.types'

export const createAttributeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateAttributeInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductAttributeDto> => {
    const { companyId } = await getTenantContext()
    return VariantsService.createAttribute(companyId, data)
  })

export const listAttributesServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ProductAttributeDto[]> => {
    const { companyId } = await getTenantContext()
    return VariantsService.listAttributes(companyId)
  }
)

export const generateMatrixPreviewServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => GenerateMatrixInputSchema.parse(data))
  .handler(async ({ data }): Promise<MatrixCombinationPreviewDto[]> => {
    const { companyId } = await getTenantContext()
    return VariantsService.generateMatrixPreview(companyId, data)
  })

export const bulkCreateVariantsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => BulkCreateVariantsInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductVariantDto[]> => {
    const { companyId } = await getTenantContext()
    return VariantsService.bulkCreateVariants(companyId, data)
  })

export const getProductVariantsServerFn = createServerFn({ method: 'GET' })
  .validator((productId: unknown) => z.string().regex(/^\d+$/).parse(productId))
  .handler(async ({ data }): Promise<ProductVariantDto[]> => {
    const { companyId } = await getTenantContext()
    return VariantsService.getProductVariants(companyId, data)
  })

export const toggleVariantStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ToggleVariantStatusInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductVariantDto> => {
    const { companyId } = await getTenantContext()
    return VariantsService.toggleVariantStatus(companyId, data.variantId, data.isActive)
  })

