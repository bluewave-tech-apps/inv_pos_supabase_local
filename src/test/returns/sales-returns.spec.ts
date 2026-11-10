/**
 * Unit & Integration Tests: Sales Returns, Multi-Condition Inspection & Restocking Control
 * Feature: 010-transactions-management (US4: T034)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesReturnService } from '@/modules/returns/services/sales-return.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US4: Sales Returns, Multi-Condition Inspection & Restocking Control', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let pieceUomId: bigint;
  let itemId: bigint;
  let customerId: string;
  let invoiceId: string;
  let invoiceLineId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    employeeId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-RET-${suffix}`,
        name: `Return Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-RET-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-RET-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-RET-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-RET-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    // Seed 10 units in warehouse -> after selling 5, 5 AVAILABLE remain
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `RET-SEED-${suffix}`,
        idempotencyKey: `RET-SEED-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '10.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-RET-${suffix}`,
      name: `Return Buyer ${suffix}`,
      creditLimit: '10000.0000',
      paymentTermsDays: 15,
    });
    customerId = customer.id;

    // Create Invoice INV-001 containing 5 units at $20 (gross $100), $10 discount (10%), $7.20 tax (8% on $90) = $97.20 total
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `RET-INV-${suffix}`,
        items: [
          {
            inventoryItemId: itemId.toString(),
            quantity: '5.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '20.0000',
            discountAmount: '10.0000',
            taxAmount: '7.2000',
          },
        ],
      },
      employeeId.toString()
    );

    invoiceId = inv.id;
    invoiceLineId = inv.lines[0].id;
  });

  it('1. Routes 2 DAMAGED returned units to DAMAGED stock (zero into AVAILABLE), calculates historical pro-rated refund ($38.8800), and issues Store Credit', async () => {
    // 5 units sold for $97.20 ($19.44 net per unit: $20 - $2 discount + $1.44 tax).
    // Returning 2 units -> 2 * $19.44 = $38.8800 refund!
    const createdReturn = await salesReturnService.createSalesReturn(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        salesInvoiceId: invoiceId,
        autoPost: true,
        refundMode: 'STORE_CREDIT',
        idempotencyKey: `SRN-DAM-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: invoiceLineId,
            inventoryItemId: itemId.toString(),
            quantity: '2.0000',
            condition: 'DAMAGED',
            disposition: 'RESTOCK_DAMAGED',
            destinationWarehouseId: warehouseId.toString(),
            reasonNotes: 'Cracked outer casing on arrival',
          },
        ],
      },
      employeeId.toString()
    );

    expect(createdReturn.status).toBe('POSTED');
    expect(createdReturn.totalRefundAmount).toBe('38.8800');
    expect((createdReturn as any).creditNoteId).toBeTruthy();

    // Verify AVAILABLE stock remained 5.0000 (10 seeded - 5 sold + 0 returned to AVAILABLE)
    const availBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId: itemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(availBal.quantityOnHand.toString()).toFixed(4)).toBe('5.0000');

    // Verify DAMAGED stock increased by 2.0000
    const damagedBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId: itemId,
        stockStatus: 'DAMAGED',
      },
    });
    expect(new Decimal(damagedBal.quantityOnHand.toString()).toFixed(4)).toBe('2.0000');

    // Verify Invoice returnableQuantity decreased from 5 -> 3
    const updatedInvoice = await salesInvoiceService.getSalesInvoiceById(invoiceId);
    expect(updatedInvoice.lines[0].returnedQuantity).toBe('2.0000');
    expect(updatedInvoice.lines[0].returnableQuantity).toBe('3.0000');
  });

  it('2. Blocks routing DAMAGED or DEFECTIVE merchandise to RESTOCK_SELLABLE (AVAILABLE stock)', async () => {
    await expect(
      salesReturnService.createSalesReturn(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          salesInvoiceId: invoiceId,
          autoPost: true,
          refundMode: 'STORE_CREDIT',
          idempotencyKey: `SRN-BAD-DISP-${suffix}`,
          lines: [
            {
              salesInvoiceLineId: invoiceLineId,
              inventoryItemId: itemId.toString(),
              quantity: '1.0000',
              condition: 'DEFECTIVE',
              disposition: 'RESTOCK_SELLABLE',
              destinationWarehouseId: warehouseId.toString(),
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/cannot be routed to 'RESTOCK_SELLABLE'/i);
  });

  it('3. Rejects returns exceeding remaining returnable quantity (3 units left on invoice)', async () => {
    await expect(
      salesReturnService.createSalesReturn(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          salesInvoiceId: invoiceId,
          autoPost: true,
          refundMode: 'CASH_REFUND',
          idempotencyKey: `SRN-EXCESS-${suffix}`,
          lines: [
            {
              salesInvoiceLineId: invoiceLineId,
              inventoryItemId: itemId.toString(),
              quantity: '4.0000', // Only 3 returnable left!
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
              destinationWarehouseId: warehouseId.toString(),
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/exceeds remaining returnable quantity/i);
  });

  it('4. Restocks GOOD condition return into AVAILABLE sellable stock and processes CASH_REFUND', async () => {
    const goodReturn = await salesReturnService.createSalesReturn(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        salesInvoiceId: invoiceId,
        autoPost: true,
        refundMode: 'CASH_REFUND',
        idempotencyKey: `SRN-GOOD-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: invoiceLineId,
            inventoryItemId: itemId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            destinationWarehouseId: warehouseId.toString(),
            reasonNotes: 'Unopened box return',
          },
        ],
      },
      employeeId.toString()
    );

    expect(goodReturn.status).toBe('POSTED');
    expect(goodReturn.totalRefundAmount).toBe('19.4400');
    expect((goodReturn as any).refundPaymentId).toBeTruthy();

    // AVAILABLE stock increased from 5.0000 -> 6.0000
    const availBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId: itemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(availBal.quantityOnHand.toString()).toFixed(4)).toBe('6.0000');
  });
});

