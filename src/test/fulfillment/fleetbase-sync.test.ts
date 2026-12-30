/**
 * Fleetbase Order Sync, Tracking Code Linking & Place Selection Tests
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    shipment: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    fulfillment: {
      update: vi.fn(),
    },
    fulfillmentConfiguration: {
      findFirst: vi.fn(),
    },
    externalDeliveryMapping: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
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
    $transaction: vi.fn((callback: any) => callback((prismaMock as any))),
  },
}));

vi.mock('@/modules/fulfillment/services/fleetbase-client.service', () => ({
  fleetbaseClientService: {
    getOrder: vi.fn(),
    listRawOrders: vi.fn(),
    createOrder: vi.fn(),
    dispatchOrder: vi.fn(),
    createPlace: vi.fn(),
    getPlaces: vi.fn(),
  },
}));

import { prisma as prismaMock } from '@/lib/db/prisma';
import { fleetbaseClientService } from '@/modules/fulfillment/services/fleetbase-client.service';
import {
  extractFleetbaseTrackingCode,
  extractFleetbaseTrackingTimeline,
  extractFleetbaseTrackingUrl,
  extractGeoPoint,
  mapFleetbaseStatusToShipmentStatus,
} from '@/modules/fulfillment/utils/fleetbase-status';
import { FleetbaseSyncService } from '@/modules/fulfillment/services/fleetbase-sync.service';
import { FleetbaseWebhookService } from '@/modules/fulfillment/services/fleetbase-webhook.service';
import { FleetbaseAdapterService } from '@/modules/fulfillment/services/fleetbase-adapter.service';

describe('Fleetbase Sync, Status Mapping & Place Linking', () => {
  let syncService: FleetbaseSyncService;
  let webhookService: FleetbaseWebhookService;
  let adapterService: FleetbaseAdapterService;

  beforeEach(() => {
    vi.clearAllMocks();
    syncService = new FleetbaseSyncService();
    webhookService = new FleetbaseWebhookService();
    adapterService = new FleetbaseAdapterService();
  });

  describe('Status mapping & extraction helpers', () => {
    it('maps Fleetbase statuses and webhook events accurately with monotonic guards', () => {
      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'created',
          currentStatus: 'READY_FOR_DISPATCH',
        })
      ).toBe('PENDING_PROVIDER');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'dispatched',
          currentStatus: 'PENDING_PROVIDER',
        })
      ).toBe('DISPATCHED');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'enroute',
          currentStatus: 'DISPATCHED',
        })
      ).toBe('IN_TRANSIT');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'started',
          currentStatus: 'DISPATCHED',
        })
      ).toBe('IN_TRANSIT');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'driver_enroute',
          currentStatus: 'DISPATCHED',
        })
      ).toBe('IN_TRANSIT');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'completed',
          currentStatus: 'IN_TRANSIT',
          requireDeliveryReview: false,
        })
      ).toBe('DELIVERED');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'completed',
          currentStatus: 'DISPATCHED',
          requireDeliveryReview: true,
        })
      ).toBe('AWAITING_REVIEW');

      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'failed',
          currentStatus: 'IN_TRANSIT',
        })
      ).toBe('DELIVERY_FAILED');

      // Both US ("canceled") and UK ("cancelled") spellings before dispatch
      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'canceled',
          currentStatus: 'PENDING_PROVIDER',
        })
      ).toBe('CANCELLED');
      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'cancelled',
          currentStatus: 'READY_FOR_DISPATCH',
        })
      ).toBe('CANCELLED');

      // Post-dispatch cancellation guard
      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'canceled',
          currentStatus: 'DISPATCHED',
        })
      ).toBeNull();

      // Monotonic guard: DELIVERED never regresses
      expect(
        mapFleetbaseStatusToShipmentStatus({
          fleetbaseStatus: 'dispatched',
          currentStatus: 'DELIVERED',
        })
      ).toBeNull();
    });

    it('extracts tracking codes, URLs, timelines, and GeoJSON coordinates', () => {
      const order = {
        id: 'order_123',
        status: 'completed',
        tracking_number: {
          id: 'track_1',
          tracking_number: 'BLU4714061554SG',
          status: 'Order Completed',
          status_code: 'COMPLETED',
          url: 'http://localhost:4200/~/track/BLU4714061554SG',
        },
        tracking_statuses: [
          { id: 's2', status: 'Order Completed', code: 'COMPLETED', created_at: '2026-11-16T14:30:00Z' },
          { id: 's1', status: 'Order Created', code: 'CREATED', created_at: '2026-11-16T14:26:52Z' },
        ],
      };

      expect(extractFleetbaseTrackingCode(order)).toBe('BLU4714061554SG');
      expect(extractFleetbaseTrackingCode({ tracking_number: 'TRK-STR-1' })).toBe('TRK-STR-1');
      expect(extractFleetbaseTrackingUrl(order)).toBe('http://localhost:4200/~/track/BLU4714061554SG');

      const timeline = extractFleetbaseTrackingTimeline(order);
      expect(timeline.map((t) => t.code)).toEqual(['CREATED', 'COMPLETED']);

      expect(
        extractGeoPoint({ type: 'Point', coordinates: [32.5678, 29.9436] })
      ).toEqual({ latitude: 29.9436, longitude: 32.5678 });

      expect(
        extractGeoPoint({ type: 'Point', coordinates: '32.49222 29.995326' })
      ).toEqual({ latitude: 29.995326, longitude: 32.49222 });

      expect(extractGeoPoint({ type: 'Point', coordinates: [0, 0] })).toBeNull();
    });
  });

  describe('reconcileOrderToShipment', () => {
    it('completes Shipment & Fulfillment when requireDeliveryReview is false and all siblings delivered', async () => {
      vi.mocked(prismaMock.fulfillmentConfiguration.findFirst).mockResolvedValue({
        requireDeliveryReview: false,
      } as any);
      vi.mocked(prismaMock.shipment.findMany).mockResolvedValue([
        { id: 10n, status: 'DISPATCHED' },
      ] as any);
      vi.mocked(prismaMock.shipment.update).mockResolvedValue({ id: 10n, status: 'DELIVERED' } as any);
      vi.mocked(prismaMock.fulfillment.update).mockResolvedValue({ id: 20n, status: 'COMPLETED' } as any);

      const res = await syncService.reconcileOrderToShipment({
        companyId: 1n,
        shipment: {
          id: 10n,
          branchId: 1n,
          fulfillmentId: 20n,
          shipmentNumber: 'SHP-010',
          status: 'DISPATCHED',
          carrierCode: 'FLEETBASE',
          fleetbaseOrderId: 'order_flb_10',
          trackingNumber: null,
          fulfillment: { id: 20n, warehouseId: 2n, status: 'DISPATCHED' },
        },
        fleetbaseOrder: {
          id: 'order_flb_10',
          status: 'completed',
          tracking_number: {
            tracking_number: 'BLU999888777EG',
            status_code: 'COMPLETED',
          },
        },
        source: 'API_SYNC',
      });

      expect(res.updated).toBe(true);
      expect(res.mappedStatus).toBe('DELIVERED');
      expect(res.completed).toBe(true);
      expect(res.trackingNumber).toBe('BLU999888777EG');
      expect(prismaMock.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10n },
          data: expect.objectContaining({
            status: 'DELIVERED',
            trackingNumber: 'BLU999888777EG',
          }),
        })
      );
      expect(prismaMock.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 20n },
          data: expect.objectContaining({ status: 'COMPLETED' }),
        })
      );
      expect(prismaMock.fulfillmentStatusHistory.create).toHaveBeenCalled();
    });

    it('keeps Fulfillment uncompleted when a sibling shipment is still in transit', async () => {
      vi.mocked(prismaMock.fulfillmentConfiguration.findFirst).mockResolvedValue({
        requireDeliveryReview: false,
      } as any);
      vi.mocked(prismaMock.shipment.findMany).mockResolvedValue([
        { id: 10n, status: 'DISPATCHED' },
        { id: 11n, status: 'IN_TRANSIT' },
      ] as any);

      const res = await syncService.reconcileOrderToShipment({
        companyId: 1n,
        shipment: {
          id: 10n,
          branchId: 1n,
          fulfillmentId: 20n,
          shipmentNumber: 'SHP-010',
          status: 'DISPATCHED',
          carrierCode: 'FLEETBASE',
          fleetbaseOrderId: 'order_flb_10',
          trackingNumber: 'BLU111',
          fulfillment: { id: 20n, warehouseId: 2n, status: 'DISPATCHED' },
        },
        fleetbaseOrder: {
          id: 'order_flb_10',
          status: 'completed',
          tracking_number: 'BLU111',
        },
        source: 'API_SYNC',
      });

      expect(res.mappedStatus).toBe('DELIVERED');
      expect(prismaMock.fulfillment.update).not.toHaveBeenCalled();
    });

    it('routes completed Fleetbase order to AWAITING_REVIEW when requireDeliveryReview is enabled', async () => {
      vi.mocked(prismaMock.fulfillmentConfiguration.findFirst).mockResolvedValue({
        requireDeliveryReview: true,
      } as any);

      const res = await syncService.reconcileOrderToShipment({
        companyId: 1n,
        shipment: {
          id: 12n,
          branchId: 1n,
          fulfillmentId: 22n,
          shipmentNumber: 'SHP-012',
          status: 'DISPATCHED',
          carrierCode: 'FLEETBASE',
          fleetbaseOrderId: 'order_flb_12',
          trackingNumber: null,
          fulfillment: { id: 22n, warehouseId: 2n, status: 'DISPATCHED' },
        },
        fleetbaseOrder: {
          id: 'order_flb_12',
          status: 'completed',
          tracking_number: { tracking_number: 'BLU222333EG' },
        },
        source: 'API_SYNC',
      });

      expect(res.mappedStatus).toBe('AWAITING_REVIEW');
      expect(res.completed).toBe(false);
      expect(prismaMock.fulfillment.update).not.toHaveBeenCalled();
    });
  });

  describe('syncCompanyShipmentsFromFleetbase', () => {
    it('backfills missing trackingNumber and links orphaned FLEETBASE shipments via meta.shipmentId', async () => {
      vi.mocked(prismaMock.fulfillmentConfiguration.findFirst).mockResolvedValue({
        requireDeliveryReview: false,
      } as any);
      vi.mocked(prismaMock.shipment.findMany).mockResolvedValue([
        {
          id: 101n,
          branchId: 1n,
          fulfillmentId: 201n,
          shipmentNumber: 'SHP-B1537-2026-000007',
          status: 'DISPATCHED',
          carrierCode: 'FLEETBASE',
          fleetbaseOrderId: 'order_linked_7',
          trackingNumber: null,
          fulfillment: { id: 201n, warehouseId: 1n, status: 'DISPATCHED' },
        },
        {
          id: 102n,
          branchId: 1n,
          fulfillmentId: 202n,
          shipmentNumber: 'SHP-B1537-2026-000006',
          status: 'DISPATCHED',
          carrierCode: 'FLEETBASE',
          fleetbaseOrderId: null,
          trackingNumber: null,
          fulfillment: { id: 202n, warehouseId: 1n, status: 'DISPATCHED' },
        },
      ] as any);

      vi.mocked(fleetbaseClientService.listRawOrders).mockResolvedValue([
        {
          id: 'order_linked_7',
          status: 'completed',
          tracking_number: { tracking_number: 'BLU7777777777EG', status_code: 'COMPLETED' },
        },
        {
          id: 'order_orphan_6',
          status: 'enroute',
          tracking_number: { tracking_number: 'BLU6666666666EG', status_code: 'ENROUTE' },
          meta: { shipmentId: '102', shipmentNumber: 'SHP-B1537-2026-000006' },
        },
      ]);

      const summary = await syncService.syncCompanyShipmentsFromFleetbase('1');

      expect(summary.checkedCount).toBe(2);
      expect(summary.updatedCount).toBe(2);
      expect(summary.completedCount).toBe(1);
      expect(summary.backfilledTrackingCount).toBe(2);
      expect(summary.errors).toEqual([]);
      expect(prismaMock.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 102n },
          data: expect.objectContaining({
            status: 'IN_TRANSIT',
            trackingNumber: 'BLU6666666666EG',
            fleetbaseOrderId: 'order_orphan_6',
          }),
        })
      );
    });
  });

  describe('FleetbaseWebhookService nested payloads & HMAC', () => {
    it('ingests order.completed with nested tracking_number object and respects requireDeliveryReview', async () => {
      const secret = 'test_webhook_secret_xyz';
      vi.mocked(prismaMock.externalDeliveryEvent.findUnique).mockResolvedValue(null);
      vi.mocked(prismaMock.externalDeliveryEvent.create).mockResolvedValue({ id: 500n } as any);
      vi.mocked(prismaMock.fulfillmentConfiguration.findFirst).mockResolvedValue({
        requireDeliveryReview: false,
      } as any);
      vi.mocked(prismaMock.shipment.findFirst).mockResolvedValue({
        id: 801n,
        companyId: 1n,
        branchId: 1n,
        fulfillmentId: 901n,
        shipmentNumber: 'SHP-801',
        status: 'IN_TRANSIT',
        fleetbaseOrderId: 'ord_flb_801',
        trackingNumber: null,
        fulfillment: { id: 901n, warehouseId: 1n, status: 'DISPATCHED' },
      } as any);
      vi.mocked(prismaMock.shipment.findMany).mockResolvedValue([
        { id: 801n, status: 'IN_TRANSIT' },
      ] as any);

      const payload = {
        id: 'evt_completed_801',
        event: 'order.completed',
        data: {
          id: 'ord_flb_801',
          status: 'completed',
          tracking_number: {
            tracking_number: 'BLU801801801EG',
            status_code: 'COMPLETED',
          },
          driver_assigned: {
            id: 'drv_1',
            name: 'Kemo',
          },
        },
      };
      const rawPayload = JSON.stringify(payload);
      const signatureHeader = crypto
        .createHmac('sha256', secret)
        .update(rawPayload)
        .digest('hex');

      const result = await webhookService.processInboundWebhook({
        rawPayload,
        signatureHeader,
        webhookSecret: secret,
        companyId: '1',
      });

      expect(result.mappedStatus).toBe('DELIVERED');
      expect(result.trackingNumber).toBe('BLU801801801EG');
      expect(result.completed).toBe(true);
    });
  });

  describe('FleetbaseAdapterService tracking persistence, dropoffPlaceId & telemetry', () => {
    it('reuses explicit dropoffPlaceId without creating duplicate place and persists trackingNumber', async () => {
      vi.mocked(prismaMock.shipment.findFirst).mockResolvedValue({
        id: 710n,
        companyId: 1n,
        shipmentNumber: 'SHP-710',
        fulfillmentId: 810n,
        status: 'READY_FOR_DISPATCH',
        fleetbaseOrderId: null,
        items: [{ inventoryItemId: 5n, shippedQuantity: 2 }],
        fulfillment: { warehouseId: 1n },
        addressSnapshot: {
          id: 555n,
          recipientName: 'Nour',
          recipientPhone: '+201000000001',
          country: 'EG',
          city: 'Suez',
          street: 'Port Tawfiq',
        },
      } as any);

      vi.mocked(prismaMock.externalDeliveryMapping.findUnique).mockResolvedValue(null);
      vi.mocked(fleetbaseClientService.createOrder).mockResolvedValue({
        id: 'order_created_710',
        tracking_number: {
          tracking_number: 'BLU710710710EG',
          url: 'http://localhost:4200/~/track/BLU710710710EG',
        },
      });

      const res = await adapterService.syncShipmentToFleetbase({
        companyId: '1',
        shipmentId: '710',
        pickupPlaceId: 'place_origin_1',
        dropoffPlaceId: 'place_zobmpipt5l',
        autoDispatch: false,
      });

      expect(fleetbaseClientService.createPlace).not.toHaveBeenCalled();
      expect(res.destinationPlaceId).toBe('place_zobmpipt5l');
      expect(res.trackingNumber).toBe('BLU710710710EG');
      expect(prismaMock.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 710n },
          data: expect.objectContaining({
            fleetbaseOrderId: 'order_created_710',
            trackingNumber: 'BLU710710710EG',
          }),
        })
      );
    });

    it('returns null telemetry for Fleetbase orders when no real driver GPS exists (no fake fallback)', async () => {
      vi.mocked(prismaMock.shipment.findFirst).mockResolvedValue({
        id: 720n,
        companyId: 1n,
        status: 'DISPATCHED',
        fleetbaseOrderId: 'order_no_gps_720',
        assignedDriverEmployeeId: null,
      } as any);
      vi.mocked(fleetbaseClientService.getOrder).mockResolvedValue({
        id: 'order_no_gps_720',
        status: 'dispatched',
        driver_assigned: null,
      });

      const telemetry = await adapterService.getDriverTelemetry('1', '720');
      expect(telemetry).toBeNull();
    });
  });
});
