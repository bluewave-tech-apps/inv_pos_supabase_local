import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import {
  AddUnitConversionSchema,
  CalculateBaseQuantitySchema,
  RemoveUnitConversionSchema,
} from '../schemas/unit-conversion.schema'
import { UnitConversionsService } from '../services/unit-conversions.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { ProductUnitConversionDto, UomOptionDto } from '../types/products.types'

export const addUnitConversionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AddUnitConversionSchema.parse(data))
  .handler(async ({ data }): Promise<ProductUnitConversionDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return UnitConversionsService.addUnitConversion(companyId, data)
  })

export const getUnitConversionsServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z
      .object({
        productId: z.string().regex(/^\d+$/),
        variantId: z.string().regex(/^\d+$/).optional().nullable(),
      })
      .parse(input)
  )
  .handler(async ({ data }): Promise<ProductUnitConversionDto[]> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.view',
    })
    return UnitConversionsService.getUnitConversions(companyId, data.productId, data.variantId)
  })

export const calculateBaseQuantityServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CalculateBaseQuantitySchema.parse(data))
  .handler(
    async ({
      data,
    }): Promise<{ baseQuantity: string; baseUomId: string; baseUomName: string }> => {
      const { companyId } = await requireAuthenticatedContext({
        requiredPermission: ['products.product.view', 'inventory.items.view', 'pos.sale.create'],
      })
      return UnitConversionsService.calculateBaseQuantity(companyId, data)
    }
  )

export const removeUnitConversionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RemoveUnitConversionSchema.parse(data))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: 'products.product.update',
      isMutation: true,
    })
    return UnitConversionsService.removeUnitConversion(companyId, data.conversionId)
  })

export const listUomsServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UomOptionDto[]> => {
    await requireAuthenticatedContext({
      requiredPermission: ['products.product.view', 'products.product.create', 'inventory.items.view'],
    })
    const uoms = await prisma.unitOfMeasure.findMany({
      where: { isActive: true },
      include: {
        category: { select: { id: true, name: true } },
      },
      orderBy: [{ categoryId: 'asc' }, { isBaseUnit: 'desc' }, { name: 'asc' }],
    })
    return uoms.map((u) => ({
      id: u.id.toString(),
      code: u.code,
      name: u.name,
      symbol: u.symbol,
      categoryId: u.categoryId,
      categoryName: u.category?.name || 'General',
      isBaseUnit: u.isBaseUnit,
      decimalPlaces: u.decimalPlaces,
      factorToBase: u.factorToBase.toString(),
    }))
  }
)

