/**
 * Vitest Integration Suite: Unified Transaction Querying, Document Lineage Tree & Reversal Posting
 * Feature: 010-transactions-management (US10: T068)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { paymentService } from '@/modules/payments/services/payment.service';
import { transactionsQueryService } from '@/modules/transactions/services/transactions-query.service';
import { transactionReversalService } from '@/modules/transactions/services/transaction-reversal.service';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import { transactionEventsService } from '@/modules/transactions/services/transaction-events.service';
import {
  calculateTransactionLine,
  calculateDocumentTotals,
  calculateHistoricalReturnLineRefund,
  calculateExchangeNetDifference,
  calculateCashVariance,
  calculateDenominationsTotal,
} from '@/modules/transactions/utils/currency-math';

describe('US10: Enterprise Transactions Dashboard, Audit Trails & Reversals', () => {
  const stockEngine = new StockPostingEngine();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let customerId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let actorEmployeeId: bigint;
  let salesInvoiceId: string;
  let salesInvoiceNumber: string;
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

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    actorEmployeeId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const customer = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST-US10-${suffix}`,
        name: `Lineage Customer ${suffix}`,
        allowCreditSales: true,
        creditLimit: '50000.0000',
        currentBalance: '0.0000',
        isActive: true,
        individualDetails: {
          create: { firstName: 'Lineage', lastName: `Customer ${suffix}` },
        },
      },
    });
    customerId = customer.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US10-${suffix}`,
        name: `Lineage Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US10-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US10-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-US10-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US10-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = invItem.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US10',
        referenceId: `SEED-US10-${suffix}`,
        idempotencyKey: `SEED-US10-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '50.0000',
            direction: 'IN',
            unitCost: '40.0000',
          },
        ],
      },
      actorEmployeeId.toString()
    );

    // 1. Create & Confirm SalesOrder -> Fulfill into SalesInvoice (10 units @ $80 = $800) -> Record $400 partial payment
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        orderDate: '2026-11-09',
        exchangeRate: '1.000000',
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '10.0000',
            unitPrice: '80.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmployeeId.toString()
    );

    await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: order.id,
        reservationExpiryHours: 72,
      },
      actorEmployeeId.toString()
    );

    const fulfilled = await salesFulfillmentService.fulfillSalesOrder(
      {
        salesOrderId: order.id,
        fulfillments: [
          {
            salesOrderLineId: order.lines[0].id,
            warehouseId: warehouseId.toString(),
            fulfillQuantity: '10.0000',
          },
        ],
        generateInvoice: true,
        idempotencyKey: `FUL-US10-${suffix}`,
      },
      actorEmployeeId.toString()
    );

    salesInvoiceId = fulfilled.invoice.id;
    salesInvoiceNumber = fulfilled.invoice.invoiceNumber;

    await paymentService.recordCustomerPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        paymentMethod: 'CARD',
        amount: '400.0000',
        exchangeRate: '1.000000',
        allocations: [
          {
            salesInvoiceId,
            allocatedAmount: '400.0000',
          },
        ],
        convertUnallocatedToStoreCredit: false,
        idempotencyKey: `PAY-US10-${suffix}`,
      },
      actorEmployeeId.toString()
    );
  });

  it('1. Queries unified transactions dashboard and builds full Document Lineage Tree (SalesOrder -> SalesInvoice -> Stock Deduction & Payment)', async () => {
    const feed = await transactionsQueryService.queryUnifiedTransactions({
      companyId: companyId.toString(),
      category: 'SALES',
      search: salesInvoiceNumber,
    });

    expect(feed.length).toBeGreaterThanOrEqual(1);
    expect(feed[0].documentNumber).toBe(salesInvoiceNumber);

    const lineage = await transactionsQueryService.getSalesInvoiceLineageTree(
      companyId.toString(),
      salesInvoiceId
    );

    expect(lineage.documentType).toBe('SALES_ORDER');
    expect(lineage.children.length).toBe(1);

    const invNode = lineage.children[0];
    expect(invNode.documentNumber).toBe(salesInvoiceNumber);
    // Should have SALES_ISSUE inventory transaction child and CUSTOMER_PAYMENT child
    const childTypes = invNode.children.map((c) => c.documentType);
    expect(childTypes).toContain('SALES_ISSUE');
    expect(childTypes).toContain('CUSTOMER_PAYMENT');
  });

  it('2. Executes an authorized Sales Invoice Reversal, posts equal-and-opposite ledger counter-entries, and restores stock balance from 40 back to 50', async () => {
    // Before reversal: stock is 40 (50 - 10)
    const balBefore = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(balBefore.quantityOnHand.toString()).toNumber()).toBe(40);

    const revRes = await transactionReversalService.reverseSalesInvoice({
      salesInvoiceId,
      reversalReason: 'Customer cancelled B2B order post-billing prior to carrier pickup',
      authorizedByEmployeeId: actorEmployeeId.toString(),
      idempotencyKey: `REV-US10-${suffix}`,
    });

    expect(revRes.status).toBe('REVERSED');
    expect(revRes.reversalStockTransactionId).toBeTruthy();

    // Verify stock balance restored to 50
    const balAfter = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(new Decimal(balAfter.quantityOnHand.toString()).toNumber()).toBe(50);

    // Verify lineage tree now includes INVENTORY_REVERSAL node under SALES_ISSUE
    const lineageAfter = await transactionsQueryService.getSalesInvoiceLineageTree(
      companyId.toString(),
      salesInvoiceId
    );
    const invNode = lineageAfter.children[0];
    expect(invNode.status).toBe('REVERSED');
    const stockNode = invNode.children.find((c) => c.documentType === 'SALES_ISSUE');
    expect(stockNode?.status).toBe('REVERSED');
    expect(stockNode?.children[0]?.documentType).toBe('INVENTORY_REVERSAL');
  });

  it('3. Rejects attempting to reverse an already REVERSED Sales Invoice', async () => {
    await expect(
      transactionReversalService.reverseSalesInvoice({
        salesInvoiceId,
        reversalReason: 'Duplicate reversal attempt',
        authorizedByEmployeeId: actorEmployeeId.toString(),
        idempotencyKey: `REV-DUP-${suffix}`,
      })
    ).rejects.toThrow(/already been reversed/i);
  });

  it('4. Rejects Sales Invoice reversal when reason is missing or shorter than 5 characters', async () => {
    await expect(
      transactionReversalService.reverseSalesInvoice({
        salesInvoiceId,
        reversalReason: 'bad',
        authorizedByEmployeeId: actorEmployeeId.toString(),
        idempotencyKey: `REV-SHORT-${suffix}`,
      })
    ).rejects.toThrow(/at least 5 characters/i);
  });

  it('5. Seeds and retrieves all 10 standard enterprise TransactionType catalog entries', async () => {
    const types = await transactionPostingEngine.ensureStandardTransactionTypes(companyId);
    const codes = types.map((t) => t.code);
    expect(codes).toContain('POS_SALE');
    expect(codes).toContain('SALES_ORDER');
    expect(codes).toContain('SALES_INVOICE');
    expect(codes).toContain('SALES_RETURN');
    expect(codes).toContain('SALES_EXCHANGE');
    expect(codes).toContain('PURCHASE_RETURN');
    expect(codes).toContain('CUSTOMER_PAYMENT');
    expect(codes).toContain('SUPPLIER_PAYMENT');
    expect(codes).toContain('TRANSFER_DISPATCH');
    expect(codes).toContain('TRANSFER_RECEIPT');
  });

  it('6. Publishes and verifies transactional EventOutbox events for sales.invoice.posted, payment.completed, and sales.return.posted (T079)', async () => {
    const invEvt = await transactionEventsService.publishSalesInvoicePosted({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      salesInvoiceId,
      invoiceNumber: salesInvoiceNumber,
      grandTotal: '800.0000',
    });
    expect(invEvt.eventType).toBe('sales.invoice.posted');
    expect(invEvt.status).toBe('PENDING');

    const payEvt = await transactionEventsService.publishPaymentCompleted({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      paymentTransactionId: '1',
      paymentNumber: `CPY-${suffix}`,
      paymentType: 'CUSTOMER_PAYMENT',
      amount: '400.0000',
    });
    expect(payEvt.eventType).toBe('payment.completed');

    const retEvt = await transactionEventsService.publishSalesReturnPosted({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      salesReturnId: '1',
      returnNumber: `SRN-${suffix}`,
      totalRefundAmount: '100.0000',
    });
    expect(retEvt.eventType).toBe('sales.return.posted');
  });

  it('7. Verifies zero floating-point drift in currency-math line & document calculations (0.1 + 0.2 === 0.3000) (T081)', () => {
    const line1 = calculateTransactionLine({
      quantity: '1',
      unitPrice: '0.1',
    });
    const line2 = calculateTransactionLine({
      quantity: '1',
      unitPrice: '0.2',
    });
    const docTotals = calculateDocumentTotals([
      {
        grossAmount: line1.grossAmount,
        discountAmount: line1.discountAmount,
        taxAmount: line1.taxAmount,
        lineTotal: line1.lineTotal,
      },
      {
        grossAmount: line2.grossAmount,
        discountAmount: line2.discountAmount,
        taxAmount: line2.taxAmount,
        lineTotal: line2.lineTotal,
      },
    ]);
    expect(docTotals.grandTotal).toBe('0.3000');
  });

  it('8. Verifies pro-rated return refund calculation with historical discount and tax using decimal.js', () => {
    const proRated = calculateHistoricalReturnLineRefund({
      soldQuantity: '10.0000',
      returnQuantity: '3.0000',
      originalUnitPrice: '50.0000',
      originalLineDiscount: '15.0000',
      originalLineTax: '13.5000',
    });
    // 3/10 of gross 500 = 150, discount = 4.5, net = 145.5, tax = 4.05, total = 149.5500
    expect(proRated.proRatedDiscount).toBe('4.5000');
    expect(proRated.proRatedTax).toBe('4.0500');
    expect(proRated.refundLineTotal).toBe('149.5500');
  });

  it('9. Verifies exchange net difference calculation and POS drawer cash variance/denominations using decimal.js', () => {
    expect(calculateExchangeNetDifference('140.0000', '100.0000')).toBe('40.0000');
    expect(calculateExchangeNetDifference('80.0000', '100.0000')).toBe('-20.0000');
    expect(calculateCashVariance('595.0000', '600.0000')).toBe('-5.0000');
    expect(calculateDenominationsTotal({ '100': 5, '50': 1, '0.25': 4 })).toBe('551.0000');
  });

  it('10. Maps all 6 ReturnProductConditions & ReturnDispositions to isolated StockStatuses without contaminating AVAILABLE stock', () => {
    expect(transactionPostingEngine.resolveReturnStockStatus('GOOD', 'RESTOCK_SELLABLE')).toBe(
      'AVAILABLE'
    );
    expect(transactionPostingEngine.resolveReturnStockStatus('DAMAGED', 'RESTOCK_DAMAGED')).toBe(
      'DAMAGED'
    );
    expect(transactionPostingEngine.resolveReturnStockStatus('DEFECTIVE', 'RESTOCK_DAMAGED')).toBe(
      'DAMAGED'
    );
    expect(
      transactionPostingEngine.resolveReturnStockStatus('QUARANTINE', 'MOVE_TO_QUARANTINE')
    ).toBe('QUARANTINED');
    expect(
      transactionPostingEngine.resolveReturnStockStatus('EXPIRED', 'SCRAP_AFTER_APPROVAL')
    ).toBe('EXPIRED');
    expect(
      transactionPostingEngine.resolveReturnStockStatus('MISSING_PARTS', 'RETURN_TO_SUPPLIER')
    ).toBe('BLOCKED');
  });

  it('11. Filters unified transactions across FINANCIAL and INVENTORY categories with zero data leakage', async () => {
    const finItems = await transactionsQueryService.queryUnifiedTransactions({
      companyId: companyId.toString(),
      category: 'FINANCIAL',
    });
    expect(finItems.every((i) => i.category === 'FINANCIAL')).toBe(true);

    const invItems = await transactionsQueryService.queryUnifiedTransactions({
      companyId: companyId.toString(),
      category: 'INVENTORY',
    });
    expect(invItems.every((i) => i.category === 'INVENTORY')).toBe(true);
  });
});
