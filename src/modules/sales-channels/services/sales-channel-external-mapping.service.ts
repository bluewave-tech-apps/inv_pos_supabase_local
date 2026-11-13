import { prisma } from '@/lib/db/prisma'
import { salesChannelAuthService } from './sales-channel-auth.service'
import {
  UpsertExternalMappingContractSchema,
  type UpsertExternalMappingInput,
  type MappingEntityTypeSchema,
} from '../schemas/sales-channels-integrations.schema'
import type { z } from 'zod'

export interface ExternalMappingDto {
  id: string
  companyId: string
  salesChannelId: string
  entityType: string
  internalEntityId: string
  externalEntityId: string
  externalReference: string | null
  lastSyncedAt: string | null
  createdAt: string
  updatedAt: string
}

export class SalesChannelMappingError extends Error {
  constructor(
    message: string,
    public code: string
  ) {
    super(message)
    this.name = 'SalesChannelMappingError'
  }
}

export class SalesChannelExternalMappingService {
  /**
   * Upserts an external-to-internal entity mapping (PRODUCT, VARIANT, ORDER).
   * Enforces bidirectional uniqueness constraints.
   */
  async upsertMapping(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
    data: UpsertExternalMappingInput | unknown
  }): Promise<ExternalMappingDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null
    const validated = UpsertExternalMappingContractSchema.parse(params.data)
    const internalEntityId = BigInt(validated.internalEntityId)

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.listings.manage',
        salesChannelId: validated.channelId,
      })
    }

    // Check for conflicting mappings
    const conflictingExternal = await prisma.salesChannelExternalMapping.findFirst({
      where: {
        companyId,
        salesChannelId: validated.channelId,
        entityType: validated.entityType,
        externalEntityId: validated.externalEntityId,
        NOT: { internalEntityId },
      },
    })
    if (conflictingExternal) {
      throw new SalesChannelMappingError(
        `External entity '${validated.externalEntityId}' is already mapped to internal ID #${conflictingExternal.internalEntityId}.`,
        'DUPLICATE_EXTERNAL_MAPPING'
      )
    }

    const conflictingInternal = await prisma.salesChannelExternalMapping.findFirst({
      where: {
        companyId,
        salesChannelId: validated.channelId,
        entityType: validated.entityType,
        internalEntityId,
        NOT: { externalEntityId: validated.externalEntityId },
      },
    })
    if (conflictingInternal) {
      throw new SalesChannelMappingError(
        `Internal entity #${internalEntityId} is already mapped to external ID '${conflictingInternal.externalEntityId}'.`,
        'DUPLICATE_INTERNAL_MAPPING'
      )
    }

    const record = await prisma.salesChannelExternalMapping.upsert({
      where: {
        salesChannelId_entityType_externalEntityId: {
          salesChannelId: validated.channelId,
          entityType: validated.entityType,
          externalEntityId: validated.externalEntityId,
        },
      },
      create: {
        companyId,
        salesChannelId: validated.channelId,
        entityType: validated.entityType,
        internalEntityId,
        externalEntityId: validated.externalEntityId,
        externalReference: validated.externalReference ?? null,
        lastSyncedAt: new Date(),
      },
      update: {
        internalEntityId,
        externalReference: validated.externalReference ?? null,
        lastSyncedAt: new Date(),
      },
    })

    return this.mapDto(record)
  }

  /**
   * Resolves internal entity ID for external entity
   */
  async findInternalId(
    companyId: string | bigint,
    salesChannelId: string,
    entityType: z.infer<typeof MappingEntityTypeSchema>,
    externalEntityId: string
  ): Promise<bigint | null> {
    const cid = BigInt(String(companyId))
    const item = await prisma.salesChannelExternalMapping.findUnique({
      where: {
        salesChannelId_entityType_externalEntityId: {
          salesChannelId,
          entityType,
          externalEntityId,
        },
      },
      select: { internalEntityId: true, companyId: true },
    })
    if (!item || item.companyId !== cid) {
      return null
    }
    return item.internalEntityId
  }

  /**
   * Resolves external entity ID for internal entity
   */
  async findExternalId(
    companyId: string | bigint,
    salesChannelId: string,
    entityType: z.infer<typeof MappingEntityTypeSchema>,
    internalEntityId: bigint
  ): Promise<string | null> {
    const cid = BigInt(String(companyId))
    const item = await prisma.salesChannelExternalMapping.findUnique({
      where: {
        salesChannelId_entityType_internalEntityId: {
          salesChannelId,
          entityType,
          internalEntityId,
        },
      },
      select: { externalEntityId: true, companyId: true },
    })
    if (!item || item.companyId !== cid) {
      return null
    }
    return item.externalEntityId
  }

  /**
   * Lists mappings for a channel
   */
  async listMappings(params: {
    companyId: string | bigint
    channelId: string
    entityType?: z.infer<typeof MappingEntityTypeSchema>
    limit?: number
  }): Promise<ExternalMappingDto[]> {
    const cid = BigInt(String(params.companyId))
    const items = await prisma.salesChannelExternalMapping.findMany({
      where: {
        companyId: cid,
        salesChannelId: params.channelId,
        ...(params.entityType ? { entityType: params.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(params.limit ?? 50, 100),
    })
    return items.map((i) => this.mapDto(i))
  }

  /**
   * Deletes a mapping
   */
  async deleteMapping(
    companyId: string | bigint,
    mappingId: string
  ): Promise<{ success: boolean }> {
    const cid = BigInt(String(companyId))
    await prisma.salesChannelExternalMapping.deleteMany({
      where: { id: mappingId, companyId: cid },
    })
    return { success: true }
  }

  private mapDto(item: any): ExternalMappingDto {
    return {
      id: item.id,
      companyId: item.companyId.toString(),
      salesChannelId: item.salesChannelId,
      entityType: item.entityType,
      internalEntityId: item.internalEntityId.toString(),
      externalEntityId: item.externalEntityId,
      externalReference: item.externalReference ?? null,
      lastSyncedAt: item.lastSyncedAt ? item.lastSyncedAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }
  }
}

export const salesChannelExternalMappingService = new SalesChannelExternalMappingService()

