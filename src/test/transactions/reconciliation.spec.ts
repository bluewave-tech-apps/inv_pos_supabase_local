/**
 * Vitest Integration Suite: Stock Balance vs Ledger Discrepancy Detection & Payment Reconciliation
 * Feature: 010-transactions-management (US11: T074)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { paymentService } from '@/modules/payments/services/payment.service';
import { reconciliationService } from '@/modules/transactions/services/reconciliation.service';

describe('US11: Transaction Financial & Inventory Reconciliation Reporting', () => {
  const stockEngine = new StockPostingEngine();

  let companyId: bigint;
  let branchId: bigint;
  let reconWarehouseId: bigint;
  let customerId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;
  let actorEmployeeId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    const baseWh = branch.warehouses[0];

    // Create a dedicated clean warehouse for deterministic reconciliation testing
    const wh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-REC-${suffix}`,
        name: `Reconciliation Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    reconWarehouseId = wh.id;

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    actorEmployeeId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cust = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST-REC-${suffix}`,
        name: `Reconciliation Customer ${suffix}`,
        allowCreditSales: true,
        creditLimit: '25000.0000',
        currentBalance: '0.0000',
        isActive: true,
        individualDetails: {
          create: { firstName: 'Reconciliation', lastName: `Customer ${suffix}` },
        },
      },
    });
    customerId = cust.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-REC-${suffix}`,
        name: `Reconciliation Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-REC-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-REC-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-REC-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-REC-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Post 100 units into reconWarehouseId
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: reconWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US11',
        referenceId: `SEED-REC-${suffix}`,
        idempotencyKey: `SEED-REC-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: reconWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '10.0000',
          },
        ],
      },
      actorEmployeeId.toString()
    );
  });

  it('1. Verifies 100% mathematical consistency (BALANCED) when StockBalance matches InventoryLedgerEntry sum, and detects drift when corruption is simulated', async () => {
    const cleanRun = await reconciliationService.runInventoryLedgerReconciliation({
      companyId: companyId.toString(),
      warehouseId: reconWarehouseId.toString(),
      executedByEmployeeId: actorEmployeeId.toString(),
    });

    expect(cleanRun.status).toBe('BALANCED');
    expect(cleanRun.isBalanced).toBe(true);
    expect(cleanRun.discrepantItemsCount).toBe(0);

    // Simulate out-of-band manual corruption on stock_balances (change 100.0000 -> 93.0000 without ledger entry)
    await prisma.stockBalance.updateMany({
      where: {
        companyId,
        warehouseId: reconWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
      data: {
        quantityOnHand: '93.0000',
      },
    });

    const driftRun = await reconciliationService.runInventoryLedgerReconciliation({
      companyId: companyId.toString(),
      warehouseId: reconWarehouseId.toString(),
      executedByEmployeeId: actorEmployeeId.toString(),
    });

    expect(driftRun.status).toBe('DISCREPANCY_DETECTED');
    expect(driftRun.isBalanced).toBe(false);
    expect(driftRun.discrepantItemsCount).toBe(1);
    expect(driftRun.discrepancies[0].balanceOnHand).toBe('93.0000');
    expect(driftRun.discrepancies[0].ledgerCalculatedOnHand).toBe('100.0000');
    expect(driftRun.discrepancies[0].varianceQuantity).toBe('-7.0000');

    // Restore clean state (100.0000)
    await prisma.stockBalance.updateMany({
      where: {
        companyId,
        warehouseId: reconWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
      data: {
        quantityOnHand: '100.0000',
      },
    });
  });

  it('2. Cross-references SalesInvoice settlements against PaymentAllocations and detects financial drift if invoice paidAmount is corrupted', async () => {
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: reconWarehouseId.toString(),
        customerId: customerId.toString(),
        items: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: reconWarehouseId.toString(),
            quantity: '5.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxAmount: '0.0000',
          },
        ],
        idempotencyKey: `INV-REC-${suffix}`,
      },
      actorEmployeeId.toString()
    );

    await paymentService.recordCustomerPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        paymentMethod: 'CASH',
        amount: '150.0000',
        exchangeRate: '1.000000',
        allocations: [
          {
            salesInvoiceId: inv.id,
            allocatedAmount: '150.0000',
          },
        ],
        convertUnallocatedToStoreCredit: false,
        idempotencyKey: `PAY-REC-${suffix}`,
      },
      actorEmployeeId.toString()
    );

    // Simulate corruption on inv.paidAmount (change 150 -> 120 without changing PaymentAllocation)
    await prisma.salesInvoice.update({
      where: { id: BigInt(inv.id) },
      data: { paidAmount: '120.0000' },
    });

    const finRecon = await reconciliationService.runFinancialPaymentReconciliation({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
    });

    const flagged = finRecon.invoiceDiscrepancies.find((d) => d.invoiceId === inv.id);
    expect(flagged).toBeDefined();
    expect(flagged!.recordedPaidAmount).toBe('120.0000');
    expect(flagged!.allocatedPaymentsSum).toBe('150.0000');

    // Restore clean paidAmount
    await prisma.salesInvoice.update({
      where: { id: BigInt(inv.id) },
      data: { paidAmount: '150.0000' },
    });
  });
});
