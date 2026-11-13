import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  UpsertIntegrationContractSchema,
  TriggerIntegrationSyncContractSchema,
  UpsertExternalMappingContractSchema,
  MappingEntityTypeSchema,
} from '../schemas/sales-channels-integrations.schema'

const ChannelIdSchema = z.object({ channelId: z.string().uuid() })
const IntegrationIdSchema = z.object({
  channelId: z.string().uuid(),
  integrationId: z.string().uuid(),
})
const RotateSecretSchema = z.object({
  channelId: z.string().uuid(),
  integrationId: z.string().uuid(),
  newKeyVersion: z.number().int().positive(),
})
const ListMappingsSchema = z.object({
  channelId: z.string().uuid(),
  entityType: MappingEntityTypeSchema.optional(),
})
const DeleteMappingSchema = z.object({
  channelId: z.string().uuid(),
  mappingId: z.string().uuid(),
})

export const listIntegrationsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.view',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.listIntegrations(ctx.companyId, data.channelId)
  })

export const upsertIntegrationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertIntegrationContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.upsertIntegration({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
      data,
    })
  })

export const deleteIntegrationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => IntegrationIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.deleteIntegration({
      companyId: ctx.companyId,
      integrationId: data.integrationId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
    })
  })

export const testIntegrationConnectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => IntegrationIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.testConnection({
      companyId: ctx.companyId,
      integrationId: data.integrationId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
    })
  })

export const triggerIntegrationSyncServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TriggerIntegrationSyncContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.triggerSync({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
      data,
    })
  })

export const rotateIntegrationSecretServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RotateSecretSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.rotateIntegrationSecrets({
      companyId: ctx.companyId,
      integrationId: data.integrationId,
      newKeyVersion: data.newKeyVersion,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
    })
  })

export const listIntegrationLogsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelIntegrationService } = await import(
      '../services/sales-channel-integration.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.audit.view',
      salesChannelId: data.channelId,
    })

    return salesChannelIntegrationService.listLogs({
      companyId: ctx.companyId,
      channelId: data.channelId,
    })
  })

export const listExternalMappingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListMappingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelExternalMappingService } = await import(
      '../services/sales-channel-external-mapping.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.view',
      salesChannelId: data.channelId,
    })

    return salesChannelExternalMappingService.listMappings({
      companyId: ctx.companyId,
      channelId: data.channelId,
      entityType: data.entityType,
    })
  })

export const upsertExternalMappingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertExternalMappingContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelExternalMappingService } = await import(
      '../services/sales-channel-external-mapping.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelExternalMappingService.upsertMapping({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.authUserId,
      data,
    })
  })

export const deleteExternalMappingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteMappingSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelExternalMappingService } = await import(
      '../services/sales-channel-external-mapping.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelExternalMappingService.deleteMapping(
      ctx.companyId,
      data.mappingId
    )
  })

