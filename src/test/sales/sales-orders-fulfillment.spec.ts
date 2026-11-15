/**
 * Unit & Integration Tests: Internal Sales Orders, Split Warehouse Fulfillment & Invoicing
 * Feature: 010-transactions-management (US2: T021)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US2: Internal Sales Orders, Split Warehouse Fulfillment & Invoicing', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseW1Id: bigint;
  let warehouseCWId: bigint;
  let employeeId: bigint;
  let pieceUomId: bigint;
  let itemId: bigint;
  let customerId: string;
  let salesOrderId: string;
  let lineW1Id: string;
  let lineCWId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseW1Id = branch.warehouses[0].id;

    if (branch.warehouses.length > 1) {
      warehouseCWId = branch.warehouses[1].id;
    } else {
      const whType = await prisma.warehouseType.findFirstOrThrow();
      const whStatus = await prisma.warehouseStatus.findFirstOrThrow();
      const cw = await prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: whType.id,
          warehouseStatusId: whStatus.id,
          warehouseCode: `CW-SO-${suffix}`,
          name: `Central Warehouse ${suffix}`,
          isCentral: true,
        },
      });
      warehouseCWId = cw.id;
    }

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    employeeId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SO-${suffix}`,
        name: `B2B Order Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-SO-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-SO-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-SO-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-SO-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    // Seed 40 units in W1 and 30 units in CW
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseW1Id.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `SO-W1-${suffix}`,
        idempotencyKey: `SO-SEED-W1-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseW1Id.toString(),
            quantity: '40.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '20.0000',
          },
        ],
      },
      employeeId.toString()
    );

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseCWId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `SO-CW-${suffix}`,
        idempotencyKey: `SO-SEED-CW-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseCWId.toString(),
            quantity: '30.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '20.0000',
          },
        ],
      },
      employeeId.toString()
    );

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-SO-${suffix}`,
      name: `Enterprise Buyer ${suffix}`,
      creditLimit: '50000.0000',
      paymentTermsDays: 30,
    });
    customerId = customer.id;
  });

  it('1. Creates a multi-warehouse Sales Order (30 units W1 + 20 units CW) and confirms soft reservations', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        exchangeRate: '1.000000',
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseW1Id.toString(),
            orderedQuantity: '30.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '10.00', // 3000 + 300 = 3300
          },
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseCWId.toString(),
            orderedQuantity: '20.0000',
            unitPrice: '100.0000',
            discountPercent: '0.00',
            taxRate: '10.00', // 2000 + 200 = 2200
          },
        ],
      },
      employeeId.toString()
    );

    expect(order.status).toBe('DRAFT');
    expect(order.grandTotal).toBe('5500.0000');
    expect(order.lines.length).toBe(2);
    salesOrderId = order.id;

    const w1Line = order.lines.find((l: { warehouseId: string }) => l.warehouseId === warehouseW1Id.toString())!;
    const cwLine = order.lines.find((l: { warehouseId: string }) => l.warehouseId === warehouseCWId.toString())!;
    lineW1Id = w1Line.id;
    lineCWId = cwLine.id;

    // Confirm order to lock reservations
    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        salesOrderId,
        reservationExpiryHours: 48,
      },
      employeeId.toString()
    );

    expect(confirmed.status).toBe('CONFIRMED');

    // Verify W1 has 30 reserved and CW has 20 reserved
    const balW1 = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: warehouseW1Id, inventoryItemId: itemId },
    });
    const balCW = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: warehouseCWId, inventoryItemId: itemId },
    });

    expect(new Decimal(balW1.quantityOnHand.toString()).toFixed(4)).toBe('40.0000');
    expect(new Decimal(balW1.quantityReserved.toString()).toFixed(4)).toBe('30.0000');
    expect(new Decimal(balCW.quantityOnHand.toString()).toFixed(4)).toBe('30.0000');
    expect(new Decimal(balCW.quantityReserved.toString()).toFixed(4)).toBe('20.0000');
  });

  it('2. Executes split warehouse fulfillment: dispatches 30 units from W1, generates invoice, and keeps CW 20 units reserved', async () => {
    const result = await salesFulfillmentService.fulfillSalesOrder(
      {
        salesOrderId,
        idempotencyKey: `FULFILL-W1-${suffix}`,
        generateInvoice: true,
        fulfillments: [
          {
            salesOrderLineId: lineW1Id,
            warehouseId: warehouseW1Id.toString(),
            fulfillQuantity: '30.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(result.order.status).toBe('PARTIALLY_FULFILLED');
    expect(result.invoice.status).toBe('POSTED');
    expect(result.invoice.grandTotal).toBe('3300.0000');

    // W1 on-hand should now be 10 (40 - 30) and reserved 0 (30 - 30)
    const balW1 = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: warehouseW1Id, inventoryItemId: itemId },
    });
    expect(new Decimal(balW1.quantityOnHand.toString()).toFixed(4)).toBe('10.0000');
    expect(new Decimal(balW1.quantityReserved.toString()).toFixed(4)).toBe('0.0000');

    // CW on-hand should still be 30 and reserved 20
    const balCW = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: warehouseCWId, inventoryItemId: itemId },
    });
    expect(new Decimal(balCW.quantityOnHand.toString()).toFixed(4)).toBe('30.0000');
    expect(new Decimal(balCW.quantityReserved.toString()).toFixed(4)).toBe('20.0000');
  });

  it('3. Completes fulfillment of remaining 20 units from CW and transitions Sales Order to FULFILLED', async () => {
    const result2 = await salesFulfillmentService.fulfillSalesOrder(
      {
        salesOrderId,
        idempotencyKey: `FULFILL-CW-${suffix}`,
        generateInvoice: true,
        fulfillments: [
          {
            salesOrderLineId: lineCWId,
            warehouseId: warehouseCWId.toString(),
            fulfillQuantity: '20.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(result2.order.status).toBe('FULFILLED');
    expect(result2.invoice.grandTotal).toBe('2200.0000');
    expect(result2.order.invoices.length).toBe(2);

    // CW on-hand should now be 10 (30 - 20) and reserved 0
    const balCW = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: warehouseCWId, inventoryItemId: itemId },
    });
    expect(new Decimal(balCW.quantityOnHand.toString()).toFixed(4)).toBe('10.0000');
    expect(new Decimal(balCW.quantityReserved.toString()).toFixed(4)).toBe('0.0000');

    // Customer balance should be 5500 (3300 + 2200)
    const cust = await customerService.getCustomerById(customerId);
    expect(cust.currentBalance).toBe('5500.0000');
  });

  it('4. Enforces customer credit limit when posting a B2B Sales Invoice that exceeds credit limit', async () => {
    await expect(
      salesInvoiceService.createAndPostSalesInvoice(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          warehouseId: warehouseW1Id.toString(),
          customerId,
          exchangeRate: '1.000000',
          idempotencyKey: `INV-OVER-LIMIT-${suffix}`,
          items: [
            {
              inventoryItemId: itemId.toString(),
              quantity: '5.0000',
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '10000.0000', // 50,000 + existing 5,500 > 50,000 limit
              discountAmount: '0.0000',
              taxAmount: '0.0000',
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/credit limit exceeded/i);
  });
});

