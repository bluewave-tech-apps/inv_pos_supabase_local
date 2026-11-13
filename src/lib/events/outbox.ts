import { prisma } from '../db/prisma'
import { eventBus } from './event-bus'
import { AppDomainEvent } from './domain-events'
import { Prisma } from '@/generated/prisma/client'

/**
 * Record a domain event inside an existing Prisma transaction or client
 */
export async function stageEventInOutbox(
  event: AppDomainEvent,
  tx: Prisma.TransactionClient = prisma,
) {
  return tx.eventOutbox.create({
    data: {
      id: event.id,
      eventType: event.eventType,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload as Prisma.InputJsonValue,
      status: 'PENDING',
    },
  })
}

/**
 * Process pending outbox events, publish to event bus, and update status
 */
export async function processOutboxQueue(batchSize = 25) {
  const pendingEvents = await prisma.eventOutbox.findMany({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    take: batchSize,
  })

  for (const record of pendingEvents) {
    try {
      await prisma.eventOutbox.update({
        where: { id: record.id },
        data: { status: 'PROCESSING' },
      })

      const domainEvent = {
        id: record.id,
        eventType: record.eventType as AppDomainEvent['eventType'],
        aggregateType: record.aggregateType,
        aggregateId: record.aggregateId,
        timestamp: record.createdAt.toISOString(),
        payload: record.payload as any,
      } as AppDomainEvent

      await eventBus.publish(domainEvent)

      await prisma.eventOutbox.update({
        where: { id: record.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      })
    } catch (err: any) {
      console.error(`[Outbox] Failed processing event ${record.id}:`, err)
      await prisma.eventOutbox.update({
        where: { id: record.id },
        data: {
          status: 'FAILED',
          retryCount: { increment: 1 },
          error: err?.message || String(err),
        },
      })
    }
  }

  return pendingEvents.length
}
