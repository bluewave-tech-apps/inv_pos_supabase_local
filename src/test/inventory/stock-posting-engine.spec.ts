/**
 * Concurrency, Pessimistic Locking & ACID Guarantee Tests
 * Feature: 007-stock-balance-engine (US3 / T022)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import type { PostInventoryTransactionRequest } from '@/modules/inventory/types/stock-balance.types';

describe('US3: Atomic Stock Posting Engine & Concurrency-Safe Outbound Execution', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  const engine = new StockPostingEngine();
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
        productCode: `PRD-RACE-${suffix}`,
        name: `Race Condition Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-RACE-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-RACE-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-RACE-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-RACE-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Seed baseline stock: exactly 10 units on-hand
    await engine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-base-10-${suffix}`,
      lines: [
        {
          inventoryItemId: item.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '10.0000',
          direction: 'IN',
        },
      ],
    });
  });

  it('T022: should safely handle concurrent outbound transactions without overselling or race conditions', async () => {
    // Two parallel requests attempting to issue 8 units each from 10 available units
    const tx1: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'SALES_ISSUE',
      idempotencyKey: `idemp-race-tx1-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '8.0000',
          direction: 'OUT',
        },
      ],
    };

    const tx2: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'SALES_ISSUE',
      idempotencyKey: `idemp-race-tx2-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '8.0000',
          direction: 'OUT',
        },
      ],
    };

    // Run both concurrently
    const results = await Promise.allSettled([
      engine.postTransaction(tx1),
      engine.postTransaction(tx2),
    ]);

    const successes = results.filter((r) => r.status === 'fulfilled');
    const failures = results.filter((r) => r.status === 'rejected');

    // In a race of 8 vs 8 on 10 stock: exactly 1 must succeed, 1 must fail!
    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    // Verify balance remains exactly 2.0000
    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        stockStatus: 'AVAILABLE',
      },
    });

    expect(Number(balance.quantityOnHand)).toBe(2.0);
    expect(Number(balance.quantityOnHand)).toBeGreaterThanOrEqual(0);
  });

  it('T022: should reject negative stock when requested quantity exceeds available without override', async () => {
    const invalidTx: PostInventoryTransactionRequest = {
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'SALES_ISSUE',
      idempotencyKey: `idemp-exceed-${suffix}`,
      allowNegativeOverride: false,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000', // exceeds current on-hand of 2
          direction: 'OUT',
        },
      ],
    };

    await expect(engine.postTransaction(invalidTx)).rejects.toThrow(/Insufficient stock/);
  });
});

