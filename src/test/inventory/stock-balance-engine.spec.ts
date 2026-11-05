/**
 * Integration & Unit Tests: Stock Balance Engine & Opening Stock Onboarding
 * Feature: 007-stock-balance-engine (US1 / T010)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import type { PostInventoryTransactionRequest } from '@/modules/inventory/types/stock-balance.types';

describe('US1: Opening Stock Balance Initialization & Master Balance Onboarding', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  let locationId: bigint | null = null;
  const engine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId: company.id } },
    });
    warehouseId = warehouse.id;

    const location = await prisma.warehouseLocation.findFirst({
      where: { warehouseId: warehouse.id, isActive: true },
    });
    locationId = location?.id ?? null;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: company.id, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-STK-${suffix}`,
        name: `Stock Engine Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-STK-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-STK-${suffix}`,
        variantName: `Stock Variant ${suffix}`,
        sku: `VSKU-STK-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-STK-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;
  });

  afterAll(async () => {
    // Note: inventory_ledger_entries are permanently immutable by database trigger.
    // They are preserved as part of the immutable perpetual audit trail.
  });

  it('T010: should initialize opening stock balance and write immutable ledger entry', async () => {
    const idempotencyKey = `idemp-open-${Date.now()}-${Math.random()}`;

    const request: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey,
      notes: 'Initial opening stock onboarding test',
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locationId ? locationId.toString() : null,
          stockStatus: 'AVAILABLE',
          quantity: '100.0000',
          direction: 'IN',
          unitCost: '25.5000',
          notes: 'Batch 1 opening baseline',
        },
      ],
    };

    const result = await engine.postTransaction(request);

    expect(result.success).toBe(true);
    expect(result.status).toBe('POSTED');
    expect(result.idempotentReplay).toBe(false);
    expect(result.affectedBalancesCount).toBe(1);
    expect(result.ledgerEntriesCount).toBe(1);

    // Verify stock balance row exists and has exact values
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        stockStatus: 'AVAILABLE',
      },
    });

    expect(Number(balance.quantityOnHand)).toBe(100.0);
    expect(Number(balance.quantityReserved)).toBe(0.0);

    // Verify immutable ledger entry
    const ledger = await prisma.inventoryLedgerEntry.findFirstOrThrow({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
      },
    });

    expect(Number(ledger.quantityBefore)).toBe(0.0);
    expect(Number(ledger.quantityIn)).toBe(100.0);
    expect(Number(ledger.quantityOut)).toBe(0.0);
    expect(Number(ledger.quantityAfter)).toBe(100.0);
    expect(Number(ledger.quantityAfter)).toBe(
      Number(ledger.quantityBefore) + Number(ledger.quantityIn) - Number(ledger.quantityOut)
    );
  });

  it('T010: should idempotently replay existing posted transaction with duplicate idempotencyKey', async () => {
    const idempotencyKey = `idemp-replay-${Date.now()}`;

    const request: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '20.0000',
          direction: 'IN',
        },
      ],
    };

    // First post
    const res1 = await engine.postTransaction(request);
    expect(res1.success).toBe(true);
    expect(res1.idempotentReplay).toBe(false);

    // Second post with identical idempotencyKey
    const res2 = await engine.postTransaction(request);
    expect(res2.success).toBe(true);
    expect(res2.idempotentReplay).toBe(true);
    expect(res2.transactionId).toBe(res1.transactionId);
    expect(res2.transactionNumber).toBe(res1.transactionNumber);
  });

  it('T010: should reject invalid transactions with non-positive quantities', async () => {
    const request: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-invalid-${Date.now()}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '-5.0000',
          direction: 'IN',
        },
      ],
    };

    await expect(engine.postTransaction(request)).rejects.toThrow();
  });
});
