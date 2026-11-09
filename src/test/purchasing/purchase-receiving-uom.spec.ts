/**
 * Unit & Integration Tests: Purchase Receiving, UOM Conversions & Remaining Balances
 * Feature: 008-purchase-order-receiving (US3: T027)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import type { CreatePurchaseReceiptRequest } from '@/modules/purchasing/types/purchasing.types';

describe('US3: Purchase Receiving, UOM Conversions & Remaining Balances', () => {
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let cartonUomId: bigint;
  let pieceUomId: bigint;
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
          code: `PC3-${suffix}`,
          name: 'Piece',
          symbol: 'pc',
          isBaseUnit: true,
          factorToBase: 1,
        },
      });
    }
    pieceUomId = pieceUom.id;

    const uomCat = await prisma.unitCategory.findFirstOrThrow();
    const cartonUom = await prisma.unitOfMeasure.create({
      data: {
        categoryId: uomCat.id,
        code: `CTN3-${suffix}`,
        name: 'Carton 24pc',
        symbol: 'ctn',
        isBaseUnit: false,
        factorToBase: 24,
      },
    });
    cartonUomId = cartonUom.id;

    const supplier = await prisma.supplier.create({
      data: {
        companyId: company.id,
        code: `SUP-RCV-${suffix}`,
        name: `Receiving Test Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-RCV-${suffix}`,
        name: `Receiving Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-RCV-${suffix}`,
      },
    });
    productId = product.id;

    // Create and approve a PO for 10 Cartons (240 Base Pieces total)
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
          purchaseUomId: cartonUom.id.toString(),
          conversionFactor: '24.000000',
          orderedQuantity: '10.0000', // 10 Cartons
          unitPrice: '240.0000', // 240 EGP/carton = 10 EGP/piece
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);
    approvedPOId = approvedPO.id;
    poLineId = approvedPO.lines[0].id;
  });

  it('1. Calculates converted Base UOM quantity from alternate receiving UOM snapshot', () => {
    // Receiving 5 cartons with conversion factor 24 = 120 pieces
    const baseQty = PurchaseReceiveService.calculateBaseQuantity({
      receivedQuantity: '5.0000',
      conversionFactorSnapshot: '24.000000',
    });
    expect(baseQty).toBe('120.0000');

    // Receiving 120 pieces with conversion factor 1 = 120 pieces
    const pieceBaseQty = PurchaseReceiveService.calculateBaseQuantity({
      receivedQuantity: '120.0000',
      conversionFactorSnapshot: '1.000000',
    });
    expect(pieceBaseQty).toBe('120.0000');
  });

  it('2. Queries remaining PO line balance accurately in Base UOM', async () => {
    const balances = await receiveService.getPOLineBalances(approvedPOId);
    expect(balances).toHaveLength(1);
    expect(balances[0].orderedBaseQuantity).toBe('240.0000');
    expect(balances[0].receivedBaseQuantity).toBe('0.0000');
    expect(balances[0].remainingBaseQuantity).toBe('240.0000');
  });

  it('3. Rejects receiving goods against a non-approved or draft PO', async () => {
    const unapprovedPO = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '10.0000',
          unitPrice: '10.0000',
          discountValue: '0.0000',
          taxRatePercent: '0.0000',
          isInspectionRequired: false,
        },
      ],
    });

    const receiptReq: CreatePurchaseReceiptRequest = {
      companyId: companyId.toString(),
      purchaseOrderId: unapprovedPO.id,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      receivedDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          purchaseOrderLineId: unapprovedPO.lines[0].id,
          productId: productId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '10.0000',
          actualSupplierPriceBase: '10.0000',
          acceptedBaseQuantity: '10.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    };

    await expect(receiveService.createPurchaseReceipt(receiptReq)).rejects.toThrow(
      /Only APPROVED or PARTIALLY_RECEIVED purchase orders can receive goods/i
    );
  });

  it('4. Successfully creates a goods receipt draft for partial delivery in Pieces', async () => {
    // Receive 120 pieces (half of the 10 cartons order)
    const receiptReq: CreatePurchaseReceiptRequest = {
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: 'DN-98765',
      receivedDate: '2026-11-09',
      notes: 'First partial shipment in loose pieces',
      lines: [
        {
          lineNumber: 1,
          purchaseOrderLineId: poLineId,
          productId: productId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '120.0000', // 120 pieces
          actualSupplierPriceBase: '10.0000',
        },
      ],
    };

    const receipt = await receiveService.createPurchaseReceipt(receiptReq);

    expect(receipt.id).toBeDefined();
    expect(receipt.receiptNumber).toMatch(/^GRN-\d+/);
    expect(receipt.status).toBe('DRAFT');
    expect(receipt.deliveryNoteNumber).toBe('DN-98765');
    expect(receipt.lines).toHaveLength(1);
    expect(receipt.lines[0].receivedQuantity).toBe('120.0000');
    expect(receipt.lines[0].receivedBaseQuantity).toBe('120.0000');
    expect(receipt.lines[0].poUnitPriceBase).toBe('10.0000');
    expect(receipt.lines[0].actualSupplierPriceBase).toBe('10.0000');
  });

  it('5. Rejects receipt if received quantity exceeds remaining PO balance under STRICT_PROHIBIT', async () => {
    // Attempt to receive 300 pieces when total ordered is only 240 pieces
    const overReceiptReq: CreatePurchaseReceiptRequest = {
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      receivedDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          purchaseOrderLineId: poLineId,
          productId: productId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '300.0000', // Exceeds 240!
          actualSupplierPriceBase: '10.0000',
        },
      ],
    };

    await expect(receiveService.createPurchaseReceipt(overReceiptReq)).rejects.toThrow(
      /exceeds remaining balance/i
    );
  });
});
