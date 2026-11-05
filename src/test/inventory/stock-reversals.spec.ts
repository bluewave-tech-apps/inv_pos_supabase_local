/**
 * Integration Tests: Cryptographic & Idempotent Inventory Reversals
 * Feature: 007-stock-balance-engine (US7 / T048)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

describe('US7: Cryptographic & Idempotent Inventory Reversals', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  let originalTxId: string;
  let originalTxNumber: string;

  const postingEngine = new StockPostingEngine();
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
        productCode: `PRD-REV-${suffix}`,
        name: `Reversal Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-REV-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-REV-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-REV-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-REV-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // 1. Establish Opening Stock of 100 units
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-rev-open-${suffix}`,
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

    // 2. Post a Purchase Receipt of 50 units (100 -> 150)
    const receiptResult = await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'PURCHASE_RECEIPT',
      referenceType: 'PURCHASE_ORDER',
      referenceId: `PO-${suffix}`,
      idempotencyKey: `idemp-rev-pr-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000',
          direction: 'IN',
        },
      ],
    });

    originalTxId = receiptResult.transactionId;
    originalTxNumber = receiptResult.transactionNumber;
  });

  it('T048: should verify stock balance increased to 150 after original purchase receipt', async () => {
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(150.0);
  });

  it('T048: should successfully reverse transaction, restoring balance to 100 and generating compensatory lines', async () => {
    const reversalResult = await postingEngine.reverseTransaction({
      transactionId: originalTxId,
      reversalReason: 'Wrong vendor delivery recorded by mistake',
      idempotencyKey: `idemp-rev-action-${suffix}`,
    });

    expect(reversalResult.success).toBe(true);
    expect(reversalResult.status).toBe('POSTED');
    expect(reversalResult.transactionNumber).toMatch(/^REV-/);

    // 1. Check stock returned to 100
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(100.0);

    // 2. Check original transaction status transitioned to REVERSED
    const originalTx = await prisma.inventoryTransaction.findUniqueOrThrow({
      where: { id: BigInt(originalTxId) },
    });
    expect(originalTx.status).toBe('REVERSED');

    // 3. Verify ledger entries: original IN (+50) followed by reversal OUT (-50)
    const ledgerEntries = await prisma.inventoryLedgerEntry.findMany({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
      },
      orderBy: { id: 'asc' },
    });

    // Opening (100) + PR (50) + Reversal (-50) = 3 entries
    expect(ledgerEntries.length).toBe(3);

    const prLedger = ledgerEntries[1];
    expect(Number(prLedger.quantityIn)).toBe(50.0);
    expect(Number(prLedger.quantityBefore)).toBe(100.0);
    expect(Number(prLedger.quantityAfter)).toBe(150.0);

    const revLedger = ledgerEntries[2];
    expect(Number(revLedger.quantityOut)).toBe(50.0);
    expect(Number(revLedger.quantityBefore)).toBe(150.0);
    expect(Number(revLedger.quantityAfter)).toBe(100.0);
  });

  it('T048: should strictly prohibit duplicate reversals of the same transaction', async () => {
    await expect(
      postingEngine.reverseTransaction({
        transactionId: originalTxId,
        reversalReason: 'Attempting duplicate reversal',
        idempotencyKey: `idemp-rev-dup-${suffix}`,
      })
    ).rejects.toThrow(/Only transactions in POSTED status can be reversed/);
  });
});

