/**
 * Integration Test: Atomic Stock Posting & PO Fulfillment Recalculation
 * Feature: 008-purchase-order-receiving (US5: T040)
 * @module test/purchasing/stock-posting-integration.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { QualityInspectionService } from '@/modules/purchasing/services/quality-inspection.service';

describe('US5: Atomic Inventory Posting & PO Fulfillment Recalculation', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();
  const qaService = new QualityInspectionService();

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
          code: `PC5-${suffix}`,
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
        code: `SUP-PST-${suffix}`,
        name: `Posting Test Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-PST-${suffix}`,
        name: `Posting Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-PST-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-PST-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-PST-${suffix}`,
        baseUomId: pieceUom.id,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-PST-${suffix}`,
        stockUomId: pieceUom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    // Create and approve a PO for 100 units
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
          orderedQuantity: '100.0000',
          unitPrice: '50.0000',
          discountValue: '0.0000',
          taxRatePercent: '0.0000',
          isInspectionRequired: false,
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);
    approvedPOId = approvedPO.id;
    poLineId = approvedPO.lines[0].id;
  });

  it('1. Posts goods receipt atomically: updates balances, creates ledger entries, and sets PO to PARTIALLY_RECEIVED', async () => {
    // 1. Receive 40 units (partial delivery)
    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: `DN-PST-1-${suffix}`,
      receivedDate: '2026-11-09',
      lines: [
        {
          purchaseOrderLineId: poLineId,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '40.0000',
          actualSupplierPriceBase: '50.0000',
          acceptedBaseQuantity: '35.0000',
          damagedStockBaseQuantity: '5.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    });

    expect(receipt.status).toBe('DRAFT');

    // 2. Post the receipt
    const postResult = await receiveService.postPurchaseReceipt({
      purchaseReceiptId: receipt.id,
      idempotencyKey: `idemp-post-1-${suffix}-${Date.now()}`,
    });

    expect(postResult.success).toBe(true);
    expect(postResult.status).toBe('POSTED');
    expect(postResult.inventoryTransactionId).toBeDefined();
    expect(postResult.parentPurchaseOrderStatus).toBe('PARTIALLY_RECEIVED');
    expect(postResult.ledgerEntriesCount).toBeGreaterThanOrEqual(1);

    // 3. Verify stock balances were created/incremented in warehouse
    const availableBalance = await prisma.stockBalance.findFirst({
      where: {
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(availableBalance).not.toBeNull();
    expect(new Decimal(availableBalance!.quantityOnHand.toString()).toNumber()).toBe(35);

    const damagedBalance = await prisma.stockBalance.findFirst({
      where: {
        warehouseId,
        inventoryItemId,
        stockStatus: 'DAMAGED',
      },
    });
    expect(damagedBalance).not.toBeNull();
    expect(new Decimal(damagedBalance!.quantityOnHand.toString()).toNumber()).toBe(5);

    // 4. Verify parent PO fulfillment state
    const updatedPO = await poService.getPurchaseOrderById(approvedPOId);
    expect(updatedPO).not.toBeNull();
    expect(updatedPO!.status).toBe('PARTIALLY_RECEIVED');
    expect(updatedPO!.lines[0].receivedBaseQuantity).toBe('40.0000');
    expect(updatedPO!.lines[0].remainingBaseQuantity).toBe('60.0000');
  });

  it('2. Completes remaining 60 units and transitions parent PO to FULLY_RECEIVED', async () => {
    // Receive final 60 units
    const receipt2 = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: `DN-PST-2-${suffix}`,
      receivedDate: '2026-11-09',
      lines: [
        {
          purchaseOrderLineId: poLineId,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '60.0000',
          actualSupplierPriceBase: '50.0000',
          acceptedBaseQuantity: '60.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    });

    const postResult2 = await receiveService.postPurchaseReceipt({
      purchaseReceiptId: receipt2.id,
      idempotencyKey: `idemp-post-2-${suffix}-${Date.now()}`,
    });

    expect(postResult2.status).toBe('POSTED');
    expect(postResult2.parentPurchaseOrderStatus).toBe('FULLY_RECEIVED');

    const finalizedPO = await poService.getPurchaseOrderById(approvedPOId);
    expect(finalizedPO).not.toBeNull();
    expect(finalizedPO!.status).toBe('FULLY_RECEIVED');
    expect(finalizedPO!.lines[0].receivedBaseQuantity).toBe('100.0000');
    expect(finalizedPO!.lines[0].remainingBaseQuantity).toBe('0.0000');
  });

  it('3. Rejects re-posting an already POSTED receipt', async () => {
    const postedReceipts = await prisma.purchaseReceipt.findFirstOrThrow({
      where: { purchaseOrderId: BigInt(approvedPOId), status: 'POSTED' },
    });

    await expect(
      receiveService.postPurchaseReceipt({
        purchaseReceiptId: postedReceipts.id.toString(),
        idempotencyKey: `idemp-dup-${suffix}`,
      })
    ).rejects.toThrow(/already POSTED/i);
  });
});
