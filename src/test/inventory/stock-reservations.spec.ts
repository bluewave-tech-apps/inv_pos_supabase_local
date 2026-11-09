/**
 * Integration & Lifecycle Tests: Stock Reservations & Expiration
 * Feature: 007-stock-balance-engine (US4 / T028)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { StockReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import type { CreateReservationRequest } from '@/modules/inventory/types/stock-balance.types';

describe('US4: Granular Stock Reservation Lifecycle Management', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let inventoryItemId: bigint;
  const postingEngine = new StockPostingEngine();
  const reservationService = new StockReservationsService();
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
        productCode: `PRD-RES-${suffix}`,
        name: `Reservation Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-RES-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: company.id,
        variantCode: `VAR-RES-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-RES-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        productVariantId: variant.id,
        inventoryCode: `INV-RES-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // Seed 100 units on hand
    await postingEngine.postTransaction({
      companyId: company.id.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-res-seed-${suffix}`,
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

  it('T028: should execute complete reservation lifecycle: reserve 30 -> fulfill 10 -> release 10 -> expire 10', async () => {
    // 1. Reserve 30 units (Expires in 1 hour)
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
    const createReq: CreateReservationRequest = {
      companyId: companyId.toString(),
      referenceType: 'POS_ORDER',
      referenceId: `POS-ORD-${suffix}`,
      expiresAt,
      notes: 'POS Layaway reservation test',
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          quantityRequested: '30.0000',
        },
      ],
    };

    const reservation = await reservationService.createReservation(createReq);
    expect(reservation.status).toBe('ACTIVE');
    expect(reservation.lines.length).toBe(1);
    expect(Number(reservation.lines[0].quantityReserved)).toBe(30.0);

    // Verify balance: onHand = 100, reserved = 30, available = 70
    let balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(100.0);
    expect(Number(balance.quantityReserved)).toBe(30.0);
    expect(Number(balance.quantityOnHand) - Number(balance.quantityReserved)).toBe(70.0);

    // 2. Fulfill 10 units (dispatches physical stock, decrements both onHand and reserved)
    const lineId = reservation.lines[0].id;
    const fulfilled = await reservationService.fulfillReservation({
      reservationId: reservation.id,
      idempotencyKey: `idemp-ful-${suffix}-1`,
      lines: [
        {
          reservationLineId: lineId,
          quantityToFulfill: '10.0000',
        },
      ],
    });

    expect(fulfilled.status).toBe('PARTIALLY_FULFILLED');
    expect(Number(fulfilled.lines[0].quantityFulfilled)).toBe(10.0);

    // Verify balance: onHand = 90, reserved = 20, available = 70
    balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(90.0);
    expect(Number(balance.quantityReserved)).toBe(20.0);
    expect(Number(balance.quantityOnHand) - Number(balance.quantityReserved)).toBe(70.0);

    // 3. Release 10 units (returns reserved back to available without changing onHand)
    const released = await reservationService.releaseReservation({
      reservationId: reservation.id,
      lines: [
        {
          reservationLineId: lineId,
          quantityToRelease: '10.0000',
        },
      ],
      reason: 'Customer cancelled partial item quantity',
    });

    expect(released.status).toBe('PARTIALLY_RELEASED');
    expect(Number(released.lines[0].quantityReleased)).toBe(10.0);

    // Verify balance: onHand = 90, reserved = 10, available = 80
    balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(90.0);
    expect(Number(balance.quantityReserved)).toBe(10.0);
    expect(Number(balance.quantityOnHand) - Number(balance.quantityReserved)).toBe(80.0);

    // 4. Manually backdate expiresAt to past and run auto-expire sweep
    await prisma.stockReservation.update({
      where: { id: BigInt(reservation.id) },
      data: { expiresAt: new Date(Date.now() - 10000) },
    });

    const sweepResult = await reservationService.expireOverdueReservations();
    expect(sweepResult.expiredCount).toBeGreaterThanOrEqual(1);

    // Verify balance: onHand = 90, reserved = 0, available = 90
    balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, inventoryItemId, warehouseId, stockStatus: 'AVAILABLE' },
    });
    expect(Number(balance.quantityOnHand)).toBe(90.0);
    expect(Number(balance.quantityReserved)).toBe(0.0);
    expect(Number(balance.quantityOnHand) - Number(balance.quantityReserved)).toBe(90.0);

    const expiredRes = await prisma.stockReservation.findUniqueOrThrow({
      where: { id: BigInt(reservation.id) },
    });
    expect(expiredRes.status).toBe('EXPIRED');
  });

  it('should auto-allocate across warehouse bins (largest first) when locationId is omitted', async () => {
    // 1. Create a dedicated product variant and item for this multi-bin test
    const binProduct = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-BIN-${suffix}`,
        name: `Bin Test Product ${suffix}`,
        categoryId: (await prisma.productCategory.findFirstOrThrow({ where: { companyId } })).id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: (await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })).id,
        primarySku: `SKU-BIN-${suffix}`,
      },
    });

    const binVariant = await prisma.productVariant.create({
      data: {
        productId: binProduct.id,
        companyId,
        variantCode: `VAR-BIN-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-BIN-${suffix}`,
        baseUomId: binProduct.baseUomId,
        isActive: true,
      },
    });

    const binItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: binVariant.id,
        inventoryCode: `INV-BIN-${suffix}`,
        stockUomId: binProduct.baseUomId,
        status: 'ACTIVE',
      },
    });

    // 2. Create two locations in the warehouse
    const locA = await prisma.warehouseLocation.create({
      data: {
        warehouseId,
        locationCode: `LOC-A-${suffix}`,
        name: `Bin A ${suffix}`,
        locationTypeId: 7,
      },
    });
    const locB = await prisma.warehouseLocation.create({
      data: {
        warehouseId,
        locationCode: `LOC-B-${suffix}`,
        name: `Bin B ${suffix}`,
        locationTypeId: 7,
      },
    });

    // 3. Put 20 units in locA and 50 units in locB
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-res-bin-a-${suffix}`,
      lines: [
        {
          inventoryItemId: binItem.id.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locA.id.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '20.0000',
          direction: 'IN',
        },
      ],
    });

    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-res-bin-b-${suffix}`,
      lines: [
        {
          inventoryItemId: binItem.id.toString(),
          warehouseId: warehouseId.toString(),
          locationId: locB.id.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '50.0000',
          direction: 'IN',
        },
      ],
    });

    // 4. Reserve 40 units at warehouse level without specifying location
    const res = await reservationService.createReservation({
      companyId: companyId.toString(),
      referenceType: 'POS_ORDER',
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      lines: [
        {
          inventoryItemId: binItem.id.toString(),
          warehouseId: warehouseId.toString(),
          quantityRequested: '40.0000',
        },
      ],
    });

    expect(res.status).toBe('ACTIVE');
    // Should allocate all 40 from Loc B (which had 50 units, the largest available)
    expect(res.lines).toHaveLength(1);
    expect(res.lines[0].locationId).toBe(locB.id.toString());
    expect(Number(res.lines[0].quantityReserved)).toBe(40.0);

    // Verify Loc B balance has 40 reserved
    const balB = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, inventoryItemId: binItem.id, warehouseId, locationId: locB.id },
    });
    expect(Number(balB.quantityReserved)).toBe(40.0);
  });

  it('should return detailed ERP diagnostic error when stock is QUARANTINED', async () => {
    // 1. Create a quarantined-only item
    const qProduct = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-Q-${suffix}`,
        name: `Quarantined Test Product ${suffix}`,
        categoryId: (await prisma.productCategory.findFirstOrThrow({ where: { companyId } })).id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: (await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })).id,
        primarySku: `SKU-Q-${suffix}`,
      },
    });

    const qVariant = await prisma.productVariant.create({
      data: {
        productId: qProduct.id,
        companyId,
        variantCode: `VAR-Q-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-Q-${suffix}`,
        baseUomId: qProduct.baseUomId,
        isActive: true,
      },
    });

    const qItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: qVariant.id,
        inventoryCode: `INV-Q-${suffix}`,
        stockUomId: qProduct.baseUomId,
        status: 'ACTIVE',
      },
    });

    // Seed 15 units with QUARANTINED status
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      transactionType: 'OPENING_BALANCE',
      idempotencyKey: `idemp-quarantine-seed-${suffix}`,
      lines: [
        {
          inventoryItemId: qItem.id.toString(),
          warehouseId: warehouseId.toString(),
          stockStatus: 'QUARANTINED',
          quantity: '15.0000',
          direction: 'IN',
        },
      ],
    });

    // Attempting to reserve should throw rich diagnostic error explaining QUARANTINED status
    await expect(
      reservationService.createReservation({
        companyId: companyId.toString(),
        referenceType: 'POS_ORDER',
        expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        lines: [
          {
            inventoryItemId: qItem.id.toString(),
            warehouseId: warehouseId.toString(),
            quantityRequested: '5.0000',
          },
        ],
      })
    ).rejects.toThrow(/QUARANTINED/);
  });

  it('should successfully reserve Item 259 at Warehouse 492 without location specified', async () => {
    const res = await reservationService.createReservation({
      companyId: '1',
      referenceType: 'POS_ORDER',
      referenceId: 'TEST-USER-FIX-259',
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      notes: 'Verification test for user request',
      lines: [
        {
          inventoryItemId: '259',
          warehouseId: '492',
          quantityRequested: '10.0000',
        },
      ],
    });

    expect(res.status).toBe('ACTIVE');
    expect(res.lines).toHaveLength(1);
    expect(res.lines[0].inventoryItemId).toBe('259');
    expect(res.lines[0].locationId).toBe('468'); // Auto-allocated to Rack 01!
    expect(Number(res.lines[0].quantityReserved)).toBe(10.0);

    // Release this test reservation so warehouse stock remains clean
    await reservationService.releaseReservation({
      reservationId: res.id,
      reason: 'Cleanup verification test reservation',
    });
  });
});

