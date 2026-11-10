/**
 * Transaction Audit Logging Service
 * Records immutable audit entries for financial, POS, sales, return, and inventory events
 * Feature: 010-transactions-management (T003)
 * @module modules/transactions/services/transaction-audit.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';

export interface LogTransactionEventInput {
  actorEmployeeId?: string | bigint | null;
  actorAuthId?: string | null;
  eventType: string;
  targetEntityType: string;
  targetEntityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class TransactionAuditService {
  /**
   * Write an immutable security & transaction audit log record
   * Supports running inside an active Prisma transaction client (`tx`) or standalone
   */
  async logEvent(
    input: LogTransactionEventInput,
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const actorEmpId = input.actorEmployeeId
      ? BigInt(input.actorEmployeeId)
      : null;

    return await client.securityAuditLog.create({
      data: {
        actorAuthId: input.actorAuthId ?? null,
        actorEmployeeId: actorEmpId,
        eventType: input.eventType,
        targetEntityType: input.targetEntityType,
        targetEntityId: input.targetEntityId,
        oldValues: (input.oldValues as Prisma.InputJsonValue) ?? undefined,
        newValues: (input.newValues as Prisma.InputJsonValue) ?? undefined,
        reason: input.reason ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  }

  /**
   * Enforce Separation of Duties (SoD): creator cannot approve their own submission
   */
  enforceSeparationOfDuties(params: {
    creatorEmployeeId: string | bigint | null | undefined;
    approverEmployeeId: string | bigint | null | undefined;
    documentType: string;
    documentNumber?: string;
    allowSelfApproval?: boolean;
  }): void {
    if (params.allowSelfApproval) {
      return;
    }
    if (!params.creatorEmployeeId || !params.approverEmployeeId) {
      return;
    }
    if (BigInt(params.creatorEmployeeId) === BigInt(params.approverEmployeeId)) {
      throw new Error(
        `Separation of Duties violation: Employee #${params.approverEmployeeId.toString()} cannot approve their own ${params.documentType}${params.documentNumber ? ` (${params.documentNumber})` : ''}.`
      );
    }
  }

  /**
   * Retrieve chronological audit trail for a specific transaction/document entity
   */
  async getEntityAuditTrail(targetEntityType: string, targetEntityId: string) {
    const logs = await prisma.securityAuditLog.findMany({
      where: {
        targetEntityType,
        targetEntityId,
      },
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return logs.map((log) => ({
      id: log.id.toString(),
      eventType: log.eventType,
      targetEntityType: log.targetEntityType,
      targetEntityId: log.targetEntityId,
      oldValues: log.oldValues,
      newValues: log.newValues,
      reason: log.reason,
      createdAt: log.createdAt.toISOString(),
      actor: log.actorEmployee
        ? {
            id: log.actorEmployee.id.toString(),
            name: `${log.actorEmployee.firstName} ${log.actorEmployee.lastName}`.trim(),
            employeeNumber: log.actorEmployee.employeeNumber,
          }
        : null,
    }));
  }
}

export const transactionAuditService = new TransactionAuditService();

