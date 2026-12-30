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
import { fleetbaseSyncService } from './fleetbase-sync.service';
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

    const secret = params.webhookSecret || process.env.FLEETBASE_WEBHOOK_SECRET;

    // 1. Fail-closed HMAC signature verification BEFORE parsing untrusted JSON
    if (!secret || !params.signatureHeader) {
      throw new Error('UNAUTHORIZED_WEBHOOK: Missing Fleetbase webhook secret or signature.');
    }

    const isValid = this.verifyHmacSignature(rawBodyString, params.signatureHeader, secret);
    if (!isValid) {
      throw new Error('UNAUTHORIZED_WEBHOOK: Invalid Fleetbase webhook signature.');
    }

    const parsedJson =
      typeof params.rawPayload === 'string'
        ? JSON.parse(params.rawPayload)
        : params.rawPayload;

    const payload: FleetbaseWebhookPayload = FleetbaseWebhookPayloadSchema.parse(parsedJson);

    // Optional replay freshness check when timestamp is included in webhook payload
    const rawTs = (parsedJson as Record<string, unknown>)?.created_at ??
      (parsedJson as Record<string, unknown>)?.timestamp;
    if (typeof rawTs === 'string' || typeof rawTs === 'number') {
      const eventMs =
        typeof rawTs === 'number'
          ? (rawTs < 1e12 ? rawTs * 1000 : rawTs)
          : Date.parse(rawTs);
      if (Number.isFinite(eventMs) && Math.abs(Date.now() - eventMs) > 5 * 60 * 1000) {
        throw new Error('UNAUTHORIZED_WEBHOOK: Webhook timestamp outside acceptable freshness window.');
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

    // 3. Resolve shipment and authoritative tenant companyId before recording
    const fleetbaseOrderId = payload.data.id;
    const metaShipmentId =
      payload.data.meta && typeof payload.data.meta.shipmentId === 'string'
        ? payload.data.meta.shipmentId
        : payload.data.meta && typeof payload.data.meta.shipmentId === 'number'
          ? String(payload.data.meta.shipmentId)
          : null;

    const orLookup: Array<Record<string, any>> = [{ fleetbaseOrderId }];
    if (payload.data.public_id) {
      orLookup.push({ fleetbaseOrderId: payload.data.public_id });
    }
    if (metaShipmentId && /^\d+$/.test(metaShipmentId)) {
      orLookup.push({ id: BigInt(metaShipmentId) });
    }

    const shipment = await prisma.shipment.findFirst({
      where: {
        ...(orLookup.length > 1 ? { OR: orLookup } : { fleetbaseOrderId }),
        ...(params.companyId ? { companyId: BigInt(params.companyId) } : {}),
      },
      include: { fulfillment: true },
    });

    const companyIdBig = shipment?.companyId ?? (params.companyId ? BigInt(params.companyId) : null);
    if (!companyIdBig) {
      return {
        success: false,
        isDuplicate: false,
        unmatched: true,
        message: `No shipment or tenant found for Fleetbase Order #${fleetbaseOrderId}`,
      };
    }

    // 4. Record event in external_delivery_events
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

    // 5. Reconcile webhook event into Shipment & Fulfillment (respects requireDeliveryReview, ZERO stock side effects)
    const reconcileResult = await fleetbaseSyncService.reconcileOrderToShipment({
      companyId: companyIdBig,
      shipment,
      fleetbaseOrder: payload.data,
      webhookEvent: payload.event,
      externalEventId: payload.id,
      source: 'WEBHOOK',
    });

    await prisma.externalDeliveryEvent.update({
      where: { id: recordedEvent.id },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
      },
    });

    return {
      success: true,
      isDuplicate: false,
      eventId: payload.id,
      mappedStatus: reconcileResult.mappedStatus,
      trackingNumber: reconcileResult.trackingNumber,
      completed: reconcileResult.completed,
    };
  }
}

export const fleetbaseWebhookService = new FleetbaseWebhookService();
