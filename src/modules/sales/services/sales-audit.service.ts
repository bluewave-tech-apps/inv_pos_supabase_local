/**
 * Sales Audit & Transactional Outbox Service (T018)
 * Feature: 016-sales-management
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { AppDomainEvent } from '@/lib/events/domain-events';
import { stageEventInOutbox } from '@/lib/events/outbox';

export type SalesAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'CONFIRM'
  | 'APPROVE'
  | 'CANCEL'
  | 'PICK'
  | 'PACK'
  | 'DISPATCH'
  | 'ISSUE'
  | 'VOID'
  | 'ALLOCATE_PAYMENT'
  | 'CREDIT_OVERRIDE';

export interface SalesAuditRecordInput {
  companyId: bigint | string;
  entityName: string;
  entityId: bigint | string;
  action: SalesAuditAction;
  employeeId?: bigint | string | null;
  previousState?: Record<string, unknown> | null;
  newState: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  domainEvent?: AppDomainEvent;
}

export class SalesAuditService {
  /**
   * Appends an immutable audit record to `sales_audit_logs` and stages
   * an optional transactional domain event into `event_outbox`.
   */
  async recordInTx(
    tx: Prisma.TransactionClient,
    input: SalesAuditRecordInput
  ): Promise<{ auditId: string }> {
    const companyId = BigInt(String(input.companyId));
    const entityId = BigInt(String(input.entityId));
    const employeeId =
      input.employeeId !== undefined && input.employeeId !== null
        ? BigInt(String(input.employeeId))
        : null;

    const row = await tx.salesAuditLog.create({
      data: {
        companyId,
        entityName: input.entityName,
        entityId,
        action: input.action,
        employeeId,
        previousState: (input.previousState ?? undefined) as Prisma.InputJsonValue | undefined,
        newState: input.newState as Prisma.InputJsonValue,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });

    if (input.domainEvent) {
      await stageEventInOutbox(input.domainEvent, tx);
    }

    return { auditId: row.id.toString() };
  }

  async record(input: SalesAuditRecordInput): Promise<{ auditId: string }> {
    return prisma.$transaction((tx) => this.recordInTx(tx, input));
  }

  async listEntityLogs(entityName: string, entityId: string | bigint, limit = 50) {
    const logs = await prisma.salesAuditLog.findMany({
      where: {
        entityName,
        entityId: BigInt(String(entityId)),
      },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return logs.map((log) => ({
      id: log.id.toString(),
      entityName: log.entityName,
      entityId: log.entityId.toString(),
      action: log.action,
      employee: log.employee
        ? {
            id: log.employee.id.toString(),
            fullName: `${log.employee.firstName} ${log.employee.lastName}`.trim(),
            code: log.employee.employeeNumber,
          }
        : null,
      previousState: log.previousState,
      newState: log.newState,
      createdAt: log.createdAt.toISOString(),
    }));
  }
}

export const salesAuditService = new SalesAuditService();
