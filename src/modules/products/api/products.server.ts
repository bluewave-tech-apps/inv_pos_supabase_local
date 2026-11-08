import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  CreateProductInputSchema,
  UpdateProductInputSchema,
  ProductFilterSchema,
} from '../schemas/product.schema'
import {
  submitForApprovalSchema,
  approveProductSchema,
  rejectProductSchema,
  activateProductSchema,
  deactivateProductSchema,
  archiveProductSchema,
} from '../schemas/lifecycle.schema'
import { ProductsService } from '../services/products.service'
import { LifecycleService } from '../services/lifecycle.service'
import { getTenantContext } from './tenant-context.server'
import type {
  ProductDetailDto,
  ProductSummaryDto,
  ProductApprovalHistoryDto,
  ProductLifecycleTransitionResult,
} from '../types/products.types'

export const createProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateProductInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductDetailDto> => {
    const { companyId, employeeId } = await getTenantContext()
    return ProductsService.createProduct(companyId, employeeId, data)
  })

export const updateProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateProductInputSchema.parse(data))
  .handler(async ({ data }): Promise<ProductDetailDto> => {
    const { companyId, employeeId } = await getTenantContext()
    return ProductsService.updateProduct(companyId, employeeId, data)
  })

export const getProductByIdServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().regex(/^\d+$/).parse(id))
  .handler(async ({ data }): Promise<ProductDetailDto> => {
    const { companyId } = await getTenantContext()
    return ProductsService.getProductById(companyId, data)
  })

export const listProductsServerFn = createServerFn({ method: 'POST' })
  .validator((filter: unknown) => ProductFilterSchema.parse(filter || {}))
  .handler(
    async ({
      data,
    }): Promise<{ data: ProductSummaryDto[]; total: number; page: number; pageSize: number }> => {
      const { companyId } = await getTenantContext()
      return ProductsService.listProducts(companyId, data)
    }
  )

// =============================================================================
// LIFECYCLE GOVERNANCE TRANSITIONS
// =============================================================================

export const submitForApprovalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => submitForApprovalSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()
    return LifecycleService.submitForApproval(companyId, employeeId, data)
  })

export const approveProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => approveProductSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()

    let allowSelfApproval = false
    if (employeeId) {
      await authorizeOperation({
        requiredPermission: 'products.approval.approve',
        employeeId: employeeId.toString(),
        throwOnDenied: true,
      })

      const product = await prisma.product.findUnique({
        where: { id: BigInt(data.productId) },
        select: { createdByEmployeeId: true },
      })

      if (product?.createdByEmployeeId && product.createdByEmployeeId === employeeId) {
        const canBypass = await authorizeOperation({
          requiredPermission: 'products.approval.bypass_sod',
          employeeId: employeeId.toString(),
          throwOnDenied: false,
        })
        allowSelfApproval = canBypass.allowed
      }
    }

    return LifecycleService.approveProduct(companyId, employeeId, data, { allowSelfApproval })
  })

export const rejectProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => rejectProductSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()
    if (employeeId) {
      const canReject = await authorizeOperation({
        requiredPermission: 'products.approval.reject',
        employeeId: employeeId.toString(),
        throwOnDenied: false,
      })
      if (!canReject.allowed) {
        await authorizeOperation({
          requiredPermission: 'products.approval.approve',
          employeeId: employeeId.toString(),
          throwOnDenied: true,
        })
      }
    }
    return LifecycleService.rejectProduct(companyId, employeeId, data)
  })

export const activateProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => activateProductSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()
    if (employeeId) {
      const canActivate = await authorizeOperation({
        requiredPermission: 'products.product.activate',
        employeeId: employeeId.toString(),
        throwOnDenied: false,
      })
      if (!canActivate.allowed) {
        await authorizeOperation({
          requiredPermission: 'products.product.update',
          employeeId: employeeId.toString(),
          throwOnDenied: true,
        })
      }
    }
    return LifecycleService.activateProduct(companyId, employeeId, data)
  })

export const deactivateProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => deactivateProductSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()
    if (employeeId) {
      const canDeactivate = await authorizeOperation({
        requiredPermission: 'products.product.deactivate',
        employeeId: employeeId.toString(),
        throwOnDenied: false,
      })
      if (!canDeactivate.allowed) {
        await authorizeOperation({
          requiredPermission: 'products.product.update',
          employeeId: employeeId.toString(),
          throwOnDenied: true,
        })
      }
    }
    return LifecycleService.deactivateProduct(companyId, employeeId, data)
  })

export const archiveProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => archiveProductSchema.parse(data))
  .handler(async ({ data }): Promise<ProductLifecycleTransitionResult> => {
    const { companyId, employeeId } = await getTenantContext()
    if (employeeId) {
      const canArchive = await authorizeOperation({
        requiredPermission: 'products.product.archive',
        employeeId: employeeId.toString(),
        throwOnDenied: false,
      })
      if (!canArchive.allowed) {
        await authorizeOperation({
          requiredPermission: 'products.product.delete',
          employeeId: employeeId.toString(),
          throwOnDenied: true,
        })
      }
    }
    return LifecycleService.archiveProduct(companyId, employeeId, data)
  })

export const getApprovalHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((productId: unknown) => z.string().regex(/^\d+$/).parse(productId))
  .handler(async ({ data }): Promise<ProductApprovalHistoryDto[]> => {
    const { companyId } = await getTenantContext()
    return LifecycleService.getApprovalHistory(companyId, data)
  })
