/**
 * Unit & Integration Tests: Batch Tracking & Serial Number Registration
 * Feature: 008-purchase-order-receiving (US8: T057)
 * @module test/purchasing/batch-serial-tracking.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';

describe('US8: Batch Tracking & Serial Number Registration during Receiving', () => {
  const receiveService = new PurchaseReceiveService();
  const poService = new PurchaseOrderService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let pieceUomId: bigint;
  let inventoryItemId: bigint;
  let approvedPOId: string;
  let poLineId: string;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    let pieceUom = await prisma.unitOfMeasure.findFirst({ where: { isBaseUnit: true } });
    if (!pieceUom) {
      const uomCat = await prisma.unitCategory.findFirstOrThrow();
      pieceUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `PC8-${suffix}`,
          name: 'Piece',
          symbol: 'pc',
          isBaseUnit: true,
          factorToBase: 1,
        },
      });
    }
    pieceUomId = pieceUom.id;

    const supplier = await prisma.supplier.create({
      data: {
        companyId: company.id,
        code: `SUP-TRK-${suffix}`,
        name: `Tracking Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-TRK-${suffix}`,
        name: `Tracked Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-TRK-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-TRK-${suffix}`,
        variantName: 'Tracked Variant',
        sku: `VSKU-TRK-${suffix}`,
        baseUomId: pieceUom.id,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-TRK-${suffix}`,
        stockUomId: pieceUom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    const draftPO = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: product.id.toString(),
          inventoryItemId: inventoryItemId.toString(),
          purchaseUomId: pieceUom.id.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '50.0000',
          unitPrice: '100.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);
    approvedPOId = approvedPO.id;
    poLineId = approvedPO.lines[0].id;
  });

  describe('Pure Tracking Items Validation', () => {
    it('1. Validates batch tracking with valid future expiry date and matching quantity', () => {
      const trackingItems = [
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'BATCH' as const,
          batchNumber: `BATCH-2026-${suffix}`,
          manufactureDate: '2026-01-01',
          expiryDate: '2027-12-31',
          quantity: '50.0000',
        },
      ];

      expect(() =>
        PurchaseReceiveService.validateTrackingItems(trackingItems, '50.0000')
      ).not.toThrow();
    });

    it('2. Rejects batch tracking with expired expiry date', () => {
      const trackingItems = [
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'BATCH' as const,
          batchNumber: `BATCH-EXP-${suffix}`,
          manufactureDate: '2020-01-01',
          expiryDate: '2021-01-01', // Expired
          quantity: '50.0000',
        },
      ];

      expect(() =>
        PurchaseReceiveService.validateTrackingItems(trackingItems, '50.0000')
      ).toThrow(/expired/i);
    });

    it('3. Validates unique serial numbers each with quantity 1.0000', () => {
      const trackingItems = [
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-001-${suffix}`,
          quantity: '1.0000',
        },
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-002-${suffix}`,
          quantity: '1.0000',
        },
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-003-${suffix}`,
          quantity: '1.0000',
        },
      ];

      expect(() =>
        PurchaseReceiveService.validateTrackingItems(trackingItems, '3.0000')
      ).not.toThrow();
    });

    it('4. Rejects duplicate serial numbers in receiving dock input', () => {
      const trackingItems = [
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-DUP-${suffix}`,
          quantity: '1.0000',
        },
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-DUP-${suffix}`, // Duplicate
          quantity: '1.0000',
        },
      ];

      expect(() =>
        PurchaseReceiveService.validateTrackingItems(trackingItems, '2.0000')
      ).toThrow(/duplicate serial/i);
    });

    it('5. Rejects serial items with quantity != 1.0000', () => {
      const trackingItems = [
        {
          inventoryItemId: inventoryItemId.toString(),
          trackingType: 'SERIAL' as const,
          serialNumber: `SN-QTY-${suffix}`,
          quantity: '2.0000', // Serial must be exactly 1
        },
      ];

      expect(() =>
        PurchaseReceiveService.validateTrackingItems(trackingItems, '2.0000')
      ).toThrow(/serial quantity must be exactly 1/i);
    });
  });

  describe('Receiving Receipt with Tracking Persistence', () => {
    it('6. Successfully creates goods receipt with captured batch numbers and persists to database', async () => {
      const batchNum = `LOT-TEST-${suffix}`;
      const receipt = await receiveService.createPurchaseReceipt({
        companyId: companyId.toString(),
        purchaseOrderId: approvedPOId,
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: supplierId.toString(),
        deliveryNoteNumber: `DN-TRK-${suffix}`,
        receivedDate: '2026-11-09',
        lines: [
          {
            purchaseOrderLineId: poLineId,
            lineNumber: 1,
            productId: productId.toString(),
            inventoryItemId: inventoryItemId.toString(),
            receivingUomId: pieceUomId.toString(),
            conversionFactorSnapshot: '1.000000',
            receivedQuantity: '10.0000',
            actualSupplierPriceBase: '100.0000',
            acceptedBaseQuantity: '10.0000',
            damagedStockBaseQuantity: '0.0000',
            damagedRejectedBaseQuantity: '0.0000',
            rejectedBaseQuantity: '0.0000',
            quarantineBaseQuantity: '0.0000',
            trackingItems: [
              {
                inventoryItemId: inventoryItemId.toString(),
                trackingType: 'BATCH',
                batchNumber: batchNum,
                manufactureDate: '2026-01-01',
                expiryDate: '2028-12-31',
                quantity: '10.0000',
              },
            ],
          },
        ],
      });

      expect(receipt.lines[0].trackingItems).toBeDefined();
      expect(receipt.lines[0].trackingItems).toHaveLength(1);
      expect(receipt.lines[0].trackingItems![0].batchNumber).toBe(batchNum);

      // Verify in database
      const dbTracking = await prisma.purchaseReceiptTrackingItem.findFirst({
        where: { batchNumber: batchNum },
      });
      expect(dbTracking).not.toBeNull();
      expect(dbTracking?.trackingType).toBe('BATCH');
    });
  });
});
