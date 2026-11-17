/**
 * Integration Tests: InventoryItem Auto-Resolution, Quick-Onboarding & Draft Receipt Association
 * Feature: 008-purchase-order-receiving
 * @module test/purchasing/inventory-item-association.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { quickOnboardInventoryItem } from '@/modules/inventory/services/inventory-items.service';

describe('Purchase Receiving: InventoryItem Association & Quick-Onboarding', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let categoryId: bigint;
  let pieceUomId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: {
        companyId: company.id,
        isActive: true,
        warehouses: {
          some: {
            warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
            transitWarehouseSettings: { none: {} },
            warehouseStatus: { isActive: true },
          },
        },
      },
      include: {
        warehouses: {
          where: {
            warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
            transitWarehouseSettings: { none: {} },
            warehouseStatus: { isActive: true },
          },
        },
      },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    let pieceUom = await prisma.unitOfMeasure.findFirst({ where: { isBaseUnit: true } });
    if (!pieceUom) {
      const uomCat = await prisma.unitCategory.findFirstOrThrow();
      pieceUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `PC-INV-${suffix}`,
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
        code: `SUP-INV-${suffix}`,
        name: `Inv Assoc Supplier ${suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    categoryId = cat.id;
  });

  it('1. Quick-onboards a standalone product (hasVariants=false) from a Draft Receipt and posts stock atomically', async () => {
    // 1. Standalone product with NO ProductVariant and NO InventoryItem
    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-STD-${suffix}`,
        name: `Standalone Test Product ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        hasVariants: false,
        baseUomId: pieceUomId,
        primarySku: `SKU-STD-${suffix}`,
        trackBatchLot: true,
        trackExpiration: true,
      },
    });

    // 2. Create & Approve PO (line has no inventoryItemId yet)
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-17',
      lines: [
        {
          lineNumber: 1,
          productId: product.id.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '25.0000',
          unitPrice: '40.0000',
        },
      ],
    });
    expect(po.lines[0].inventoryItemId).toBeNull();

    await poService.submitPurchaseOrder(po.id);
    await poService.approvePurchaseOrder(po.id);

    // 3. Create Draft Receipt (still missing inventoryItemId like existing broken drafts)
    const draftReceipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: po.id,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      receivedDate: '2026-11-17',
      lines: [
        {
          purchaseOrderLineId: po.lines[0].id,
          lineNumber: 1,
          productId: product.id.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '25.0000',
          actualSupplierPriceBase: '40.0000',
        },
      ],
    });
    expect(draftReceipt.lines[0].inventoryItemId).toBeNull();

    // Posting before association gives a clear actionable error
    await expect(
      receiveService.postPurchaseReceipt({
        purchaseReceiptId: draftReceipt.id,
        idempotencyKey: `post-fail-${suffix}-001`,
      })
    ).rejects.toThrow(/missing InventoryItem association/i);

    // 4. Quick-onboard & associate directly from the receipt line
    const onboarded = await receiveService.quickOnboardAndAssociateLine(companyId, {
      productId: product.id.toString(),
      variantId: null,
      inventoryCode: `INV-STD-${suffix}`,
      stockUomId: pieceUomId.toString(),
      warehouseId: warehouseId.toString(),
      assignWarehouse: true,
      purchaseOrderLineId: po.lines[0].id,
      purchaseReceiptLineId: draftReceipt.lines[0].id,
      trackingPolicy: {
        isBatchTracked: true,
        isSerialTracked: false,
        isExpiryTracked: true,
        isMfgDateTracked: false,
        issueStrategy: 'FEFO',
        minShelfLifeDays: 0,
        requireSupplierBatch: false,
      },
    });

    expect(onboarded.createdNewVariant).toBe(true);
    expect(onboarded.createdNewInventoryItem).toBe(true);
    expect(onboarded.inventoryCode).toBe(`INV-STD-${suffix}`);

    // Verify warehouse assignment and tracking policy were created
    const whSetting = await prisma.inventoryItemWarehouseSetting.findUnique({
      where: {
        inventoryItemId_warehouseId: {
          inventoryItemId: BigInt(onboarded.inventoryItemId),
          warehouseId,
        },
      },
    });
    expect(whSetting?.isReceivingAllowed).toBe(true);

    // 5. Post the receipt now -> succeeds and increments StockBalance
    const posted = await receiveService.postPurchaseReceipt({
      purchaseReceiptId: draftReceipt.id,
      idempotencyKey: `post-ok-${suffix}-001`,
    });

    expect(posted.status).toBe('POSTED');
    expect(posted.parentPurchaseOrderStatus).toBe('FULLY_RECEIVED');

    const balance = await prisma.stockBalance.findFirst({
      where: {
        companyId,
        inventoryItemId: BigInt(onboarded.inventoryItemId),
        warehouseId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(balance!.quantityOnHand.toString()).toNumber()).toBe(25);
  });

  it('2. Auto-resolves an existing InventoryItem during PO creation, PO balances, and Receipt creation', async () => {
    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-AUT-${suffix}`,
        name: `Auto Resolve Product ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        hasVariants: false,
        baseUomId: pieceUomId,
        primarySku: `SKU-AUT-${suffix}`,
      },
    });

    const onboarded = await quickOnboardInventoryItem(companyId, {
      productId: product.id.toString(),
      inventoryCode: `INV-AUT-${suffix}`,
    });

    // Create PO WITHOUT explicitly supplying inventoryItemId
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-17',
      lines: [
        {
          lineNumber: 1,
          productId: product.id.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '10.0000',
          unitPrice: '15.0000',
        },
      ],
    });

    expect(po.lines[0].inventoryItemId).toBe(onboarded.item.id);
    expect(po.lines[0].inventoryCode).toBe(`INV-AUT-${suffix}`);

    await poService.submitPurchaseOrder(po.id);
    await poService.approvePurchaseOrder(po.id);

    const balances = await receiveService.getPOLineBalances(po.id);
    expect(balances[0].inventoryItemId).toBe(onboarded.item.id);
    expect(balances[0].inventoryCode).toBe(`INV-AUT-${suffix}`);

    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: po.id,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      receivedDate: '2026-11-17',
      lines: [
        {
          purchaseOrderLineId: po.lines[0].id,
          lineNumber: 1,
          productId: product.id.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '10.0000',
          actualSupplierPriceBase: '15.0000',
        },
      ],
    });

    expect(receipt.lines[0].inventoryItemId).toBe(onboarded.item.id);
    expect(receipt.lines[0].inventoryCode).toBe(`INV-AUT-${suffix}`);
  });

  it('3. Associates an existing InventoryItem to a Draft Receipt line and rejects mismatched products', async () => {
    const productA = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-LKA-${suffix}`,
        name: `Link Product A ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        hasVariants: false,
        baseUomId: pieceUomId,
        primarySku: `SKU-LKA-${suffix}`,
      },
    });
    const productB = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-LKB-${suffix}`,
        name: `Link Product B ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        hasVariants: false,
        baseUomId: pieceUomId,
        primarySku: `SKU-LKB-${suffix}`,
      },
    });

    // Create PO & Draft Receipt for Product A before InventoryItem exists
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-17',
      lines: [
        {
          lineNumber: 1,
          productId: productA.id.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '5.0000',
          unitPrice: '20.0000',
        },
      ],
    });
    await poService.submitPurchaseOrder(po.id);
    await poService.approvePurchaseOrder(po.id);

    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: po.id,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      receivedDate: '2026-11-17',
      lines: [
        {
          purchaseOrderLineId: po.lines[0].id,
          lineNumber: 1,
          productId: productA.id.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '5.0000',
          actualSupplierPriceBase: '20.0000',
        },
      ],
    });

    // Onboard both A and B independently
    const itemA = await quickOnboardInventoryItem(companyId, {
      productId: productA.id.toString(),
      inventoryCode: `INV-LKA-${suffix}`,
    });
    const itemB = await quickOnboardInventoryItem(companyId, {
      productId: productB.id.toString(),
      inventoryCode: `INV-LKB-${suffix}`,
    });

    // Reject associating Product B's InventoryItem onto Product A's receipt line
    await expect(
      receiveService.associateInventoryItemToReceiptLine(companyId, {
        purchaseReceiptLineId: receipt.lines[0].id,
        inventoryItemId: itemB.item.id,
        alsoUpdatePoLine: true,
      })
    ).rejects.toThrow(/different product/i);

    // Associate Product A's InventoryItem and post
    const updatedReceipt = await receiveService.associateInventoryItemToReceiptLine(companyId, {
      purchaseReceiptLineId: receipt.lines[0].id,
      inventoryItemId: itemA.item.id,
      alsoUpdatePoLine: true,
    });

    expect(updatedReceipt.lines[0].inventoryItemId).toBe(itemA.item.id);
    expect(updatedReceipt.lines[0].inventoryCode).toBe(`INV-LKA-${suffix}`);

    const posted = await receiveService.postPurchaseReceipt({
      purchaseReceiptId: receipt.id,
      idempotencyKey: `post-lka-${suffix}-001`,
    });
    expect(posted.status).toBe('POSTED');
  });

  it('4. Blocks PO creation against Virtual Transit Warehouse and recovers legacy Draft Receipts via reassignReceiptWarehouse', async () => {
    const transitWh = await prisma.warehouse.findFirst({
      where: {
        branchId,
        OR: [
          { warehouseCode: 'WH-TRANSIT-VIRTUAL' },
          { transitWarehouseSettings: { some: {} } },
        ],
      },
    });
    if (!transitWh) {
      return;
    }

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-TRN-${suffix}`,
        name: `Transit Guard Product ${suffix}`,
        categoryId,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        hasVariants: false,
        baseUomId: pieceUomId,
        primarySku: `SKU-TRN-${suffix}`,
      },
    });
    const onboarded = await quickOnboardInventoryItem(companyId, {
      productId: product.id.toString(),
      inventoryCode: `INV-TRN-${suffix}`,
    });

    // 4a. Creating a PO directly on WH-TRANSIT-VIRTUAL is rejected
    await expect(
      poService.createPurchaseOrder({
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: transitWh.id.toString(),
        supplierId: supplierId.toString(),
        orderDate: '2026-11-17',
        lines: [
          {
            lineNumber: 1,
            productId: product.id.toString(),
            inventoryItemId: onboarded.item.id,
            purchaseUomId: pieceUomId.toString(),
            conversionFactor: '1.000000',
            orderedQuantity: '4.0000',
            unitPrice: '30.0000',
          },
        ],
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    // 4b. Simulate an existing legacy PO + Draft Receipt already pointing to WH-TRANSIT-VIRTUAL
    const legacyPo = await prisma.purchaseOrder.create({
      data: {
        companyId,
        branchId,
        warehouseId: transitWh.id,
        supplierId,
        poNumber: `PO-TRN-${suffix}`,
        status: 'APPROVED',
        orderDate: new Date('2026-11-17'),
        lines: {
          create: {
            lineNumber: 1,
            productId: product.id,
            variantId: BigInt(onboarded.variantId),
            inventoryItemId: BigInt(onboarded.item.id),
            purchaseUomId: pieceUomId,
            conversionFactor: new Decimal(1),
            orderedQuantity: new Decimal(4),
            orderedBaseQuantity: new Decimal(4),
            remainingBaseQuantity: new Decimal(4),
            unitPrice: new Decimal(30),
            lineTotal: new Decimal(120),
          },
        },
      },
      include: { lines: true },
    });

    const legacyReceipt = await prisma.purchaseReceipt.create({
      data: {
        companyId,
        purchaseOrderId: legacyPo.id,
        branchId,
        warehouseId: transitWh.id,
        supplierId,
        receiptNumber: `GRN-TRN-${suffix}`,
        status: 'DRAFT',
        receivedDate: new Date('2026-11-17'),
        idempotencyKey: `grn-trn-${suffix}`,
        lines: {
          create: {
            purchaseOrderLineId: legacyPo.lines[0].id,
            lineNumber: 1,
            productId: product.id,
            variantId: BigInt(onboarded.variantId),
            inventoryItemId: BigInt(onboarded.item.id),
            receivingUomId: pieceUomId,
            conversionFactorSnapshot: new Decimal(1),
            receivedQuantity: new Decimal(4),
            receivedBaseQuantity: new Decimal(4),
            acceptedBaseQuantity: new Decimal(4),
            poUnitPriceBase: new Decimal(30),
            actualSupplierPriceBase: new Decimal(30),
            inspectionStatus: 'NOT_REQUIRED',
          },
        },
      },
    });

    const fetched = await receiveService.getPurchaseReceiptById(legacyReceipt.id.toString());
    expect(fetched?.isVirtualTransitWarehouse).toBe(true);

    // Posting while on WH-TRANSIT-VIRTUAL fails cleanly
    await expect(
      receiveService.postPurchaseReceipt({
        purchaseReceiptId: legacyReceipt.id.toString(),
        idempotencyKey: `post-trn-fail-${suffix}`,
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    // Reassigning to WH-TRANSIT-VIRTUAL itself is rejected
    await expect(
      receiveService.reassignReceiptWarehouse(companyId, {
        purchaseReceiptId: legacyReceipt.id.toString(),
        warehouseId: transitWh.id.toString(),
        alsoUpdatePoIfTransit: true,
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    // Reassign to physical warehouse -> updates both receipt and legacy PO, then posts!
    const reassigned = await receiveService.reassignReceiptWarehouse(companyId, {
      purchaseReceiptId: legacyReceipt.id.toString(),
      warehouseId: warehouseId.toString(),
      alsoUpdatePoIfTransit: true,
    });
    expect(reassigned.warehouseId).toBe(warehouseId.toString());
    expect(reassigned.isVirtualTransitWarehouse).toBe(false);

    const updatedPo = await poService.getPurchaseOrderById(legacyPo.id.toString());
    expect(updatedPo?.warehouseId).toBe(warehouseId.toString());
    expect(updatedPo?.isVirtualTransitWarehouse).toBe(false);

    const posted = await receiveService.postPurchaseReceipt({
      purchaseReceiptId: legacyReceipt.id.toString(),
      idempotencyKey: `post-trn-ok-${suffix}`,
    });
    expect(posted.status).toBe('POSTED');
  });
});
