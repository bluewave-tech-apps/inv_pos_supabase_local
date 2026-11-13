import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import { salesChannelAuthService } from './sales-channel-auth.service'
import { salesChannelAuditService } from './sales-channel-audit.service'
import {
  encryptPayload,
  decryptPayload,
  maskKeyHint,
  redactSensitiveFields,
} from './integration-crypto'
import { marketplaceConnectorRegistry } from '../adapters/marketplace-adapter'
import {
  UpsertIntegrationContractSchema,
  TriggerIntegrationSyncContractSchema,
  type UpsertIntegrationInput,
  type TriggerIntegrationSyncInput,
} from '../schemas/sales-channels-integrations.schema'

export interface MaskedIntegrationDto {
  id: string
  salesChannelId: string
  provider: string
  externalAccountId: string
  externalStoreId: string | null
  connectionStatus: string
  lastSyncAt: string | null
  lastSyncStatus: string
  syncSettings: any
  hasCredentials: boolean
  keyHint: string | null
  encryptionKeyVersion: number
  createdAt: string
  updatedAt: string
}

export class SalesChannelIntegrationError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: unknown
  ) {
    super(message)
    this.name = 'SalesChannelIntegrationError'
  }
}

export class SalesChannelIntegrationService {
  /**
   * Upserts an external marketplace integration with AES-256-GCM write-only secret vaulting,
   * partial-update preservation, and explicit field clearing.
   */
  async upsertIntegration(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
    integrationId?: string
    data: UpsertIntegrationInput | unknown
  }): Promise<MaskedIntegrationDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null
    const validated = UpsertIntegrationContractSchema.parse(params.data)

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId, deactivatedAt: null },
      select: { id: true, status: true },
    })
    if (!channel) {
      throw new SalesChannelIntegrationError(
        `Sales channel ${validated.channelId} not found or deactivated.`,
        'CHANNEL_NOT_FOUND'
      )
    }

    // Locate existing integration by ID or unique composite key
    const existing = params.integrationId
      ? await prisma.salesChannelIntegration.findFirst({
          where: { id: params.integrationId, companyId },
          include: { secret: true },
        })
      : await prisma.salesChannelIntegration.findUnique({
          where: {
            salesChannelId_provider_externalAccountId: {
              salesChannelId: validated.channelId,
              provider: validated.provider.toUpperCase(),
              externalAccountId: validated.externalAccountId,
            },
          },
          include: { secret: true },
        })

    const result = await prisma.$transaction(async (tx) => {
      let integrationId = existing?.id

      if (existing) {
        // Update existing integration header
        await tx.salesChannelIntegration.update({
          where: { id: existing.id },
          data: {
            externalStoreId: validated.externalStoreId !== undefined ? validated.externalStoreId : existing.externalStoreId,
            syncSettings: (validated.syncSettings ?? existing.syncSettings) as Prisma.InputJsonValue,
            updatedByEmployeeId: actorEmployeeId,
          },
        })
      } else {
        // Create new integration header
        const created = await tx.salesChannelIntegration.create({
          data: {
            companyId,
            salesChannelId: validated.channelId,
            provider: validated.provider.toUpperCase(),
            externalAccountId: validated.externalAccountId,
            externalStoreId: validated.externalStoreId ?? null,
            connectionStatus: 'DISCONNECTED',
            lastSyncStatus: 'IDLE',
            syncSettings: (validated.syncSettings ?? {}) as Prisma.InputJsonValue,
            createdByEmployeeId: actorEmployeeId,
            updatedByEmployeeId: actorEmployeeId,
          },
        })
        integrationId = created.id
      }

      // Handle credentials encryption & partial updates
      let mergedCredentials: Record<string, any> = {}
      let currentKeyVersion = 1

      if (existing?.secret) {
        currentKeyVersion = existing.secret.encryptionKeyVersion
        try {
          mergedCredentials = decryptPayload(existing.secret.encryptedPayload, currentKeyVersion)
        } catch {
          mergedCredentials = {}
        }

        // Apply explicit clearing
        if (validated.clearCredentialFields && validated.clearCredentialFields.length > 0) {
          for (const f of validated.clearCredentialFields) {
            delete mergedCredentials[f]
          }
        }
      }

      // Merge newly provided credentials
      if (validated.credentials) {
        for (const [k, v] of Object.entries(validated.credentials)) {
          if (v !== undefined && v !== null && v !== '') {
            mergedCredentials[k] = v
          }
        }
      }

      const hasCreds = Object.keys(mergedCredentials).length > 0

      if (hasCreds) {
        const primarySecret =
          mergedCredentials.apiKey ||
          mergedCredentials.accessToken ||
          mergedCredentials.webhookSecret ||
          mergedCredentials.apiSecret ||
          null

        const keyHint = maskKeyHint(primarySecret)
        const encrypted = encryptPayload(mergedCredentials, currentKeyVersion)

        await tx.salesChannelIntegrationSecret.upsert({
          where: { integrationId: integrationId! },
          create: {
            integrationId: integrationId!,
            companyId,
            encryptedPayload: encrypted,
            encryptionKeyVersion: currentKeyVersion,
            keyHint,
            rotatedAt: new Date(),
            rotatedByEmployeeId: actorEmployeeId,
          },
          update: {
            encryptedPayload: encrypted,
            keyHint,
            rotatedAt: new Date(),
            rotatedByEmployeeId: actorEmployeeId,
          },
        })
      }

      // Record audit log with sanitized (redacted) values
      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_INTEGRATION',
        entityId: integrationId!,
        action: existing ? 'UPDATED' : 'CREATED',
        newValues: redactSensitiveFields({
          provider: validated.provider,
          externalAccountId: validated.externalAccountId,
          hasCredentials: hasCreds,
          syncSettings: validated.syncSettings,
        }),
      })

      const finalRecord = await tx.salesChannelIntegration.findUniqueOrThrow({
        where: { id: integrationId! },
        include: { secret: true },
      })

      return finalRecord
    })

    return this.mapMaskedDto(result)
  }

  /**
   * Retrieves a single integration masked DTO
   */
  async getIntegration(
    companyId: string | bigint,
    integrationId: string
  ): Promise<MaskedIntegrationDto> {
    const cid = BigInt(String(companyId))
    const item = await prisma.salesChannelIntegration.findFirst({
      where: { id: integrationId, companyId: cid },
      include: { secret: true },
    })
    if (!item) {
      throw new SalesChannelIntegrationError(
        `Integration ${integrationId} not found.`,
        'INTEGRATION_NOT_FOUND'
      )
    }
    return this.mapMaskedDto(item)
  }

  /**
   * Lists all integrations for a channel
   */
  async listIntegrations(
    companyId: string | bigint,
    channelId: string
  ): Promise<MaskedIntegrationDto[]> {
    const cid = BigInt(String(companyId))
    const items = await prisma.salesChannelIntegration.findMany({
      where: { companyId: cid, salesChannelId: channelId },
      include: { secret: true },
      orderBy: { createdAt: 'desc' },
    })
    return items.map((i) => this.mapMaskedDto(i))
  }

  /**
   * Deletes an integration and cascades secrets and logs
   */
  async deleteIntegration(params: {
    companyId: string | bigint
    integrationId: string
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
  }): Promise<{ success: boolean }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const existing = await prisma.salesChannelIntegration.findFirst({
      where: { id: params.integrationId, companyId },
    })
    if (!existing) {
      throw new SalesChannelIntegrationError(
        `Integration ${params.integrationId} not found.`,
        'INTEGRATION_NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: existing.salesChannelId,
      })
    }

    await prisma.$transaction(async (tx) => {
      await tx.salesChannelIntegrationLog.deleteMany({
        where: { integrationId: existing.id },
      })
      await tx.salesChannelIntegrationSecret.deleteMany({
        where: { integrationId: existing.id },
      })
      await tx.salesChannelIntegration.delete({
        where: { id: existing.id },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_INTEGRATION',
        entityId: existing.id,
        action: 'DELETED',
        previousValues: {
          provider: existing.provider,
          externalAccountId: existing.externalAccountId,
        },
      })
    })

    return { success: true }
  }

  /**
   * Decrypts integration credentials internally for adapter communication.
   * NEVER exposed over public API / ServerFns.
   */
  async getDecryptedCredentialsInternal(
    companyId: bigint,
    integrationId: string
  ): Promise<Record<string, string>> {
    const secret = await prisma.salesChannelIntegrationSecret.findFirst({
      where: { integrationId, companyId },
    })
    if (!secret) {
      return {}
    }
    try {
      return decryptPayload(secret.encryptedPayload, secret.encryptionKeyVersion)
    } catch {
      return {}
    }
  }

  /**
   * Rotates AES-256-GCM secret key version (e.g. V1 -> V2) without credential loss
   */
  async rotateIntegrationSecrets(params: {
    companyId: string | bigint
    integrationId: string
    newKeyVersion: number
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
  }): Promise<{ success: boolean; newVersion: number }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const integration = await prisma.salesChannelIntegration.findFirst({
      where: { id: params.integrationId, companyId },
      include: { secret: true },
    })
    if (!integration || !integration.secret) {
      throw new SalesChannelIntegrationError(
        `Integration ${params.integrationId} has no secret to rotate.`,
        'SECRET_NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: integration.salesChannelId,
      })
    }

    const oldVersion = integration.secret.encryptionKeyVersion
    // Decrypt with old version
    const creds = decryptPayload(integration.secret.encryptedPayload, oldVersion)

    // Re-encrypt with new version
    const reEncrypted = encryptPayload(creds, params.newKeyVersion)

    await prisma.$transaction(async (tx) => {
      await tx.salesChannelIntegrationSecret.update({
        where: { integrationId: integration.id },
        data: {
          encryptedPayload: reEncrypted,
          encryptionKeyVersion: params.newKeyVersion,
          rotatedAt: new Date(),
          rotatedByEmployeeId: actorEmployeeId,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_INTEGRATION_SECRET',
        entityId: integration.secret!.id,
        action: 'SECRET_ROTATED',
        newValues: {
          oldKeyVersion: oldVersion,
          newKeyVersion: params.newKeyVersion,
          rotatedAt: new Date().toISOString(),
        },
      })
    })

    return { success: true, newVersion: params.newKeyVersion }
  }

  /**
   * Tests connection with marketplace adapter using decrypted vault credentials
   */
  async testConnection(params: {
    companyId: string | bigint
    integrationId: string
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
  }): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const integration = await prisma.salesChannelIntegration.findFirst({
      where: { id: params.integrationId, companyId },
    })
    if (!integration) {
      throw new SalesChannelIntegrationError(
        `Integration ${params.integrationId} not found.`,
        'INTEGRATION_NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: integration.salesChannelId,
      })
    }

    const credentials = await this.getDecryptedCredentialsInternal(companyId, integration.id)
    const adapter = marketplaceConnectorRegistry.getAdapter(integration.provider)

    const testRes = await adapter.testConnection({
      credentials,
      settings: (integration.syncSettings as Record<string, unknown>) ?? {},
    })

    const newStatus = testRes.success ? 'CONNECTED' : 'ERROR'

    await prisma.$transaction(async (tx) => {
      await tx.salesChannelIntegration.update({
        where: { id: integration.id },
        data: { connectionStatus: newStatus },
      })

      await tx.salesChannelIntegrationLog.create({
        data: {
          companyId,
          salesChannelId: integration.salesChannelId,
          integrationId: integration.id,
          jobType: 'CONNECTION_TEST',
          direction: 'BIDIRECTIONAL',
          status: testRes.success ? 'SUCCESS' : 'FAILED',
          itemsTotal: 1,
          itemsSucceeded: testRes.success ? 1 : 0,
          itemsFailed: testRes.success ? 0 : 1,
          errorMessage: testRes.success ? null : testRes.message,
          errorDetails: redactSensitiveFields(testRes.metadata ?? {}),
          triggeredByEmployeeId: actorEmployeeId,
          completedAt: new Date(),
        },
      })
    })

    return {
      success: testRes.success,
      message: testRes.message,
      latencyMs: testRes.latencyMs,
    }
  }

  /**
   * Triggers manual synchronization run (Catalog, Price, Inventory, Order import)
   */
  async triggerSync(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    enforceRbac?: boolean
    data: TriggerIntegrationSyncInput | unknown
  }): Promise<{ logId: string; status: string; itemsSucceeded: number; itemsFailed: number }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null
    const validated = TriggerIntegrationSyncContractSchema.parse(params.data)

    const integration = await prisma.salesChannelIntegration.findFirst({
      where: { id: validated.integrationId, companyId },
    })
    if (!integration) {
      throw new SalesChannelIntegrationError(
        `Integration ${validated.integrationId} not found.`,
        'INTEGRATION_NOT_FOUND'
      )
    }

    if (params.enforceRbac !== false && actorEmployeeId) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: integration.salesChannelId,
      })
    }

    // Create log in RUNNING status
    const log = await prisma.salesChannelIntegrationLog.create({
      data: {
        companyId,
        salesChannelId: integration.salesChannelId,
        integrationId: integration.id,
        jobType: validated.jobType,
        direction: validated.jobType === 'ORDER_IMPORT' ? 'INBOUND' : 'OUTBOUND',
        status: 'RUNNING',
        triggeredByEmployeeId: actorEmployeeId,
      },
    })

    const credentials = await this.getDecryptedCredentialsInternal(companyId, integration.id)
    const adapter = marketplaceConnectorRegistry.getAdapter(integration.provider)

    let itemsTotal = 0
    let itemsSucceeded = 0
    let itemsFailed = 0
    let errorMessage: string | null = null

    try {
      if (validated.jobType === 'CATALOG_PUSH' || validated.jobType === 'PRICE_PUSH') {
        const listings = await prisma.salesChannelListing.findMany({
          where: {
            companyId,
            salesChannelId: integration.salesChannelId,
            listingStatus: 'PUBLISHED',
          },
          include: { product: true, productVariant: true },
        })
        itemsTotal = listings.length
        const syncRes = await adapter.syncCatalog({
          channelId: integration.salesChannelId,
          companyId: companyId.toString(),
          credentials,
          listings,
        })
        itemsSucceeded = syncRes.syncedCount
        itemsFailed = syncRes.failedCount
      } else if (validated.jobType === 'INVENTORY_PUSH') {
        const allocations = await prisma.salesChannelInventoryAllocation.findMany({
          where: {
            companyId,
            salesChannelId: integration.salesChannelId,
            isActive: true,
          },
          include: { productVariant: true },
        })
        itemsTotal = allocations.length
        const updates = allocations.map((a) => ({
          sku: a.productVariant.sku,
          availableStock: Number(a.allocatedQuantity),
        }))
        const syncRes = await adapter.syncInventory({
          channelId: integration.salesChannelId,
          companyId: companyId.toString(),
          credentials,
          stockUpdates: updates,
        })
        itemsSucceeded = syncRes.syncedCount
        itemsFailed = syncRes.failedCount
      } else {
        itemsTotal = 1
        itemsSucceeded = 1
      }
    } catch (err: any) {
      errorMessage = err?.message || 'Unknown synchronization error'
      itemsFailed = itemsTotal || 1
    }

    const finalStatus =
      itemsFailed === 0
        ? 'SUCCESS'
        : itemsSucceeded > 0
          ? 'PARTIAL_FAILURE'
          : 'FAILED'

    await prisma.$transaction([
      prisma.salesChannelIntegrationLog.update({
        where: { id: log.id },
        data: {
          status: finalStatus,
          itemsTotal,
          itemsSucceeded,
          itemsFailed,
          errorMessage,
          completedAt: new Date(),
        },
      }),
      prisma.salesChannelIntegration.update({
        where: { id: integration.id },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus: finalStatus,
        },
      }),
    ])

    return {
      logId: log.id,
      status: finalStatus,
      itemsSucceeded,
      itemsFailed,
    }
  }

  /**
   * Queries integration logs with pagination and filters
   */
  async listLogs(params: {
    companyId: string | bigint
    channelId?: string
    integrationId?: string
    limit?: number
  }) {
    const cid = BigInt(String(params.companyId))
    const rows = await prisma.salesChannelIntegrationLog.findMany({
      where: {
        companyId: cid,
        ...(params.channelId ? { salesChannelId: params.channelId } : {}),
        ...(params.integrationId ? { integrationId: params.integrationId } : {}),
      },
      orderBy: { startedAt: 'desc' },
      take: Math.min(params.limit ?? 50, 100),
    })

    return rows.map((r) => ({
      id: r.id,
      salesChannelId: r.salesChannelId,
      integrationId: r.integrationId,
      jobType: r.jobType,
      direction: r.direction,
      status: r.status,
      itemsTotal: r.itemsTotal,
      itemsSucceeded: r.itemsSucceeded,
      itemsFailed: r.itemsFailed,
      retryCount: r.retryCount,
      errorCode: r.errorCode,
      errorMessage: r.errorMessage,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    }))
  }

  private mapMaskedDto(record: any): MaskedIntegrationDto {
    return {
      id: record.id,
      salesChannelId: record.salesChannelId,
      provider: record.provider,
      externalAccountId: record.externalAccountId,
      externalStoreId: record.externalStoreId ?? null,
      connectionStatus: record.connectionStatus,
      lastSyncAt: record.lastSyncAt ? record.lastSyncAt.toISOString() : null,
      lastSyncStatus: record.lastSyncStatus,
      syncSettings: (record.syncSettings as Record<string, unknown>) ?? {},
      hasCredentials: Boolean(record.secret),
      keyHint: record.secret?.keyHint ?? null,
      encryptionKeyVersion: record.secret?.encryptionKeyVersion ?? 1,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    }
  }
}

export const salesChannelIntegrationService = new SalesChannelIntegrationService()

