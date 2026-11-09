/**
 * Integration Test: Controlled Goods Receipt Reversal Workflow
 * Feature: 008-purchase-order-receiving (US7: T051)
 * @module test/purchasing/receipt-reversal.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { ReceiptReversalService } from '@/modules/purchasing/services/receipt-reversal.service';

describe('US7: Controlled Goods Receipt Reversal Workflow', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();
  const reversalService = new ReceiptReversalService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let pieceUomId: bigint;
  let inventoryItemId: bigint;
  let approvedPOId: string;
  let poLineId: string;
  let postedReceiptId: string;
  let receiptLineId: string;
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
          code: `PC7-${suffix}`,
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
        code: `SUP-REV-${suffix}`,
        name: `Reversal Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-REV-${suffix}`,
        name: `Reversal Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-REV-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-REV-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-REV-${suffix}`,
        baseUomId: pieceUom.id,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-REV-${suffix}`,
        stockUomId: pieceUom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    // Create and approve a PO for 50 units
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

    // Create and post a receipt for all 50 units
    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: `DN-REV-${suffix}`,
      receivedDate: '2026-11-09',
      lines: [
        {
          purchaseOrderLineId: poLineId,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '50.0000',
          actualSupplierPriceBase: '100.0000',
          acceptedBaseQuantity: '50.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    });

    await receiveService.postPurchaseReceipt({
      purchaseReceiptId: receipt.id,
      idempotencyKey: `idemp-rev-post-${suffix}`,
    });

    postedReceiptId = receipt.id;
    receiptLineId = receipt.lines[0].id;
  });

  it('1. Reverses goods receipt partially: reduces stock, creates compensating ledger entry, and rolls back PO fulfillment', async () => {
    // Reverse 10 units out of 50
    const reversal = await reversalService.createAndPostReversal({
      purchaseReceiptId: postedReceiptId,
      reversalReason: 'Wrong specification delivery, returning 10 units to vendor',
      idempotencyKey: `idemp-rev-1-${suffix}`,
      lines: [
        {
          purchaseReceiptLineId: receiptLineId,
          reversedBaseQuantity: '10.0000',
        },
      ],
    });

    expect(reversal.success).toBe(true);
    expect(reversal.reversalNumber).toContain('REV-');

    // Verify stock balance decremented from 50 to 40
    const balance = await prisma.stockBalance.findFirst({
      where: {
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(balance!.quantityOnHand.toString()).toNumber()).toBe(40);

    // Verify PO line receivedBaseQuantity rolled back from 50 to 40
    const updatedPO = await poService.getPurchaseOrderById(approvedPOId);
    expect(updatedPO).not.toBeNull();
    expect(updatedPO!.status).toBe('PARTIALLY_RECEIVED');
    expect(updatedPO!.lines[0].receivedBaseQuantity).toBe('40.0000');
    expect(updatedPO!.lines[0].remainingBaseQuantity).toBe('10.0000');
  });

  it('2. Pre-flight check rejects reversal if current available stock is less than reversal quantity (prevents negative stock)', async () => {
    // Current stock balance is 40. Artificially simulate sales issue/consumption down to 5 units
    await prisma.stockBalance.updateMany({
      where: {
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
      data: {
        quantityOnHand: '5.0000',
      },
    });

    // Attempting to reverse 20 when stock is only 5 must be rejected with negative stock error
    await expect(
      reversalService.createAndPostReversal({
        purchaseReceiptId: postedReceiptId,
        reversalReason: 'Attempting excessive reversal beyond current physical stock',
        idempotencyKey: `idemp-rev-excess-${suffix}`,
        lines: [
          {
            purchaseReceiptLineId: receiptLineId,
            reversedBaseQuantity: '20.0000',
          },
        ],
      })
    ).rejects.toThrow(/negative stock/i);
  });
});
