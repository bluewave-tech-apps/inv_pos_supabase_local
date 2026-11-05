/**
 * Integration Tests: Stock Balance Dashboards, Operational Analytics & Multi-Format Reports
 * Feature: 007-stock-balance-engine (US11 / T069)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockBalancesService } from '@/modules/inventory/services/stock-balances.service';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

describe('US11: Stock Balance Dashboards, Operational Analytics & Multi-Format Reports', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  let balancesService: StockBalancesService;
  let postingEngine: StockPostingEngine;

  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    balancesService = new StockBalancesService();
    postingEngine = new StockPostingEngine();

    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId: company.id } },
    });
    warehouseId = warehouse.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: company.id, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-DSH-${suffix}`,
        name: `Dashboard Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-DSH-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-DSH-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-DSH-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-DSH-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Post opening balance of 200 units
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-dsh-open-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '200.0000',
          direction: 'IN',
        },
      ],
    });
  });

  it('T069: should aggregate real-time KPI metrics with sub-second performance', async () => {
    const start = performance.now();
    const kpi = await balancesService.getStockKPISummary(
      companyId.toString(),
      warehouseId.toString()
    );
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(1000); // Sub-second performance requirement
    expect(Number(kpi.totalQuantityOnHand)).toBeGreaterThanOrEqual(200.0);
    expect(Number(kpi.totalQuantityAvailable)).toBeGreaterThanOrEqual(200.0);
    expect(kpi.totalItemsTracked).toBeGreaterThanOrEqual(1);
  });

  it('T069: should return paginated stock balances matching search query', async () => {
    const res = await balancesService.getStockBalances({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      search: `INV-DSH-${suffix}`,
      page: 1,
      pageSize: 10,
    });

    expect(res.data.length).toBe(1);
    expect(res.data[0].inventoryCode).toBe(`INV-DSH-${suffix}`);
    expect(Number(res.data[0].quantityOnHand)).toBe(200.0);
    expect(res.pagination.totalRecords).toBe(1);
  });

  it('T069: should stream RFC 4180 CSV export matching filtered results', async () => {
    const csv = await balancesService.exportStockBalancesCsv({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      search: `INV-DSH-${suffix}`,
    });

    expect(typeof csv).toBe('string');
    const lines = csv.split('\n');
    expect(lines.length).toBeGreaterThanOrEqual(2); // Header + at least 1 record

    const header = lines[0];
    expect(header).toContain('Inventory Code');
    expect(header).toContain('Item Name');
    expect(header).toContain('On Hand');
    expect(header).toContain('Available');

    const dataRow = lines[1];
    expect(dataRow).toContain(`INV-DSH-${suffix}`);
    expect(dataRow).toContain('200.0000');
  });
});

