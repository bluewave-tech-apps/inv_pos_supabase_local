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
        status: 'READY_FOR_PICKUP',
        pickupVerificationCode: 'ABC999',
      } as any);

      await shipmentService.createShipmentForFulfillment({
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
      });

      expect(prisma.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentType: 'CUSTOMER_PICKUP',
            status: 'READY_FOR_PICKUP',
            pickupVerificationCode: expect.any(String),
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
        status: 'READY_FOR_PICKUP',
        pickupVerificationCode: 'VALID1',
        goodsIssueTransactionId: 9902n,
        fulfillment: { id: 102n, status: 'READY_FOR_PICKUP' },
        items: [],
      } as any);

      vi.mocked(prisma.shipment.update).mockResolvedValue({
        id: 702n,
        status: 'DELIVERED',
      } as any);

      const result = await shipmentService.verifyCustomerPickupAndHandover({
        companyId: '1',
        shipmentId: '702',
        pickupVerificationCode: 'valid1',
        recipientIdDocument: 'ID-123456',
      });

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
          data: { status: 'DELIVERED' },
        })
      );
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
});
