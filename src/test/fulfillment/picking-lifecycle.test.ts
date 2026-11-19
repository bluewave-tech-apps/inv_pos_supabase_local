/**
 * Picking Operations & Lifecycle Unit Tests
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FulfillmentPickingService } from '@/modules/fulfillment/services/fulfillment-picking.service';
import { prisma } from '@/lib/db/prisma';
import { stockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    fulfillment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    pickingTask: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    pickingTaskItem: {
      update: vi.fn(),
      findUnique: vi.fn(),
    },
    fulfillmentLineItem: {
      update: vi.fn(),
    },
    inventorySerialNumber: {
      findFirst: vi.fn(),
    },
    pickingItemSerial: {
      upsert: vi.fn(),
    },
    fulfillmentException: {
      create: vi.fn(),
    },
    fulfillmentStatusHistory: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}));

vi.mock('@/modules/documents/services/document-sequence.service', () => ({
  documentSequenceService: {
    nextNumber: vi.fn().mockResolvedValue('PCK-2026-0001'),
  },
}));

vi.mock('@/modules/inventory/services/stock-posting-engine.service', () => ({
  stockPostingEngine: {
    postTransaction: vi.fn(),
  },
}));

describe('Warehouse Picking Operations & Lifecycle Tests', () => {
  let service: FulfillmentPickingService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FulfillmentPickingService();
  });

  describe('createPickingTask', () => {
    it('creates a picking task and transitions fulfillment to PICKING', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        branchId: 10n,
        warehouseId: 30n,
        fulfillmentNumber: 'FUL-001',
        status: 'RESERVED',
        lines: [
          {
            id: 601n,
            inventoryItemId: 401n,
            requestedQuantity: '5.0000',
            inventoryItem: { inventoryCode: 'ITEM-1' },
          },
        ],
      } as any);

      vi.mocked(prisma.pickingTask.create).mockResolvedValue({
        id: 701n,
        taskNumber: 'PCK-2026-0001',
        warehouseId: 30n,
        fulfillmentId: 501n,
        status: 'PENDING',
        items: [
          {
            id: 801n,
            pickingTaskId: 701n,
            fulfillmentLineId: 601n,
            inventoryItemId: 401n,
            requestedQuantity: '5.0000',
            pickedQuantity: '0.0000',
            shortageQuantity: '0.0000',
            damagedQuantity: '0.0000',
            inventoryItem: { id: 401n, inventoryCode: 'ITEM-1' },
            serials: [],
          },
        ],
        warehouse: { name: 'Main Warehouse' },
        fulfillment: { fulfillmentNumber: 'FUL-001' },
      } as any);

      const result = await service.createPickingTask({
        companyId: '1',
        fulfillmentId: '501',
      });

      expect(result.taskNumber).toBe('PCK-2026-0001');
      expect(result.status).toBe('PENDING');
      expect(prisma.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 501n },
          data: { status: 'PICKING' },
        })
      );
    });
  });

  describe('confirmPickedItems', () => {
    it('updates picked quantity and marks task COMPLETED without altering physical stock balance', async () => {
      vi.mocked(prisma.pickingTask.findFirst).mockResolvedValue({
        id: 701n,
        taskNumber: 'PCK-2026-0001',
        fulfillmentId: 501n,
        fulfillment: { status: 'PICKING' },
        items: [
          {
            id: 801n,
            fulfillmentLineId: 601n,
            inventoryItemId: 401n,
            requestedQuantity: '5.0000',
          },
        ],
      } as any);

      vi.mocked(prisma.pickingTask.update).mockResolvedValue({
        id: 701n,
        taskNumber: 'PCK-2026-0001',
        warehouseId: 30n,
        fulfillmentId: 501n,
        status: 'COMPLETED',
        completedAt: new Date(),
        items: [
          {
            id: 801n,
            pickingTaskId: 701n,
            fulfillmentLineId: 601n,
            inventoryItemId: 401n,
            requestedQuantity: '5.0000',
            pickedQuantity: '5.0000',
            shortageQuantity: '0.0000',
            damagedQuantity: '0.0000',
            inventoryItem: { id: 401n, inventoryCode: 'ITEM-1' },
            serials: [],
          },
        ],
      } as any);

      const result = await service.confirmPickedItems({
        companyId: '1',
        pickingTaskId: '701',
        items: [
          {
            pickingTaskItemId: '801',
            pickedQuantity: 5,
          },
        ],
      });

      expect(result.status).toBe('COMPLETED');
      expect(prisma.fulfillmentLineItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 601n },
          data: { pickedQuantity: '5.0000' },
        })
      );
      // Verify zero call to StockPostingEngine for sales issue during picking
      expect(stockPostingEngine.postTransaction).not.toHaveBeenCalled();
    });

    it('rejects confirmation if picked quantity exceeds requested quantity', async () => {
      vi.mocked(prisma.pickingTask.findFirst).mockResolvedValue({
        id: 701n,
        items: [
          {
            id: 801n,
            fulfillmentLineId: 601n,
            requestedQuantity: '5.0000',
          },
        ],
      } as any);

      await expect(
        service.confirmPickedItems({
          companyId: '1',
          pickingTaskId: '701',
          items: [
            {
              pickingTaskItemId: '801',
              pickedQuantity: 6, // Exceeds 5!
            },
          ],
        })
      ).rejects.toThrow(/cannot exceed requested quantity/);
    });
  });

  describe('recordDamagedItems', () => {
    it('routes condition reclassification through StockPostingEngine with STATUS_TRANSFER', async () => {
      vi.mocked(prisma.pickingTaskItem.findUnique).mockResolvedValue({
        id: 801n,
        inventoryItemId: 401n,
        pickingTask: {
          taskNumber: 'PCK-001',
          warehouseId: 30n,
          fulfillmentId: 501n,
        },
      } as any);

      await service.recordDamagedItems({
        companyId: '1',
        pickingTaskId: '701',
        pickingTaskItemId: '801',
        damagedQuantity: 2,
        defectDescription: 'Crushed box in bin B-12',
      });

      expect(stockPostingEngine.postTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionType: 'STATUS_TRANSFER',
          lines: [
            expect.objectContaining({
              inventoryItemId: '401',
              quantity: 2,
              stockStatus: 'DAMAGED',
            }),
          ],
        }),
        undefined
      );

      expect(prisma.fulfillmentException.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            exceptionType: 'DAMAGED_STOCK',
            fulfillmentId: 501n,
          }),
        })
      );
    });
  });
});
