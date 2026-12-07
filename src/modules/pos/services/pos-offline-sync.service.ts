/**
 * POS Offline Queue & Idempotent Sync Service
 * Feature: 014-pos-management-module (US7: T055)
 *
 * Enforces server-side OFFLINE limits (`max_offline_sale_amount`,
 * `max_offline_queue_count`, `max_offline_hours`), idempotently replays queued
 * CHECKOUT and CASH_MOVEMENT operations into authoritative services, detects
 * stock depletion & staleness conflicts with `pos.offline.sync_failed` outbox
 * events, and enforces SoD-guarded supervisor resolution.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  POSCheckoutRequestSchema,
  ResolveOfflineConflictSchema,
  SyncOfflineOperationsSchema,
} from '../schemas/pos.schema'
import type {
  PosJsonObject,
  PosOfflineOperationDto,
  PosOfflineOperationStatus,
} from '../types/pos.types'
import { roundMoney, toDecimal } from '../utils/pos-math'
import { posAuditService } from './pos-audit.service'
import { posAuthorizationService } from './pos-authorization.service'
import { posDeviceService } from './pos-device.service'
import { posRegisterService } from './pos-register.service'
import { posSalesService } from './pos-sales.service'
import { posSettingsService } from './pos-settings.service'

export interface OfflineSyncBatchResultDto {
  terminalId: string
  processedCount: number
  syncedCount: number
  alreadySyncedCount: number
  conflictCount: number
  failedCount: number
  operations: PosOfflineOperationDto[]
}

export interface OfflineQueueSummaryDto {
  operations: PosOfflineOperationDto[]
  counts: {
    pending: number
    synced: number
    conflict: number
    failed: number
    resolved: number
    discarded: number
  }
}

function estimateOfflineOperationTotal(
  operationType: 'CHECKOUT' | 'CASH_MOVEMENT',
  payload: Record<string, unknown>
): Decimal {
  if (operationType === 'CASH_MOVEMENT') {
    const rawAmt = payload.amount
    return rawAmt !== undefined && rawAmt !== null ? toDecimal(String(rawAmt)).abs() : new Decimal(0)
  }

  let paymentsSum = new Decimal(0)
  if (Array.isArray(payload.payments)) {
    for (const p of payload.payments) {
      if (p && typeof p === 'object' && 'amount' in p) {
        paymentsSum = paymentsSum.plus(toDecimal(String((p as { amount: unknown }).amount ?? 0)))
      }
    }
  }

  let itemsSum = new Decimal(0)
  if (Array.isArray(payload.items)) {
    for (const item of payload.items) {
      if (!item || typeof item !== 'object') continue
      const obj = item as Record<string, unknown>
      const qty = toDecimal(String(obj.quantity ?? 0))
      const price = toDecimal(String(obj.unitPrice ?? 0))
      const disc = toDecimal(String(obj.discountAmount ?? 0))
      itemsSum = itemsSum.plus(qty.mul(price).minus(disc))
    }
  }

  const clientTotal =
    payload.clientTotal !== undefined && payload.clientTotal !== null
      ? toDecimal(String(payload.clientTotal))
      : new Decimal(0)

  return Decimal.max(paymentsSum, itemsSum, clientTotal)
}

function classifyConflictError(message: string): {
  status: 'CONFLICT' | 'FAILED'
  conflictType: string
} {
  const lower = message.toLowerCase()
  if (
    lower.includes('insufficient stock') ||
    lower.includes('available sellable') ||
    lower.includes('negative stock') ||
    lower.includes('stock') ||
    lower.includes('backorder')
  ) {
    return { status: 'CONFLICT', conflictType: 'STOCK_DEPLETED' }
  }
  if (lower.includes('price') || lower.includes('discount') || lower.includes('promotion')) {
    return { status: 'CONFLICT', conflictType: 'PRICE_OR_DISCOUNT_CONFLICT' }
  }
  if (lower.includes('session') && (lower.includes('closed') || lower.includes('open'))) {
    return { status: 'CONFLICT', conflictType: 'SESSION_STATE_CONFLICT' }
  }
  return { status: 'FAILED', conflictType: 'SYNC_ERROR' }
}

export class PosOfflineSyncService {
  async queueAndSyncOfflineOperations(params: {
    companyId: string | bigint
    cashierEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<OfflineSyncBatchResultDto> {
    const companyId = BigInt(String(params.companyId))
    const cashierId = BigInt(String(params.cashierEmployeeId))
    const validated = SyncOfflineOperationsSchema.parse(params.data)

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.posTerminalId, companyId, deletedAt: null },
    })
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.posTerminalId} not found.`)
    }

    if (!terminal.allowOfflineSales) {
      throw new Error(
        `Offline transactions are disabled for POS terminal ${terminal.terminalCode}.`
      )
    }

    if (validated.posDeviceId) {
      await posDeviceService.assertDeviceActiveForTerminal({
        companyId,
        deviceId: validated.posDeviceId,
        terminalId: terminal.id,
      })
    }

    if (params.enforceRbac !== false) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: cashierId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.offline.sync',
        legacyAliasPermission: 'pos.offline.transact',
        terminalId: terminal.id,
        isOfflineOperation: true,
      })
    }

    const resolvedSettings = await posSettingsService.resolveEffectiveSettings({
      companyId,
      branchId: terminal.branchId,
      storeId: terminal.storeId,
      posTerminalId: terminal.id,
      settingGroup: 'OFFLINE',
    })

    const maxOfflineSaleAmount = Number(
      resolvedSettings.values.OFFLINE.max_offline_sale_amount ?? 1500
    )
    const maxOfflineQueueCount = Number(
      resolvedSettings.values.OFFLINE.max_offline_queue_count ?? 50
    )
    const maxOfflineHours = Number(resolvedSettings.values.OFFLINE.max_offline_hours ?? 24)

    // Pre-check idempotency and server-authoritative queue/amount caps before replaying
    const existingRows = await prisma.posOfflineOperation.findMany({
      where: {
        companyId,
        OR: [
          { idempotencyKey: { in: validated.operations.map((o) => o.idempotencyKey) } },
          {
            posTerminalId: terminal.id,
            localOperationId: { in: validated.operations.map((o) => o.localOperationId) },
          },
        ],
      },
    })

    const existingByIdem = new Map(existingRows.map((r) => [r.idempotencyKey, r]))
    const existingByLocal = new Map(existingRows.map((r) => [r.localOperationId, r]))

    let newQueueAdditions = 0
    for (const op of validated.operations) {
      const existing =
        existingByIdem.get(op.idempotencyKey) ?? existingByLocal.get(op.localOperationId)
      if (!existing) {
        newQueueAdditions += 1
        if (op.operationType === 'CHECKOUT') {
          const opTotal = estimateOfflineOperationTotal(op.operationType, op.payload)
          if (opTotal.gt(maxOfflineSaleAmount)) {
            throw new Error(
              `Offline limit exceeded: operation ${op.localOperationId} total (${roundMoney(opTotal)}) exceeds max_offline_sale_amount (${maxOfflineSaleAmount}).`
            )
          }
        }
      }
    }

    if (newQueueAdditions > 0) {
      const activeQueuedCount = await prisma.posOfflineOperation.count({
        where: {
          companyId,
          posTerminalId: terminal.id,
          status: { in: ['PENDING', 'SYNCING', 'CONFLICT', 'FAILED'] },
        },
      })
      if (activeQueuedCount + newQueueAdditions > maxOfflineQueueCount) {
        throw new Error(
          `Offline limit exceeded: terminal ${terminal.terminalCode} queue capacity is ${maxOfflineQueueCount} (current active ${activeQueuedCount}, incoming ${newQueueAdditions}).`
        )
      }
    }

    const resultOps: PosOfflineOperationDto[] = []
    let syncedCount = 0
    let alreadySyncedCount = 0
    let conflictCount = 0
    let failedCount = 0

    for (const op of validated.operations) {
      let row =
        existingByIdem.get(op.idempotencyKey) ?? existingByLocal.get(op.localOperationId) ?? null

      // Idempotent fast replay for already completed or resolved offline operations
      if (row && (row.status === 'SYNCED' || row.status === 'RESOLVED')) {
        alreadySyncedCount += 1
        resultOps.push(this.mapOperationDto(row))
        continue
      }

      if (row && row.status === 'CONFLICT') {
        conflictCount += 1
        resultOps.push(this.mapOperationDto(row))
        continue
      }

      const offlineCreatedAtDate = new Date(op.offlineCreatedAt)
      if (offlineCreatedAtDate.getTime() > Date.now() + 5 * 60 * 1000) {
        throw new Error(
          `Invalid offline operation timestamp for ${op.localOperationId}: future timestamps (>5m) are rejected.`
        )
      }
      if (!row) {
        row = await prisma.posOfflineOperation.create({
          data: {
            companyId,
            branchId: terminal.branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            posDeviceId: validated.posDeviceId ?? null,
            cashierEmployeeId: cashierId,
            localOperationId: op.localOperationId,
            idempotencyKey: op.idempotencyKey,
            operationType: op.operationType,
            offlineCreatedAt: offlineCreatedAtDate,
            status: 'SYNCING',
            payload: op.payload as Prisma.InputJsonValue,
          },
        })
      } else {
        row = await prisma.posOfflineOperation.update({
          where: { id: row.id },
          data: { status: 'SYNCING' },
        })
      }

      // Check offline staleness window (`max_offline_hours`)
      const ageHours = (Date.now() - offlineCreatedAtDate.getTime()) / (1000 * 60 * 60)
      if (ageHours > maxOfflineHours) {
        const reasonMsg = `Offline operation exceeded max_offline_hours threshold (${ageHours.toFixed(1)}h > ${maxOfflineHours}h). Requires supervisor approval.`
        const conflicted = await this.markConflictInDb({
          companyId,
          terminalId: terminal.id,
          actorEmployeeId: cashierId,
          authUserId: params.authUserId,
          opRowId: row.id,
          localOperationId: op.localOperationId,
          operationType: op.operationType,
          conflictType: 'EXPIRED_OFFLINE_WINDOW',
          conflictDetails: {
            ageHours: Number(ageHours.toFixed(2)),
            maxOfflineHours,
          },
          errorMessage: reasonMsg,
          status: 'CONFLICT',
        })
        conflictCount += 1
        resultOps.push(this.mapOperationDto(conflicted))
        continue
      }

      try {
        if (op.operationType === 'CHECKOUT') {
          const {
            companyId: _clientCompanyId,
            branchId: _clientBranchId,
            storeId: _clientStoreId,
            approvedByEmployeeId: _clientApproverId,
            ...sanitizedPayload
          } = op.payload as Record<string, unknown>

          const checkoutInput = POSCheckoutRequestSchema.parse({
            ...sanitizedPayload,
            companyId: companyId.toString(),
            branchId: terminal.branchId.toString(),
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            posDeviceId: validated.posDeviceId ?? (op.payload.posDeviceId as string | undefined),
            idempotencyKey: op.idempotencyKey,
          })

          const checkoutResult = await posSalesService.executeCheckout(
            checkoutInput,
            cashierId.toString(),
            {
              enforceRbac: params.enforceRbac ?? false,
              authUserId: params.authUserId ?? undefined,
            }
          )

          const syncedRow = await prisma.$transaction(async (tx) => {
            const updated = await tx.posOfflineOperation.update({
              where: { id: row!.id },
              data: {
                status: 'SYNCED',
                syncedInvoiceId: BigInt(checkoutResult.invoiceId),
                conflictType: null,
                conflictDetails: Prisma.JsonNull,
                errorMessage: null,
                syncedAt: new Date(),
              },
            })

            await posAuditService.recordInTx(tx, {
              companyId,
              actorAuthId: params.authUserId ?? undefined,
              actorEmployeeId: cashierId,
              eventType: 'POS_OFFLINE_OP_SYNCED',
              targetEntityType: 'POS_OFFLINE',
              targetEntityId: updated.id,
              terminalId: terminal.id,
              newValues: {
                companyId: companyId.toString(),
                branchId: terminal.branchId.toString(),
                terminalId: terminal.id,
                localOperationId: op.localOperationId,
                operationType: 'CHECKOUT',
                syncedInvoiceId: checkoutResult.invoiceId,
              },
            })

            return updated
          })

          syncedCount += 1
          resultOps.push(this.mapOperationDto(syncedRow))
        } else {
          // CASH_MOVEMENT replay
          await posRegisterService.recordRegisterCashMovement({
            companyId,
            actorEmployeeId: cashierId,
            data: {
              ...op.payload,
              referenceType: 'OFFLINE_SYNC',
              referenceId: op.localOperationId,
            },
          })

          const syncedRow = await prisma.$transaction(async (tx) => {
            const updated = await tx.posOfflineOperation.update({
              where: { id: row!.id },
              data: {
                status: 'SYNCED',
                conflictType: null,
                conflictDetails: Prisma.JsonNull,
                errorMessage: null,
                syncedAt: new Date(),
              },
            })

            await posAuditService.recordInTx(tx, {
              companyId,
              actorAuthId: params.authUserId ?? undefined,
              actorEmployeeId: cashierId,
              eventType: 'POS_OFFLINE_OP_SYNCED',
              targetEntityType: 'POS_OFFLINE',
              targetEntityId: updated.id,
              terminalId: terminal.id,
              newValues: {
                companyId: companyId.toString(),
                branchId: terminal.branchId.toString(),
                terminalId: terminal.id,
                localOperationId: op.localOperationId,
                operationType: 'CASH_MOVEMENT',
              },
            })

            return updated
          })

          syncedCount += 1
          resultOps.push(this.mapOperationDto(syncedRow))
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Offline sync execution failed'
        const classified = classifyConflictError(errMsg)
        const failedRow = await this.markConflictInDb({
          companyId,
          terminalId: terminal.id,
          actorEmployeeId: cashierId,
          authUserId: params.authUserId,
          opRowId: row.id,
          localOperationId: op.localOperationId,
          operationType: op.operationType,
          conflictType: classified.conflictType,
          conflictDetails: {
            reason: errMsg,
            failedAt: new Date().toISOString(),
          },
          errorMessage: errMsg,
          status: classified.status,
        })

        if (classified.status === 'CONFLICT') conflictCount += 1
        else failedCount += 1
        resultOps.push(this.mapOperationDto(failedRow))
      }
    }

    return {
      terminalId: terminal.id,
      processedCount: validated.operations.length,
      syncedCount,
      alreadySyncedCount,
      conflictCount,
      failedCount,
      operations: resultOps,
    }
  }

  private async markConflictInDb(params: {
    companyId: bigint
    terminalId: string
    actorEmployeeId: bigint
    authUserId?: string | null
    opRowId: string
    localOperationId: string
    operationType: string
    conflictType: string
    conflictDetails: PosJsonObject
    errorMessage: string
    status: 'CONFLICT' | 'FAILED'
  }) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.posOfflineOperation.update({
        where: { id: params.opRowId },
        data: {
          status: params.status,
          conflictType: params.conflictType,
          conflictDetails: params.conflictDetails as Prisma.InputJsonValue,
          errorMessage: params.errorMessage,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId: params.companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: params.actorEmployeeId,
        eventType: 'POS_OFFLINE_SYNC_CONFLICT',
        targetEntityType: 'POS_OFFLINE',
        targetEntityId: updated.id,
        terminalId: params.terminalId,
        reason: params.errorMessage,
        newValues: {
          companyId: params.companyId.toString(),
          branchId: updated.branchId.toString(),
          terminalId: params.terminalId,
          localOperationId: params.localOperationId,
          conflictType: params.conflictType,
          status: params.status,
        },
        domainEvent: {
          eventType: 'pos.offline.sync_failed',
          aggregateType: 'PosOfflineOperation',
          aggregateId: updated.id,
          payload: {
            companyId: params.companyId.toString(),
            terminalId: params.terminalId,
            offlineOperationId: updated.id,
            clientOperationId: params.localOperationId,
            operationType: params.operationType,
            conflictReason: params.errorMessage,
          },
        },
      })

      return updated
    })
  }

  async listOfflineOperations(params: {
    companyId: string | bigint
    terminalId?: string
    branchId?: string
    status?: PosOfflineOperationStatus
    limit?: number
  }): Promise<OfflineQueueSummaryDto> {
    const companyId = BigInt(String(params.companyId))
    const where: Prisma.PosOfflineOperationWhereInput = {
      companyId,
      ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
      ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
    }

    const [rows, grouped] = await Promise.all([
      prisma.posOfflineOperation.findMany({
        where: {
          ...where,
          ...(params.status ? { status: params.status } : {}),
        },
        orderBy: [{ offlineCreatedAt: 'desc' }, { createdAt: 'desc' }],
        take: Math.min(Math.max(params.limit ?? 100, 1), 300),
      }),
      prisma.posOfflineOperation.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
    ])

    const counts = {
      pending: 0,
      synced: 0,
      conflict: 0,
      failed: 0,
      resolved: 0,
      discarded: 0,
    }

    for (const g of grouped) {
      if (g.status === 'PENDING' || g.status === 'SYNCING') counts.pending += g._count._all
      else if (g.status === 'SYNCED') counts.synced += g._count._all
      else if (g.status === 'CONFLICT') counts.conflict += g._count._all
      else if (g.status === 'FAILED') counts.failed += g._count._all
      else if (g.status === 'RESOLVED') counts.resolved += g._count._all
      else if (g.status === 'DISCARDED') counts.discarded += g._count._all
    }

    return {
      operations: rows.map((r) => this.mapOperationDto(r)),
      counts,
    }
  }

  async resolveOfflineConflict(params: {
    companyId: string | bigint
    resolverEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<PosOfflineOperationDto> {
    const companyId = BigInt(String(params.companyId))
    const resolverId = BigInt(String(params.resolverEmployeeId))
    const validated = ResolveOfflineConflictSchema.parse(params.data)

    const existing = await prisma.posOfflineOperation.findFirst({
      where: { id: validated.offlineOperationId, companyId },
    })
    if (!existing) {
      throw new Error(`Offline operation #${validated.offlineOperationId} not found.`)
    }

    if (existing.status !== 'CONFLICT' && existing.status !== 'FAILED') {
      throw new Error(
        `Offline operation #${existing.id} is in ${existing.status} state and cannot be resolved.`
      )
    }

    if (params.enforceRbac !== false) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: resolverId,
        authUserId: params.authUserId,
        requiredPermission:
          validated.resolution === 'DISCARD'
            ? 'pos.offline.conflict.discard'
            : 'pos.offline.conflict.resolve',
        legacyAliasPermission: 'pos.offline.conflict.resolve',
        terminalId: existing.posTerminalId,
        requireAssignedToTerminal: false,
      })
    }

    // Strict Separation of Duties: cashier cannot resolve their own offline conflict
    posAuthorizationService.assertSeparationOfDuties(
      existing.cashierEmployeeId,
      resolverId,
      'POS offline conflict resolution'
    )

    if (validated.approvalId) {
      const approval = await prisma.posActionApproval.findFirst({
        where: { id: validated.approvalId, companyId },
      })
      if (!approval || approval.status !== 'APPROVED') {
        throw new Error(`Approval #${validated.approvalId} is missing or not APPROVED.`)
      }
    }

    if (validated.resolution === 'DISCARD') {
      const discarded = await prisma.$transaction(async (tx) => {
        const row = await tx.posOfflineOperation.update({
          where: { id: existing.id },
          data: {
            status: 'DISCARDED',
            resolvedByEmployeeId: resolverId,
            resolvedAt: new Date(),
            conflictDetails: {
              ...((existing.conflictDetails as PosJsonObject) ?? {}),
              resolution: 'DISCARD',
              notes: validated.notes ?? null,
            } as Prisma.InputJsonValue,
          },
        })

        await posAuditService.recordInTx(tx, {
          companyId,
          actorAuthId: params.authUserId ?? undefined,
          actorEmployeeId: resolverId,
          eventType: 'POS_OFFLINE_CONFLICT_DISCARDED',
          targetEntityType: 'POS_OFFLINE',
          targetEntityId: row.id,
          terminalId: row.posTerminalId,
          reason: validated.notes ?? 'Discarded offline conflict operation',
          newValues: {
            companyId: companyId.toString(),
            branchId: row.branchId.toString(),
            terminalId: row.posTerminalId,
            resolution: 'DISCARD',
          },
        })

        return row
      })

      return this.mapOperationDto(discarded)
    }

    if (validated.resolution === 'ACCEPT_BACKORDER') {
      const resolved = await prisma.$transaction(async (tx) => {
        const row = await tx.posOfflineOperation.update({
          where: { id: existing.id },
          data: {
            status: 'RESOLVED',
            resolvedByEmployeeId: resolverId,
            resolvedAt: new Date(),
            syncedAt: new Date(),
            conflictDetails: {
              ...((existing.conflictDetails as PosJsonObject) ?? {}),
              resolution: 'ACCEPT_BACKORDER',
              notes: validated.notes ?? null,
            } as Prisma.InputJsonValue,
          },
        })

        await posAuditService.recordInTx(tx, {
          companyId,
          actorAuthId: params.authUserId ?? undefined,
          actorEmployeeId: resolverId,
          eventType: 'POS_OFFLINE_CONFLICT_RESOLVED',
          targetEntityType: 'POS_OFFLINE',
          targetEntityId: row.id,
          terminalId: row.posTerminalId,
          reason: validated.notes ?? 'Accepted offline sale for fulfillment/backorder',
          newValues: {
            companyId: companyId.toString(),
            branchId: row.branchId.toString(),
            terminalId: row.posTerminalId,
            resolution: 'ACCEPT_BACKORDER',
          },
        })

        return row
      })

      return this.mapOperationDto(resolved)
    }

    // RETRY_WITH_OVERRIDE
    if (existing.operationType !== 'CHECKOUT') {
      throw new Error('RETRY_WITH_OVERRIDE is only supported for CHECKOUT offline operations.')
    }

    const payloadObj = (existing.payload as Record<string, unknown>) ?? {}
    const checkoutInput = POSCheckoutRequestSchema.parse({
      ...payloadObj,
      companyId: companyId.toString(),
      branchId: existing.branchId.toString(),
      storeId: existing.storeId,
      posTerminalId: existing.posTerminalId,
      posDeviceId: existing.posDeviceId ?? undefined,
      idempotencyKey: existing.idempotencyKey,
      approvalId: validated.approvalId ?? (payloadObj.approvalId as string | undefined),
      approvedByEmployeeId: resolverId.toString(),
    })

    const checkoutResult = await posSalesService.executeCheckout(
      checkoutInput,
      existing.cashierEmployeeId.toString(),
      {
        enforceRbac: false,
        authUserId: params.authUserId ?? undefined,
        allowOfflineStockOverride: true,
      }
    )

    const resolved = await prisma.$transaction(async (tx) => {
      const row = await tx.posOfflineOperation.update({
        where: { id: existing.id },
        data: {
          status: 'RESOLVED',
          syncedInvoiceId: BigInt(checkoutResult.invoiceId),
          resolvedByEmployeeId: resolverId,
          resolvedAt: new Date(),
          syncedAt: new Date(),
          errorMessage: null,
          conflictDetails: {
            ...((existing.conflictDetails as PosJsonObject) ?? {}),
            resolution: 'RETRY_WITH_OVERRIDE',
            approvalId: validated.approvalId ?? null,
            notes: validated.notes ?? null,
          } as Prisma.InputJsonValue,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: resolverId,
        eventType: 'POS_OFFLINE_CONFLICT_RESOLVED',
        targetEntityType: 'POS_OFFLINE',
        targetEntityId: row.id,
        terminalId: row.posTerminalId,
        reason: validated.notes ?? 'Retried offline checkout with supervisor override',
        newValues: {
          companyId: companyId.toString(),
          branchId: row.branchId.toString(),
          terminalId: row.posTerminalId,
          resolution: 'RETRY_WITH_OVERRIDE',
          syncedInvoiceId: checkoutResult.invoiceId,
        },
      })

      return row
    })

    return this.mapOperationDto(resolved)
  }

  private mapOperationDto(row: any): PosOfflineOperationDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      posTerminalId: row.posTerminalId,
      posDeviceId: row.posDeviceId ?? null,
      cashierEmployeeId: row.cashierEmployeeId.toString(),
      localOperationId: row.localOperationId,
      idempotencyKey: row.idempotencyKey,
      operationType: row.operationType,
      offlineCreatedAt: row.offlineCreatedAt.toISOString(),
      status: row.status as PosOfflineOperationStatus,
      syncedInvoiceId: row.syncedInvoiceId?.toString() ?? null,
      conflictType: row.conflictType ?? null,
      conflictDetails: (row.conflictDetails as PosJsonObject) ?? null,
      payload: row.payload as PosJsonObject,
      errorMessage: row.errorMessage ?? null,
      resolvedByEmployeeId: row.resolvedByEmployeeId?.toString() ?? null,
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      syncedAt: row.syncedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const posOfflineSyncService = new PosOfflineSyncService()
