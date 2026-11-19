/**
 * Fulfillment Allocation Precedence & Concurrency Test Suite
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FulfillmentAllocationService } from '@/modules/fulfillment/services/fulfillment-allocation.service';
import { prisma } from '@/lib/db/prisma';
import { stockReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    salesOrder: {
      findFirst: vi.fn(),
    },
    warehouse: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    fulfillment: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    fulfillmentLineItem: {
      update: vi.fn(),
    },
    stockBalance: {
      findMany: vi.fn(),
    },
    fulfillmentStatusHistory: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}));

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    nextNumber: vi.fn().mockResolvedValue('FUL-2026-0001'),
  },
}));

vi.mock('@/modules/inventory/services/stock-reservations.service', () => ({
  stockReservationsService: {
    createReservation: vi.fn(),
    releaseReservation: vi.fn(),
  },
}));

describe('Fulfillment Allocation Precedence & Reservation Tests', () => {
  let service: FulfillmentAllocationService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FulfillmentAllocationService();
  });

  describe('createFulfillmentFromOrder', () => {
    it('generates a fulfillment with PENDING_ALLOCATION status from confirmed order', async () => {
      const mockSalesOrder = {
        id: 101n,
        companyId: 1n,
        branchId: 10n,
        shippingAddressId: 50n,
        orderNumber: 'SO-1001',
        lines: [
          {
            id: 201n,
            warehouseId: 30n,
            unitOfMeasureId: 5n,
            inventoryItem: { id: 401n, stockUomId: 5n, stockUom: { name: 'PCS' } },
            unitOfMeasure: { name: 'PCS' },
          },
        ],
      };

      vi.mocked(prisma.salesOrder.findFirst).mockResolvedValue(mockSalesOrder as any);
      vi.mocked(prisma.fulfillment.create).mockResolvedValue({
        id: 501n,
        companyId: 1n,
        branchId: 10n,
        warehouseId: 30n,
        salesOrderId: 101n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'PENDING_ALLOCATION',
        priority: 'NORMAL',
        crossBranchApproved: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        lines: [
          {
            id: 601n,
            fulfillmentId: 501n,
            salesOrderLineId: 201n,
            inventoryItemId: 401n,
            unitOfMeasureId: 5n,
            baseUnitOfMeasureId: 5n,
            conversionFactor: '1.0000',
            requestedQuantity: '10.0000',
            reservedQuantity: '0.0000',
            pickedQuantity: '0.0000',
            acceptedQuantity: '0.0000',
            packedQuantity: '0.0000',
            issuedQuantity: '0.0000',
            cancelledQuantity: '0.0000',
          },
        ],
      } as any);

      const result = await service.createFulfillmentFromOrder({
        companyId: '1',
        salesOrderId: '101',
        lines: [
          {
            salesOrderLineId: '201',
            inventoryItemId: '401',
            requestedQuantity: 10,
            unitOfMeasureId: '5',
          },
        ],
      });

      expect(result.fulfillmentNumber).toBe('FUL-2026-0001');
      expect(result.status).toBe('PENDING_ALLOCATION');
      expect(result.lines).toHaveLength(1);
      expect(result.lines[0].requestedQuantity).toBe(10);
      expect(result.lines[0].reservedQuantity).toBe(0);
    });
  });

  describe('allocateFulfillment', () => {
    it('requires cross-branch approval if warehouse branch differs from order branch', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'PENDING_ALLOCATION',
        warehouseId: 30n,
        crossBranchApproved: false,
        salesOrder: { branchId: 10n },
        lines: [],
      } as any);

      vi.mocked(prisma.warehouse.findUnique).mockResolvedValue({
        id: 30n,
        branchId: 20n, // Different branch!
        name: 'Regional Warehouse B',
      } as any);

      const result = await service.allocateFulfillment({
        companyId: '1',
        fulfillmentId: '501',
        idempotencyKey: 'idemp-1',
      });

      expect(result.success).toBe(false);
      expect(result.requiresCrossBranchApproval).toBe(true);
    });

    it('reserves stock and sets status to RESERVED when full stock is available', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'PENDING_ALLOCATION',
        warehouseId: 30n,
        crossBranchApproved: false,
        salesOrder: { branchId: 10n },
        lines: [
          {
            id: 601n,
            inventoryItemId: 401n,
            requestedQuantity: '10.0000',
          },
        ],
      } as any);

      vi.mocked(prisma.warehouse.findUnique).mockResolvedValue({
        id: 30n,
        branchId: 10n, // Same branch
        name: 'Main Warehouse A',
      } as any);

      // Mock lock service to not block
      vi.spyOn(service['countLockService'], 'evaluateLock').mockResolvedValue({
        isBlocked: false,
      } as any);

      // Mock stock reservation
      vi.mocked(stockReservationsService.createReservation).mockResolvedValue({
        id: '999',
        reservationNumber: 'RES-0001',
        status: 'ACTIVE',
        lines: [
          {
            id: '888',
            inventoryItemId: '401',
            quantityRequested: 10,
            quantityReserved: 10,
          },
        ],
      } as any);

      const result = await service.allocateFulfillment({
        companyId: '1',
        fulfillmentId: '501',
        idempotencyKey: 'idemp-2',
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe('RESERVED');
      expect(result.hasBackorders).toBe(false);
      expect(stockReservationsService.createReservation).toHaveBeenCalled();
    });

    it('blocks allocation if warehouse is under HARD_FREEZE stock count lock', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'PENDING_ALLOCATION',
        warehouseId: 30n,
        crossBranchApproved: false,
        salesOrder: { branchId: 10n },
        lines: [],
      } as any);

      vi.mocked(prisma.warehouse.findUnique).mockResolvedValue({
        id: 30n,
        branchId: 10n,
        name: 'Locked Warehouse',
      } as any);

      vi.spyOn(service['countLockService'], 'evaluateLock').mockResolvedValue({
        isBlocked: true,
        lockMode: 'HARD_FREEZE',
      } as any);

      await expect(
        service.allocateFulfillment({
          companyId: '1',
          fulfillmentId: '501',
          idempotencyKey: 'idemp-3',
        })
      ).rejects.toThrow(/HARD_FREEZE stock count lock/);
    });
  });

  describe('cancelFulfillment', () => {
    it('releases reserved stock via StockReservationsService and sets status to CANCELLED', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'RESERVED',
        lines: [
          {
            id: 601n,
            stockReservationId: 999n,
          },
        ],
      } as any);

      vi.mocked(prisma.fulfillment.update).mockResolvedValue({
        id: 501n,
        companyId: 1n,
        branchId: 10n,
        warehouseId: 30n,
        salesOrderId: 101n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'CANCELLED',
        priority: 'NORMAL',
        crossBranchApproved: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        lines: [],
      } as any);

      const result = await service.cancelFulfillment({
        companyId: '1',
        fulfillmentId: '501',
        reason: 'Customer requested cancellation prior to packing',
      });

      expect(result.status).toBe('CANCELLED');
      expect(stockReservationsService.releaseReservation).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: '999',
        }),
        undefined
      );
    });
  });
});
