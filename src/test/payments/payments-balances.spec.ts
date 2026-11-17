/**
 * Vitest Integration Suite: Customer/Supplier Payments, Multi-Invoice Allocations, Customer Credits & Aging Balances
 * Feature: 010-transactions-management (US8: T055)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { paymentService } from '@/modules/payments/services/payment.service';
import { balanceLedgerService } from '@/modules/payments/services/balance-ledger.service';

describe('US8: Centralized Payment Processing & Balance Reconciliation', () => {
  const stockEngine = new StockPostingEngine();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let customerId: bigint;
  let supplierId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let actorEmployeeId: bigint;
  let invoiceAId: string;
  let invoiceBId: string;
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
        customerCode: `CUST-PAY-${suffix}`,
        name: `Payment Customer ${suffix}`,
        allowCreditSales: true,
        creditLimit: '10000.0000',
        currentBalance: '0.0000',
        isActive: true,
        individualDetails: {
          create: { firstName: 'Payment', lastName: `Customer ${suffix}` },
        },
      },
    });
    customerId = customer.id;

    const supplier = await prisma.supplier.create({
      data: {
        companyId,
        code: `SUP-PAY-${suffix}`,
        name: `Payment Supplier ${suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PAY-${suffix}`,
        name: `Payment Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-PAY-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-PAY-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-PAY-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-PAY-${suffix}`,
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
        referenceType: 'SEED_US8',
        referenceId: `SEED-PAY-${suffix}`,
        idempotencyKey: `SEED-PAY-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '20.0000',
          },
        ],
      },
      actorEmployeeId.toString()
    );

    // Create Invoice A ($300.00) and Invoice B ($200.00) -> Customer balance = $500.00
    const invA = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        customerId: customerId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '3.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
        idempotencyKey: `INVA-PAY-${suffix}`,
      },
      actorEmployeeId.toString()
    );
    invoiceAId = invA.id;

    const invB = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        customerId: customerId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
        idempotencyKey: `INVB-PAY-${suffix}`,
      },
      actorEmployeeId.toString()
    );
    invoiceBId = invB.id;
  });

  it('1. Verifies initial Customer aging balance is $500.00 across open invoices before payment', async () => {
    const summaryBefore = await balanceLedgerService.getCustomerBalanceSummary(
      companyId.toString(),
      customerId.toString()
    );
    expect(summaryBefore.currentBalanceColumn).toBe('500.0000');
    expect(summaryBefore.ledgerDerivedOutstanding).toBe('500.0000');
    expect(summaryBefore.isReconciled).toBe(true);
    expect(summaryBefore.aging.current_0_30).toBe('500.0000');
  });

  it('2. Records a $550 customer payment, allocates $300 to Invoice A and $200 to Invoice B, marks both PAID, and converts $50 excess to Store Credit', async () => {
    const paymentRes = await paymentService.recordCustomerPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        paymentMethod: 'BANK_TRANSFER',
        amount: '550.0000',
        exchangeRate: '1.000000',
        paymentReference: `WIRE-550-${suffix}`,
        allocations: [
          {
            salesInvoiceId: invoiceAId,
            allocatedAmount: '300.0000',
          },
          {
            salesInvoiceId: invoiceBId,
            allocatedAmount: '200.0000',
          },
        ],
        convertUnallocatedToStoreCredit: true,
        idempotencyKey: `CUST-PAY-550-${suffix}`,
      },
      actorEmployeeId.toString()
    );

    expect(paymentRes.status).toBe('COMPLETED');
    expect(paymentRes.allocations.length).toBe(2);
    expect(paymentRes.advanceCreditId).toBeTruthy();

    // Verify both Invoice A and Invoice B are now PAID with 0.0000 outstanding
    const invA = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(invoiceAId) },
    });
    const invB = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(invoiceBId) },
    });
    expect(invA.paymentStatus).toBe('PAID');
    expect(invB.paymentStatus).toBe('PAID');

    // Verify Customer balance is 0.0000 and activeStoreCredits is 50.0000
    const summaryAfter = await balanceLedgerService.getCustomerBalanceSummary(
      companyId.toString(),
      customerId.toString()
    );
    expect(summaryAfter.currentBalanceColumn).toBe('0.0000');
    expect(summaryAfter.ledgerDerivedOutstanding).toBe('0.0000');
    expect(summaryAfter.activeStoreCredits).toBe('50.0000');
    expect(summaryAfter.isReconciled).toBe(true);
  });

  it('3. Records a Supplier Payment and reconciles Supplier payable balance', async () => {
    const supPay = await paymentService.recordSupplierPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        supplierId: supplierId.toString(),
        paymentMethod: 'BANK_TRANSFER',
        amount: '1250.0000',
        exchangeRate: '1.000000',
        paymentReference: `SUP-WIRE-${suffix}`,
        idempotencyKey: `SUP-PAY-1-${suffix}`,
      },
      actorEmployeeId.toString()
    );

    expect(supPay.status).toBe('COMPLETED');
    expect(supPay.paymentType).toBe('SUPPLIER_PAYMENT');

    const supBalance = await balanceLedgerService.getSupplierBalanceSummary(
      companyId.toString(),
      supplierId.toString()
    );
    expect(supBalance.totalPaymentsMade).toBe('1250.0000');
  });
});

