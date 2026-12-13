/**
 * Shipment Management & Goods Issue Orchestration Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T037
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ShipmentOrchestrationService } from '@/modules/fulfillment/services/shipment-orchestration.service';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    fulfillment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    shipment: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    shipmentAddressSnapshot: {
      upsert: vi.fn(),
    },
    shipmentHandover: {
      create: vi.fn(),
    },
    package: {
      updateMany: vi.fn(),
    },
    fulfillmentStatusHistory: {
      create: vi.fn(),
    },
    shipmentStatusHistory: {
      create: vi.fn(),
    },
    externalDeliveryMapping: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}));

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    nextNumber: vi.fn().mockResolvedValue('SHP-2026-0001'),
  },
}));

describe('Shipment Management & Goods Issue Orchestration Tests', () => {
  let shipmentService: ShipmentOrchestrationService;
  let mockStockPostingEngine: Partial<StockPostingEngine>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStockPostingEngine = {
      postTransaction: vi.fn().mockResolvedValue({
        transactionId: '9901',
        transactionNumber: 'SI-2026-0001',
        status: 'POSTED',
      }),
    };
    shipmentService = new ShipmentOrchestrationService(
      mockStockPostingEngine as StockPostingEngine
    );
  });

  describe('createShipmentForFulfillment', () => {
    it('creates a shipment and captures an address snapshot linked to fulfillment', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 101n,
        companyId: 1n,
        branchId: 10n,
        status: 'PACKED',
        lines: [
          {
            id: 201n,
            inventoryItemId: 501n,
            pickedQuantity: '3.0000',
            unitOfMeasureId: 1n,
          },
        ],
        packages: [{ id: 301n }],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 701n,
        shipmentNumber: 'SHP-2026-0001',
        status: 'DRAFT',
      } as any);

      const result = await shipmentService.createShipmentForFulfillment({
        companyId: '1',
        fulfillmentId: '101',
        shipmentType: 'COMPANY_DELIVERY',
        addressSnapshot: {
          recipientName: 'Ali Hassan',
          recipientPhone: '+966500000001',
          country: 'SA',
          city: 'Riyadh',
          street: 'King Fahd Rd',
        },
      });

      expect(result).toBeDefined();
      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentNumber: 'SHP-2026-0001',
            status: 'DRAFT',
            addressSnapshot: expect.objectContaining({
              create: expect.objectContaining({
                recipientName: 'Ali Hassan',
                city: 'Riyadh',
              }),
            }),
          }),
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'DRAFT',
          newStatus: 'DRAFT',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: 'Shipment created',
        },
      });
    });

    it('generates customer pickup verification code when shipmentType is CUSTOMER_PICKUP', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 102n,
        companyId: 1n,
        branchId: 10n,
        status: 'PACKED',
        lines: [],
        packages: [],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 702n,
        shipmentNumber: 'SHP-2026-0002',
        status: 'DRAFT',
        pickupVerificationCode: 'ABC999',
      } as any);

      await shipmentService.createShipmentForFulfillment(
        {
          companyId: '1',
          fulfillmentId: '102',
          shipmentType: 'CUSTOMER_PICKUP',
          addressSnapshot: {
            recipientName: 'Sara Store',
            recipientPhone: '+966500000002',
            country: 'SA',
            city: 'Jeddah',
            street: 'Corniche',
          },
        },
        '42'
      );

      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentType: 'CUSTOMER_PICKUP',
            status: 'DRAFT',
            pickupVerificationCode: expect.any(String),
          }),
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 702n,
          previousStatus: 'DRAFT',
          newStatus: 'DRAFT',
          changedByEmployeeId: 42n,
          externalEventId: null,
          reason: 'Shipment created',
        },
      });
    });

    it('prefers packedQuantity over acceptedQuantity and pickedQuantity for shippedQuantity', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 103n,
        companyId: 1n,
        branchId: 10n,
        status: 'PACKED',
        lines: [
          {
            id: 203n,
            inventoryItemId: 501n,
            pickedQuantity: '5.0000',
            acceptedQuantity: '4.0000',
            packedQuantity: '3.0000',
            unitOfMeasureId: 1n,
          },
        ],
        packages: [{ id: 303n }],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 703n,
        shipmentNumber: 'SHP-2026-0003',
        status: 'DRAFT',
      } as any);

      await shipmentService.createShipmentForFulfillment({
        companyId: '1',
        fulfillmentId: '103',
        shipmentType: 'COMPANY_DELIVERY',
        deliveryFee: 0,
        addressSnapshot: {
          recipientName: 'Mona Adel',
          recipientPhone: '+201000000001',
          country: 'EG',
          city: 'Suez',
          street: 'El Geish St',
        },
      });

      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            items: {
              create: [
                expect.objectContaining({
                  fulfillmentLineId: 203n,
                  shippedQuantity: '3.0000',
                }),
              ],
            },
          }),
        })
      );
    });
  });

  describe('snapshotDeliveryAddress immutability', () => {
    it('blocks address snapshot updates when shipment is already DISPATCHED', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        status: 'DISPATCHED',
      } as any);

      await expect(
        shipmentService.snapshotDeliveryAddress('1', '701', {
          recipientName: 'New Name',
          recipientPhone: '+966500000099',
          country: 'SA',
          city: 'Dammam',
          street: 'New Street',
        })
      ).rejects.toThrow(/Address snapshot is immutable/);
    });
  });

  describe('postGoodsIssueForShipment', () => {
    it('orchestrates atomic Goods Issue strictly through StockPostingEngine', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        shipmentNumber: 'SHP-2026-0001',
        shipmentType: 'COMPANY_DELIVERY',
        status: 'DRAFT',
        goodsIssueTransactionId: null,
        fulfillmentId: 101n,
        fulfillment: {
          warehouseId: 5n,
        },
        items: [
          {
            inventoryItemId: 501n,
            shippedQuantity: '2.0000',
          },
        ],
        packages: [],
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 701n,
        status: 'READY_FOR_DISPATCH',
        goodsIssueTransactionId: 9901n,
      } as any);

      const result = await shipmentService.postGoodsIssueForShipment({
        companyId: '1',
        shipmentId: '701',
        idempotencyKey: 'IDEMP-GI-001',
      });

      expect(result.alreadyPosted).toBe(false);
      expect(result.transactionId).toBe('9901');
      expect(mockStockPostingEngine.postTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionType: 'SALES_ISSUE',
          referenceType: 'FULFILLMENT',
          idempotencyKey: 'IDEMP-GI-001',
          warehouseId: '5',
          lines: [
            expect.objectContaining({
              inventoryItemId: '501',
              direction: 'OUT',
              quantity: '2.0000',
            }),
          ],
        }),
        undefined
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'DRAFT',
          newStatus: 'READY_FOR_DISPATCH',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: 'Goods Issue posted (TX #9901)',
        },
      });
    });

    it('transitions CUSTOMER_PICKUP shipment to READY_FOR_DISPATCH and fulfillment to READY_FOR_PICKUP on Goods Issue', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 702n,
        companyId: 1n,
        shipmentNumber: 'SHP-2026-0002',
        shipmentType: 'CUSTOMER_PICKUP',
        status: 'DRAFT',
        goodsIssueTransactionId: null,
        fulfillmentId: 102n,
        fulfillment: {
          warehouseId: 5n,
        },
        items: [
          {
            inventoryItemId: 501n,
            shippedQuantity: '1.0000',
          },
        ],
        packages: [],
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 702n,
        status: 'READY_FOR_DISPATCH',
        goodsIssueTransactionId: 9901n,
      } as any);

      await shipmentService.postGoodsIssueForShipment(
        {
          companyId: '1',
          shipmentId: '702',
          idempotencyKey: 'IDEMP-GI-PICKUP-002',
        },
        '42'
      );

      expect(prisma.shipment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 702n },
          data: expect.objectContaining({
            status: 'READY_FOR_DISPATCH',
          }),
        })
      );
      expect(prisma.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 102n },
          data: { status: 'READY_FOR_PICKUP' },
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 702n,
          previousStatus: 'DRAFT',
          newStatus: 'READY_FOR_DISPATCH',
          changedByEmployeeId: 42n,
          externalEventId: null,
          reason: 'Goods Issue posted (TX #9901)',
        },
      });
    });

    it('returns existing transaction idempotently without double-posting when already issued', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 701n,
        companyId: 1n,
        goodsIssueTransactionId: 9901n,
      } as any);

      const result = await shipmentService.postGoodsIssueForShipment({
        companyId: '1',
        shipmentId: '701',
        idempotencyKey: 'IDEMP-GI-001-RETRY',
      });

      expect(result.alreadyPosted).toBe(true);
      expect(result.transactionId).toBe('9901');
      expect(mockStockPostingEngine.postTransaction).not.toHaveBeenCalled();
    });
  });

  describe('verifyCustomerPickupAndHandover', () => {
    it('verifies valid pickup verification code and marks shipment and fulfillment DELIVERED', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 702n,
        companyId: 1n,
        fulfillmentId: 102n,
        shipmentNumber: 'SHP-002',
        shipmentType: 'CUSTOMER_PICKUP',
        status: 'READY_FOR_DISPATCH',
        pickupVerificationCode: 'VALID1',
        goodsIssueTransactionId: 9902n,
        fulfillment: { id: 102n, status: 'READY_FOR_PICKUP' },
        items: [],
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 702n,
        status: 'DELIVERED',
      } as any);

      const result = await shipmentService.verifyCustomerPickupAndHandover(
        {
          companyId: '1',
          shipmentId: '702',
          pickupVerificationCode: 'valid1',
          recipientIdDocument: 'ID-123456',
        },
        '42'
      );

      expect(result.status).toBe('DELIVERED');
      expect(prisma.shipmentHandover.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            handoverType: 'CUSTOMER_PICKUP',
            verificationCodeVerified: true,
          }),
        })
      );
      expect(prisma.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 102n },
          data: {
            status: 'COMPLETED',
            completedAt: expect.any(Date),
          },
        })
      );
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 702n,
          previousStatus: 'READY_FOR_DISPATCH',
          newStatus: 'DELIVERED',
          changedByEmployeeId: 42n,
          externalEventId: null,
          reason: 'Customer pickup verified and handed over',
        },
      });
      expect(prisma.fulfillmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          fulfillmentId: 102n,
          previousStatus: 'READY_FOR_PICKUP',
          newStatus: 'COMPLETED',
          changedByEmployeeId: 42n,
          reason: 'Customer pickup completed',
          operationType: 'CUSTOMER_PICKUP_HANDOVER',
          metadata: undefined,
        },
      });
    });

    it('rejects handover with incorrect pickup verification code', async () => {
      vi.mocked(prisma.shipment.findFirst).mockResolvedValue({
        id: 702n,
        companyId: 1n,
        fulfillmentId: 102n,
        shipmentNumber: 'SHP-002',
        shipmentType: 'CUSTOMER_PICKUP',
        pickupVerificationCode: 'CORRECT',
        goodsIssueTransactionId: 9902n,
        fulfillment: {},
        items: [],
      } as any);

      await expect(
        shipmentService.verifyCustomerPickupAndHandover({
          companyId: '1',
          shipmentId: '702',
          pickupVerificationCode: 'WRONGCODE',
        })
      ).rejects.toThrow('Invalid customer pickup verification code.');
    });
  });

  describe('Fleetbase Pre-Dispatch Preferences Persistence & Hydration', () => {
    it('persists SHIPMENT_FLEETBASE_PREFS when creating a shipment with Fleetbase selections', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 105n,
        companyId: 1n,
        branchId: 10n,
        status: 'PACKED',
        lines: [],
        packages: [],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 705n,
        shipmentNumber: 'SHP-2026-0005',
        status: 'DRAFT',
        addressSnapshot: {
          id: 805n,
          recipientName: 'Omar Ali',
          city: 'Suez',
          street: 'Tahrir St',
        },
      } as any);

      await shipmentService.createShipmentForFulfillment({
        companyId: '1',
        fulfillmentId: '105',
        shipmentType: 'COMPANY_DELIVERY',
        deliveryFee: 50,
        fleetbaseDropoffPlaceId: 'plc_dest_5',
        fleetbaseCustomerId: 'contact_ybnayjwqae',
        fleetbaseCustomerName: 'nourshipping',
        fleetbaseOrderConfigId: 'order_config_aeyxgkfxma',
        fleetbaseServiceType: 'transport',
        fleetbaseServiceRateId: 'service_revatpy5i8',
        fleetbaseServiceRateName: 'suez-parcel-rates',
        fleetbaseServiceRateFeeMajor: 50,
        fleetbaseServiceRateCurrency: 'EGP',
        addressSnapshot: {
          recipientName: 'Omar Ali',
          recipientPhone: '+201012345678',
          country: 'EG',
          city: 'Suez',
          street: 'Tahrir St',
        },
      });

      expect(prisma.externalDeliveryMapping.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            companyId: 1n,
            internalEntityType: 'SHIPMENT_FLEETBASE_PREFS',
            internalEntityId: 705n,
            externalSystem: 'FLEETBASE',
            externalEntityId: 'contact_ybnayjwqae',
            externalMetadata: expect.objectContaining({
              fleetbaseCustomerId: 'contact_ybnayjwqae',
              fleetbaseCustomerName: 'nourshipping',
              orderConfigId: 'order_config_aeyxgkfxma',
              serviceType: 'transport',
              serviceRateId: 'service_revatpy5i8',
              serviceRateName: 'suez-parcel-rates',
              dropoffPlaceId: 'plc_dest_5',
            }),
          }),
        })
      );
    });

    it('hydrates fleetbasePreferences in listShipments with dispatched SHIPMENT mapping overriding pre-dispatch prefs', async () => {
      vi.mocked(prisma.shipment.count).mockResolvedValue(2);
      vi.mocked(prisma.shipment.findMany).mockResolvedValue([
        {
          id: 705n,
          shipmentNumber: 'SHP-2026-0005',
          addressSnapshot: { id: 805n },
        },
        {
          id: 706n,
          shipmentNumber: 'SHP-2026-0006',
          addressSnapshot: { id: 806n },
        },
      ] as any);

      vi.mocked(prisma.externalDeliveryMapping.findMany).mockResolvedValue([
        {
          internalEntityType: 'SHIPMENT_FLEETBASE_PREFS',
          internalEntityId: 705n,
          externalEntityId: 'contact_pref',
          externalMetadata: {
            fleetbaseCustomerId: 'contact_pref',
            fleetbaseCustomerName: 'Preselected Customer',
            orderConfigId: 'order_config_aeyxgkfxma',
            serviceType: 'transport',
            serviceRateId: 'service_revatpy5i8',
            serviceRateName: 'suez-parcel-rates',
          },
        },
        {
          internalEntityType: 'SHIPMENT_ADDRESS_SNAPSHOT',
          internalEntityId: 805n,
          externalEntityId: 'plc_snap_805',
          externalMetadata: {},
        },
        {
          internalEntityType: 'SHIPMENT_FLEETBASE_PREFS',
          internalEntityId: 706n,
          externalEntityId: 'contact_old',
          externalMetadata: {
            fleetbaseCustomerId: 'contact_old',
            fleetbaseCustomerName: 'Old Customer',
            serviceRateId: 'rate_old',
            serviceRateName: 'Old Rate',
          },
        },
        {
          internalEntityType: 'SHIPMENT',
          internalEntityId: 706n,
          externalEntityId: 'order_706',
          externalMetadata: {
            fleetbaseCustomerId: 'contact_final',
            fleetbaseCustomerName: 'Final Customer',
            orderConfig: 'order_config_hj75ziphoe',
            serviceType: 'storefront',
            serviceRateId: 'rate_final',
            serviceRateName: 'Final Rate',
            serviceQuoteId: 'quote_final',
            destinationPlaceId: 'plc_final',
          },
        },
      ] as any);

      const res = await shipmentService.listShipments({ companyId: '1' });
      expect(res.total).toBe(2);
      expect((res.items[0] as any).fleetbasePreferences).toEqual({
        customerId: 'contact_pref',
        customerName: 'Preselected Customer',
        orderConfigId: 'order_config_aeyxgkfxma',
        serviceType: 'transport',
        serviceRateId: 'service_revatpy5i8',
        serviceRateName: 'suez-parcel-rates',
        serviceQuoteId: null,
        dropoffPlaceId: 'plc_snap_805',
      });
      expect((res.items[1] as any).fleetbasePreferences).toEqual({
        customerId: 'contact_final',
        customerName: 'Final Customer',
        orderConfigId: 'order_config_hj75ziphoe',
        serviceType: 'storefront',
        serviceRateId: 'rate_final',
        serviceRateName: 'Final Rate',
        serviceQuoteId: 'quote_final',
        dropoffPlaceId: 'plc_final',
      });
    });
  });
});
