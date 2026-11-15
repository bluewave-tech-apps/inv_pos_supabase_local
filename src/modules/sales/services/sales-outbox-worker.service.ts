/**
 * Transactional Outbox Worker Service for Sales & POS Domain Events
 * Uses PostgreSQL FOR UPDATE SKIP LOCKED, idempotency checks, and exponential backoff.
 * Feature: 016-sales-management (T069)
 */

import { prisma } from '@/lib/db/prisma';
import { eventBus } from '@/lib/events/event-bus';
import type { AppDomainEvent } from '@/lib/events/domain-events';

export interface OutboxWorkerBatchResult {
  claimed: number;
  published: number;
  retried: number;
  deadLettered: number;
  publishedIds: string[];
}

export class SalesOutboxWorkerService {
  private readonly maxRetries = 5;
  private readonly baseBackoffSeconds = 15;

  /**
   * Computes exponential backoff delay in seconds: 15s, 30s, 60s, 120s, 240s
   */
  public computeBackoffSeconds(retryCount: number): number {
    return this.baseBackoffSeconds * Math.pow(2, Math.max(0, retryCount));
  }

  /**
   * Atomically claim and publish a batch of pending or retry-eligible Sales/POS outbox events.
   */
  async processPendingBatch(params?: {
    batchSize?: number;
    eventPrefix?: string;
    ignoreBackoff?: boolean;
  }): Promise<OutboxWorkerBatchResult> {
    const batchSize = params?.batchSize ?? 25;
    const explicitPrefix = params?.eventPrefix;
    const ignoreBackoff = params?.ignoreBackoff ?? false;

    const claimedRows = await prisma.$transaction(async (tx) => {
      const candidates = explicitPrefix
        ? await tx.$queryRaw<
            Array<{
              id: string;
              event_type: string;
              aggregate_type: string;
              aggregate_id: string;
              payload: unknown;
              retry_count: number;
              created_at: Date;
            }>
          >`
            SELECT id, event_type, aggregate_type, aggregate_id, payload, retry_count, created_at
            FROM public.event_outbox
            WHERE (
                status = 'PENDING'::"OutboxStatus"
                OR (
                  status = 'FAILED'::"OutboxStatus"
                  AND retry_count < ${this.maxRetries}
                  AND (
                    ${ignoreBackoff}::boolean = true
                    OR updated_at <= now() - ((15 * power(2, retry_count)) * interval '1 second')
                  )
                )
              )
              AND event_type LIKE ${`${explicitPrefix}%`}
            ORDER BY created_at ASC
            LIMIT ${batchSize}
            FOR UPDATE SKIP LOCKED
          `
        : await tx.$queryRaw<
            Array<{
              id: string;
              event_type: string;
              aggregate_type: string;
              aggregate_id: string;
              payload: unknown;
              retry_count: number;
              created_at: Date;
            }>
          >`
            SELECT id, event_type, aggregate_type, aggregate_id, payload, retry_count, created_at
            FROM public.event_outbox
            WHERE (
                status = 'PENDING'::"OutboxStatus"
                OR (
                  status = 'FAILED'::"OutboxStatus"
                  AND retry_count < ${this.maxRetries}
                  AND (
                    ${ignoreBackoff}::boolean = true
                    OR updated_at <= now() - ((15 * power(2, retry_count)) * interval '1 second')
                  )
                )
              )
              AND (event_type LIKE 'sales.%' OR event_type LIKE 'pos.%')
            ORDER BY created_at ASC
            LIMIT ${batchSize}
            FOR UPDATE SKIP LOCKED
          `;

      if (candidates.length === 0) {
        return [];
      }

      const ids = candidates.map((c) => c.id);
      await tx.eventOutbox.updateMany({
        where: { id: { in: ids } },
        data: { status: 'PROCESSING' },
      });

      return candidates;
    });

    const result: OutboxWorkerBatchResult = {
      claimed: claimedRows.length,
      published: 0,
      retried: 0,
      deadLettered: 0,
      publishedIds: [],
    };

    for (const row of claimedRows) {
      try {
        // Idempotent guard: ensure record isn't already marked PUBLISHED
        const current = await prisma.eventOutbox.findUnique({
          where: { id: row.id },
          select: { status: true },
        });
        if (!current || current.status === 'PUBLISHED') {
          continue;
        }

        const event: AppDomainEvent = {
          id: row.id,
          eventType: row.event_type as AppDomainEvent['eventType'],
          aggregateType: row.aggregate_type,
          aggregateId: row.aggregate_id,
          timestamp: new Date(row.created_at).toISOString(),
          payload: row.payload as any,
        } as AppDomainEvent;

        await eventBus.publish(event);

        await prisma.eventOutbox.update({
          where: { id: row.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            error: null,
          },
        });

        result.published += 1;
        result.publishedIds.push(row.id);
      } catch (err: unknown) {
        const nextRetry = row.retry_count + 1;
        const message = err instanceof Error ? err.message : String(err);

        await prisma.eventOutbox.update({
          where: { id: row.id },
          data: {
            status: 'FAILED',
            retryCount: nextRetry,
            error: message,
          },
        });

        if (nextRetry >= this.maxRetries) {
          result.deadLettered += 1;
        } else {
          result.retried += 1;
        }
      }
    }

    return result;
  }
}

export const salesOutboxWorkerService = new SalesOutboxWorkerService();
