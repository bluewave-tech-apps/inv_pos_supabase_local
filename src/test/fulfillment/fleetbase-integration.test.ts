/**
 * Fleetbase Integration & Webhook Ingestion Unit Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T061
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FleetbaseAdapterService } from '@/modules/fulfillment/services/fleetbase-adapter.service';
import { fleetbaseClientService } from '@/modules/fulfillment/services/fleetbase-client.service';
import { FleetbaseWebhookService } from '@/modules/fulfillment/services/fleetbase-webhook.service';
import { prisma } from '@/lib/db/prisma';
import crypto from 'crypto';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    shipment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    fulfillment: {
      update: vi.fn(),
    },
    externalDeliveryMapping: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    externalDeliveryEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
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

describe('Fleetbase Platform Integration & Webhook Tests', () => {
  let adapterService: FleetbaseAdapterService;
  let webhookService: FleetbaseWebhookService;

  beforeEach(() => {
    vi.clearAllMocks();
    adapterService = new FleetbaseAdapterService();
    webhookService = new FleetbaseWebhookService();
  });

  describe('syncShipmentToFleetbase status guard', () => {
    it('blocks synchronization if shipment is not in READY_FOR_DISPATCH or DRAFT', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        shipmentNumber: 'SHP-001',
        status: 'DELIVERED', // Not ready for dispatch
        addressSnapshot: { id: 101n, recipientName: 'Ali' },
      } as any);

      await expect(
        adapterService.syncShipmentToFleetbase({
          companyId: '1',
          shipmentId: '701',
        })
      ).rejects.toThrow(/cannot sync to Fleetbase in status DELIVERED/);
    });

    it('reuses existing address place mapping instead of creating duplicates', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 702n,
        companyId: 1n,
        shipmentNumber: 'SHP-002',
        status: 'READY_FOR_DISPATCH',
        fleetbaseOrderId: null,
        items: [],
        addressSnapshot: {
          id: 55n,
          recipientName: 'Sara Store',
          recipientPhone: '+966500000002',
          country: 'SA',
          city: 'Jeddah',
          street: 'Tahlia St',
        },
      } as any);

      // Existing place mapping
      vi.mocked(prisma.externalDeliveryMapping.findUnique).mockResolvedValue({
        id: 1n,
        externalEntityId: 'plc_existing_123',
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({ id: 702n } as any);
      vi.mocked(prisma.externalDeliveryMapping.create).mockResolvedValue({ id: 2n } as any);

      const result = await adapterService.syncShipmentToFleetbase({
        companyId: '1',
        shipmentId: '702',
      });

      expect(result.destinationPlaceId).toBe('plc_existing_123');
      expect(result.success).toBe(true);
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 702n,
          previousStatus: 'READY_FOR_DISPATCH',
          newStatus: 'PENDING_PROVIDER',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: expect.stringContaining('Synchronized to Fleetbase as order #'),
        },
      });
    });

    it('passes customer, dynamic serviceType, and resolved service_quote to Fleetbase and updates Shipment.deliveryFee', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 705n,
        companyId: 1n,
        fulfillmentId: 205n,
        shipmentNumber: 'SHP-005',
        status: 'READY_FOR_DISPATCH',
        fleetbaseOrderId: null,
        items: [{ inventoryItemId: 10n, shippedQuantity: 2 }],
        addressSnapshot: {
          id: 58n,
          recipientName: 'Nour Store',
          recipientPhone: '+201022334466',
          country: 'EG',
          city: 'Suez',
          street: 'Almoshy St',
        },
      } as any);

      vi.mocked(prisma.externalDeliveryMapping.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.externalDeliveryMapping.create).mockResolvedValue({ id: 9n } as any);
      vi.mocked(prisma.shipment.update).mockResolvedValue({ id: 705n } as any);

      const getQuotesSpy = vi
        .spyOn(fleetbaseClientService, 'getServiceQuotes')
        .mockResolvedValue([
          {
            id: 'quote_resolved_99',
            service_rate: 'service_revatpy5i8',
            service_rate_name: 'suez-parcel-rates',
            service_name: 'suez-parcel-rates',
            amount: 7500,
            amount_major: 75,
            currency: 'EGP',
            request_id: 'req_1',
            items: [],
          },
        ]);
      const createOrderSpy = vi
        .spyOn(fleetbaseClientService, 'createOrder')
        .mockResolvedValue({
          id: 'order_flb_705',
          tracking_number: { tracking_number: 'TRK-705' },
        });
      const dispatchSpy = vi
        .spyOn(fleetbaseClientService, 'dispatchOrder')
        .mockResolvedValue({ id: 'order_flb_705' });

      const result = await adapterService.syncShipmentToFleetbase({
        companyId: '1',
        shipmentId: '705',
        orderConfigId: 'order_config_hj75ziphoe',
        serviceType: 'storefront',
        fleetbaseCustomerId: 'contact_ybnayjwqae',
        fleetbaseCustomerName: 'nourshipping',
        serviceRateId: 'service_revatpy5i8',
        serviceRateName: 'suez-parcel-rates',
        pickupPlaceId: 'plc_pickup',
        dropoffPlaceId: 'plc_dropoff',
        autoDispatch: true,
      });

      expect(getQuotesSpy).toHaveBeenCalledWith({
        pickup: 'plc_pickup',
        dropoff: 'plc_dropoff',
        serviceType: 'storefront',
      });
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          order_config: 'order_config_hj75ziphoe',
          type: 'storefront',
          customer: 'contact_ybnayjwqae',
          service_quote: 'quote_resolved_99',
          meta: expect.objectContaining({
            fleetbaseCustomerId: 'contact_ybnayjwqae',
            serviceRateId: 'service_revatpy5i8',
            serviceQuoteId: 'quote_resolved_99',
            quotedAmountMajor: 75,
          }),
        })
      );
      expect(prisma.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 705n },
          data: expect.objectContaining({
            deliveryFee: '75.0000',
          }),
        })
      );
      expect(result.serviceQuoteId).toBe('quote_resolved_99');
      expect(result.deliveryFee).toBe(75);

      getQuotesSpy.mockRestore();
      createOrderSpy.mockRestore();
      dispatchSpy.mockRestore();
    });

    it('falls back gracefully to order.meta when route is unquotable', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 706n,
        companyId: 1n,
        fulfillmentId: 206n,
        shipmentNumber: 'SHP-006',
        status: 'READY_FOR_DISPATCH',
        fleetbaseOrderId: null,
        items: [],
        addressSnapshot: {
          id: 59n,
          recipientName: 'Ahmed Medo',
          recipientPhone: '+201032724048',
          country: 'EG',
          city: 'Suez',
          street: 'Tahrir St',
        },
      } as any);

      vi.mocked(prisma.externalDeliveryMapping.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.externalDeliveryMapping.create).mockResolvedValue({ id: 10n } as any);
      vi.mocked(prisma.shipment.update).mockResolvedValue({ id: 706n } as any);

      const getQuotesSpy = vi
        .spyOn(fleetbaseClientService, 'getServiceQuotes')
        .mockResolvedValue([]);
      const createOrderSpy = vi
        .spyOn(fleetbaseClientService, 'createOrder')
        .mockResolvedValue({ id: 'order_flb_706' });
      const getOrderSpy = vi
        .spyOn(fleetbaseClientService, 'getOrder')
        .mockResolvedValue({ id: 'order_flb_706' });

      const result = await adapterService.syncShipmentToFleetbase({
        companyId: '1',
        shipmentId: '706',
        orderConfigId: 'order_config_aeyxgkfxma',
        serviceType: 'transport',
        fleetbaseCustomerId: 'contact_66gqauw0cy',
        fleetbaseCustomerName: 'ahmed medo',
        serviceRateId: 'service_revatpy5i8',
        serviceRateName: 'suez-parcel-rates',
        quotedAmountMajor: 50,
        quotedCurrency: 'EGP',
        pickupPlaceId: 'plc_pickup',
        dropoffPlaceId: 'plc_dropoff',
        autoDispatch: false,
      });

      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.not.objectContaining({
          service_quote: expect.anything(),
        })
      );
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: 'contact_66gqauw0cy',
          meta: expect.objectContaining({
            serviceRateId: 'service_revatpy5i8',
            serviceRateName: 'suez-parcel-rates',
            quotedAmountMajor: 50,
          }),
        })
      );
      expect(result.serviceQuoteId).toBeNull();
      expect(result.deliveryFee).toBe(50);

      getQuotesSpy.mockRestore();
      createOrderSpy.mockRestore();
      getOrderSpy.mockRestore();
    });
  });

  describe('assignDriver', () => {
    it('successfully assigns a driver and returns serializable response', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 703n,
        companyId: 1n,
        shipmentNumber: 'SHP-003',
        status: 'READY_FOR_DISPATCH',
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 703n,
        companyId: 1n,
        shipmentNumber: 'SHP-003',
        carrierCode: 'FLEETBASE',
        notes: 'Assigned Fleetbase driver: John Doe (drv_123)',
        status: 'READY_FOR_DISPATCH',
      } as any);

      const result = await adapterService.assignDriver({
        companyId: '1',
        shipmentId: '703',
        driverId: 'drv_123',
        driverName: 'John Doe',
      });

      expect(result.success).toBe(true);
      expect(result.shipmentId).toBe('703');
      expect(result.carrierCode).toBe('FLEETBASE');
      expect(result.notes).toContain('John Doe');
      expect(prisma.shipment.update).toHaveBeenCalledWith({
        where: { id: 703n },
        data: {
          carrierCode: 'FLEETBASE',
          notes: 'Assigned Fleetbase driver: John Doe (drv_123)',
        },
      });
    });

    it('throws error when shipment is not found', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue(null);

      await expect(
        adapterService.assignDriver({
          companyId: '1',
          shipmentId: '999',
          driverId: 'drv_123',
          driverName: 'John Doe',
        })
      ).rejects.toThrow(/Shipment #999 not found/);
    });
  });

  describe('FleetbaseWebhookService HMAC & Deduplication', () => {
    const secret = 'fleetbase_test_secret_key_12345';

    it('validates authentic HMAC signature header successfully', () => {
      const payloadString = JSON.stringify({ id: 'evt_1', event: 'order.dispatched', data: { id: 'ord_1' } });
      const signature = crypto.createHmac('sha256', secret).update(payloadString).digest('hex');

      const isValid = webhookService.verifyHmacSignature(payloadString, signature, secret);
      expect(isValid).toBe(true);

      const isInvalid = webhookService.verifyHmacSignature(payloadString, 'fake_hex_signature_1234567890abcdef', secret);
      expect(isInvalid).toBe(false);
    });

    it('deduplicates duplicate webhook event IDs without secondary state changes', async () => {
      vi.mocked(prisma.externalDeliveryEvent.findUnique).mockResolvedValue({
        id: 991n,
        externalEventId: 'evt_duplicate_99',
        status: 'PROCESSED',
      } as any);

      const payload = {
        id: 'evt_duplicate_99',
        event: 'order.in_transit',
        data: { id: 'ord_1' },
      };
      const rawPayload = JSON.stringify(payload);
      const signatureHeader = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');

      const result = await webhookService.processInboundWebhook({
        rawPayload,
        signatureHeader,
        webhookSecret: secret,
        companyId: '1',
      });

      expect(result.isDuplicate).toBe(true);
      expect(prisma.externalDeliveryEvent.create).not.toHaveBeenCalled();
      expect(prisma.shipment.update).not.toHaveBeenCalled();
    });

    it('rejects webhooks with missing or invalid HMAC signature', async () => {
      const payload = {
        id: 'evt_forged_1',
        event: 'order.delivered',
        data: { id: 'ord_fleet_1' },
      };
      await expect(
        webhookService.processInboundWebhook({
          rawPayload: JSON.stringify(payload),
          webhookSecret: secret,
          companyId: '1',
        })
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK/i);

      await expect(
        webhookService.processInboundWebhook({
          rawPayload: JSON.stringify(payload),
          signatureHeader: '00'.repeat(32),
          webhookSecret: secret,
          companyId: '1',
        })
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK/i);
    });

    it('processes authentic delivery event and transitions shipment to IN_TRANSIT with zero stock mutation', async () => {
      vi.mocked(prisma.externalDeliveryEvent.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.externalDeliveryEvent.create).mockResolvedValue({ id: 992n } as any);

      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'DISPATCHED',
        fleetbaseOrderId: 'ord_fleet_1',
        fulfillment: { id: 101n, status: 'DISPATCHED' },
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({ id: 701n, status: 'IN_TRANSIT' } as any);
      vi.mocked(prisma.externalDeliveryEvent.update).mockResolvedValue({ id: 992n } as any);

      const payload = {
        id: 'evt_new_1',
        event: 'order.in_transit',
        data: { id: 'ord_fleet_1', tracking_number: 'TRK-FLT-99' },
      };
      const rawPayload = JSON.stringify(payload);
      const signatureHeader = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');

      const result = await webhookService.processInboundWebhook({
        rawPayload,
        signatureHeader,
        webhookSecret: secret,
        companyId: '1',
      });

      expect(result.isDuplicate).toBe(false);
      expect(result.mappedStatus).toBe('IN_TRANSIT');
      expect(prisma.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'IN_TRANSIT' }),
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'DISPATCHED',
          newStatus: 'IN_TRANSIT',
          changedByEmployeeId: null,
          externalEventId: 'evt_new_1',
          reason: 'Fleetbase event: order.in_transit',
        },
      });
    });
  });

  describe('Driver location privacy masking', () => {
    it('returns null telemetry outside active delivery execution', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'DRAFT', // Not dispatched or in transit
      } as any);

      const telemetry = await adapterService.getDriverTelemetry('1', '701');
      expect(telemetry).toBeNull();
    });

    it('returns telemetry coordinates when shipment is actively IN_TRANSIT', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'IN_TRANSIT',
        assignedDriverEmployeeId: 55n,
      } as any);

      const telemetry = await adapterService.getDriverTelemetry('1', '701');
      expect(telemetry).not.toBeNull();
      expect(telemetry?.latitude).toBeDefined();
      expect(telemetry?.longitude).toBeDefined();
    });
  });
});
