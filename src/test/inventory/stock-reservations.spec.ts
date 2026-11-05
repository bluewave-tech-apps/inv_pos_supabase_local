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
});

