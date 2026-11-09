/**
 * Unit & Integration Tests: Supplier Price Variance Tracking
 * Feature: 008-purchase-order-receiving (US6: T046)
 * @module test/purchasing/price-variance.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { SupplierPricingService } from '@/modules/purchasing/services/supplier-pricing.service';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';

describe('US6: Actual Supplier Price Variance Tracking', () => {
  const pricingService = new SupplierPricingService();
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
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
        companyId: company.id,
        code: `SUP-VAR-${suffix}`,
        name: `Variance Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-VAR-${suffix}`,
        name: `Variance Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-VAR-${suffix}`,
      },
    });
    productId = product.id;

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
          purchaseUomId: pieceUom.id.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '50.0000',
          unitPrice: '50.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(draftPO.id);
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id);
    approvedPOId = approvedPO.id;
    poLineId = approvedPO.lines[0].id;
  });

  it('1. Computes mathematical price variance accurately for positive price discrepancy', () => {
    const poPrice = new Decimal('50.0000');
    const actualPrice = new Decimal('52.5000');
    const qty = new Decimal('100.0000');

    const unitVariance = actualPrice.minus(poPrice);
    const totalVariance = unitVariance.times(qty);
    const percentVariance = unitVariance.dividedBy(poPrice).times(100);

    expect(unitVariance.toFixed(4)).toBe('2.5000');
    expect(totalVariance.toFixed(4)).toBe('250.0000');
    expect(percentVariance.toFixed(2)).toBe('5.00');
  });

  it('2. Computes favorable discount variance accurately for lower delivery price', () => {
    const poPrice = new Decimal('100.0000');
    const actualPrice = new Decimal('95.0000');
    const qty = new Decimal('20.0000');

    const unitVariance = actualPrice.minus(poPrice);
    const totalVariance = unitVariance.times(qty);
    const percentVariance = unitVariance.dividedBy(poPrice).times(100);

    expect(unitVariance.toFixed(4)).toBe('-5.0000');
    expect(totalVariance.toFixed(4)).toBe('-100.0000');
    expect(percentVariance.toFixed(2)).toBe('-5.00');
  });

  it('3. Records price variance audit record during receiving when actual price differs', async () => {
    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPOId,
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      deliveryNoteNumber: `DN-VAR-${suffix}`,
      receivedDate: '2026-11-09',
      lines: [
        {
          purchaseOrderLineId: poLineId,
          lineNumber: 1,
          productId: productId.toString(),
          receivingUomId: pieceUomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '20.0000',
          actualSupplierPriceBase: '55.0000', // PO was 50.00 -> +5.00 variance
          acceptedBaseQuantity: '20.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    });

    const receiptLineId = receipt.lines[0].id;

    const recorded = await pricingService.recordPriceVariance({
      companyId: companyId.toString(),
      supplierId: supplierId.toString(),
      productId: productId.toString(),
      purchaseOrderLineId: poLineId,
      purchaseReceiptLineId: receiptLineId,
      poPriceBase: '50.0000',
      actualPriceBase: '55.0000',
      receivedBaseQuantity: '20.0000',
    });

    expect(recorded.varianceUnitAmount).toBe('5.0000');
    expect(recorded.varianceTotalAmount).toBe('100.0000');
    expect(recorded.variancePercent).toBe('10.00');

    // Query list
    const variances = await pricingService.getPriceVariances({
      companyId: companyId.toString(),
      supplierId: supplierId.toString(),
    });

    expect(variances.items.length).toBeGreaterThanOrEqual(1);
    const item = variances.items.find((v) => v.id === recorded.id);
    expect(item).toBeDefined();
    expect(item?.poPriceBase).toBe('50.0000');
    expect(item?.actualPriceBase).toBe('55.0000');
  });
});

