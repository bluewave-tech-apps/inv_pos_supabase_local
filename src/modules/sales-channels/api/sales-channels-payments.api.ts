/**
 * TanStack Start Server Functions: Canonical Channel Payment Methods (T037 / US3 — Q2 Option A)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ConfigureChannelPaymentMethodsContractSchema,
  CreatePaymentMethodCatalogContractSchema,
  UpdatePaymentMethodCatalogContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'

const ChannelIdSchema = z.object({ channelId: z.string().uuid() })

export const getChannelPaymentMethodsWorkspaceServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPaymentService } = await import(
      '../services/sales-channel-payment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.payments.view',
      salesChannelId: data.channelId,
    })

    const [catalog, channelMethods] = await Promise.all([
      salesChannelPaymentService.listPaymentMethodCatalog(ctx.companyId, true),
      salesChannelPaymentService.listChannelPaymentMethods(ctx.companyId, data.channelId),
    ])

    return { catalog, channelMethods }
  })

export const configureChannelPaymentMethodsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ConfigureChannelPaymentMethodsContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPaymentService } = await import(
      '../services/sales-channel-payment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.payments.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelPaymentService.configureChannelPaymentMethods({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const createPaymentMethodCatalogServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    CreatePaymentMethodCatalogContractSchema.extend({
      channelId: z.string().uuid(),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPaymentService } = await import(
      '../services/sales-channel-payment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelPaymentService.createCatalogPaymentMethod({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const updatePaymentMethodCatalogServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    UpdatePaymentMethodCatalogContractSchema.extend({
      channelId: z.string().uuid(),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPaymentService } = await import(
      '../services/sales-channel-payment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.payments.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelPaymentService.updateCatalogPaymentMethod({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      salesChannelId: data.channelId,
      data,
    })
  })

