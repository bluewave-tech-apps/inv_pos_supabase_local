/**
 * Unit & Integration Tests: Purchase Order Creation & Calculations
 * Feature: 008-purchase-order-receiving (US1: T012)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { SupplierPricingService } from '@/modules/purchasing/services/supplier-pricing.service';
import type { CreatePurchaseOrderRequest } from '@/modules/purchasing/types/purchasing.types';

describe('US1: Purchase Order Creation, UOM Conversion & Financial Calculations', () => {
  const poService = new PurchaseOrderService();
  const pricingService = new SupplierPricingService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let otherWarehouseId: bigint;
  let supplierId: bigint;
  let productId1: bigint;
  let productId2: bigint;
  let cartonUomId: bigint;
  let pieceUomId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate Company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate Branch and its Warehouse
    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    // 3. Locate another warehouse belonging to a DIFFERENT branch for cross-branch check
    const otherBranch = await prisma.branch.findFirst({
      where: { companyId: company.id, id: { not: branch.id }, isActive: true },
      include: { warehouses: true },
    });
    if (otherBranch && otherBranch.warehouses.length > 0) {
      otherWarehouseId = otherBranch.warehouses[0].id;
    }

    // 4. Locate or create UOMs (Piece = base, Carton = 24 pieces)
    let pieceUom = await prisma.unitOfMeasure.findFirst({ where: { isBaseUnit: true } });
    if (!pieceUom) {
      const uomCat = await prisma.unitCategory.findFirstOrThrow();
      pieceUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `PC-${suffix}`,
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
        code: `CTN-${suffix}`,
        name: 'Carton 24pc',
        symbol: 'ctn',
        isBaseUnit: false,
        factorToBase: 24,
      },
    });
    cartonUomId = cartonUom.id;

    // 5. Create Supplier
    const supplier = await prisma.supplier.create({
      data: {
        companyId: company.id,
        code: `SUP-TEST-${suffix}`,
        name: `Test Supplier ${suffix}`,
        status: 'ACTIVE',
        isActive: true,
        paymentTerms: 'NET 30',
        creditLimit: 500000,
      },
    });
    supplierId = supplier.id;

    // 6. Create Products
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product1 = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-PO1-${suffix}`,
        name: `PO Test Product 1 ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-PO1-${suffix}`,
      },
    });
    productId1 = product1.id;

    const product2 = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-PO2-${suffix}`,
        name: `PO Test Product 2 ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUom.id,
        primarySku: `SKU-PO2-${suffix}`,
      },
    });
    productId2 = product2.id;

    // 7. Configure Supplier Pricing Catalog
    await prisma.supplierProductPricing.create({
      data: {
        supplierId: supplier.id,
        productId: product1.id,
        uomId: cartonUom.id,
        unitPrice: 240.0, // 240 EGP per carton (10 EGP/pc)
        minOrderQuantity: 1,
        effectiveFrom: new Date('2026-01-01'),
        isActive: true,
      },
    });
  });

  it('1. Calculates line financials with Egyptian VAT (14%) and discounts correctly', () => {
    // 10 Cartons @ 240 EGP/carton = 2,400.00 EGP gross
    // 5% line discount = 120.00 EGP
    // Taxable subtotal = 2,280.00 EGP
    // 14% Egyptian VAT = 319.20 EGP
    // Total = 2,599.20 EGP
    const lineCalc = PurchaseOrderService.calculateLineFinancials({
      orderedQuantity: '10.0000',
      unitPrice: '240.0000',
      conversionFactor: '24.000000',
      discountType: 'PERCENTAGE',
      discountValue: '5.0000',
      taxRatePercent: '14.0000',
    });

    expect(lineCalc.orderedBaseQuantity).toBe('240.0000');
    expect(lineCalc.grossAmount).toBe('2400.0000');
    expect(lineCalc.discountAmount).toBe('120.0000');
    expect(lineCalc.taxableAmount).toBe('2280.0000');
    expect(lineCalc.taxAmount).toBe('319.2000');
    expect(lineCalc.lineTotal).toBe('2599.2000');
  });

  it('2. Calculates multi-line totals aggregation with mixed discount types', () => {
    const lines = [
      PurchaseOrderService.calculateLineFinancials({
        orderedQuantity: '10.0000',
        unitPrice: '100.0000',
        conversionFactor: '1.000000',
        discountType: 'PERCENTAGE',
        discountValue: '10.0000', // 100 discount -> 900 taxable
        taxRatePercent: '14.0000', // 126 tax -> 1026 total
      }),
      PurchaseOrderService.calculateLineFinancials({
        orderedQuantity: '5.0000',
        unitPrice: '50.0000',
        conversionFactor: '1.000000',
        discountType: 'FIXED_AMOUNT',
        discountValue: '25.0000', // 25 discount -> 225 taxable
        taxRatePercent: '14.0000', // 31.50 tax -> 256.50 total
      }),
    ];

    const totals = PurchaseOrderService.calculateOrderTotals(lines);
    expect(totals.subtotal).toBe('1250.0000');
    expect(totals.discountAmount).toBe('125.0000');
    expect(totals.taxAmount).toBe('157.5000');
    expect(totals.grandTotal).toBe('1282.5000');
  });

  it('3. Looks up supplier contracted price from supplier_product_pricing', async () => {
    const price = await pricingService.getContractedPrice({
      supplierId: supplierId.toString(),
      productId: productId1.toString(),
      uomId: cartonUomId.toString(),
    });

    expect(price).not.toBeNull();
    expect(new Decimal(price!.unitPrice).toFixed(4)).toBe('240.0000');
  });

  it('4. Rejects PO creation if warehouse does not belong to specified branch', async () => {
    if (!otherWarehouseId) return;

    const invalidRequest: CreatePurchaseOrderRequest = {
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: otherWarehouseId.toString(), // Belongs to different branch!
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId1.toString(),
          purchaseUomId: cartonUomId.toString(),
          conversionFactor: '24.000000',
          orderedQuantity: '5.0000',
          unitPrice: '240.0000',
        },
      ],
    };

    await expect(poService.createPurchaseOrder(invalidRequest)).rejects.toThrow(
      /warehouse does not belong to the selected branch/i
    );
  });

  it('5. Successfully creates multi-line draft PO in DRAFT status with zero inventory impact', async () => {
    const request: CreatePurchaseOrderRequest = {
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      expectedDeliveryDate: '2026-11-20',
      paymentTerms: 'NET 30',
      notes: 'Initial test PO',
      lines: [
        {
          lineNumber: 1,
          productId: productId1.toString(),
          purchaseUomId: cartonUomId.toString(),
          conversionFactor: '24.000000',
          orderedQuantity: '10.0000',
          unitPrice: '240.0000',
          discountType: 'PERCENTAGE',
          discountValue: '5.0000',
          taxRatePercent: '14.0000',
          isInspectionRequired: true,
        },
        {
          lineNumber: 2,
          productId: productId2.toString(),
          purchaseUomId: pieceUomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '50.0000',
          unitPrice: '15.0000',
          discountType: null,
          taxRatePercent: '14.0000',
          isInspectionRequired: false,
        },
      ],
    };

    const createdPO = await poService.createPurchaseOrder(request);

    expect(createdPO.id).toBeDefined();
    expect(createdPO.poNumber).toMatch(/^PO-\d+/);
    expect(createdPO.status).toBe('DRAFT');
    expect(createdPO.lines).toHaveLength(2);

    // Line 1: 10 cartons * 24 = 240 Base pieces
    expect(createdPO.lines[0].orderedBaseQuantity).toBe('240.0000');
    expect(createdPO.lines[0].receivedBaseQuantity).toBe('0.0000');
    expect(createdPO.lines[0].remainingBaseQuantity).toBe('240.0000');
    expect(createdPO.lines[0].isInspectionRequired).toBe(true);

    // Line 2: 50 pieces * 1 = 50 Base pieces
    expect(createdPO.lines[1].orderedBaseQuantity).toBe('50.0000');
    expect(createdPO.lines[1].receivedBaseQuantity).toBe('0.0000');
    expect(createdPO.lines[1].remainingBaseQuantity).toBe('50.0000');

    // Totals verification
    // Line 1: gross 2400 - 120 disc = 2280 + 319.20 tax = 2599.20
    // Line 2: gross 750 - 0 disc = 750 + 105 tax = 855.00
    // Grand Total: 2599.20 + 855.00 = 3454.20
    expect(createdPO.subtotal).toBe('3150.0000');
    expect(createdPO.discountAmount).toBe('120.0000');
    expect(createdPO.taxAmount).toBe('424.2000');
    expect(createdPO.grandTotal).toBe('3454.2000');

    // Verify zero ledger entries and stock movements created
    const ledgerCount = await prisma.inventoryLedgerEntry.count({
      where: { transaction: { referenceId: createdPO.id } },
    });
    expect(ledgerCount).toBe(0);
  });
});
