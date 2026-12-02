/**
 * POS Delivery Checkout & Fulfillment Link Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T045
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PosFulfillmentLinkService } from '@/modules/pos/services/pos-fulfillment-link.service';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    fulfillment: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    shipment: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    salesOrder: {
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
    fulfillmentStatusHistory: {
      create: vi.fn(),
    },
    shipmentStatusHistory: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}));

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    nextNumber: vi.fn().mockImplementation(({ documentType }) => {
      if (documentType === 'FULFILLMENT') return Promise.resolve('FUL-2026-0001');
      if (documentType === 'SHIPMENT') return Promise.resolve('SHP-2026-0001');
      return Promise.resolve('DOC-0001');
    }),
  },
}));

describe('POS Delivery & Fulfillment Link Tests', () => {
  let linkService: PosFulfillmentLinkService;

  beforeEach(() => {
    vi.clearAllMocks();
    linkService = new PosFulfillmentLinkService();
  });

  describe('createFulfillmentForOrder', () => {
    it('creates Fulfillment and Shipment records for a store delivery order with address snapshot', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue(null);

      vi.mocked(prisma.salesOrder.findUniqueOrThrow).mockResolvedValue({
        id: 901n,
        orderNumber: 'SO-2026-0001',
        lines: [
          {
            id: 1001n,
            inventoryItemId: 501n,
            orderedQuantity: '2.0000',
            unitOfMeasureId: 1n,
            inventoryItem: { stockUomId: 1n },
          },
        ],
        customer: {
          id: 10n,
          name: 'Ahmed Tariq',
          phone: '+966501112233',
        },
      } as any);

      vi.mocked(prisma.fulfillment.create).mockResolvedValue({
        id: 301n,
        fulfillmentNumber: 'FUL-2026-0001',
        lines: [
          {
            id: 401n,
            inventoryItemId: 501n,
            reservedQuantity: '2.0000',
            unitOfMeasureId: 1n,
          },
        ],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 601n,
        shipmentNumber: 'SHP-2026-0001',
        status: 'DRAFT',
      } as any);

      const result = await linkService.createFulfillmentForOrder({
        salesOrderId: '901',
        companyId: '1',
        branchId: '10',
        warehouseId: '5',
        deliveryDetails: {
          deliveryMethod: 'STORE_DELIVERY',
          deliveryFee: 15,
          inlineAddress: {
            recipientName: 'Ahmed Tariq',
            recipientPhone: '+966501112233',
            country: 'SA',
            city: 'Riyadh',
            street: 'Olaya Street',
          },
        },
      });

      expect(result.isExisting).toBe(false);
      expect(prisma.fulfillment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fulfillmentNumber: 'FUL-2026-0001',
            status: 'ALLOCATED',
            sourceChannel: 'POS',
            lines: {
              create: [
                expect.objectContaining({
                  reservedQuantity: '2.0000',
                  baseUnitOfMeasureId: 1n,
                  unitOfMeasureId: 1n,
                }),
              ],
            },
          }),
        })
      );
      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentNumber: 'SHP-2026-0001',
            shipmentType: 'COMPANY_DELIVERY',
            status: 'DRAFT',
            addressSnapshot: expect.objectContaining({
              create: expect.objectContaining({
                recipientName: 'Ahmed Tariq',
                city: 'Riyadh',
              }),
            }),
          }),
        })
      );
      expect(prisma.salesOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 901n },
          data: { fulfillmentStatus: 'PENDING' },
        })
      );
      expect(prisma.fulfillmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          fulfillmentId: 301n,
          previousStatus: 'DRAFT',
          newStatus: 'ALLOCATED',
          changedByEmployeeId: null,
          operationType: 'POS_CREATE_FULFILLMENT',
          reason: 'Auto-created from POS Order #SO-2026-0001 (STORE_DELIVERY)',
          metadata: undefined,
        },
      });
      expect(prisma.shipmentStatusHistory.create).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 601n,
          previousStatus: 'DRAFT',
          newStatus: 'DRAFT',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: 'Shipment created from POS Order #SO-2026-0001',
        },
      });
    });

    it('generates 6-character pickup verification code for CUSTOMER_PICKUP delivery method', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue(null);

      vi.mocked(prisma.salesOrder.findUniqueOrThrow).mockResolvedValue({
        id: 902n,
        orderNumber: 'SO-2026-0002',
        lines: [],
        customer: { id: 11n, name: 'Layla Customer', phone: '+966555555555' },
      } as any);

      vi.mocked(prisma.fulfillment.create).mockResolvedValue({
        id: 302n,
        lines: [],
      } as any);

      vi.mocked(prisma.shipment.create).mockResolvedValue({
        id: 602n,
        shipmentNumber: 'SHP-2026-0002',
        status: 'DRAFT',
      } as any);

      await linkService.createFulfillmentForOrder({
        salesOrderId: '902',
        companyId: '1',
        branchId: '10',
        warehouseId: '5',
        deliveryDetails: {
          deliveryMethod: 'CUSTOMER_PICKUP',
          deliveryFee: 0,
          recipientName: 'Layla Customer',
          recipientPhone: '+966555555555',
        },
      });

      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentType: 'CUSTOMER_PICKUP',
            status: 'DRAFT',
            pickupVerificationCode: expect.stringMatching(/^[A-Z0-9]{6}$/),
          }),
        })
      );
    });

    it('returns existing records idempotently on retry without creating duplicates', async () => {
      const mockExistingFulfillment = {
        id: 301n,
        fulfillmentNumber: 'FUL-2026-0001',
        shipments: [
          {
            id: 601n,
            shipmentNumber: 'SHP-2026-0001',
          },
        ],
      };

      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue(
        mockExistingFulfillment as any
      );

      const result = await linkService.createFulfillmentForOrder({
        salesOrderId: '901',
        companyId: '1',
        branchId: '10',
        warehouseId: '5',
        deliveryDetails: {
          deliveryMethod: 'STORE_DELIVERY',
          deliveryFee: 0,
          recipientName: 'Ahmed Tariq',
          recipientPhone: '+966501112233',
        },
      });

      expect(result.isExisting).toBe(true);
      expect(prisma.fulfillment.create).not.toHaveBeenCalled();
      expect(prisma.shipment.create).not.toHaveBeenCalled();
    });
  });
});
