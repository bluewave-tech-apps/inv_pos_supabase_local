/**
 * Price Lists Master API Server Functions
 * Feature: 012-price-list-engine
 * @module modules/pricing/api/price-lists.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreatePriceListRequestSchema,
  UpdatePriceListRequestSchema,
  PriceListTypeEnum,
  PriceListStatusEnum,
} from '../schemas/price-list.schema'
import { PriceListService } from '../services/price-list.service'

export const getPricingBootstrapServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { prisma } = await import('@/lib/db/prisma')

    await requirePricingPermission([
      'products.price_list.view',
      'products.price_list.assignment.view',
      'products.pricing.preview',
      'products.pricing.settings.view',
    ])

    const [tenant, currencies, company] = await Promise.all([
      getTenantContext(),
      prisma.currency.findMany({
        where: { isActive: true },
        orderBy: [{ code: 'asc' }],
        select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
      }),
      prisma.company.findFirst({
        where: { isActive: true },
        select: { id: true, defaultCurrencyId: true },
      }),
    ])

    const activeCompany = await prisma.company.findUnique({
      where: { id: tenant.companyId },
      select: { id: true, defaultCurrencyId: true },
    })

    const baseCurrencyId =
      activeCompany?.defaultCurrencyId?.toString() ??
      company?.defaultCurrencyId?.toString() ??
      currencies[0]?.id?.toString() ??
      '1'

    return {
      companyId: tenant.companyId.toString(),
      baseCurrencyId,
      currencies: currencies.map((c) => ({
        id: c.id.toString(),
        code: c.code,
        name: c.name,
        symbol: c.symbol,
        decimalPlaces: c.decimalPlaces,
        isBase: c.id.toString() === baseCurrencyId,
      })),
    }
  }
)

export const listPriceListsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().optional(),
      type: PriceListTypeEnum.optional(),
      status: PriceListStatusEnum.optional(),
      search: z.string().optional(),
      page: z.number().int().optional().default(1),
      pageSize: z.number().int().optional().default(20),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.price_list.view',
      'products.price_list.assignment.view',
      'products.pricing.preview',
      'products.pricing.resolve',
    ])
    return await PriceListService.listPriceLists({ ...data, companyId: auth.companyId })
  })

export const getPriceListByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission([
      'products.price_list.view',
      'products.price_list.items.view',
      'products.price_list.version.view',
    ])
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.getPriceListById(data.id)
  })

export const createPriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreatePriceListRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.price_list.create')
    const { actorEmployeeId: _ignored, ...input } = data
    return await PriceListService.createPriceList(
      { ...input, companyId: auth.companyId },
      auth.employeeId
    )
  })

export const updatePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      data: UpdatePriceListRequestSchema,
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.update')
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.updatePriceList(data.id, data.data, auth.employeeId)
  })

export const archivePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.archive')
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.archivePriceList(data.id, auth.employeeId)
  })

export const getPriceListDisableImpactServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission([
      'products.price_list.deactivate',
      'products.price_list.archive',
      'products.price_list.view',
    ])
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.getDisableImpact(data.id)
  })

export const deactivatePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.deactivate')
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.deactivatePriceList(data.id, auth.employeeId)
  })

export const activatePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.activate')
    await assertPriceListOwnedByCompany(data.id, auth.companyId)
    return await PriceListService.activatePriceList(data.id, auth.employeeId)
  })
