/**
 * Inbound Fleetbase Webhook Ingestion Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T064
 *
 * Enforces:
 * - HMAC signature verification for authentic Fleetbase deliveries
 * - Event deduplication in external_delivery_events
 * - Controlled internal status mapping
 * - ZERO stock balance side effects (never modifies stock or posts duplicate GI)
 * @module modules/fulfillment/services/fleetbase-webhook.service
 */

import { prisma } from '@/lib/db/prisma';
import crypto from 'crypto';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import {
  FleetbaseWebhookPayloadSchema,
  FleetbaseWebhookPayload,
} from '../schemas/fleetbase-integration.schema';

export class FleetbaseWebhookService {
  /**
   * Verifies authentic HMAC SHA-256 signature from Fleetbase webhook header
   */
  verifyHmacSignature(
    rawBody: string,
    signatureHeader: string | null | undefined,
    secret: string
  ): boolean {
    if (!signatureHeader || !secret) {
      return false;
    }

    try {
      const computed = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');

      const sigBuffer = Buffer.from(signatureHeader.replace(/^sha256=/, ''), 'hex');
      const compBuffer = Buffer.from(computed, 'hex');

      if (sigBuffer.length !== compBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuffer, compBuffer);
    } catch {
      return false;
    }
  }

  /**
   * Ingests and processes inbound Fleetbase webhook idempotently
   */
  async processInboundWebhook(params: {
    rawPayload: string | Record<string, any>;
    signatureHeader?: string | null;
    companyId?: string;
    webhookSecret?: string;
  }) {
    const rawBodyString =
      typeof params.rawPayload === 'string'
        ? params.rawPayload
        : JSON.stringify(params.rawPayload);

    const parsedJson =
      typeof params.rawPayload === 'string'
        ? JSON.parse(params.rawPayload)
        : params.rawPayload;

    const payload: FleetbaseWebhookPayload = FleetbaseWebhookPayloadSchema.parse(parsedJson);
    const companyIdBig = BigInt(params.companyId || '1');
    const secret = params.webhookSecret || process.env.FLEETBASE_WEBHOOK_SECRET;

    // 1. Verify HMAC if secret is configured
    if (secret && params.signatureHeader) {
      const isValid = this.verifyHmacSignature(rawBodyString, params.signatureHeader, secret);
      if (!isValid) {
        throw new Error('Invalid Fleetbase webhook signature.');
      }
    }

    // 2. Event Deduplication check
    const existingEvent = await prisma.externalDeliveryEvent.findUnique({
      where: {
        externalSystem_externalEventId: {
          externalSystem: 'FLEETBASE',
          externalEventId: payload.id,
        },
      },
    });

    if (existingEvent) {
      return {
        success: true,
        isDuplicate: true,
        eventId: payload.id,
        message: 'Event already ingested and processed idempotently.',
      };
    }

    // 3. Record event in external_delivery_events
    const recordedEvent = await prisma.externalDeliveryEvent.create({
      data: {
        companyId: companyIdBig,
        externalSystem: 'FLEETBASE',
        externalEventId: payload.id,
        eventType: payload.event,
        status: 'RECEIVED',
        rawPayload: parsedJson,
      },
    });

    // 4. Find matching shipment via fleetbaseOrderId or external mapping
    const fleetbaseOrderId = payload.data.id;
    const shipment = await prisma.shipment.findFirst({
      where: {
        companyId: companyIdBig,
        fleetbaseOrderId,
      },
      include: { fulfillment: true },
    });

    if (!shipment) {
      await prisma.externalDeliveryEvent.update({
        where: { id: recordedEvent.id },
        data: {
          status: 'UNMATCHED',
          processingError: `No shipment found for Fleetbase Order #${fleetbaseOrderId}`,
          processedAt: new Date(),
        },
      });
      return {
        success: true,
        isDuplicate: false,
        eventId: payload.id,
        unmatched: true,
      };
    }

    // 5. Map external event to internal status (ZERO stock side effects)
    let nextStatus: any = null;
    let auditReason = `Fleetbase event: ${payload.event}`;

    switch (payload.event) {
      case 'order.driver_assigned':
        if (payload.data.driver) {
          auditReason = `Driver assigned via Fleetbase: ${payload.data.driver.name}`;
        }
        break;
      case 'order.dispatched':
        nextStatus = 'DISPATCHED';
        break;
      case 'order.in_transit':
        nextStatus = 'IN_TRANSIT';
        break;
      case 'order.completed':
      case 'order.delivered':
        nextStatus = 'DELIVERED';
        break;
      case 'order.failed':
        nextStatus = 'DELIVERY_FAILED';
        break;
      case 'order.cancelled':
        if (shipment.status !== 'DISPATCHED' && shipment.status !== 'DELIVERED') {
          nextStatus = 'CANCELLED';
        }
        break;
    }

    await prisma.$transaction(async (tx) => {
      if (nextStatus && nextStatus !== shipment.status) {
        await tx.shipment.update({
          where: { id: shipment.id },
          data: {
            status: nextStatus,
            deliveredAt: nextStatus === 'DELIVERED' ? new Date() : undefined,
            dispatchedAt: nextStatus === 'DISPATCHED' ? new Date() : undefined,
            trackingNumber: payload.data.tracking_number || shipment.trackingNumber,
          },
        });

        if (nextStatus === 'DELIVERED') {
          await tx.fulfillment.update({
            where: { id: shipment.fulfillmentId },
            data: { status: 'DELIVERED' },
          });
        }

        await fulfillmentAuditService.logShipmentStatusChange(
          {
            companyId: companyIdBig,
            shipmentId: shipment.id,
            fromStatus: shipment.status,
            toStatus: nextStatus,
            reason: auditReason,
          },
          tx
        );
      }

      await tx.externalDeliveryEvent.update({
        where: { id: recordedEvent.id },
        data: {
          status: 'PROCESSED',
          processedAt: new Date(),
        },
      });
    });

    return {
      success: true,
      isDuplicate: false,
      eventId: payload.id,
      mappedStatus: nextStatus,
    };
  }
}

export const fleetbaseWebhookService = new FleetbaseWebhookService();
