import { createServerFn } from '@tanstack/react-start'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  DeleteProductImageInputSchema,
  ListProductImagesInputSchema,
  ReorderProductImagesInputSchema,
  SetPrimaryProductImageInputSchema,
  UploadProductImageInputSchema,
} from '../schemas/product-image.schema'
import { ProductImagesService } from '../services/product-images.service'
import { getTenantContext } from './tenant-context.server'
import type { ProductImageDto } from '../types/products.types'

async function assertCanManageProductImages(employeeId: bigint | null) {
  if (!employeeId) return

  const canUpdate = await authorizeOperation({
    requiredPermission: 'products.product.update',
    employeeId: employeeId.toString(),
    throwOnDenied: false,
  })
  if (canUpdate.allowed) return

  await authorizeOperation({
    requiredPermission: 'products.product.create',
    employeeId: employeeId.toString(),
    throwOnDenied: true,
  })
}

export const listProductImagesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListProductImagesInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductImageDto[]> => {
    const { companyId, employeeId } = await getTenantContext()
    if (employeeId) {
      await authorizeOperation({
        requiredPermission: 'products.product.view',
        employeeId: employeeId.toString(),
        throwOnDenied: true,
      })
    }
    return ProductImagesService.listImages(companyId, data.productId)
  })

export const uploadProductImageServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UploadProductImageInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductImageDto> => {
    const { companyId, employeeId } = await getTenantContext()
    await assertCanManageProductImages(employeeId)
    return ProductImagesService.uploadImage(companyId, employeeId, data)
  })

export const deleteProductImageServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteProductImageInputSchema.parse(data))
  .handler(
    async ({
      data,
    }): Promise<{ deletedId: string; images: ProductImageDto[] }> => {
      const { companyId, employeeId } = await getTenantContext()
      await assertCanManageProductImages(employeeId)
      return ProductImagesService.deleteImage(companyId, employeeId, data)
    }
  )

export const setPrimaryProductImageServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SetPrimaryProductImageInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductImageDto[]> => {
    const { companyId, employeeId } = await getTenantContext()
    await assertCanManageProductImages(employeeId)
    return ProductImagesService.setPrimaryImage(companyId, employeeId, data)
  })

export const reorderProductImagesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReorderProductImagesInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductImageDto[]> => {
    const { companyId, employeeId } = await getTenantContext()
    await assertCanManageProductImages(employeeId)
    return ProductImagesService.reorderImages(companyId, employeeId, data)
  })
