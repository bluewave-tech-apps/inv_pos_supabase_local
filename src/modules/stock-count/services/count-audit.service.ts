/**
 * Stock Count Audit Logging Helper Service
 * Feature: 019-stock-count-management (T004)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import type { CountAuditLogDTO, LogCountTransitionParams } from '../types/stock-count.types';

export class CountAuditService {
  /**
   * Record a lifecycle status transition or security event for a stock count session
   */
  async recordStatusChange(
    params: LogCountTransitionParams,
    tx?: Prisma.TransactionClient
  ): Promise<CountAuditLogDTO> {
    const client = tx ?? prisma;
    const actorEmpIdBigInt =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(params.actorEmployeeId)
        : null;

    const actionName = params.action ?? 'STATUS_CHANGE';
    const auditRecord = await client.securityAuditLog.create({
      data: {
        eventType: 'STOCK_COUNT_LIFECYCLE',
        targetEntityType: 'STOCK_COUNT_SESSION',
        targetEntityId: params.sessionId,
        actorEmployeeId: actorEmpIdBigInt,
        reason: params.reason ?? null,
        oldValues: params.fromStatus ? { status: params.fromStatus } : undefined,
        newValues: {
          status: params.toStatus,
          action: actionName,
          notes: params.notes ?? null,
          metadata: (params.metadata as Prisma.InputJsonValue) ?? null,
          timestamp: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
      include: {
        actorEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    const actorRecord = auditRecord as {
      actorEmployee?: { firstName: string; lastName: string } | null;
    };
    const actorName = actorRecord.actorEmployee
      ? `${actorRecord.actorEmployee.firstName} ${actorRecord.actorEmployee.lastName}`.trim()
      : null;

    return {
      id: auditRecord.id.toString(),
      sessionId: params.sessionId,
      fromStatus: params.fromStatus,
      toStatus: params.toStatus,
      action: actionName,
      actorEmployeeId: params.actorEmployeeId ?? null,
      actorName,
      reason: params.reason ?? null,
      notes: params.notes ?? null,
      createdAt: auditRecord.createdAt.toISOString(),
    };
  }

  /**
   * Retrieve timeline of audit events for a session
   */
  async getSessionAuditHistory(sessionId: string): Promise<CountAuditLogDTO[]> {
    const logs = await prisma.securityAuditLog.findMany({
      where: {
        eventType: 'STOCK_COUNT_LIFECYCLE',
        targetEntityType: 'STOCK_COUNT_SESSION',
        targetEntityId: sessionId,
      },
      include: {
        actorEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs.map((log) => {
      const newVals = (log.newValues as Record<string, any>) || {};
      const oldVals = (log.oldValues as Record<string, any>) || {};
      const actorName = log.actorEmployee
        ? `${log.actorEmployee.firstName} ${log.actorEmployee.lastName}`.trim()
        : null;

      return {
        id: log.id.toString(),
        sessionId: log.targetEntityId,
        fromStatus: oldVals.status ?? null,
        toStatus: newVals.status ?? '',
        action: newVals.action ?? 'STATUS_CHANGE',
        actorEmployeeId: log.actorEmployeeId ? log.actorEmployeeId.toString() : null,
        actorName,
        reason: log.reason ?? null,
        notes: newVals.notes ?? null,
        createdAt: log.createdAt.toISOString(),
      };
    });
  }
}

export const countAuditService = new CountAuditService();
