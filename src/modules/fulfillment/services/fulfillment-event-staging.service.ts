/**
 * Fulfillment Asynchronous Event Staging & Dead-Letter Queue Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T081
 * @module modules/fulfillment/services/fulfillment-event-staging.service
 */

import { prisma } from '@/lib/db/prisma';

export interface StagedEventRecord {
  id: string;
  externalEventId: string;
  eventType: string;
  status: string;
  processingError?: string | null;
  receivedAt: string;
}

export class FulfillmentEventStagingService {
  /**
   * Stages an event for asynchronous processing with idempotency
   */
  async stageEvent(params: {
    companyId: string;
    eventId: string;
    eventType: string;
    payload: any;
    externalSystem?: string;
  }) {
    const companyIdBig = BigInt(params.companyId);
    const externalSystem = params.externalSystem || 'FLEETBASE';

    return await prisma.externalDeliveryEvent.upsert({
      where: {
        externalSystem_externalEventId: {
          externalSystem,
          externalEventId: params.eventId,
        },
      },
      update: {
        rawPayload: params.payload,
        status: 'RECEIVED',
      },
      create: {
        companyId: companyIdBig,
        externalSystem,
        externalEventId: params.eventId,
        eventType: params.eventType,
        status: 'RECEIVED',
        rawPayload: params.payload,
      },
    });
  }

  /**
   * Retries a failed or dead-letter staged event
   */
  async retryEvent(eventId: string) {
    const eventIdBig = BigInt(eventId);

    const event = await prisma.externalDeliveryEvent.findUnique({
      where: { id: eventIdBig },
    });

    if (!event) {
      throw new Error(`Staged event #${eventId} not found.`);
    }

    return await prisma.externalDeliveryEvent.update({
      where: { id: eventIdBig },
      data: {
        status: 'RECEIVED',
        processingError: null,
      },
    });
  }

  /**
   * Marks an event permanently moved to DEAD_LETTER after max retries
   */
  async markDeadLetter(eventId: string, errorReason: string) {
    return await prisma.externalDeliveryEvent.update({
      where: { id: BigInt(eventId) },
      data: {
        status: 'DEAD_LETTER',
        processingError: errorReason,
        processedAt: new Date(),
      },
    });
  }

  /**
   * Lists events currently residing in the DEAD_LETTER or FAILED queue
   */
  async listDeadLetterEvents(companyId: string): Promise<StagedEventRecord[]> {
    const events = await prisma.externalDeliveryEvent.findMany({
      where: {
        companyId: BigInt(companyId),
        status: { in: ['DEAD_LETTER', 'FAILED', 'UNMATCHED'] },
      },
      orderBy: { receivedAt: 'desc' },
      take: 50,
    });

    return events.map((e) => ({
      id: e.id.toString(),
      externalEventId: e.externalEventId,
      eventType: e.eventType,
      status: e.status,
      processingError: e.processingError,
      receivedAt: e.receivedAt.toISOString(),
    }));
  }
}

export const fulfillmentEventStagingService = new FulfillmentEventStagingService();
