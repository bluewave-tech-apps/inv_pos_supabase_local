import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ChangeSkuInputSchema,
  AddBarcodeSchema,
  RemoveBarcodeSchema,
  ResolveBarcodeSchema,
} from '../schemas/sku-barcode.schema'
import { SkuGovernanceService } from '../services/sku-governance.service'
import { BarcodesService } from '../services/barcodes.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type {
  SkuHistoryItemDto,
  BarcodeDto,
  BarcodeResolutionResultDto,
} from '../types/products.types'

export const changeSkuServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ChangeSkuInputSchema.parse(data))
  .handler(
    async ({
      data,
    }): Promise<{ success: boolean; newSku: string; historyRecordId: string }> => {
      const { companyId, employeeId } = await requireAuthenticatedContext({
        requiredPermission: 'products.sku.change',
        isMutation: true,
      })
      return SkuGovernanceService.changeSku(companyId, employeeId, data)
    }
  )

export const getSkuHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z
      .object({
        productId: z.string().regex(/^\d+$/),
        variantId: z.string().regex(/^\d+$/).optional().nullable(),
      })
      .parse(input)
  )
  .handler(async ({ data }): Promise<SkuHistoryItemDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return SkuGovernanceService.getSkuHistory(companyId, data.productId, data.variantId)
  })

export const addBarcodeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AddBarcodeSchema.parse(data))
  .handler(async ({ data }): Promise<BarcodeDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return BarcodesService.addBarcode(companyId, data)
  })

export const removeBarcodeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RemoveBarcodeSchema.parse(data))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return BarcodesService.removeBarcode(companyId, data.barcodeId)
  })

export const getProductBarcodesServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z
      .object({
        productId: z.string().regex(/^\d+$/),
        variantId: z.string().regex(/^\d+$/).optional().nullable(),
      })
      .parse(input)
  )
  .handler(async ({ data }): Promise<BarcodeDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return BarcodesService.getProductBarcodes(companyId, data.productId, data.variantId)
  })

export const resolveBarcodeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ResolveBarcodeSchema.parse(data))
  .handler(async ({ data }): Promise<BarcodeResolutionResultDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.view', 'pos.sale.create', 'pos.ops.barcode'],
    })
    return BarcodesService.resolveBarcode(companyId, data.barcode)
  })

