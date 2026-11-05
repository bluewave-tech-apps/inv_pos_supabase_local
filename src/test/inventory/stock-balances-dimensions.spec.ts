/**
 * Integration Tests: Multi-Dimensional Physical Tracking Integration
 * Feature: 007-stock-balance-engine (US9 / T060, T061, T062)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';

describe('US9: Multi-Dimensional Physical Tracking Integration', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let locationAId: bigint;
  let locationBId: bigint;
  let inventoryItemId: bigint;
  let serialId: bigint;
  const serialNo = `SN-DIM-${Date.now()}`;

  const postingEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId: company.id } },
    });
    warehouseId = warehouse.id;

    const locType = await prisma.locationType.findFirstOrThrow({ where: { isActive: true } });

    // Create 2 bin locations in this warehouse
    const locA = await prisma.warehouseLocation.create({
      data: {
        warehouseId,
        locationTypeId: locType.id,
        locationCode: `BIN-A-${suffix}`,
        name: `Bin Alpha ${suffix}`,
      },
    });
    locationAId = locA.id;

    const locB = await prisma.warehouseLocation.create({
      data: {
        warehouseId,
        locationTypeId: locType.id,
        locationCode: `BIN-B-${suffix}`,
        name: `Bin Beta ${suffix}`,
      },
    });
    locationBId = locB.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: company.id, deletedAt: null },
    });

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-DIM-${suffix}`,
        name: `Multi-Dim Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-DIM-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-DIM-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-DIM-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-DIM-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Create serial number record in REGISTERED status
    const serialRecord = await prisma.inventorySerialNumber.create({
      data: {
        companyId,
        inventoryItemId: item.id,
        serialNumber: serialNo,
        status: 'REGISTERED',
      },
    });
    serialId = serialRecord.id;
  });

  it('T060: should maintain distinct stock balances per location and track warehouse aggregate', async () => {
    // Post 60 units at Bin A and 40 units at Bin B
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-dim-open-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locationAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '60.0000',
          direction: 'IN',
        },
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locationBId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '40.0000',
          direction: 'IN',
        },
      ],
    });

    // Verify Bin A balance = 60
    const balA = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        locationId: locationAId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balA.quantityOnHand)).toBe(60.0);

    // Verify Bin B balance = 40
    const balB = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        locationId: locationBId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balB.quantityOnHand)).toBe(40.0);
  });

  it('T061: should execute bin-to-bin relocation updating location balances while aggregate remains unchanged', async () => {
    // Relocate 25 units from Bin A to Bin B
    const relResult = await postingEngine.postRelocation({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      sourceLocationId: locationAId.toString(),
      destinationLocationId: locationBId.toString(),
      quantity: '25.0000',
      idempotencyKey: `idemp-dim-reloc-${suffix}`,
    });

    expect(relResult.success).toBe(true);

    // Bin A: 60 - 25 = 35
    const balA = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        locationId: locationAId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balA.quantityOnHand)).toBe(35.0);

    // Bin B: 40 + 25 = 65
    const balB = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId,
        inventoryItemId,
        locationId: locationBId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(balB.quantityOnHand)).toBe(65.0);

    // Total warehouse stock is 35 + 65 = 100 (conserved)
    const totalBalances = await prisma.stockBalance.findMany({
      where: { companyId, warehouseId, inventoryItemId, stockStatus: 'AVAILABLE' },
    });
    const sumOnHand = totalBalances.reduce((acc, b) => acc + Number(b.quantityOnHand), 0);
    expect(sumOnHand).toBe(100.0);
  });

  it('T062: should transition serial number status to IN_STOCK upon receiving and to ISSUED upon outbound posting', async () => {
    // 1. Post Inbound with serial number
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'PURCHASE_RECEIPT',
      idempotencyKey: `idemp-dim-sn-in-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locationAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '1.0000',
          direction: 'IN',
          serialNumbers: [serialNo],
        },
      ],
    });

    const serialAfterIn = await prisma.inventorySerialNumber.findUniqueOrThrow({
      where: { id: serialId },
    });
    expect(serialAfterIn.status).toBe('IN_STOCK');

    // 2. Post Outbound with serial number
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'SALES_ISSUE',
      idempotencyKey: `idemp-dim-sn-out-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locationAId.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '1.0000',
          direction: 'OUT',
          serialNumbers: [serialNo],
        },
      ],
    });

    const serialAfterOut = await prisma.inventorySerialNumber.findUniqueOrThrow({
      where: { id: serialId },
    });
    expect(serialAfterOut.status).toBe('ISSUED');
  });
});
