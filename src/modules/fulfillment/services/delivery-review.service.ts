/**
 * Manager Delivery Review Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T054
 * @module modules/fulfillment/services/delivery-review.service
 */

import { prisma } from '@/lib/db/prisma';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import {
  ReviewDeliveryOutcomeSchema,
  ReviewDeliveryOutcomeRequest,
} from '../schemas/delivery-pod-review.schema';

export class DeliveryReviewService {
  /**
   * Reviews a delivered shipment outcome
   * If APPROVED -> updates shipment and fulfillment status to DELIVERED
   * If REJECTED -> requires reason code and notes, transitions shipment to DELIVERY_FAILED, opens an exception
   */
  async reviewDeliveryOutcome(
    input: ReviewDeliveryOutcomeRequest,
    reviewerEmployeeId: string
  ) {
    const validated = ReviewDeliveryOutcomeSchema.parse(input);
    const shipmentIdBig = BigInt(validated.shipmentId);
    const companyIdBig = BigInt(validated.companyId);
    const reviewerEmpIdBig = BigInt(reviewerEmployeeId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true, proofOfDelivery: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    if (shipment.status !== 'AWAITING_REVIEW') {
      throw new Error(
        `Shipment #${shipment.shipmentNumber} is in status ${shipment.status}, not AWAITING_REVIEW.`
      );
    }

    const isApproved = validated.reviewStatus === 'APPROVED';
    const targetStatus = isApproved ? 'DELIVERED' : 'DELIVERY_FAILED';

    return await prisma.$transaction(async (tx) => {
      // 1. Record immutable DeliveryReview entry
      const review = await tx.deliveryReview.create({
        data: {
          shipmentId: shipmentIdBig,
          reviewerEmployeeId: reviewerEmpIdBig,
          reviewStatus: validated.reviewStatus,
          rejectionReasonCode: validated.rejectionReasonCode,
          rejectionNotes: validated.rejectionNotes,
        },
      });

      // 2. Update Shipment status
      const updatedShipment = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: targetStatus,
          deliveredAt: isApproved ? new Date() : null,
        },
      });

      // 3. Update Fulfillment status
      if (isApproved) {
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
            changedByEmployeeId: reviewerEmployeeId,
            operationType: 'DELIVERY_REVIEW_APPROVED',
            reason: 'Delivery review approved by manager',
          },
          tx
        );
      } else {
        // Create an exception on review rejection
        await tx.fulfillmentException.create({
          data: {
            companyId: companyIdBig,
            fulfillmentId: shipment.fulfillmentId,
            exceptionType: 'DELIVERY_FAILED',
            severity: 'HIGH',
            status: 'OPEN',
            reportedByEmployeeId: reviewerEmpIdBig,
            description: `Delivery review rejected for Shipment #${shipment.shipmentNumber}. Reason: ${validated.rejectionReasonCode} - ${validated.rejectionNotes}`,
          },
        });
      }

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: targetStatus,
          changedByEmployeeId: reviewerEmployeeId,
          reason: isApproved
            ? 'Delivery review approved'
            : `Delivery review rejected: ${validated.rejectionReasonCode}`,
        },
        tx
      );

      return { review, shipment: updatedShipment };
    });
  }

  /**
   * Lists shipments pending delivery review
   */
  async listPendingReviews(companyId: string, branchId?: string) {
    const where: any = {
      companyId: BigInt(companyId),
      status: 'AWAITING_REVIEW',
    };

    if (branchId) {
      where.branchId = BigInt(branchId);
    }

    return await prisma.shipment.findMany({
      where,
      include: {
        proofOfDelivery: true,
        addressSnapshot: true,
        fulfillment: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  }
}

export const deliveryReviewService = new DeliveryReviewService();
