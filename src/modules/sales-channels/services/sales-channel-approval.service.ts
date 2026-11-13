/**
 * Sales Channel Dual-Control Approval Workflow Service (T018)
 * Feature: 015-sales-channels-management
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  DecideChannelApprovalContractSchema,
  ListChannelApprovalRequestsQueryContractSchema,
  RequestChannelApprovalContractSchema,
  type ListChannelApprovalRequestsQueryInput,
} from '../schemas/sales-channels-core.schema'
import type {
  PaginatedResult,
  SalesChannelApprovalOperationType,
  SalesChannelApprovalRequestDto,
  SalesChannelApprovalStatus,
} from '../types/sales-channels.types'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export type ApprovalExecutionHandler = (
  tx: Prisma.TransactionClient,
  request: {
    id: string
    companyId: bigint
    salesChannelId: string
    branchId: bigint | null
    warehouseId: bigint | null
    operationType: SalesChannelApprovalOperationType
    referenceEntityType: string
    referenceEntityId: string
    requestedPayload: Record<string, unknown>
    requestedByEmployeeId: bigint
    approverEmployeeId: bigint
  }
) => Promise<void>

const OPERATION_REQUIRED_PERMISSION: Record<SalesChannelApprovalOperationType, string> = {
  ACTIVATE_CHANNEL: 'sales_channels.activate',
  SUSPEND_CHANNEL: 'sales_channels.deactivate',
  BULK_PUBLISH_LISTINGS: 'sales_channels.listings.bulk_publish',
  ALLOCATION_OVERRIDE: 'sales_channels.inventory.allocations.manage',
}

export class SalesChannelApprovalService {
  private readonly executors = new Map<
    SalesChannelApprovalOperationType,
    ApprovalExecutionHandler
  >()

  /**
   * Registers an atomic domain executor invoked when an approval request transitions to APPROVED.
   */
  registerExecutor(
    operationType: SalesChannelApprovalOperationType,
    handler: ApprovalExecutionHandler
  ): void {
    this.executors.set(operationType, handler)
  }

  /**
   * Finds the highest-priority active ApprovalPolicy matching documentType & optional scope/thresholds.
   */
  async findMatchingPolicy(params: {
    operationType: SalesChannelApprovalOperationType
    branchId?: string | bigint | null
    warehouseId?: string | bigint | null
    quantity?: number | null
    amount?: number | null
  }) {
    const branchId =
      params.branchId !== undefined && params.branchId !== null
        ? BigInt(String(params.branchId))
        : null
    const warehouseId =
      params.warehouseId !== undefined && params.warehouseId !== null
        ? BigInt(String(params.warehouseId))
        : null

    const policies = await prisma.approvalPolicy.findMany({
      where: {
        isActive: true,
        documentType: {
          in: [
            params.operationType,
            `SALES_CHANNEL_${params.operationType}`,
            'SALES_CHANNEL',
          ],
        },
        OR: [
          { branchId: null, warehouseId: null },
          ...(branchId ? [{ branchId, warehouseId: null }] : []),
          ...(warehouseId ? [{ warehouseId }] : []),
          ...(branchId && warehouseId ? [{ branchId, warehouseId }] : []),
        ],
      },
      orderBy: [
        { warehouseId: 'desc' },
        { branchId: 'desc' },
        { approvalLevel: 'asc' },
      ],
    })

    for (const p of policies) {
      if (params.amount !== undefined && params.amount !== null) {
        if (p.minAmount !== null && params.amount < Number(p.minAmount)) continue
        if (p.maxAmount !== null && params.amount > Number(p.maxAmount)) continue
      }
      if (params.quantity !== undefined && params.quantity !== null) {
        if (p.minQuantity !== null && params.quantity < Number(p.minQuantity)) continue
        if (p.maxQuantity !== null && params.quantity > Number(p.maxQuantity)) continue
      }
      return p
    }

    return null
  }

  /**
   * Creates a PENDING approval hold without mutating the target live configuration.
   */
  async createPendingApprovalRequest(params: {
    companyId: string | bigint
    requestedByEmployeeId: string | bigint
    authUserId?: string | null
    approvalPolicyId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelApprovalRequestDto> {
    const companyId = BigInt(String(params.companyId))
    const requesterId = BigInt(String(params.requestedByEmployeeId))
    const validated = RequestChannelApprovalContractSchema.parse(params.data)

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      select: { id: true, code: true, name: true },
    })
    if (!channel) {
      throw new Error(`Sales channel ${validated.channelId} not found.`)
    }

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: requesterId,
        authUserId: params.authUserId,
        requiredPermission:
          OPERATION_REQUIRED_PERMISSION[validated.operationType] ??
          'sales_channels.update',
        salesChannelId: channel.id,
        branchId: validated.branchId ?? null,
        warehouseId: validated.warehouseId ?? null,
      })
    }

    const matchedPolicy = params.approvalPolicyId
      ? await prisma.approvalPolicy.findUnique({
          where: { id: params.approvalPolicyId },
        })
      : await this.findMatchingPolicy({
          operationType: validated.operationType,
          branchId: validated.branchId ?? null,
          warehouseId: validated.warehouseId ?? null,
        })

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)

    const created = await prisma.$transaction(async (tx) => {
      const request = await tx.salesChannelApprovalRequest.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          branchId: validated.branchId ? BigInt(validated.branchId) : null,
          warehouseId: validated.warehouseId ? BigInt(validated.warehouseId) : null,
          approvalPolicyId: matchedPolicy?.id ?? null,
          operationType: validated.operationType,
          referenceEntityType: validated.referenceEntityType,
          referenceEntityId: validated.referenceEntityId,
          requestedPayload: validated.requestedPayload as Prisma.InputJsonValue,
          requestedByEmployeeId: requesterId,
          status: 'PENDING',
          reason: validated.reason,
          expiresAt,
        },
        include: {
          salesChannel: { select: { code: true, name: true } },
          requestedByEmployee: { select: { firstName: true, lastName: true } },
          approverEmployee: { select: { firstName: true, lastName: true } },
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        branchId: request.branchId,
        warehouseId: request.warehouseId,
        actorEmployeeId: requesterId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_APPROVAL',
        entityId: request.id,
        action: 'APPROVAL_REQUESTED',
        newValues: {
          operationType: request.operationType,
          referenceEntityType: request.referenceEntityType,
          referenceEntityId: request.referenceEntityId,
          approvalPolicyId: request.approvalPolicyId,
          status: 'PENDING',
        },
        metadata: { reason: validated.reason },
        securityEventType: 'SALES_CHANNEL_APPROVAL_REQUESTED',
        securityReason: validated.reason,
        domainEvent: {
          eventType: 'sales_channel.approval.requested',
          aggregateType: 'SalesChannelApprovalRequest',
          aggregateId: request.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: channel.id,
            approvalRequestId: request.id,
            operationType: request.operationType,
            status: 'PENDING',
            requestedByEmployeeId: requesterId.toString(),
            approvedByEmployeeId: null,
          },
        },
      })

      return request
    })

    return this.mapDto(created)
  }

  /**
   * Approves or rejects a PENDING approval request with mandatory strict SoD (`allowSelfApproval = FALSE`),
   * atomic `ApprovalAction` write, and synchronous callback execution inside the same DB transaction.
   */
  async decideApprovalRequest(params: {
    companyId: string | bigint
    approverEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelApprovalRequestDto> {
    const companyId = BigInt(String(params.companyId))
    const approverId = BigInt(String(params.approverEmployeeId))
    const validated = DecideChannelApprovalContractSchema.parse(params.data)

    const existing = await prisma.salesChannelApprovalRequest.findFirst({
      where: { id: validated.approvalRequestId, companyId },
      include: { approvalPolicy: true },
    })

    if (!existing) {
      throw new Error(
        `Sales channel approval request ${validated.approvalRequestId} not found.`
      )
    }

    if (existing.status !== 'PENDING') {
      throw new Error(
        `Approval request ${existing.id} is already in ${existing.status} state.`
      )
    }

    if (existing.expiresAt && existing.expiresAt.getTime() < Date.now()) {
      await prisma.salesChannelApprovalRequest.update({
        where: { id: existing.id },
        data: { status: 'EXPIRED' },
      })
      throw new Error(`Approval request ${existing.id} has expired.`)
    }

    // Strict dual control: requester cannot approve or reject their own request
    salesChannelAuthService.assertSeparationOfDuties(
      existing.requestedByEmployeeId,
      approverId,
      existing.operationType
    )

    if (params.enforceRbac !== false) {
      const requiredPerm =
        existing.approvalPolicy?.requiredPermissionKey ||
        OPERATION_REQUIRED_PERMISSION[
          existing.operationType as SalesChannelApprovalOperationType
        ] ||
        'sales_channels.activate'

      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: approverId,
        authUserId: params.authUserId,
        requiredPermission: requiredPerm,
        salesChannelId: existing.salesChannelId,
        branchId: existing.branchId,
        warehouseId: existing.warehouseId,
      })
    }

    if (validated.decision === 'APPROVED') {
      const opType = existing.operationType as SalesChannelApprovalOperationType
      if (!this.executors.has(opType)) {
        if (opType === 'BULK_PUBLISH_LISTINGS') {
          await import('./sales-channel-listing.service')
        } else if (opType === 'ALLOCATION_OVERRIDE') {
          await import('./sales-channel-inventory.service')
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const now = new Date()

      const row = await tx.salesChannelApprovalRequest.update({
        where: { id: existing.id },
        data: {
          status: validated.decision,
          approverEmployeeId: approverId,
          decisionNotes: validated.decisionNotes ?? null,
          decidedAt: now,
          appliedAt: validated.decision === 'APPROVED' ? now : null,
        },
        include: {
          salesChannel: { select: { code: true, name: true } },
          requestedByEmployee: { select: { firstName: true, lastName: true } },
          approverEmployee: { select: { firstName: true, lastName: true } },
        },
      })

      await tx.approvalAction.create({
        data: {
          policyId: existing.approvalPolicyId,
          documentType: existing.operationType,
          documentId: existing.id,
          approverEmployeeId: approverId,
          action: validated.decision,
          comments: validated.decisionNotes ?? existing.reason,
        },
      })

      if (validated.decision === 'APPROVED') {
        const opType = existing.operationType as SalesChannelApprovalOperationType
        const payload = (existing.requestedPayload ?? {}) as Record<string, unknown>
        const registeredExecutor = this.executors.get(opType)

        if (registeredExecutor) {
          await registeredExecutor(tx, {
            id: existing.id,
            companyId,
            salesChannelId: existing.salesChannelId,
            branchId: existing.branchId,
            warehouseId: existing.warehouseId,
            operationType: opType,
            referenceEntityType: existing.referenceEntityType,
            referenceEntityId: existing.referenceEntityId,
            requestedPayload: payload,
            requestedByEmployeeId: existing.requestedByEmployeeId,
            approverEmployeeId: approverId,
          })
        } else {
          await this.executeDefaultOperation(tx, {
            companyId,
            salesChannelId: existing.salesChannelId,
            operationType: opType,
            approverEmployeeId: approverId,
            requestedPayload: payload,
          })
        }
      }

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: existing.salesChannelId,
        branchId: existing.branchId,
        warehouseId: existing.warehouseId,
        actorEmployeeId: approverId,
        actorAuthId: params.authUserId ?? null,
        targetEmployeeId: existing.requestedByEmployeeId,
        entityType: 'SALES_CHANNEL_APPROVAL',
        entityId: row.id,
        action:
          validated.decision === 'APPROVED'
            ? 'APPROVAL_APPROVED'
            : 'APPROVAL_REJECTED',
        previousValues: { status: 'PENDING' },
        newValues: {
          status: row.status,
          operationType: row.operationType,
          approverEmployeeId: approverId.toString(),
          decisionNotes: row.decisionNotes,
        },
        securityEventType:
          validated.decision === 'APPROVED'
            ? 'SALES_CHANNEL_APPROVAL_APPROVED'
            : 'SALES_CHANNEL_APPROVAL_REJECTED',
        securityReason: validated.decisionNotes ?? existing.reason,
        domainEvent: {
          eventType: 'sales_channel.approval.decided',
          aggregateType: 'SalesChannelApprovalRequest',
          aggregateId: row.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: row.salesChannelId,
            approvalRequestId: row.id,
            operationType: row.operationType,
            status: row.status,
            requestedByEmployeeId: row.requestedByEmployeeId.toString(),
            approvedByEmployeeId: approverId.toString(),
          },
        },
      })

      return row
    })

    return this.mapDto(updated)
  }

  /**
   * Lists approval requests scoped to company with optional status/channel/operationType filters.
   */
  async listApprovalRequests(
    companyId: bigint | string,
    rawQuery: Partial<ListChannelApprovalRequestsQueryInput> = {}
  ): Promise<PaginatedResult<SalesChannelApprovalRequestDto>> {
    const query = ListChannelApprovalRequestsQueryContractSchema.parse(rawQuery)
    const cid = BigInt(String(companyId))

    const where: Prisma.SalesChannelApprovalRequestWhereInput = {
      companyId: cid,
      ...(query.channelId ? { salesChannelId: query.channelId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.operationType ? { operationType: query.operationType } : {}),
    }

    const skip = (query.page - 1) * query.pageSize
    const [rows, total] = await Promise.all([
      prisma.salesChannelApprovalRequest.findMany({
        where,
        include: {
          salesChannel: { select: { code: true, name: true } },
          requestedByEmployee: { select: { firstName: true, lastName: true } },
          approverEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { requestedAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      prisma.salesChannelApprovalRequest.count({ where }),
    ])

    return {
      items: rows.map((r) => this.mapDto(r)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    }
  }

  private async executeDefaultOperation(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint
      salesChannelId: string
      operationType: SalesChannelApprovalOperationType
      approverEmployeeId: bigint
      requestedPayload: Record<string, unknown>
    }
  ): Promise<void> {
    if (params.operationType === 'ACTIVATE_CHANNEL') {
      const channel = await tx.salesChannel.update({
        where: { id: params.salesChannelId },
        data: {
          status: 'ACTIVE',
          activatedAt: new Date(),
          updatedByEmployeeId: params.approverEmployeeId,
        },
        include: {
          channelType: { select: { code: true } },
        },
      })
      await salesChannelAuditService.recordInTx(tx, {
        companyId: params.companyId,
        salesChannelId: channel.id,
        actorEmployeeId: params.approverEmployeeId,
        entityType: 'SALES_CHANNEL',
        entityId: channel.id,
        action: 'ACTIVATED',
        newValues: { status: 'ACTIVE', viaApproval: true },
        domainEvent: {
          eventType: 'sales_channel.activated',
          aggregateType: 'SalesChannel',
          aggregateId: channel.id,
          payload: {
            companyId: params.companyId.toString(),
            salesChannelId: channel.id,
            salesChannelCode: channel.code,
            channelTypeCode: channel.channelType.code,
            status: 'ACTIVE',
            actorEmployeeId: params.approverEmployeeId.toString(),
          },
        },
      })
      return
    }

    if (params.operationType === 'SUSPEND_CHANNEL') {
      const targetStatus =
        params.requestedPayload.status === 'INACTIVE' ? 'INACTIVE' : 'SUSPENDED'
      const channel = await tx.salesChannel.update({
        where: { id: params.salesChannelId },
        data: {
          status: targetStatus,
          deactivatedAt: new Date(),
          updatedByEmployeeId: params.approverEmployeeId,
        },
        include: {
          channelType: { select: { code: true } },
        },
      })
      await salesChannelAuditService.recordInTx(tx, {
        companyId: params.companyId,
        salesChannelId: channel.id,
        actorEmployeeId: params.approverEmployeeId,
        entityType: 'SALES_CHANNEL',
        entityId: channel.id,
        action: targetStatus === 'SUSPENDED' ? 'SUSPENDED' : 'DEACTIVATED',
        newValues: { status: targetStatus, viaApproval: true },
        domainEvent: {
          eventType:
            targetStatus === 'SUSPENDED'
              ? 'sales_channel.suspended'
              : 'sales_channel.deactivated',
          aggregateType: 'SalesChannel',
          aggregateId: channel.id,
          payload: {
            companyId: params.companyId.toString(),
            salesChannelId: channel.id,
            salesChannelCode: channel.code,
            channelTypeCode: channel.channelType.code,
            status: targetStatus,
            actorEmployeeId: params.approverEmployeeId.toString(),
          },
        },
      })
    }
  }

  private mapDto(row: {
    id: string
    companyId: bigint
    salesChannelId: string
    approvalPolicyId: string | null
    operationType: string
    referenceEntityType: string
    referenceEntityId: string
    branchId: bigint | null
    warehouseId: bigint | null
    requestedByEmployeeId: bigint
    approverEmployeeId: bigint | null
    status: string
    reason: string
    decisionNotes: string | null
    requestedPayload: Prisma.JsonValue
    requestedAt: Date
    decidedAt: Date | null
    expiresAt: Date | null
    appliedAt: Date | null
    salesChannel?: { code: string; name: string } | null
    requestedByEmployee?: { firstName: string; lastName: string } | null
    approverEmployee?: { firstName: string; lastName: string } | null
  }): SalesChannelApprovalRequestDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId,
      salesChannelCode: row.salesChannel?.code,
      salesChannelName: row.salesChannel?.name,
      approvalPolicyId: row.approvalPolicyId,
      operationType: row.operationType as SalesChannelApprovalOperationType,
      referenceEntityType: row.referenceEntityType,
      referenceEntityId: row.referenceEntityId,
      branchId: row.branchId?.toString() ?? null,
      warehouseId: row.warehouseId?.toString() ?? null,
      requestedByEmployeeId: row.requestedByEmployeeId.toString(),
      requestedByName: row.requestedByEmployee
        ? `${row.requestedByEmployee.firstName} ${row.requestedByEmployee.lastName}`.trim()
        : null,
      approvedByEmployeeId: row.approverEmployeeId?.toString() ?? null,
      approvedByName: row.approverEmployee
        ? `${row.approverEmployee.firstName} ${row.approverEmployee.lastName}`.trim()
        : null,
      status: row.status as SalesChannelApprovalStatus,
      reason: row.reason,
      decisionNotes: row.decisionNotes,
      requestedPayload: (row.requestedPayload ?? {}) as Record<string, unknown>,
      requestedAt: row.requestedAt.toISOString(),
      decidedAt: row.decidedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      appliedAt: row.appliedAt?.toISOString() ?? null,
    }
  }
}

export const salesChannelApprovalService = new SalesChannelApprovalService()
