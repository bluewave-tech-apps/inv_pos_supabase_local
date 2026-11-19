/**
 * Notifications, Data Privacy Masking & Event Reliability Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T079
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FulfillmentNotificationsService } from '@/modules/fulfillment/services/fulfillment-notifications.service';
import { FulfillmentEventStagingService } from '@/modules/fulfillment/services/fulfillment-event-staging.service';
import { prisma } from '@/lib/db/prisma';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    appNotification: {
      create: vi.fn(),
    },
    externalDeliveryEvent: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

describe('Notifications, Privacy Masking & Reliability Tests', () => {
  let notifService: FulfillmentNotificationsService;
  let stagingService: FulfillmentEventStagingService;

  beforeEach(() => {
    vi.clearAllMocks();
    notifService = new FulfillmentNotificationsService();
    stagingService = new FulfillmentEventStagingService();
  });

  describe('Operational Notifications', () => {
    it('dispatches picking shortage notification with target permission', async () => {
      vi.mocked(prisma.appNotification.create).mockResolvedValue({ id: 101n } as any);

      await notifService.notifyPickingShortage({
        companyId: 1n,
        branchId: 10n,
        fulfillmentId: 501n,
        fulfillmentNumber: 'FUL-001',
        itemCode: 'ITM-99',
        shortageQty: '2.0000',
      });

      expect(prisma.appNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: 'fulfillment.picking.shortage',
            targetPermissionKey: 'fulfillment_delivery.exceptions.manage',
            entityId: '501',
          }),
        })
      );
    });

    it('dispatches customer pickup ready alert with pickup code', async () => {
      vi.mocked(prisma.appNotification.create).mockResolvedValue({ id: 102n } as any);

      await notifService.notifyPickupReady({
        companyId: 1n,
        branchId: 10n,
        shipmentId: 701n,
        shipmentNumber: 'SHP-001',
        customerName: 'Sara Store',
        verificationCode: 'XYZ987',
      });

      expect(prisma.appNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: 'fulfillment.pickup.ready',
            targetPermissionKey: 'fulfillment_delivery.pickup.view',
          }),
        })
      );
    });
  });

  describe('Customer Address Privacy Masking', () => {
    const rawAddress = {
      recipientName: 'Ali Al-Hassan',
      recipientPhone: '+966501234567',
      country: 'SA',
      city: 'Riyadh',
      street: 'King Abdulaziz Rd, Villa 42',
    };

    it('masks street address and phone for general staff without shipment view permissions', () => {
      const masked = notifService.maskAddressForStaff(rawAddress, [
        'fulfillment_delivery.picking.view',
      ]);

      expect(masked.isMasked).toBe(true);
      expect(masked.street).toContain('Protected Customer Address');
      expect(masked.recipientPhone).toBe('***-***-****');
      expect(masked.city).toBe('Riyadh'); // City remains visible for warehouse routing
    });

    it('reveals full address for authorized dispatch staff with shipment view permissions', () => {
      const unmasked = notifService.maskAddressForStaff(rawAddress, [
        'fulfillment_delivery.shipments.view',
      ]);

      expect(unmasked.isMasked).toBe(false);
      expect(unmasked.street).toBe('King Abdulaziz Rd, Villa 42');
      expect(unmasked.recipientPhone).toBe('+966501234567');
    });
  });

  describe('FulfillmentEventStagingService Dead-Letter Handling', () => {
    it('marks poisoned event as DEAD_LETTER with error notes', async () => {
      vi.mocked(prisma.externalDeliveryEvent.update).mockResolvedValue({
        id: 501n,
        status: 'DEAD_LETTER',
      } as any);

      const result = await stagingService.markDeadLetter('501', 'Invalid JSON structure after 3 retries');

      expect(result.status).toBe('DEAD_LETTER');
      expect(prisma.externalDeliveryEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 501n },
          data: expect.objectContaining({
            status: 'DEAD_LETTER',
            processingError: 'Invalid JSON structure after 3 retries',
          }),
        })
      );
    });

    it('re-queues failed event for retry processing', async () => {
      vi.mocked(prisma.externalDeliveryEvent.findUnique).mockResolvedValue({
        id: 501n,
        status: 'FAILED',
      } as any);

      vi.mocked(prisma.externalDeliveryEvent.update).mockResolvedValue({
        id: 501n,
        status: 'RECEIVED',
      } as any);

      const result = await stagingService.retryEvent('501');

      expect(result.status).toBe('RECEIVED');
    });
  });
});
