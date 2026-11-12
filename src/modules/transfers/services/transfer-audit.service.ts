/**
 * Transfer Status Timeline & Audit Logging Helper Service
 * Feature: 011-inventory-transfers (T003)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import type { TransferStatusHistoryDTO } from '../types/transfer.types';

export interface LogTransferStatusChangeParams {
  transferId: bigint | string;
  fromStatus: string | null;
  toStatus: string;
  action: string;
  actorEmployeeId?: bigint | string | null;
  comments?: string | null;
  metadata?: Record<string, unknown> | null;
}

export class TransferAuditService {
  /**
   * Append an immutable status transition and audit log entry for a transfer
   */
  async recordStatusChange(
    params: LogTransferStatusChangeParams,
    tx?: Prisma.TransactionClient
  ): Promise<TransferStatusHistoryDTO> {
    const client = tx ?? prisma;
    const transferIdBigInt = BigInt(params.transferId);
    const actorEmpIdBigInt =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(params.actorEmployeeId)
        : null;

    const entry = await (client as any).inventoryTransferStatusHistory.create({
      data: {
        transferId: transferIdBigInt,
        fromStatus: params.fromStatus,
        toStatus: params.toStatus,
        action: params.action,
        actorEmployeeId: actorEmpIdBigInt,
        comments: params.comments ?? null,
        metadata: params.metadata ? (params.metadata as any) : undefined,
      },
      include: {
        actorEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    // Also record in enterprise SecurityAuditLog for sensitive operations
    await client.securityAuditLog.create({
      data: {
        actorEmployeeId: actorEmpIdBigInt,
        eventType: `TRANSFER_${params.action}`,
        targetEntityType: 'INVENTORY_TRANSFER',
        targetEntityId: transferIdBigInt.toString(),
        reason: params.comments ?? null,
        oldValues: params.fromStatus ? { status: params.fromStatus } : undefined,
        newValues: {
          status: params.toStatus,
          action: params.action,
          ...(params.metadata ?? {}),
        } as any,
      },
    });

    return {
      id: entry.id.toString(),
      transferId: entry.transferId.toString(),
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      action: entry.action,
      actorEmployeeId: entry.actorEmployeeId ? entry.actorEmployeeId.toString() : null,
      actorEmployeeName: entry.actorEmployee
        ? `${entry.actorEmployee.firstName} ${entry.actorEmployee.lastName}`.trim()
        : null,
      comments: entry.comments,
      metadata: (entry.metadata as Record<string, unknown>) ?? null,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  /**
   * Retrieve complete chronological status history for a transfer
   */
  async getTransferTimeline(
    transferId: bigint | string,
    tx?: Prisma.TransactionClient
  ): Promise<TransferStatusHistoryDTO[]> {
    const client = tx ?? prisma;
    const rows = await (client as any).inventoryTransferStatusHistory.findMany({
      where: { transferId: BigInt(transferId) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        actorEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    return rows.map((entry: any) => ({
      id: entry.id.toString(),
      transferId: entry.transferId.toString(),
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      action: entry.action,
      actorEmployeeId: entry.actorEmployeeId ? entry.actorEmployeeId.toString() : null,
      actorEmployeeName: entry.actorEmployee
        ? `${entry.actorEmployee.firstName} ${entry.actorEmployee.lastName}`.trim()
        : null,
      comments: entry.comments,
      metadata: (entry.metadata as Record<string, unknown>) ?? null,
      createdAt: entry.createdAt.toISOString(),
    }));
  }
}

export const transferAuditService = new TransferAuditService();

