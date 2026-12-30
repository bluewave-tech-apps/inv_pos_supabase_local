/**
 * Proof of Delivery, Delivery Review & Exceptions Unit Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T052
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeliveryPodService } from '@/modules/fulfillment/services/delivery-pod.service';
import { DeliveryReviewService } from '@/modules/fulfillment/services/delivery-review.service';
import { FulfillmentExceptionService } from '@/modules/fulfillment/services/fulfillment-exception.service';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    shipment: {
      findFirst: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    fulfillment: {
      update: vi.fn(),
    },
    fulfillmentConfiguration: {
      findFirst: vi.fn(),
    },
    proofOfDelivery: {
      upsert: vi.fn(),
    },
    deliveryReview: {
      create: vi.fn(),
    },
    fulfillmentException: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    shipmentStatusHistory: {
      create: vi.fn(),
    },
    fulfillmentStatusHistory: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}));

describe('Proof of Delivery & Review Tests', () => {
  let podService: DeliveryPodService;
  let reviewService: DeliveryReviewService;
  let exceptionService: FulfillmentExceptionService;

  beforeEach(() => {
    vi.clearAllMocks();
    podService = new DeliveryPodService();
    reviewService = new DeliveryReviewService();
    exceptionService = new FulfillmentExceptionService();
  });

  describe('submitProofOfDelivery policy enforcement', () => {
    it('enforces required photo when company configuration enables podRequirePhoto', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        branchId: 10n,
        status: 'DISPATCHED',
        fulfillment: { warehouseId: 5n },
      } as any);

      vi.mocked(prisma.fulfillmentConfiguration.findFirst).mockResolvedValue({
        id: 1n,
        podRequireRecipientName: true,
        podRequirePhoto: true,
        podRequireSignature: false,
        podRequireOtp: false,
        requireDeliveryReview: false,
      } as any);

      await expect(
        podService.submitProofOfDelivery({
          companyId: '1',
          shipmentId: '701',
          recipientName: 'Omar Test',
          photoAssetUrl: null, // Missing photo
        })
      ).rejects.toThrow('Delivery photo is required by company Proof of Delivery policy.');
    });

    it('transitions to AWAITING_REVIEW when company requires Delivery Review', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        branchId: 10n,
        status: 'DISPATCHED',
        fulfillment: { id: 101n, warehouseId: 5n, status: 'DISPATCHED' },
      } as any);

      vi.mocked(prisma.fulfillmentConfiguration.findFirst).mockResolvedValue({
        id: 1n,
        podRequireRecipientName: true,
        podRequirePhoto: false,
        podRequireSignature: false,
        podRequireOtp: false,
        requireDeliveryReview: true, // Review required
      } as any);

      vi.mocked(prisma.proofOfDelivery.upsert).mockResolvedValue({ id: 501n } as any);
      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 701n,
        status: 'AWAITING_REVIEW',
      } as any);

      const result = await podService.submitProofOfDelivery({
        companyId: '1',
        shipmentId: '701',
        recipientName: 'Omar Test',
      });

      expect(result.shipment.status).toBe('AWAITING_REVIEW');
      expect(prisma.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'AWAITING_REVIEW' }),
        })
      );
    });
  });

  describe('cancelShipment post-dispatch blocking', () => {
    it('strictly blocks direct cancellation if shipment is already DISPATCHED', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        shipmentNumber: 'SHP-001',
        status: 'DISPATCHED',
        fulfillment: {},
      } as any);

      await expect(
        podService.cancelShipment({
          companyId: '1',
          shipmentId: '701',
          cancellationReason: 'Customer changed mind',
        })
      ).rejects.toThrow(/Cannot cancel shipment #SHP-001 once DISPATCHED/);
    });

    it('allows cancellation when shipment is still DRAFT or READY_FOR_DISPATCH', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        shipmentNumber: 'SHP-001',
        status: 'READY_FOR_DISPATCH',
        fulfillment: {},
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 701n,
        status: 'CANCELLED',
      } as any);

      const result = await podService.cancelShipment({
        companyId: '1',
        shipmentId: '701',
        cancellationReason: 'Order cancelled before departure',
      });

      expect(result.status).toBe('CANCELLED');
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'READY_FOR_DISPATCH',
          newStatus: 'CANCELLED',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: 'Order cancelled before departure',
        },
      });
    });

    it('records DELIVERY_FAILED exception and audit history on delivery failure', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        fulfillmentId: 101n,
        shipmentNumber: 'SHP-001',
        status: 'DISPATCHED',
        fulfillment: { id: 101n, status: 'DISPATCHED' },
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 701n,
        status: 'DELIVERY_FAILED',
      } as any);

      const updated = await podService.recordDeliveryFailure(
        {
          companyId: '1',
          shipmentId: '701',
          failureReasonCode: 'NO_ANSWER',
          notes: 'Customer unavailable at gate',
        },
        '77'
      );

      expect(updated.status).toBe('DELIVERY_FAILED');
      expect(prisma.fulfillmentException.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            exceptionType: 'DELIVERY_FAILED',
            severity: 'HIGH',
            status: 'OPEN',
          }),
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'DISPATCHED',
          newStatus: 'DELIVERY_FAILED',
          changedByEmployeeId: 77n,
          externalEventId: null,
          reason: 'Delivery failure recorded: NO_ANSWER',
        },
      });
    });
  });

  describe('reviewDeliveryOutcome', () => {
    it('approves delivery review and transitions shipment to DELIVERED', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'AWAITING_REVIEW',
        fulfillmentId: 101n,
        fulfillment: { status: 'DISPATCHED' },
      } as any);

      vi.mocked(prisma.deliveryReview.create).mockResolvedValue({ id: 801n } as any);
      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 701n,
        status: 'DELIVERED',
      } as any);

      const result = await reviewService.reviewDeliveryOutcome(
        {
          companyId: '1',
          shipmentId: '701',
          reviewStatus: 'APPROVED',
        },
        '99'
      );

      expect(result.shipment.status).toBe('DELIVERED');
      expect(prisma.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'COMPLETED',
            completedAt: expect.any(Date),
          }),
        })
      );
      expect(prisma.fulfillmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          fulfillmentId: 101n,
          previousStatus: 'DISPATCHED',
          newStatus: 'COMPLETED',
          changedByEmployeeId: 99n,
          reason: 'Delivery review approved by manager',
          operationType: 'DELIVERY_REVIEW_APPROVED',
          metadata: undefined,
        },
      });
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'AWAITING_REVIEW',
          newStatus: 'DELIVERED',
          changedByEmployeeId: 99n,
          externalEventId: null,
          reason: 'Delivery review approved',
        },
      });
    });

    it('requires mandatory rejection reason code and notes on rejection', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'AWAITING_REVIEW',
        fulfillment: {},
      } as any);

      await expect(
        reviewService.reviewDeliveryOutcome(
          {
            companyId: '1',
            shipmentId: '701',
            reviewStatus: 'REJECTED',
            rejectionReasonCode: '', // Empty code
            rejectionNotes: '',
          },
          '99'
        )
      ).rejects.toThrow();
    });
  });

  describe('fulfillmentExceptionService', () => {
    it('creates and resolves an operational exception', async () => {
      vi.mocked(prisma.fulfillmentException.create).mockResolvedValue({
        id: 901n,
        status: 'OPEN',
      } as any);

      const created = await exceptionService.createException({
        companyId: '1',
        fulfillmentId: '101',
        exceptionType: 'DAMAGED_STOCK',
        severity: 'HIGH',
        description: 'Damaged carton observed at customer site',
      });

      expect(created.status).toBe('OPEN');

      vi.mocked(prisma.fulfillmentException.findFirst).mockResolvedValue({
        id: 901n,
        companyId: 1n,
      } as any);

      vi.mocked(prisma.fulfillmentException.update).mockResolvedValue({
        id: 901n,
        status: 'RESOLVED',
      } as any);

      const resolved = await exceptionService.resolveException(
        {
          companyId: '1',
          exceptionId: '901',
          resolutionNotes: 'Customer accepted partial replacement unit',
        },
        '99'
      );

      expect(resolved.status).toBe('RESOLVED');
    });
  });
});
