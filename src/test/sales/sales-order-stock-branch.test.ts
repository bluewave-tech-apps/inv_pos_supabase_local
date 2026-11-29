/**
 * Vitest Integration Tests: Commercial Sales Order Stock Availability Check,
 * Optional Branch Auto-Derivation, and Date Validation
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesStockAvailabilityService } from '@/modules/sales/services/sales-stock-availability.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('Commercial Sales Order: Stock Balance Check, Optional Branch & Date Rules', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchAId: bigint;
  let branchBId: bigint;
  let whBranchAId: bigint;
  let whBranchBId: bigint;
  let whNegAllowedId: bigint;
  let actorEmpId: bigint;
  let stockItemId: bigint;
  let serviceItemId: bigint;
  let customerId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true, branches: { some: { isActive: true } } },
    });
    companyId = company.id;

    const branchA = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
      orderBy: { id: 'asc' },
    });
    branchAId = branchA.id;

    const whType = await prisma.warehouseType.findFirstOrThrow();
    const whStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: { not: 'DELETED' } },
    });

    if (branchA.warehouses.length > 0) {
      whBranchAId = branchA.warehouses[0].id;
    } else {
      const createdWh = await prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseTypeId: whType.id,
          warehouseStatusId: whStatus.id,
          warehouseCode: `WH-A-${suffix}`,
          name: `Branch A Warehouse ${suffix}`,
          allowNegativeStock: false,
        },
      });
      whBranchAId = createdWh.id;
    }

    // Ensure a second branch & warehouse exist for auto-derivation & split-warehouse tests
    const existingBranchB = await prisma.branch.findFirst({
      where: { companyId, isActive: true, id: { not: branchAId } },
      include: { warehouses: true },
    });

    if (existingBranchB) {
      branchBId = existingBranchB.id;
      if (existingBranchB.warehouses.length > 0) {
        whBranchBId = existingBranchB.warehouses[0].id;
      } else {
        const createdWhB = await prisma.warehouse.create({
          data: {
            branchId: branchBId,
            warehouseTypeId: whType.id,
            warehouseStatusId: whStatus.id,
            warehouseCode: `WH-B-${suffix}`,
            name: `Branch B Warehouse ${suffix}`,
            allowNegativeStock: false,
          },
        });
        whBranchBId = createdWhB.id;
      }
    } else {
      const branchType = await prisma.branchType.findFirstOrThrow();
      const createdBranchB = await prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR-B-${suffix}`,
          name: `Secondary Branch ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      });
      branchBId = createdBranchB.id;

      const createdWhB = await prisma.warehouse.create({
        data: {
          branchId: branchBId,
          warehouseTypeId: whType.id,
          warehouseStatusId: whStatus.id,
          warehouseCode: `WH-B-${suffix}`,
          name: `Branch B Warehouse ${suffix}`,
          allowNegativeStock: false,
        },
      });
      whBranchBId = createdWhB.id;
    }

    // Create a warehouse that permits negative stock
    const negWh = await prisma.warehouse.create({
      data: {
        branchId: branchAId,
        warehouseTypeId: whType.id,
        warehouseStatusId: whStatus.id,
        warehouseCode: `WH-NEG-${suffix}`,
        name: `Negative Allowed WH ${suffix}`,
        allowNegativeStock: true,
      },
    });
    whNegAllowedId = negWh.id;

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    actorEmpId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat =
      (await prisma.productCategory.findFirst({ where: { companyId } })) ??
      (await prisma.productCategory.create({
        data: {
          companyId,
          code: `CAT-CHK-${suffix}`,
          name: `Test Category ${suffix}`,
          isActive: true,
        },
      }));

    // Stockable item
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-CHK-${suffix}`,
        name: `Stock Check Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-CHK-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-CHK-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-CHK-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-CHK-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    stockItemId = inv.id;

    // Service (non-stock-tracked) item
    const svcProd = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SVC-${suffix}`,
        name: `Installation Service ${suffix}`,
        categoryId: cat.id,
        productType: 'SERVICE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-SVC-${suffix}`,
      },
    });
    const svcVar = await prisma.productVariant.create({
      data: {
        productId: svcProd.id,
        companyId,
        variantCode: `VAR-SVC-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-SVC-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const svcInv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: svcVar.id,
        inventoryCode: `INV-SVC-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    serviceItemId = svcInv.id;

    // Seed 12 AVAILABLE units in whBranchA and 5 QUARANTINED units (should not count as available)
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whBranchAId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `CHK-A-${suffix}`,
        idempotencyKey: `CHK-A-${suffix}`,
        lines: [
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchAId.toString(),
            quantity: '12.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchAId.toString(),
            quantity: '5.0000',
            direction: 'IN',
            stockStatus: 'QUARANTINED',
            unitCost: '10.0000',
          },
        ],
      },
      actorEmpId.toString()
    );

    // Seed 20 AVAILABLE units in whBranchB
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whBranchBId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `CHK-B-${suffix}`,
        idempotencyKey: `CHK-B-${suffix}`,
        lines: [
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchBId.toString(),
            quantity: '20.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      actorEmpId.toString()
    );

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-CHK-${suffix}`,
      name: `Stock Check Buyer ${suffix}`,
      creditLimit: '50000.0000',
      paymentTermsDays: 30,
    });
    customerId = customer.id;
  });

  it('1. Lookup returns exact AVAILABLE balance excluding QUARANTINED stock', async () => {
    const res = await salesStockAvailabilityService.getItemStockByWarehouses({
      companyId,
      inventoryItemIds: [stockItemId.toString()],
    });

    expect(res.items).toHaveLength(1);
    const itemDto = res.items[0];
    expect(itemDto.isStockTracked).toBe(true);

    const whA = itemDto.warehouses.find((w) => w.warehouseId === whBranchAId.toString());
    const whB = itemDto.warehouses.find((w) => w.warehouseId === whBranchBId.toString());
    expect(Number(whA?.quantityAvailable)).toBe(12);
    expect(Number(whB?.quantityAvailable)).toBe(20);
  });

  it('2. Blocks creation when requested qty exceeds StockBalance available', async () => {
    await expect(
      salesOrderService.createSalesOrder(
        {
          companyId: companyId.toString(),
          branchId: branchAId.toString(),
          customerId,
          enforceChannelRules: false,
          applyPromotions: false,
          lines: [
            {
              inventoryItemId: stockItemId.toString(),
              warehouseId: whBranchAId.toString(),
              orderedQuantity: '15.0000',
              unitPrice: '25.0000',
              discountPercent: '0.00',
              taxRate: '10.00',
            },
          ],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/Insufficient available stock/i);
  });

  it('3. Aggregates duplicate (product, warehouse) lines and blocks combined shortage', async () => {
    await expect(
      salesOrderService.createSalesOrder(
        {
          companyId: companyId.toString(),
          branchId: branchAId.toString(),
          customerId,
          enforceChannelRules: false,
          applyPromotions: false,
          lines: [
            {
              inventoryItemId: stockItemId.toString(),
              warehouseId: whBranchAId.toString(),
              orderedQuantity: '8.0000',
              unitPrice: '25.0000',
              discountPercent: '0.00',
              taxRate: '10.00',
            },
            {
              inventoryItemId: stockItemId.toString(),
              warehouseId: whBranchAId.toString(),
              orderedQuantity: '7.0000',
              unitPrice: '25.0000',
              discountPercent: '0.00',
              taxRate: '10.00',
            },
          ],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/Insufficient available stock/i);
  });

  it('4. Allows creation when warehouse.allowNegativeStock is true or product is SERVICE', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchAId.toString(),
        customerId,
        enforceChannelRules: false,
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whNegAllowedId.toString(),
            orderedQuantity: '50.0000',
            unitPrice: '25.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
          {
            inventoryItemId: serviceItemId.toString(),
            warehouseId: whBranchAId.toString(),
            orderedQuantity: '3.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmpId.toString()
    );

    expect(order.lines).toHaveLength(2);
    expect(Number(order.grandTotal)).toBe(1550);
  });

  it('5. Auto-derives branchId from first line warehouse when branchId is omitted', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        customerId,
        enforceChannelRules: false,
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchBId.toString(),
            orderedQuantity: '5.0000',
            unitPrice: '40.0000',
            discountPercent: '0.00',
            taxRate: '10.00',
          },
        ],
      },
      actorEmpId.toString()
    );

    expect(order.branchId).toBe(branchBId.toString());
    expect(order.orderNumber).toBeTruthy();
    expect(Number(order.grandTotal)).toBe(220);
  });

  it('6. Respects explicit branchId while allowing split fulfillment from another branch warehouse', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchAId.toString(),
        customerId,
        enforceChannelRules: false,
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchAId.toString(),
            orderedQuantity: '5.0000',
            unitPrice: '40.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
          {
            inventoryItemId: stockItemId.toString(),
            warehouseId: whBranchBId.toString(),
            orderedQuantity: '5.0000',
            unitPrice: '40.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmpId.toString()
    );

    expect(order.branchId).toBe(branchAId.toString());
    expect(order.lines).toHaveLength(2);
    expect(Number(order.grandTotal)).toBe(400);
  });

  it('7. Rejects expected deliveryDate earlier than orderDate', async () => {
    await expect(
      salesOrderService.createSalesOrder(
        {
          companyId: companyId.toString(),
          customerId,
          orderDate: '2026-11-29',
          deliveryDate: '2026-11-20',
          enforceChannelRules: false,
          applyPromotions: false,
          lines: [
            {
              inventoryItemId: stockItemId.toString(),
              warehouseId: whBranchAId.toString(),
              orderedQuantity: '2.0000',
              unitPrice: '40.0000',
              discountPercent: '0.00',
              taxRate: '0.00',
            },
          ],
        },
        actorEmpId.toString()
      )
    ).rejects.toThrow(/Expected delivery date cannot be earlier than order date/i);
  });
});
