/**
 * Transactional Outbox Domain Event Publisher for Inventory Transfers
 * Feature: 011-inventory-transfers (Phase 14: T080)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';

export type TransferDomainEventType =
  | 'transfer.submitted'
  | 'transfer.approved'
  | 'transfer.rejected'
  | 'transfer.cancelled'
  | 'transfer.picking_completed'
  | 'transfer.dispatched'
  | 'transfer.received'
  | 'transfer.exception_opened'
  | 'transfer.exception_resolved'
  | 'transfer.completed';

export interface TransferDomainEventPayload {
  eventType: TransferDomainEventType;
  companyId: string | bigint;
  transferId: string | bigint;
  transferNumber: string;
  actorEmployeeId?: string | bigint | null;
  occurredAt?: string;
  data: Record<string, unknown>;
}

export class TransferEventsPublisher {
  /**
   * Publishes a transfer domain event atomically inside the active Prisma transaction
   * (persisting into SecurityAuditLog as the durable transactional outbox record).
   */
  async publish(
    event: TransferDomainEventPayload,
    externalTx?: Prisma.TransactionClient
  ) {
    const db = externalTx ?? prisma;
    const occurredAt = event.occurredAt ?? new Date().toISOString();

    const record = await db.securityAuditLog.create({
      data: {
        actorEmployeeId: event.actorEmployeeId ? BigInt(event.actorEmployeeId) : null,
        eventType: `OUTBOX_${event.eventType.toUpperCase().replace(/\./g, '_')}`,
        targetEntityType: 'INVENTORY_TRANSFER_OUTBOX',
        targetEntityId: event.transferId.toString(),
        reason: `Domain event ${event.eventType} for transfer ${event.transferNumber}`,
        newValues: {
          eventType: event.eventType,
          companyId: event.companyId.toString(),
          transferId: event.transferId.toString(),
          transferNumber: event.transferNumber,
          occurredAt,
          data: event.data,
        } as any,
      },
    });

    return {
      outboxId: record.id.toString(),
      eventType: event.eventType,
      occurredAt,
    };
  }
}

export const transferEventsPublisher = new TransferEventsPublisher();

