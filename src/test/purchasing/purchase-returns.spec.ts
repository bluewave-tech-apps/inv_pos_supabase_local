/**
 * Vitest Integration Suite: Purchase Returns against Receipts, Historical Purchase Costs & Supplier Credit Notes
 * Feature: 010-transactions-management (US6: T045)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { purchaseReturnService } from '@/modules/purchasing/services/purchase-return.service';

describe('US6: Purchase Receipts & Purchase Returns with Variance Tracking', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let pieceUomId: bigint;
  let inventoryItemId: bigint;
  let creatorEmployeeId: bigint;
  let approverEmployeeId: bigint;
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

    const employees = await prisma.employee.findMany({
      where: { status: 'ACTIVE' },
      take: 2,
    });
    creatorEmployeeId = employees[0].id;
    approverEmployeeId = employees.length > 1 ? employees[1].id : employees[0].id;

    let pieceUom = await prisma.unitOfMeasure.findFirst({ where: { isBaseUnit: true } });
    if (!pieceUom) {
      const uomCat = await prisma.unitCategory.findFirstOrThrow();
      pieceUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `PC6-${suffix}`,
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
        companyId,
        code: `SUP-PR-${suffix}`,
        name: `Purchase Return Supplier ${suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PR-${suffix}`,
        name: `Purchase Return Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-PR-${suffix}`,
      },
    });
    productId = product.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        companyId,
        variantCode: `VAR-PR-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-PR-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-PR-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    // 1. Create and Approve PO for 100 units @ $25.00
    const draftPO = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '100.0000',
          unitPrice: '25.0000',
          discountValue: '0.0000',
          taxRatePercent: '0.0000',
          isInspectionRequired: false,
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);

    // 2. Create and Post Purchase Receipt for 100 units with actual supplier price $27.50 (variance tracked)
    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPO.id,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: `DN-PR-${suffix}`,
      receivedDate: '2026-11-09',
      lines: [
        {
          purchaseOrderLineId: approvedPO.lines[0].id,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '100.0000',
          actualSupplierPriceBase: '27.5000',
          acceptedBaseQuantity: '100.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    });

    await receiveService.postPurchaseReceipt({
      purchaseReceiptId: receipt.id,
      idempotencyKey: `POST-GRN-PR-${suffix}`,
    });

    postedReceiptId = receipt.id;
    receiptLineId = receipt.lines[0].id;
  });

  it('1. Creates and posts a Purchase Return using historical receipt cost ($27.50), deducts stock, and records Supplier Credit Note', async () => {
    const createdReturn = await purchaseReturnService.createPurchaseReturn(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        purchaseReceiptId: postedReceiptId,
        lines: [
          {
            purchaseReceiptLineId: receiptLineId,
            quantity: '10.0000',
            reason: 'Damaged batch found post-unpacking',
          },
        ],
        autoSubmit: true,
      },
      creatorEmployeeId.toString()
    );

    expect(createdReturn.status).toBe('SUBMITTED');
    // Historical unit cost on receipt was 27.5000 -> 10 * 27.50 = 275.0000
    expect(createdReturn.lines[0].unitCost).toBe('27.5000');
    expect(createdReturn.totalCost).toBe('275.0000');

    // Post the Purchase Return
    const postedReturn = await purchaseReturnService.postPurchaseReturn(
      {
        purchaseReturnId: createdReturn.id,
        supplierCreditNoteRef: `SCN-VENDOR-${suffix}`,
        idempotencyKey: `POST-PRET-1-${suffix}`,
      },
      approverEmployeeId.toString()
    );

    expect(postedReturn.status).toBe('POSTED');
    expect(postedReturn.supplierCreditNoteRef).toBe(`SCN-VENDOR-${suffix}`);
    expect(postedReturn.inventoryTransactionId).toBeTruthy();

    // Verify warehouse stock decremented from 100 to 90
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(balance.quantityOnHand.toString()).toNumber()).toBe(90);

    // Verify Supplier Credit Note / Payment Allocation recorded
    const allocation = await prisma.paymentAllocation.findFirst({
      where: { purchaseReturnId: BigInt(postedReturn.id) },
      include: { paymentTransaction: true },
    });
    expect(allocation).not.toBeNull();
    expect(new Decimal(allocation!.allocatedAmount.toString()).toFixed(4)).toBe('275.0000');
    expect(allocation!.paymentTransaction.paymentReference).toBe(`SCN-VENDOR-${suffix}`);
  });

  it('2. Rejects over-returning more than remaining received quantity on the Purchase Receipt line', async () => {
    // 100 received, 10 already returned -> 90 remaining. Attempt to return 95 -> must fail
    await expect(
      purchaseReturnService.createPurchaseReturn(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          purchaseReceiptId: postedReceiptId,
          lines: [
            {
              purchaseReceiptLineId: receiptLineId,
              quantity: '95.0000',
              reason: 'Excessive return attempt',
            },
          ],
          autoSubmit: true,
        },
        creatorEmployeeId.toString()
      )
    ).rejects.toThrow(/exceeds remaining returnable quantity/i);
  });
});
