/**
 * Delivery Proof of Delivery (POD) & Cancellation Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T054
 * @module modules/fulfillment/services/delivery-pod.service
 */

import { prisma } from '@/lib/db/prisma';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import {
  SubmitProofOfDeliverySchema,
  RecordDeliveryFailureSchema,
  CancelShipmentSchema,
  SubmitProofOfDeliveryRequest,
  RecordDeliveryFailureRequest,
  CancelShipmentRequest,
} from '../schemas/delivery-pod-review.schema';
import { Decimal } from 'decimal.js';
import { createClient } from '@supabase/supabase-js';

const BUCKET_NAME = 'pod-documents';

export class DeliveryPodService {
  /**
   * Submits Proof of Delivery according to company configuration
   * Enforces enabled proofs (name, signature, photo, otp)
   * Enforces Delivery Review transition if enabled
   */
  async submitProofOfDelivery(
    input: SubmitProofOfDeliveryRequest,
    actorEmployeeId?: string
  ) {
    const validated = SubmitProofOfDeliverySchema.parse(input);
    const shipmentIdBig = BigInt(validated.shipmentId);
    const companyIdBig = BigInt(validated.companyId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    if (shipment.status === 'CANCELLED') {
      throw new Error(`Cannot submit POD for cancelled shipment.`);
    }

    // 1. Fetch effective FulfillmentConfiguration for company/branch/warehouse
    const config = await prisma.fulfillmentConfiguration.findFirst({
      where: {
        companyId: companyIdBig,
        OR: [
          { warehouseId: shipment.fulfillment.warehouseId },
          { branchId: shipment.branchId },
          { warehouseId: null, branchId: null },
        ],
      },
      orderBy: { id: 'desc' },
    });

    // 2. Validate required POD proofs based on policy
    if (config) {
      if (config.podRequireRecipientName && (!validated.recipientName || !validated.recipientName.trim())) {
        throw new Error('Recipient Name is required by company Proof of Delivery policy.');
      }
      if (config.podRequireSignature && !validated.signatureAssetUrl) {
        throw new Error('Signature is required by company Proof of Delivery policy.');
      }
      if (config.podRequirePhoto && !validated.photoAssetUrl) {
        throw new Error('Delivery photo is required by company Proof of Delivery policy.');
      }
      if (config.podRequireOtp && (!validated.otpCode || !validated.otpCode.trim())) {
        throw new Error('OTP Code is required by company Proof of Delivery policy.');
      }
    }

    // 3. Determine next status: AWAITING_REVIEW if review is required, otherwise DELIVERED
    const requiresReview = config?.requireDeliveryReview ?? false;
    const targetStatus = requiresReview ? 'AWAITING_REVIEW' : 'DELIVERED';

    return await prisma.$transaction(async (tx) => {
      // Upsert POD record
      const pod = await tx.proofOfDelivery.upsert({
        where: { shipmentId: shipmentIdBig },
        update: {
          recipientName: validated.recipientName,
          signatureAssetUrl: validated.signatureAssetUrl,
          photoAssetUrl: validated.photoAssetUrl,
          otpCode: validated.otpCode,
          isOtpVerified: !!validated.otpCode,
          isManualConfirmed: validated.isManualConfirmed,
          confirmedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          deliveryLatitude: validated.deliveryLatitude
            ? (new Decimal(validated.deliveryLatitude).toString() as any)
            : null,
          deliveryLongitude: validated.deliveryLongitude
            ? (new Decimal(validated.deliveryLongitude).toString() as any)
            : null,
          deliveryNotes: validated.deliveryNotes,
          recordedAt: new Date(),
        },
        create: {
          shipmentId: shipmentIdBig,
          recipientName: validated.recipientName,
          signatureAssetUrl: validated.signatureAssetUrl,
          photoAssetUrl: validated.photoAssetUrl,
          otpCode: validated.otpCode,
          isOtpVerified: !!validated.otpCode,
          isManualConfirmed: validated.isManualConfirmed,
          confirmedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          deliveryLatitude: validated.deliveryLatitude
            ? (new Decimal(validated.deliveryLatitude).toString() as any)
            : null,
          deliveryLongitude: validated.deliveryLongitude
            ? (new Decimal(validated.deliveryLongitude).toString() as any)
            : null,
          deliveryNotes: validated.deliveryNotes,
        },
      });

      // Update shipment status
      const updatedShipment = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: targetStatus,
          deliveredAt: targetStatus === 'DELIVERED' ? new Date() : null,
        },
      });

      // If review is not required, mark fulfillment completed
      if (targetStatus === 'DELIVERED') {
        await tx.fulfillment.update({
          where: { id: shipment.fulfillmentId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
          },
        });

        await fulfillmentAuditService.logFulfillmentStatusChange(
          {
            companyId: companyIdBig,
            fulfillmentId: shipment.fulfillmentId,
            previousStatus: shipment.fulfillment.status,
            newStatus: 'COMPLETED',
            changedByEmployeeId: actorEmployeeId ?? null,
            operationType: 'SUBMIT_POD',
            reason: 'Delivered with verified Proof of Delivery',
          },
          tx
        );
      }

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: targetStatus,
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: requiresReview
            ? 'POD submitted; awaiting manager review'
            : 'POD verified; delivery completed',
        },
        tx
      );

      return { pod, shipment: updatedShipment };
    });
  }

  /**
   * Records a failed delivery attempt with operational exception
   */
  async recordDeliveryFailure(
    input: RecordDeliveryFailureRequest,
    actorEmployeeId?: string
  ) {
    const validated = RecordDeliveryFailureSchema.parse(input);
    const shipmentIdBig = BigInt(validated.shipmentId);
    const companyIdBig = BigInt(validated.companyId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    return await prisma.$transaction(async (tx) => {
      const updatedShipment = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: 'DELIVERY_FAILED',
          notes: `Failure [${validated.failureReasonCode}]: ${validated.notes}`,
        },
      });

      // Create a recorded fulfillment exception
      await tx.fulfillmentException.create({
        data: {
          companyId: companyIdBig,
          fulfillmentId: shipment.fulfillmentId,
          exceptionType: 'DELIVERY_FAILED',
          severity: 'HIGH',
          status: 'OPEN',
          reportedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          description: `Delivery attempt failed for Shipment #${shipment.shipmentNumber}. Reason: ${validated.failureReasonCode} - ${validated.notes}`,
        },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: 'DELIVERY_FAILED',
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: `Delivery failure recorded: ${validated.failureReasonCode}`,
        },
        tx
      );

      return updatedShipment;
    });
  }

  /**
   * Generates a signed, time-limited URL for private POD document media
   */
  async generateSignedMediaUrl(storagePath: string, expiresInSeconds: number = 3600) {
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return { signedUrl: `/storage/mock/${storagePath}` };
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(storagePath, expiresInSeconds);

    if (error) {
      throw new Error(`Failed to generate signed URL: ${error.message}`);
    }

    return { signedUrl: data.signedUrl };
  }

  /**
   * Cancels a shipment
   * Strictly BLOCKS cancellation if shipment is DISPATCHED, IN_TRANSIT, or DELIVERED
   */
  async cancelShipment(input: CancelShipmentRequest, actorEmployeeId?: string) {
    const validated = CancelShipmentSchema.parse(input);
    const shipmentIdBig = BigInt(validated.shipmentId);
    const companyIdBig = BigInt(validated.companyId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    // Post-dispatch cancellation guard
    if (
      shipment.status === 'DISPATCHED' ||
      shipment.status === 'IN_TRANSIT' ||
      shipment.status === 'DELIVERED'
    ) {
      throw new Error(
        `Cannot cancel shipment #${shipment.shipmentNumber} once ${shipment.status}. Use standard return or inventory reversal workflow.`
      );
    }

    return await prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: 'CANCELLED',
          notes: `Cancelled: ${validated.cancellationReason}`,
        },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: 'CANCELLED',
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: validated.cancellationReason,
        },
        tx
      );

      return updated;
    });
  }
}

export const deliveryPodService = new DeliveryPodService();
