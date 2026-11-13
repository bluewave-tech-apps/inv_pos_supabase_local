/**
 * POS Offline Sync & Conflict Resolution Server Functions (US7: T056)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ResolveOfflineConflictSchema,
  SyncOfflineOperationsSchema,
} from '../schemas/pos.schema'
import { posOfflineSyncService } from '../services/pos-offline-sync.service'
import type { PosJsonObject, PosOfflineOperationStatus } from '../types/pos.types'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

const OfflineStatusEnumSchema = z.enum([
  'PENDING',
  'SYNCING',
  'SYNCED',
  'CONFLICT',
  'FAILED',
  'RESOLVED',
  'DISCARDED',
])

export const listPosOfflineOperationsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        branchId: z.string().optional(),
        status: OfflineStatusEnumSchema.optional(),
        limit: z.number().int().min(1).max(300).optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.offline.queue.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posOfflineSyncService.listOfflineOperations({
      companyId: ctx.companyId,
      terminalId: data?.terminalId,
      branchId: data?.branchId,
      status: data?.status as PosOfflineOperationStatus | undefined,
      limit: data?.limit,
    })
  })

export const syncPosOfflineOperationsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    const parsed = SyncOfflineOperationsSchema.parse(data)
    return {
      posTerminalId: parsed.posTerminalId,
      posDeviceId: parsed.posDeviceId ?? null,
      operations: parsed.operations.map((op) => ({
        localOperationId: op.localOperationId,
        idempotencyKey: op.idempotencyKey,
        operationType: op.operationType,
        offlineCreatedAt: op.offlineCreatedAt,
        payload: op.payload as PosJsonObject,
      })),
    }
  })
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.offline.sync',
      legacyAliasPermission: 'pos.offline.transact',
      terminalId: data.posTerminalId,
    })
    return await posOfflineSyncService.queueAndSyncOfflineOperations({
      companyId: ctx.companyId,
      cashierEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      enforceRbac: true,
      data,
    })
  })

export const resolvePosOfflineConflictServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ResolveOfflineConflictSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission:
        data.resolution === 'DISCARD'
          ? 'pos.offline.conflict.discard'
          : 'pos.offline.conflict.resolve',
      legacyAliasPermission: 'pos.offline.conflict.resolve',
      requireAssignedToTerminal: false,
    })
    return await posOfflineSyncService.resolveOfflineConflict({
      companyId: ctx.companyId,
      resolverEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      enforceRbac: true,
      data,
    })
  })

