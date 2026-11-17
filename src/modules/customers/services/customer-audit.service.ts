/**
 * Customer Audit, Security Audit & PII-Minimized EventOutbox Service
 * Feature: 018-customer-management (T016, T044)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { AppDomainEvent } from '@/lib/events/domain-events';
import { stageEventInOutbox } from '@/lib/events/outbox';

export interface CustomerAuditRecordInput {
  companyId: bigint | string;
  customerId?: bigint | string | null;
  entityType: string;
  entityId: string | bigint;
  action: string;
  actorEmployeeId?: bigint | string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
  recordSecurityAudit?: boolean;
  domainEvent?: AppDomainEvent;
}

const PII_KEYS = new Set([
  'phone',
  'normalizedPhone',
  'email',
  'normalizedEmail',
  'nationalId',
  'dateOfBirth',
  'recipientPhone',
  'street',
  'buildingNumber',
  'apartmentNumber',
]);

function redactPii(
  obj: Record<string, unknown> | null | undefined
): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (PII_KEYS.has(key)) {
      result[key] = val ? '[REDACTED]' : null;
    } else {
      result[key] = val;
    }
  }
  return result;
}

export class CustomerAuditService {
  async recordInTx(
    tx: Prisma.TransactionClient,
    input: CustomerAuditRecordInput
  ): Promise<{ auditId: string }> {
    const companyId = BigInt(String(input.companyId));
    const customerId =
      input.customerId !== undefined && input.customerId !== null
        ? BigInt(String(input.customerId))
        : null;
    const actorEmployeeId =
      input.actorEmployeeId !== undefined && input.actorEmployeeId !== null
        ? BigInt(String(input.actorEmployeeId))
        : null;

    const safeOld = redactPii(input.oldValues);
    const safeNew = redactPii(input.newValues);

    const log = await tx.customerAuditLog.create({
      data: {
        companyId,
        customerId,
        entityType: input.entityType,
        entityId: String(input.entityId),
        action: input.action,
        actorEmployeeId,
        oldValues: (safeOld ?? undefined) as Prisma.InputJsonValue | undefined,
        newValues: (safeNew ?? undefined) as Prisma.InputJsonValue | undefined,
        reason: input.reason ?? null,
      },
    });

    if (input.recordSecurityAudit) {
      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId,
          eventType: `CUSTOMER_${input.action}`,
          targetEntityType: input.entityType,
          targetEntityId: String(input.entityId),
          oldValues: (safeOld ?? undefined) as Prisma.InputJsonValue | undefined,
          newValues: (safeNew ?? undefined) as Prisma.InputJsonValue | undefined,
          reason: input.reason ?? null,
        },
      });
    }

    if (input.domainEvent) {
      await stageEventInOutbox(input.domainEvent, tx);
    }

    return { auditId: log.id.toString() };
  }

  async record(input: CustomerAuditRecordInput): Promise<{ auditId: string }> {
    return prisma.$transaction((tx) => this.recordInTx(tx, input));
  }

  /**
   * Non-blocking event staging helper so analytics/notifications failures never break POS checkout.
   */
  async stageDomainEventNonBlocking(event: AppDomainEvent): Promise<void> {
    try {
      await stageEventInOutbox(event, prisma);
    } catch (err) {
      console.warn('[CustomerAuditService] Non-blocking event staging failed:', err);
    }
  }
}

export const customerAuditService = new CustomerAuditService();
