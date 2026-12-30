/**
 * Quality Inspection & Multi-Package Packing Unit Tests
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FulfillmentQualityService } from '@/modules/fulfillment/services/fulfillment-quality.service';
import { FulfillmentPackingService } from '@/modules/fulfillment/services/fulfillment-packing.service';
import { fulfillmentSettingsService } from '@/modules/fulfillment/services/fulfillment-settings.service';
import {
  getPackableQuantity,
  getRemainingPackableQuantity,
} from '@/modules/fulfillment/utils/fulfillment-math';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    fulfillment: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    fulfillmentLineItem: {
      update: vi.fn(),
    },
    qualityInspectionRecord: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    package: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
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
    nextNumber: vi.fn().mockImplementation(({ documentType }) => {
      if (documentType === 'QUALITY_INSPECTION') return Promise.resolve('QCI-2026-0001');
      if (documentType === 'PACKAGE') return Promise.resolve('PKG-0001');
      return Promise.resolve('DOC-0001');
    }),
  },
}));

describe('Quality Inspection & Packing Operations Tests', () => {
  let qualityService: FulfillmentQualityService;
  let packingService: FulfillmentPackingService;

  beforeEach(() => {
    vi.clearAllMocks();
    qualityService = new FulfillmentQualityService();
    packingService = new FulfillmentPackingService();
  });

  describe('recordInspection', () => {
    it('records PASSED inspection and updates accepted quantities on fulfillment lines', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        branchId: 10n,
        fulfillmentNumber: 'FUL-001',
        status: 'PICKED',
        lines: [
          {
            id: 601n,
            pickedQuantity: '10.0000',
            inventoryItem: { inventoryCode: 'ITEM-1' },
          },
        ],
        inspections: [],
      } as any);

      vi.mocked(prisma.qualityInspectionRecord.create).mockResolvedValue({
        id: 701n,
        inspectionNumber: 'QCI-2026-0001',
        fulfillmentId: 501n,
        roundNumber: 1,
        overallOutcome: 'PASSED',
        isManagerOverride: false,
        inspectedAt: new Date(),
        items: [
          {
            id: 801n,
            qualityInspectionId: 701n,
            fulfillmentLineId: 601n,
            checkedQuantity: '10.0000',
            passedQuantity: '10.0000',
            failedQuantity: '0.0000',
            fulfillmentLine: { inventoryItem: { inventoryCode: 'ITEM-1' } },
          },
        ],
      } as any);

      const result = await qualityService.recordInspection({
        companyId: '1',
        fulfillmentId: '501',
        items: [
          {
            fulfillmentLineId: '601',
            checkedQuantity: 10,
            passedQuantity: 10,
            failedQuantity: 0,
          },
        ],
      });

      expect(result.overallOutcome).toBe('PASSED');
      expect(prisma.fulfillment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 501n },
          data: { status: 'QUALITY_PASSED' },
        })
      );
      expect(prisma.fulfillmentLineItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 601n },
          data: { acceptedQuantity: '10.0000' },
        })
      );
    });

    it('rejects inspection if checked quantity exceeds picked quantity', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        lines: [
          {
            id: 601n,
            pickedQuantity: '5.0000',
          },
        ],
        inspections: [],
      } as any);

      await expect(
        qualityService.recordInspection({
          companyId: '1',
          fulfillmentId: '501',
          items: [
            {
              fulfillmentLineId: '601',
              checkedQuantity: 10, // Exceeds 5!
              passedQuantity: 10,
            },
          ],
        })
      ).rejects.toThrow(/cannot exceed picked quantity/);
    });
  });

  describe('createPackage', () => {
    it('creates package with physical dimensions and updates packed quantity', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 501n,
        branchId: 10n,
        fulfillmentNumber: 'FUL-001',
        status: 'QUALITY_PASSED',
        lines: [
          {
            id: 601n,
            inventoryItemId: 401n,
            acceptedQuantity: '10.0000',
            pickedQuantity: '10.0000',
            packedQuantity: '0.0000',
            unitOfMeasureId: 5n,
          },
        ],
        packages: [],
      } as any);

      vi.mocked(prisma.package.create).mockResolvedValue({
        id: 901n,
        packageNumber: 'PKG-0001',
        packageBarcode: 'PKG-FUL-001-PKG-0001',
        packageType: 'BOX',
        grossWeightKg: '2.500',
        netWeightKg: '2.200',
        lengthCm: '30.00',
        widthCm: '20.00',
        heightCm: '15.00',
        isLocked: false,
        packedAt: new Date(),
        items: [
          {
            id: 1001n,
            packageId: 901n,
            fulfillmentLineId: 601n,
            packedQuantity: '5.0000',
            inventoryItem: { inventoryCode: 'ITEM-1' },
            unitOfMeasure: { name: 'PCS' },
          },
        ],
      } as any);

      const result = await packingService.createPackage({
        companyId: '1',
        fulfillmentId: '501',
        packageType: 'BOX',
        grossWeightKg: 2.5,
        netWeightKg: 2.2,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        items: [
          {
            fulfillmentLineId: '601',
            packedQuantity: 5,
          },
        ],
      });

      expect(result.packageNumber).toBe('PKG-0001');
      expect(result.grossWeightKg).toBe(2.5);
      expect(result.items[0].packedQuantity).toBe(5);
      expect(prisma.fulfillmentLineItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 601n },
          data: { packedQuantity: '5.0000' },
        })
      );
    });

    it('rejects creating an empty package via schema validation', async () => {
      await expect(
        packingService.createPackage({
          companyId: '1',
          fulfillmentId: '501',
          items: [], // Empty!
        })
      ).rejects.toThrow();
    });

    it('rejects packing a RESERVED fulfillment before picking', async () => {
      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 502n,
        branchId: 10n,
        warehouseId: 20n,
        fulfillmentNumber: 'FUL-RESERVED-1',
        status: 'RESERVED',
        lines: [
          {
            id: 602n,
            inventoryItemId: 401n,
            acceptedQuantity: '0.0000',
            pickedQuantity: '0.0000',
            packedQuantity: '0.0000',
            unitOfMeasureId: 5n,
          },
        ],
        packages: [],
      } as any);

      await expect(
        packingService.createPackage({
          companyId: '1',
          fulfillmentId: '502',
          packageType: 'BOX',
          items: [{ fulfillmentLineId: '602', packedQuantity: 5 }],
        })
      ).rejects.toThrow(/Complete picking first/i);
    });

    it('allows packing a PICKED fulfillment using pickedQuantity when requireQualityInspection is false', async () => {
      vi.spyOn(
        fulfillmentSettingsService,
        'resolveEffectiveSettings'
      ).mockResolvedValueOnce({ requireQualityInspection: false } as any);

      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 503n,
        branchId: 10n,
        warehouseId: 20n,
        fulfillmentNumber: 'FUL-PICKED-1',
        status: 'PICKED',
        lines: [
          {
            id: 603n,
            inventoryItemId: 401n,
            acceptedQuantity: '0.0000',
            pickedQuantity: '5.0000',
            packedQuantity: '0.0000',
            unitOfMeasureId: 5n,
          },
        ],
        packages: [],
      } as any);

      vi.mocked(prisma.package.create).mockResolvedValue({
        id: 903n,
        packageNumber: 'PKG-0001',
        packageBarcode: 'PKG-FUL-PICKED-1-PKG-0001',
        packageType: 'BOX',
        isLocked: false,
        packedAt: new Date(),
        items: [
          {
            id: 1003n,
            packageId: 903n,
            fulfillmentLineId: 603n,
            packedQuantity: '5.0000',
            inventoryItem: { inventoryCode: 'ITEM-1' },
            unitOfMeasure: { name: 'PCS' },
          },
        ],
      } as any);

      const result = await packingService.createPackage({
        companyId: '1',
        fulfillmentId: '503',
        packageType: 'BOX',
        items: [{ fulfillmentLineId: '603', packedQuantity: 5 }],
      });

      expect(result.packageNumber).toBe('PKG-0001');
      expect(prisma.fulfillmentLineItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 603n },
          data: { packedQuantity: '5.0000' },
        })
      );
    });

    it('rejects packing a PICKED fulfillment when requireQualityInspection is true', async () => {
      vi.spyOn(
        fulfillmentSettingsService,
        'resolveEffectiveSettings'
      ).mockResolvedValueOnce({ requireQualityInspection: true } as any);

      vi.mocked(prisma.fulfillment.findFirst).mockResolvedValue({
        id: 504n,
        branchId: 10n,
        warehouseId: 20n,
        fulfillmentNumber: 'FUL-PICKED-QC',
        status: 'PICKED',
        lines: [
          {
            id: 604n,
            inventoryItemId: 401n,
            acceptedQuantity: '0.0000',
            pickedQuantity: '5.0000',
            packedQuantity: '0.0000',
            unitOfMeasureId: 5n,
          },
        ],
        packages: [],
      } as any);

      await expect(
        packingService.createPackage({
          companyId: '1',
          fulfillmentId: '504',
          packageType: 'BOX',
          items: [{ fulfillmentLineId: '604', packedQuantity: 5 }],
        })
      ).rejects.toThrow(/Quality inspection is required/i);
    });
  });

  describe('fulfillment-math packable helpers', () => {
    it('prefers acceptedQuantity when > 0, otherwise falls back to pickedQuantity', () => {
      expect(
        getPackableQuantity({ acceptedQuantity: 4, pickedQuantity: 5 }).toNumber()
      ).toBe(4);
      expect(
        getPackableQuantity({ acceptedQuantity: 0, pickedQuantity: 5 }).toNumber()
      ).toBe(5);
      expect(
        getRemainingPackableQuantity({
          acceptedQuantity: 0,
          pickedQuantity: 5,
          packedQuantity: 2,
        }).toNumber()
      ).toBe(3);
    });
  });

  describe('lockPackagesPostDispatch', () => {
    it('sets isLocked: true on all packages linked to shipment', async () => {
      await packingService.lockPackagesPostDispatch('555');

      expect(prisma.package.updateMany).toHaveBeenCalledWith({
        where: { shipmentId: 555n },
        data: { isLocked: true },
      });
    });
  });
});
