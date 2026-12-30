import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateAttributeInputSchema,
  UpdateAttributeInputSchema,
  DeleteAttributeInputSchema,
  GenerateMatrixInputSchema,
  BulkCreateVariantsInputSchema,
  ToggleVariantStatusInputSchema,
  ConfigureProductAttributesSchema,
} from '../schemas/variant.schema'
import { VariantsService } from '../services/variants.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type {
  ProductAttributeDto,
  ProductVariantDto,
  MatrixCombinationPreviewDto,
  ProductConfiguredAttributeDto,
} from '../types/products.types'

export const createAttributeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateAttributeInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductAttributeDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return VariantsService.createAttribute(companyId, data)
  })

export const updateAttributeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateAttributeInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductAttributeDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return VariantsService.updateAttribute(companyId, data)
  })

export const deleteAttributeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteAttributeInputSchema.parse(data))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return VariantsService.deleteAttribute(companyId, data.id)
  })

export const listAttributesServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ProductAttributeDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return VariantsService.listAttributes(companyId)
  }
)

export const getProductConfiguredAttributesServerFn = createServerFn({ method: 'GET' })
  .validator((productId: unknown) => z.string().regex(/^\d+$/).parse(productId))
  .handler(async ({ data }): Promise<ProductConfiguredAttributeDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return VariantsService.getProductConfiguredAttributes(companyId, data)
  })

export const configureProductAttributesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ConfigureProductAttributesSchema.parse(data))
  .handler(async ({ data }): Promise<ProductConfiguredAttributeDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return VariantsService.configureProductAttributes(companyId, data)
  })

export const generateMatrixPreviewServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => GenerateMatrixInputSchema.parse(data))
  .handler(async ({ data }): Promise<MatrixCombinationPreviewDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.create', 'products.product.update'],
    })
    return VariantsService.generateMatrixPreview(companyId, data)
  })

export const bulkCreateVariantsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => BulkCreateVariantsInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductVariantDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.create', 'products.product.update'],
      isMutation: true,
    })
    return VariantsService.bulkCreateVariants(companyId, data)
  })

export const getProductVariantsServerFn = createServerFn({ method: 'GET' })
  .validator((productId: unknown) => z.string().regex(/^\d+$/).parse(productId))
  .handler(async ({ data }): Promise<ProductVariantDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return VariantsService.getProductVariants(companyId, data)
  })

export const toggleVariantStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ToggleVariantStatusInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductVariantDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return VariantsService.toggleVariantStatus(companyId, data.variantId, data.isActive)
  })

