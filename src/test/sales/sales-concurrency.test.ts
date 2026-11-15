/**
 * Vitest Concurrency Stress Tests: Zero Negative Stock, Zero Deadlocks & Over-Allocation Prevention
 * Feature: 016-sales-management (T066)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesOutboxWorkerService } from '@/modules/sales/services/sales-outbox-worker.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('Concurrency Stress Tests: Stock Reservations, Invoicing & Outbox', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let currencyId: number;
  let actorEmpId: bigint;
  let uomId: bigint;
  let customerId: string;
  let hotItemId: bigint;
  let invoiceItemId: bigint;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;
    currencyId = company.defaultCurrencyId;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    actorEmpId = emp.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    // Hot SKU with strictly 20 units available for 50 competing orders
    const p1 = await prisma.product.create({
      data: {
        companyId,
        productCode: `CONC-PRD-1-${suffix}`,
        name: `Concurrency Scarce Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `CONC-SKU-1-${suffix}`,
      },
    });
    const v1 = await prisma.productVariant.create({
      data: {
        productId: p1.id,
        companyId,
        variantCode: `CONC-VAR-1-${suffix}`,
        variantName: 'Default',
        sku: `CONC-VSKU-1-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });
    const inv1 = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: v1.id,
        inventoryCode: `CONC-INV-1-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    hotItemId = inv1.id;

    await stockEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      referenceType: 'SEED',
      referenceId: `conc-seed-1-${suffix}`,
      idempotencyKey: `conc-seed-1-${suffix}`,
      lines: [
        {
          inventoryItemId: hotItemId.toString(),
          warehouseId: warehouseId.toString(),
          quantity: '20.0000',
          direction: 'IN',
          stockStatus: 'AVAILABLE',
        },
      ],
    });

    // Second SKU for concurrent invoicing race test
    const p2 = await prisma.product.create({
      data: {
        companyId,
        productCode: `CONC-PRD-2-${suffix}`,
        name: `Concurrency Invoice Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `CONC-SKU-2-${suffix}`,
      },
    });
    const v2 = await prisma.productVariant.create({
      data: {
        productId: p2.id,
        companyId,
        variantCode: `CONC-VAR-2-${suffix}`,
        variantName: 'Default',
        sku: `CONC-VSKU-2-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });
    const inv2 = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: v2.id,
        inventoryCode: `CONC-INV-2-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    invoiceItemId = inv2.id;

    await stockEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      referenceType: 'SEED',
      referenceId: `conc-seed-2-${suffix}`,
      idempotencyKey: `conc-seed-2-${suffix}`,
      lines: [
        {
          inventoryItemId: invoiceItemId.toString(),
          warehouseId: warehouseId.toString(),
          quantity: '100.0000',
          direction: 'IN',
          stockStatus: 'AVAILABLE',
        },
      ],
    });

    const cust = await customerService.createCustomer(
      {
        companyId: companyId.toString(),
        code: `CONC-CUST-${suffix}`,
        name: `Concurrency Customer ${suffix}`,
        email: `conc.cust.${suffix}@test.local`,
        creditLimit: '500000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;
  }, 60000);

  it('maintains zero negative available stock and zero deadlocks across 50 simultaneous confirmations', async () => {
    // Pre-create 50 draft sales orders of 1 unit each competing for 20 units
    const draftOrderIds: string[] = [];
    for (let i = 0; i < 50; i += 1) {
      const draft = await salesOrderService.createSalesOrder(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          customerId,
          channel: 'B2B_WHOLESALE',
          salesTypeCode: 'CREDIT_30',
          currencyId,
          exchangeRate: '1.000000',
          submitForApproval: false,
          enforceChannelRules: false,
          lines: [
            {
              inventoryItemId: hotItemId.toString(),
              warehouseId: warehouseId.toString(),
              orderedQuantity: '1.0000',
              unitPrice: '50.0000',
              discountPercent: '0.00',
              taxRate: '0.00',
            },
          ],
        },
        actorEmpId.toString()
      );
      draftOrderIds.push(draft.id);
    }

    const results = await Promise.allSettled(
      draftOrderIds.map((id) =>
        salesOrderService.confirmSalesOrder(
          {
            companyId: companyId.toString(),
            salesOrderId: id,
            bypassCreditCheck: true,
            enforceChannelRules: false,
          },
          actorEmpId.toString()
        )
      )
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected'
    );

    // Zero PostgreSQL deadlock errors (SQLSTATE 40P01)
    const deadlockCount = rejected.filter((r) => {
      const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
      return msg.includes('40P01') || msg.toLowerCase().includes('deadlock');
    }).length;
    expect(deadlockCount).toBe(0);

    // At most 20 confirmations can reserve from 20 units
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    expect(fulfilled.length).toBeLessThanOrEqual(20);

    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: { warehouseId, inventoryItemId: hotItemId },
    });

    const onHand = Number(balance.quantityOnHand);
    const reserved = Number(balance.quantityReserved);
    expect(onHand).toBe(20);
    expect(reserved).toBe(fulfilled.length);
    expect(onHand - reserved).toBeGreaterThanOrEqual(0);
  }, 60000);

  it('prevents over-invoicing under 10 simultaneous partial invoice allocations for 5 units', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId,
        channel: 'B2B_WHOLESALE',
        salesTypeCode: 'CREDIT_30',
        currencyId,
        exchangeRate: '1.000000',
        submitForApproval: false,
        enforceChannelRules: false,
        lines: [
          {
            inventoryItemId: invoiceItemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '5.0000',
            unitPrice: '30.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmpId.toString()
    );

    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: order.id,
        bypassCreditCheck: true,
        enforceChannelRules: false,
      },
      actorEmpId.toString()
    );
    const orderLineId = confirmed.lines[0].id;

    // Fire 10 simultaneous calls each asking to invoice 2 units (only 5 ordered total -> at most 2 succeed)
    const invoiceRace = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        salesInvoiceService.createAllocatedInvoice(
          {
            salesOrderId: confirmed.id,
            idempotencyKey: `conc-inv-race-${suffix}-${idx}`,
            lines: [
              {
                salesOrderLineId: orderLineId,
                quantityToInvoice: '2.0000',
              },
            ],
          },
          actorEmpId.toString()
        )
      )
    );

    const invSucceeded = invoiceRace.filter((r) => r.status === 'fulfilled');
    expect(invSucceeded.length).toBeGreaterThanOrEqual(1);
    expect(invSucceeded.length).toBeLessThanOrEqual(2);

    const updatedLine = await prisma.salesOrderLine.findUniqueOrThrow({
      where: { id: BigInt(orderLineId) },
    });
    expect(Number(updatedLine.invoicedQuantity)).toBe(invSucceeded.length * 2);
    expect(Number(updatedLine.invoicedQuantity)).toBeLessThanOrEqual(5);
  }, 30000);

  it('claims pending outbox events once across competing workers using FOR UPDATE SKIP LOCKED', async () => {
    const outboxEvent = await prisma.eventOutbox.create({
      data: {
        eventType: `sales.concurrency.probe.${suffix}`,
        aggregateType: 'SalesOrder',
        aggregateId: `probe-${suffix}`,
        payload: { test: true, suffix },
        status: 'PENDING',
      },
    });

    const workerRuns = await Promise.all([
      salesOutboxWorkerService.processPendingBatch({
        batchSize: 10,
        eventPrefix: `sales.concurrency.probe.${suffix}`,
      }),
      salesOutboxWorkerService.processPendingBatch({
        batchSize: 10,
        eventPrefix: `sales.concurrency.probe.${suffix}`,
      }),
    ]);

    const publishedIds = workerRuns.flatMap((w) => w.publishedIds);
    const occurrences = publishedIds.filter((id) => id === outboxEvent.id).length;
    expect(occurrences).toBe(1);

    const refreshed = await prisma.eventOutbox.findUniqueOrThrow({
      where: { id: outboxEvent.id },
    });
    expect(refreshed.status).toBe('PUBLISHED');
  });
});
