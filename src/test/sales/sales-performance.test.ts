/**
 * Vitest Performance Benchmark & Outbox Worker Verification
 * Feature: 016-sales-management (T068, T069)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesOutboxWorkerService } from '@/modules/sales/services/sales-outbox-worker.service';
import { customerService } from '@/modules/sales/services/customer.service';

describe('Performance Benchmark & Outbox Exponential Backoff (T068, T069)', () => {
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let currencyId: number;
  let actorEmpId: bigint;
  let customerId: string;
  const fiftyItemIds: string[] = [];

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
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const cust = await customerService.createCustomer(
      {
        companyId: companyId.toString(),
        code: `PERF-CUST-${suffix}`,
        name: `Benchmark Customer ${suffix}`,
        email: `perf.cust.${suffix}@test.local`,
        creditLimit: '900000.0000',
        paymentTermsDays: 30,
      },
      companyId.toString()
    );
    customerId = cust.id;

    // Seed 50 distinct catalog + inventory items
    for (let i = 0; i < 50; i += 1) {
      const code = `PERF-${suffix}-${i.toString().padStart(2, '0')}`;
      const prod = await prisma.product.create({
        data: {
          companyId,
          productCode: `${code}-P`,
          name: `Perf Item ${i}`,
          categoryId: cat.id,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: uom.id,
          primarySku: `${code}-SKU`,
        },
      });
      const variant = await prisma.productVariant.create({
        data: {
          productId: prod.id,
          companyId,
          variantCode: `${code}-V`,
          variantName: 'Std',
          sku: `${code}-VSKU`,
          baseUomId: uom.id,
          isActive: true,
        },
      });
      const invItem = await prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: variant.id,
          inventoryCode: `${code}-INV`,
          stockUomId: uom.id,
          status: 'ACTIVE',
        },
      });
      fiftyItemIds.push(invItem.id.toString());
    }

    // Warm up Prisma query engine & connection pool prior to timing
    await salesOrderService.createSalesOrder(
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
        enforceStockAvailability: false,
        lines: [
          {
            inventoryItemId: fiftyItemIds[0],
            warehouseId: warehouseId.toString(),
            orderedQuantity: '1.0000',
            unitPrice: '10.0000',
            discountPercent: '0.00',
            taxRate: '0.00',
          },
        ],
      },
      actorEmpId.toString()
    );
  }, 60000);

  it('creates and computes pricing/tax totals for a 50-line sales order under 500ms', async () => {
    const lines = fiftyItemIds.map((inventoryItemId, idx) => ({
      inventoryItemId,
      warehouseId: warehouseId.toString(),
      orderedQuantity: '2.0000',
      unitPrice: ((idx + 1) * 10).toFixed(4),
      discountPercent: '5.00',
      taxRate: '10.00',
    }));

    const startMs = performance.now();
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
        enforceStockAvailability: false,
        lines,
      },
      actorEmpId.toString()
    );
    const elapsedMs = performance.now() - startMs;

    expect(order.lines).toHaveLength(50);
    // Sum(i=1..50 of 2 * i * 10) = 20 * (50 * 51 / 2) = 25500 gross
    // 5% discount = 1275 => taxable = 24225, 10% tax = 2422.5 => grandTotal = 26647.5
    expect(Number(order.subtotal)).toBe(25500);
    expect(Number(order.discountTotal)).toBe(1275);
    expect(Number(order.taxTotal)).toBe(2422.5);
    expect(Number(order.grandTotal)).toBe(26647.5);
    expect(elapsedMs).toBeLessThan(500);
  });

  it('computes exponential backoff and skips backoff-locked outbox events safely', async () => {
    expect(salesOutboxWorkerService.computeBackoffSeconds(0)).toBe(15);
    expect(salesOutboxWorkerService.computeBackoffSeconds(1)).toBe(30);
    expect(salesOutboxWorkerService.computeBackoffSeconds(2)).toBe(60);
    expect(salesOutboxWorkerService.computeBackoffSeconds(3)).toBe(120);
    expect(salesOutboxWorkerService.computeBackoffSeconds(4)).toBe(240);

    const failedRecent = await prisma.eventOutbox.create({
      data: {
        eventType: `sales.backoff.probe.${suffix}`,
        aggregateType: 'SalesOrder',
        aggregateId: `backoff-${suffix}`,
        payload: { suffix },
        status: 'FAILED',
        retryCount: 2,
      },
    });

    // Respecting backoff: recently failed row must NOT be claimed yet
    const respectedRun = await salesOutboxWorkerService.processPendingBatch({
      batchSize: 10,
      eventPrefix: `sales.backoff.probe.${suffix}`,
      ignoreBackoff: false,
    });
    expect(respectedRun.claimed).toBe(0);

    // Explicit ignoreBackoff: retries immediately and marks PUBLISHED
    const forcedRun = await salesOutboxWorkerService.processPendingBatch({
      batchSize: 10,
      eventPrefix: `sales.backoff.probe.${suffix}`,
      ignoreBackoff: true,
    });
    expect(forcedRun.published).toBe(1);
    expect(forcedRun.publishedIds).toContain(failedRecent.id);
  });
});
