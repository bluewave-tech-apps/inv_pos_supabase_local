/**
 * Integration Tests: Immutable Inventory Ledger & Point-in-Time Reconstruction
 * Feature: 007-stock-balance-engine (US5 / T036)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { InventoryLedgerService } from '@/modules/inventory/services/inventory-ledger.service';

describe('US5: Immutable Inventory Ledger & Chronological Movement History', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  let tOpening: Date;
  let tSale: Date;
  let tAdjustment: Date;

  const postingEngine = new StockPostingEngine();
  const ledgerService = new InventoryLedgerService();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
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
        productCode: `PRD-LEDG-${suffix}`,
        name: `Ledger Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-LEDG-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-LEDG-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-LEDG-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-LEDG-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Movement 1: Opening Stock (+100)
    tOpening = new Date(Date.now() - 30000);
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      transactionDate: tOpening.toISOString(),
      idempotencyKey: `idemp-ledg-1-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '100.0000',
          direction: 'IN',
        },
      ],
    });

    // Movement 2: Sales Issue (-20)
    tSale = new Date(Date.now() - 20000);
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'SALES_ISSUE',
      transactionDate: tSale.toISOString(),
      idempotencyKey: `idemp-ledg-2-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '20.0000',
          direction: 'OUT',
        },
      ],
    });

    // Movement 3: Adjustment (+5)
    tAdjustment = new Date(Date.now() - 10000);
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'STOCK_ADJUSTMENT',
      transactionDate: tAdjustment.toISOString(),
      idempotencyKey: `idemp-ledg-3-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '5.0000',
          direction: 'IN',
        },
      ],
    });
  });

  it('T036: should satisfy mathematical equation for every posted ledger entry: after = before + in - out', async () => {
    const entries = await prisma.inventoryLedgerEntry.findMany({
      where: { companyId, inventoryItemId, warehouseId },
      orderBy: { transactionDate: 'asc' },
    });

    expect(entries.length).toBe(3);

    for (const e of entries) {
      const before = Number(e.quantityBefore);
      const qtyIn = Number(e.quantityIn);
      const qtyOut = Number(e.quantityOut);
      const after = Number(e.quantityAfter);

      expect(after).toBe(before + qtyIn - qtyOut);
    }

    expect(Number(entries[0].quantityAfter)).toBe(100.0);
    expect(Number(entries[1].quantityAfter)).toBe(80.0);
    expect(Number(entries[2].quantityAfter)).toBe(85.0);
  });

  it('T036: should reject direct SQL UPDATE on inventory_ledger_entries due to native trigger', async () => {
    const firstEntry = await prisma.inventoryLedgerEntry.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId },
    });

    await expect(
      prisma.$executeRaw`
        UPDATE public.inventory_ledger_entries
        SET quantity_after = 999.0000
        WHERE id = ${firstEntry.id}
      `
    ).rejects.toThrow(/DATABASE SECURITY VIOLATION/);
  });

  it('T036: should reject direct SQL DELETE on inventory_ledger_entries due to native trigger', async () => {
    const firstEntry = await prisma.inventoryLedgerEntry.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId },
    });

    await expect(
      prisma.$executeRaw`
        DELETE FROM public.inventory_ledger_entries
        WHERE id = ${firstEntry.id}
      `
    ).rejects.toThrow(/DATABASE SECURITY VIOLATION/);
  });

  it('T036: should reconstruct historical point-in-time balance accurately matching historical states', async () => {
    // Reconstruct as of between Opening and Sale (should be 100)
    const cutoff1 = new Date(tOpening.getTime() + 2000).toISOString();
    const recon1 = await ledgerService.reconstructHistoricalBalance({
      inventoryItemId: inventoryItemId.toString(),
      warehouseId: warehouseId.toString(),
      asOfTimestamp: cutoff1,
    });
    expect(Number(recon1.calculatedHistoricalOnHand)).toBe(100.0);
    expect(recon1.ledgerEntriesAnalyzed).toBe(1);

    // Reconstruct as of between Sale and Adjustment (should be 80)
    const cutoff2 = new Date(tSale.getTime() + 2000).toISOString();
    const recon2 = await ledgerService.reconstructHistoricalBalance({
      inventoryItemId: inventoryItemId.toString(),
      warehouseId: warehouseId.toString(),
      asOfTimestamp: cutoff2,
    });
    expect(Number(recon2.calculatedHistoricalOnHand)).toBe(80.0);
    expect(recon2.ledgerEntriesAnalyzed).toBe(2);

    // Reconstruct as of current time (should be 85)
    const recon3 = await ledgerService.reconstructHistoricalBalance({
      inventoryItemId: inventoryItemId.toString(),
      warehouseId: warehouseId.toString(),
      asOfTimestamp: new Date().toISOString(),
    });
    expect(Number(recon3.calculatedHistoricalOnHand)).toBe(85.0);
    expect(recon3.ledgerEntriesAnalyzed).toBe(3);
  });
});

