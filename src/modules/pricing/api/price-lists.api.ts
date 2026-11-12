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

export const listPriceListsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      type: PriceListTypeEnum.optional(),
      status: PriceListStatusEnum.optional(),
      search: z.string().optional(),
      page: z.number().int().optional().default(1),
      pageSize: z.number().int().optional().default(20),
    })
  )
  .handler(async ({ data }) => {
    return await PriceListService.listPriceLists(data)
  })

export const getPriceListByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    return await PriceListService.getPriceListById(data.id)
  })

export const createPriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreatePriceListRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListService.createPriceList(input, actorEmployeeId)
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
    return await PriceListService.updatePriceList(data.id, data.data, data.actorEmployeeId)
  })

export const archivePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return await PriceListService.archivePriceList(data.id, data.actorEmployeeId)
  })

export const activatePriceListServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    return await PriceListService.activatePriceList(data.id, data.actorEmployeeId)
  })
