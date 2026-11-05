/**
 * Integration Tests: Automated Stock Reconciliation & Discrepancy Auditing
 * Feature: 007-stock-balance-engine (US8 / T052)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { StockReconciliationsService } from '@/modules/inventory/services/stock-reconciliations.service';

describe('US8: Automated Stock Reconciliation & Discrepancy Auditing', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  let reconService: StockReconciliationsService;

  const postingEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    reconService = new StockReconciliationsService();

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
        productCode: `PRD-REC-${suffix}`,
        name: `Reconciliation Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-REC-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-REC-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-REC-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-REC-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Post opening balance of 100 units
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-rec-open-${suffix}`,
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
  });

  it('T052: should report BALANCED when cached stock_balances strictly equals ledger sum', async () => {
    const recon = await reconService.startReconciliation({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      inventoryItemIds: [inventoryItemId.toString()],
      notes: 'Routine audit run',
    });

    expect(recon.status).toBe('BALANCED');
    expect(recon.discrepantItemsCount).toBe(0);
    expect(recon.lines.length).toBe(1);

    const line = recon.lines[0];
    expect(Number(line.balanceOnHand)).toBe(100.0);
    expect(Number(line.ledgerCalculatedOnHand)).toBe(100.0);
    expect(Number(line.varianceQuantity)).toBe(0.0);
    expect(line.hasVariance).toBe(false);
  });

  it('T052: should detect and flag DISCREPANCY_DETECTED when cached balance diverges from ledger', async () => {
    // Inject a simulated cache variance by updating stock_balances directly (simulating crash or direct glitch)
    await prisma.stockBalance.updateMany({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
      data: {
        quantityOnHand: '95.0000',
      },
    });

    // Run reconciliation audit
    const recon = await reconService.startReconciliation({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      inventoryItemIds: [inventoryItemId.toString()],
      notes: 'Discrepancy detection run',
    });

    expect(recon.status).toBe('DISCREPANCY_DETECTED');
    expect(recon.discrepantItemsCount).toBe(1);

    const line = recon.lines[0];
    expect(Number(line.balanceOnHand)).toBe(95.0);
    expect(Number(line.ledgerCalculatedOnHand)).toBe(100.0);
    expect(Number(line.varianceQuantity)).toBe(-5.0); // 95 - 100 = -5
    expect(line.hasVariance).toBe(true);
    expect(line.isResolved).toBe(false);

    // Resolve discrepancy by posting approved STOCK_RECONCILIATION adjustment
    const resolved = await reconService.approveAndPostAdjustment({
      reconciliationId: recon.id,
      idempotencyKey: `idemp-adj-approve-${suffix}`,
      approvalNotes: 'Audited and adjusted by Inventory Controller',
    });

    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolvedTransactionId).toBeDefined();

    // Verify stock_balances is now synchronized with ledger
    const updatedBalance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
    });
    // Adjustment added 5 units: 95 + 5 = 100
    expect(Number(updatedBalance.quantityOnHand)).toBe(100.0);
  });
});

