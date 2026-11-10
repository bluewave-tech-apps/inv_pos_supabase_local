/**
 * Unit & Integration Tests: Product Exchanges with Differential Payment or Refund
 * Feature: 010-transactions-management (US5: T040)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesReturnService } from '@/modules/returns/services/sales-return.service';
import { productExchangeService } from '@/modules/returns/services/product-exchange.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US5: Product Exchanges with Differential Payment or Refund', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let pieceUomId: bigint;
  let itemStandardId: bigint;
  let itemProId: bigint;
  let itemBudgetId: bigint;
  let customerId: string;
  let originalInvoiceId: string;
  let originalInvoiceLine1Id: string;
  let originalInvoiceLine2Id: string;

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

    const createItem = async (tag: string, cost: string) => {
      const prod = await prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-EX-${tag}-${suffix}`,
          name: `Exchange ${tag} ${suffix}`,
          categoryId: cat.id,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: pieceUomId,
          primarySku: `SKU-EX-${tag}-${suffix}`,
        },
      });
      const variant = await prisma.productVariant.create({
        data: {
          productId: prod.id,
          companyId,
          variantCode: `VAR-EX-${tag}-${suffix}`,
          variantName: 'Default',
          sku: `VSKU-EX-${tag}-${suffix}`,
          baseUomId: pieceUomId,
          isActive: true,
        },
      });
      const invItem = await prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: variant.id,
          inventoryCode: `INV-EX-${tag}-${suffix}`,
          stockUomId: pieceUomId,
          status: 'ACTIVE',
        },
      });

      await stockEngine.postTransaction(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          transactionType: 'OPENING_BALANCE',
          referenceType: 'SEED',
          referenceId: `EX-${tag}-${suffix}`,
          idempotencyKey: `EX-SEED-${tag}-${suffix}`,
          lines: [
            {
              inventoryItemId: invItem.id.toString(),
              warehouseId: warehouseId.toString(),
              quantity: '10.0000',
              direction: 'IN',
              stockStatus: 'AVAILABLE',
              unitCost: cost,
            },
          ],
        },
        employeeId.toString()
      );

      return invItem.id;
    };

    itemStandardId = await createItem('STD', '50.0000'); // Sold at $100
    itemProId = await createItem('PRO', '70.0000'); // Replacement at $140
    itemBudgetId = await createItem('BDG', '30.0000'); // Replacement at $60

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-EX-${suffix}`,
      name: `Exchange Customer ${suffix}`,
      creditLimit: '20000.0000',
      paymentTermsDays: 15,
    });
    customerId = customer.id;

    // Sell 2 units of Standard Item at $100 each
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `EX-ORIG-INV-${suffix}`,
        items: [
          {
            inventoryItemId: itemStandardId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
          {
            inventoryItemId: itemStandardId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
      },
      employeeId.toString()
    );
    originalInvoiceId = inv.id;
    originalInvoiceLine1Id = inv.lines[0].id;
    originalInvoiceLine2Id = inv.lines[1].id;
  });

  it('1. Executes upgrade exchange ($100 returned item -> $140 replacement item), collects $40 surplus via CARD, and updates both stock balances', async () => {
    // Create unposted return for Line 1 ($100)
    const ret = await salesReturnService.createSalesReturn(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        salesInvoiceId: originalInvoiceId,
        autoPost: false,
        idempotencyKey: `EX-RET-1-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: originalInvoiceLine1Id,
            inventoryItemId: itemStandardId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            destinationWarehouseId: warehouseId.toString(),
          },
        ],
      },
      employeeId.toString()
    );

    const exchange = await productExchangeService.executeProductExchange(
      {
        companyId: companyId.toString(),
        salesReturnId: ret.id,
        branchId: branchId.toString(),
        paymentMethodForSurplus: 'CARD',
        idempotencyKey: `EX-UPG-${suffix}`,
        replacementItems: [
          {
            inventoryItemId: itemProId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '140.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(exchange.returnCreditAmount).toBe('100.0000');
    expect(exchange.replacementTotalAmount).toBe('140.0000');
    expect(exchange.netDifference).toBe('40.0000');
    expect(exchange.settlementDirection).toBe('COLLECT_FROM_CUSTOMER');
    expect((exchange as any).surplusPaymentId).toBeTruthy();

    // Verify Standard item stock is 9 (10 - 2 sold + 1 returned) and Pro item stock is 9 (10 - 1 replacement)
    const stdBal = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId: itemStandardId, stockStatus: 'AVAILABLE' },
    });
    const proBal = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId: itemProId, stockStatus: 'AVAILABLE' },
    });
    expect(new Decimal(stdBal.quantityOnHand.toString()).toFixed(4)).toBe('9.0000');
    expect(new Decimal(proBal.quantityOnHand.toString()).toFixed(4)).toBe('9.0000');
  });

  it('2. Executes downgrade exchange ($100 returned item -> $60 replacement item) and issues -$40 excess credit to customer', async () => {
    const ret2 = await salesReturnService.createSalesReturn(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        salesInvoiceId: originalInvoiceId,
        autoPost: false,
        idempotencyKey: `EX-RET-2-${suffix}`,
        lines: [
          {
            salesInvoiceLineId: originalInvoiceLine2Id,
            inventoryItemId: itemStandardId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            destinationWarehouseId: warehouseId.toString(),
          },
        ],
      },
      employeeId.toString()
    );

    const exchange2 = await productExchangeService.executeProductExchange(
      {
        companyId: companyId.toString(),
        salesReturnId: ret2.id,
        branchId: branchId.toString(),
        refundMethodForExcessCredit: 'STORE_CREDIT',
        idempotencyKey: `EX-DWN-${suffix}`,
        replacementItems: [
          {
            inventoryItemId: itemBudgetId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '60.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(exchange2.returnCreditAmount).toBe('100.0000');
    expect(exchange2.replacementTotalAmount).toBe('60.0000');
    expect(exchange2.netDifference).toBe('-40.0000');
    expect(exchange2.settlementDirection).toBe('REFUND_TO_CUSTOMER');
    expect((exchange2 as any).excessCreditNoteId).toBeTruthy();
  });
});

