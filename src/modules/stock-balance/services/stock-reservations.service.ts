/**
 * Stock Reservations Lifecycle Management Service
 * Feature: 007-stock-balance-engine (US4 / T030)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { StockPostingEngine } from './stock-posting-engine.service';
import {
  CreateReservationRequestSchema,
  FulfillReservationRequestSchema,
  ReleaseReservationRequestSchema,
  GetReservationByIdRequestSchema,
} from '../schemas/stock-reservation.schema';
import type {
  IStockReservationsService,
  CreateReservationRequest,
  FulfillReservationRequest,
  ReleaseReservationRequest,
  ReservationDTO,
  ReservationReferenceSummary,
  ReservationStatus,
} from '../types/stock-balance.types';

export class StockReservationsService implements IStockReservationsService {
  private postingEngine = new StockPostingEngine();

  /**
   * Create and activate a stock reservation, updating stock_balances.quantity_reserved
   */
  async createReservation(
    requestInput: CreateReservationRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ): Promise<ReservationDTO> {
    const validated = CreateReservationRequestSchema.parse(requestInput);
    if (!validated.companyId) {
      throw new Error('Company context is required for stock reservation.');
    }
    const companyIdBigInt = BigInt(validated.companyId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;
    const expiresAtDate = new Date(validated.expiresAt);

    const reservationNumber = `RES-${Date.now().toString().slice(-8)}-${Math.floor(
      Math.random() * 900 + 100
    )}`;

    const executeCreate = async (tx: Prisma.TransactionClient): Promise<ReservationDTO> => {
      // Block reservations against Virtual Transit Warehouse
      const uniqueWhIds = Array.from(new Set(validated.lines.map((l) => BigInt(l.warehouseId))));
      const transitWarehouses = await tx.warehouse.findMany({
        where: {
          id: { in: uniqueWhIds },
          OR: [
            { warehouseCode: 'WH-TRANSIT-VIRTUAL' },
            { transitWarehouseSettings: { some: {} } },
          ],
        },
        select: { id: true, warehouseCode: true },
      });
      if (transitWarehouses.length > 0) {
        throw new Error(
          `Cannot reserve stock in Virtual Transit Warehouse (${transitWarehouses[0].warehouseCode}). Stock in transit is unavailable for sales or reservations.`
        );
      }

      // Create Header
      const reservation = await tx.stockReservation.create({
        data: {
          companyId: companyIdBigInt,
          reservationNumber,
          referenceType: validated.referenceType as any,
          referenceId: validated.referenceId ?? null,
          status: 'ACTIVE',
          expiresAt: expiresAtDate,
          notes: validated.notes ?? null,
          createdByEmployeeId: actorEmpIdBigInt,
        },
      });

      const createdLines = [];

      for (const line of validated.lines) {
        const itemId = BigInt(line.inventoryItemId);
        const whId = BigInt(line.warehouseId);
        const locId = line.locationId ? BigInt(line.locationId) : null;
        const batchId = line.batchId ? BigInt(line.batchId) : null;
        const requestedQty = new Decimal(line.quantityRequested);

        // Lock stock balance rows FOR UPDATE
        let lockedRows: any[];
        if (locId !== null) {
          lockedRows = await tx.$queryRaw`
            SELECT id, location_id, batch_id, quantity_on_hand, quantity_reserved, is_negative_override, version 
            FROM stock_balances 
            WHERE company_id = ${companyIdBigInt}
              AND inventory_item_id = ${itemId}
              AND warehouse_id = ${whId}
              AND location_id IS NOT DISTINCT FROM ${locId}
              AND (${batchId}::bigint IS NULL OR batch_id = ${batchId})
              AND stock_status = 'AVAILABLE'::"StockStatus"
            ORDER BY (quantity_on_hand - quantity_reserved) DESC, id ASC
            FOR UPDATE
          `;
        } else {
          // Auto-allocate across available locations/batches in the warehouse, largest available first
          lockedRows = await tx.$queryRaw`
            SELECT id, location_id, batch_id, quantity_on_hand, quantity_reserved, is_negative_override, version 
            FROM stock_balances 
            WHERE company_id = ${companyIdBigInt}
              AND inventory_item_id = ${itemId}
              AND warehouse_id = ${whId}
              AND (${batchId}::bigint IS NULL OR batch_id = ${batchId})
              AND stock_status = 'AVAILABLE'::"StockStatus"
            ORDER BY (quantity_on_hand - quantity_reserved) DESC, id ASC
            FOR UPDATE
          `;
        }

        if (!lockedRows || lockedRows.length === 0) {
          // Perform diagnostic inspection to explain why
          const diagnosticRows: any[] = await tx.$queryRaw`
            SELECT id, location_id, stock_status, quantity_on_hand, quantity_reserved
            FROM stock_balances
            WHERE company_id = ${companyIdBigInt}
              AND inventory_item_id = ${itemId}
              AND warehouse_id = ${whId}
          `;

          if (!diagnosticRows || diagnosticRows.length === 0) {
            throw new Error(
              `Cannot reserve: no stock balance found for item ${line.inventoryItemId} at warehouse ${line.warehouseId}.`
            );
          }

          let totalOnHand = new Decimal(0);
          let totalReserved = new Decimal(0);
          let totalQuarantined = new Decimal(0);
          let totalDamaged = new Decimal(0);
          let totalBlocked = new Decimal(0);
          let totalExpired = new Decimal(0);

          for (const d of diagnosticRows) {
            const onHand = new Decimal(d.quantity_on_hand?.toString() || '0');
            const res = new Decimal(d.quantity_reserved?.toString() || '0');
            totalOnHand = totalOnHand.plus(onHand);
            totalReserved = totalReserved.plus(res);

            const status = d.stock_status?.toString();
            if (status === 'QUARANTINED') totalQuarantined = totalQuarantined.plus(onHand);
            else if (status === 'DAMAGED') totalDamaged = totalDamaged.plus(onHand);
            else if (status === 'BLOCKED') totalBlocked = totalBlocked.plus(onHand);
            else if (status === 'EXPIRED') totalExpired = totalExpired.plus(onHand);
          }

          const breakdown: string[] = [];
          if (totalQuarantined.greaterThan(0)) breakdown.push(`${totalQuarantined.toFixed(2)} QUARANTINED`);
          if (totalDamaged.greaterThan(0)) breakdown.push(`${totalDamaged.toFixed(2)} DAMAGED`);
          if (totalBlocked.greaterThan(0)) breakdown.push(`${totalBlocked.toFixed(2)} BLOCKED`);
          if (totalExpired.greaterThan(0)) breakdown.push(`${totalExpired.toFixed(2)} EXPIRED`);
          if (totalReserved.greaterThan(0)) breakdown.push(`${totalReserved.toFixed(2)} already reserved`);

          if (breakdown.length > 0) {
            throw new Error(
              `Cannot reserve item ${line.inventoryItemId} at warehouse ${line.warehouseId}: ${totalOnHand.toFixed(2)} units on hand, but none are AVAILABLE (${breakdown.join(', ')}). Please release or inspect stock before reserving.`
            );
          }

          throw new Error(
            `Cannot reserve: no available stock balance found for item ${line.inventoryItemId} at warehouse ${line.warehouseId}.`
          );
        }

        // Calculate available quantity across all matching rows
        let totalAvailable = new Decimal(0);
        const availableRows = lockedRows.map((row) => {
          const onHand = new Decimal(row.quantity_on_hand.toString());
          const reserved = new Decimal(row.quantity_reserved.toString());
          const avail = Decimal.max(0, onHand.minus(reserved));
          totalAvailable = totalAvailable.plus(avail);
          return { row, onHand, reserved, available: avail };
        });

        if (totalAvailable.isZero()) {
          throw new Error(
            `Cannot reserve item ${line.inventoryItemId} at warehouse ${line.warehouseId}: all on-hand stock is already reserved by other orders.`
          );
        }

        let allocatedQty: Decimal;
        if (totalAvailable.greaterThanOrEqualTo(requestedQty)) {
          allocatedQty = requestedQty;
        } else if (validated.allowPartialAllocation && totalAvailable.isPositive()) {
          allocatedQty = totalAvailable;
        } else {
          throw new Error(
            `Insufficient available stock to reserve item ${line.inventoryItemId} at warehouse ${line.warehouseId}: requested ${requestedQty.toFixed(4)}, available ${totalAvailable.toFixed(4)}`
          );
        }

        let remainingToAllocate = allocatedQty;
        for (const { row, reserved, available } of availableRows) {
          if (remainingToAllocate.isZero()) break;
          if (available.isZero()) continue;

          const allocFromRow = Decimal.min(remainingToAllocate, available);
          remainingToAllocate = remainingToAllocate.minus(allocFromRow);

          // Increment reserved quantity in stock_balances
          const newReserved = reserved.plus(allocFromRow);
          await tx.$executeRaw`
            UPDATE stock_balances
            SET quantity_reserved = ${newReserved.toFixed(4)}::numeric,
                version = version + 1,
                updated_at = now()
            WHERE id = ${row.id}
          `;

          // Create Reservation Line
          const rowLocId = row.location_id ? BigInt(row.location_id) : null;
          const rowBatchId = row.batch_id ? BigInt(row.batch_id) : batchId;
          const resLine = await tx.stockReservationLine.create({
            data: {
              reservationId: reservation.id,
              inventoryItemId: itemId,
              warehouseId: whId,
              locationId: rowLocId,
              batchId: rowBatchId,
              quantityRequested: (availableRows.length === 1 ? requestedQty : allocFromRow).toFixed(4) as any,
              quantityReserved: allocFromRow.toFixed(4) as any,
              quantityFulfilled: '0.0000' as any,
              quantityReleased: '0.0000' as any,
            },
          });
          createdLines.push(resLine);
        }
      }

      return this.mapReservationDto(reservation.id, tx);
    };

    if (externalTx) {
      return await executeCreate(externalTx);
    }

    return await prisma.$transaction(executeCreate);
  }

  /**
   * Fulfill a reservation atomically through StockPostingEngine
   */
  async fulfillReservation(
    requestInput: FulfillReservationRequest,
    actorEmployeeId?: string
  ): Promise<ReservationDTO> {
    const validated = FulfillReservationRequestSchema.parse(requestInput);
    const reservationIdBigInt = BigInt(validated.reservationId);

    const reservation = await prisma.stockReservation.findUnique({
      where: { id: reservationIdBigInt },
      include: { lines: true },
    });

    if (!reservation) {
      throw new Error(`Reservation #${validated.reservationId} not found.`);
    }

    if (
      reservation.referenceType === 'SALES_ORDER' ||
      reservation.referenceType === 'FULFILLMENT'
    ) {
      throw new Error(
        `Reservation #${reservation.reservationNumber} is linked to ${reservation.referenceType} (${reservation.referenceId ?? 'N/A'}) and cannot be fulfilled directly from Stock Reservations. Please fulfill it through the Warehouse Fulfillment workflow.`
      );
    }

    if (reservation.status !== 'ACTIVE' && reservation.status !== 'PARTIALLY_FULFILLED') {
      throw new Error(
        `Reservation #${reservation.reservationNumber} cannot be fulfilled in ${reservation.status} status.`
      );
    }

    interface PendingFulfillmentLine {
      lineRecord: (typeof reservation.lines)[number];
      qtyToFulfill: Decimal;
    }
    const postingLines: PendingFulfillmentLine[] = [];
    for (const item of validated.lines) {
      const lineRecord = reservation.lines.find((l) => l.id.toString() === item.reservationLineId);
      if (!lineRecord) {
        throw new Error(`Reservation line #${item.reservationLineId} not found.`);
      }

      const reserved = new Decimal(lineRecord.quantityReserved.toString());
      const fulfilled = new Decimal(lineRecord.quantityFulfilled.toString());
      const released = new Decimal(lineRecord.quantityReleased.toString());
      const remainingUnfulfilled = reserved.minus(fulfilled).minus(released);

      const qtyToFulfill = new Decimal(item.quantityToFulfill);
      if (qtyToFulfill.greaterThan(remainingUnfulfilled)) {
        throw new Error(
          `Requested fulfillment (${qtyToFulfill.toFixed(4)}) exceeds remaining unfulfilled reserved quantity (${remainingUnfulfilled.toFixed(4)}) for line #${item.reservationLineId}.`
        );
      }

      postingLines.push({
        lineRecord,
        qtyToFulfill,
      });
    }

    // Execute physical dispatch + reservation balance release atomically in one transaction
    return await prisma.$transaction(async (tx) => {
      // 1. Post physical dispatch via posting engine inside the same ACID transaction
      await this.postingEngine.postTransaction(
        {
          companyId: reservation.companyId.toString(),
          warehouseId: reservation.lines[0].warehouseId.toString(),
          transactionType: 'SALES_ISSUE',
          referenceType: 'STOCK_RESERVATION',
          referenceId: reservation.reservationNumber,
          notes: validated.notes || `Fulfillment of reservation #${reservation.reservationNumber}`,
          idempotencyKey: validated.idempotencyKey,
          lines: postingLines.map((p) => ({
            inventoryItemId: p.lineRecord.inventoryItemId.toString(),
            warehouseId: p.lineRecord.warehouseId.toString(),
            locationId: p.lineRecord.locationId ? p.lineRecord.locationId.toString() : null,
            batchId: p.lineRecord.batchId ? p.lineRecord.batchId.toString() : null,
            stockStatus: 'AVAILABLE' as const,
            quantity: p.qtyToFulfill.toFixed(4),
            direction: 'OUT' as const,
          })),
        },
        actorEmployeeId,
        tx
      );

      // 2. Decrement reserved balance and update reservation records
      for (const p of postingLines) {
        const line = p.lineRecord;
        const qty = p.qtyToFulfill;

        // Decrement reserved quantity from stock_balances
        const lockedRows: any[] = await tx.$queryRaw`
          SELECT id, quantity_on_hand, quantity_reserved
          FROM stock_balances
          WHERE company_id = ${reservation.companyId}
            AND inventory_item_id = ${line.inventoryItemId}
            AND warehouse_id = ${line.warehouseId}
            AND location_id IS NOT DISTINCT FROM ${line.locationId}
            AND batch_id IS NOT DISTINCT FROM ${line.batchId}
            AND stock_status = 'AVAILABLE'::"StockStatus"
          FOR UPDATE
        `;

        if (lockedRows.length > 0) {
          const currentReserved = new Decimal(lockedRows[0].quantity_reserved.toString());
          const newReserved = Decimal.max(0, currentReserved.minus(qty));
          await tx.$executeRaw`
            UPDATE stock_balances
            SET quantity_reserved = ${newReserved.toFixed(4)}::numeric,
                version = version + 1,
                updated_at = now()
            WHERE id = ${lockedRows[0].id}
          `;
        }

        // Update reservation line quantity_fulfilled
        const currentFulfilled = new Decimal(line.quantityFulfilled.toString());
        await tx.stockReservationLine.update({
          where: { id: line.id },
          data: {
            quantityFulfilled: currentFulfilled.plus(qty).toFixed(4) as any,
          },
        });
      }

      // Update Header status
      const updatedReservation = await tx.stockReservation.findUniqueOrThrow({
        where: { id: reservationIdBigInt },
        include: { lines: true },
      });

      const allFulfilled = updatedReservation.lines.every((l) => {
        const reserved = new Decimal(l.quantityReserved.toString());
        const fulfilled = new Decimal(l.quantityFulfilled.toString());
        const released = new Decimal(l.quantityReleased.toString());
        return fulfilled.plus(released).greaterThanOrEqualTo(reserved);
      });

      const nextStatus: ReservationStatus = allFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED';
      await tx.stockReservation.update({
        where: { id: reservationIdBigInt },
        data: { status: nextStatus },
      });

      return this.mapReservationDto(reservationIdBigInt, tx);
    });
  }

  /**
   * Release reserved stock back to Available
   */
  async releaseReservation(
    requestInput: ReleaseReservationRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ): Promise<ReservationDTO> {
    const validated = ReleaseReservationRequestSchema.parse(requestInput);
    const reservationIdBigInt = BigInt(validated.reservationId);
    const dbClient = externalTx ?? prisma;

    const reservation = await dbClient.stockReservation.findUnique({
      where: { id: reservationIdBigInt },
      include: { lines: true },
    });

    if (!reservation) {
      throw new Error(`Reservation #${validated.reservationId} not found.`);
    }

    if (
      reservation.status === 'FULFILLED' ||
      reservation.status === 'RELEASED' ||
      reservation.status === 'EXPIRED' ||
      reservation.status === 'CANCELLED'
    ) {
      throw new Error(`Cannot release reservation in ${reservation.status} state.`);
    }

    const executeRelease = async (tx: Prisma.TransactionClient): Promise<ReservationDTO> => {
      for (const line of reservation.lines) {
        let releaseQty: Decimal;

        if (validated.lines && validated.lines.length > 0) {
          const match = validated.lines.find((l) => l.reservationLineId === line.id.toString());
          if (!match) continue;
          releaseQty = new Decimal(match.quantityToRelease);
        } else {
          // Release all remaining unfulfilled
          const reserved = new Decimal(line.quantityReserved.toString());
          const fulfilled = new Decimal(line.quantityFulfilled.toString());
          const released = new Decimal(line.quantityReleased.toString());
          releaseQty = Decimal.max(0, reserved.minus(fulfilled).minus(released));
        }

        if (releaseQty.isZero()) continue;

        // Decrement reserved in stock_balances
        const lockedRows: any[] = await tx.$queryRaw`
          SELECT id, quantity_reserved
          FROM stock_balances
          WHERE company_id = ${reservation.companyId}
            AND inventory_item_id = ${line.inventoryItemId}
            AND warehouse_id = ${line.warehouseId}
            AND location_id IS NOT DISTINCT FROM ${line.locationId}
            AND batch_id IS NOT DISTINCT FROM ${line.batchId}
            AND stock_status = 'AVAILABLE'::"StockStatus"
          FOR UPDATE
        `;

        if (lockedRows.length > 0) {
          const currentReserved = new Decimal(lockedRows[0].quantity_reserved.toString());
          const newReserved = Decimal.max(0, currentReserved.minus(releaseQty));
          await tx.$executeRaw`
            UPDATE stock_balances
            SET quantity_reserved = ${newReserved.toFixed(4)}::numeric,
                version = version + 1,
                updated_at = now()
            WHERE id = ${lockedRows[0].id}
          `;
        }

        // Update reservation line released quantity
        const currentReleased = new Decimal(line.quantityReleased.toString());
        await tx.stockReservationLine.update({
          where: { id: line.id },
          data: {
            quantityReleased: currentReleased.plus(releaseQty).toFixed(4) as any,
          },
        });
      }

      // Update header status
      const updatedRes = await tx.stockReservation.findUniqueOrThrow({
        where: { id: reservationIdBigInt },
        include: { lines: true },
      });

      const allCleared = updatedRes.lines.every((l) => {
        const reserved = new Decimal(l.quantityReserved.toString());
        const fulfilled = new Decimal(l.quantityFulfilled.toString());
        const released = new Decimal(l.quantityReleased.toString());
        return fulfilled.plus(released).greaterThanOrEqualTo(reserved);
      });

      const nextStatus: ReservationStatus = allCleared ? 'RELEASED' : 'PARTIALLY_RELEASED';
      await tx.stockReservation.update({
        where: { id: reservationIdBigInt },
        data: {
          status: nextStatus,
          notes: `${reservation.notes ?? ''}\nRelease Reason: ${validated.reason}`.trim(),
        },
      });

      return this.mapReservationDto(reservationIdBigInt, tx);
    };

    if (externalTx) {
      return await executeRelease(externalTx);
    }

    return await prisma.$transaction(executeRelease);
  }

  /**
   * Sweep and expire overdue reservations
   */
  async expireOverdueReservations(companyId?: bigint): Promise<{
    expiredCount: number;
    releasedBalancesCount: number;
  }> {
    const now = new Date();

    const overdueReservations = await prisma.stockReservation.findMany({
      where: {
        ...(companyId !== undefined ? { companyId } : {}),
        status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED', 'PARTIALLY_RELEASED'] },
        expiresAt: { lt: now },
      },
      include: { lines: true },
    });

    let releasedBalancesCount = 0;

    for (const res of overdueReservations) {
      await prisma.$transaction(async (tx) => {
        for (const line of res.lines) {
          const reserved = new Decimal(line.quantityReserved.toString());
          const fulfilled = new Decimal(line.quantityFulfilled.toString());
          const released = new Decimal(line.quantityReleased.toString());
          const remainingToRelease = Decimal.max(0, reserved.minus(fulfilled).minus(released));

          if (remainingToRelease.isPositive()) {
            const lockedRows: any[] = await tx.$queryRaw`
              SELECT id, quantity_reserved
              FROM stock_balances
              WHERE company_id = ${res.companyId}
                AND inventory_item_id = ${line.inventoryItemId}
                AND warehouse_id = ${line.warehouseId}
                AND location_id IS NOT DISTINCT FROM ${line.locationId}
                AND batch_id IS NOT DISTINCT FROM ${line.batchId}
                AND stock_status = 'AVAILABLE'::"StockStatus"
              FOR UPDATE
            `;

            if (lockedRows.length > 0) {
              const currentReserved = new Decimal(lockedRows[0].quantity_reserved.toString());
              const newReserved = Decimal.max(0, currentReserved.minus(remainingToRelease));
              await tx.$executeRaw`
                UPDATE stock_balances
                SET quantity_reserved = ${newReserved.toFixed(4)}::numeric,
                    version = version + 1,
                    updated_at = now()
                WHERE id = ${lockedRows[0].id}
              `;
              releasedBalancesCount++;
            }

            await tx.stockReservationLine.update({
              where: { id: line.id },
              data: {
                quantityReleased: released.plus(remainingToRelease).toFixed(4) as any,
              },
            });
          }
        }

        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: 'EXPIRED' },
        });
      });
    }

    return {
      expiredCount: overdueReservations.length,
      releasedBalancesCount,
    };
  }

  /**
   * Fetch a single stock reservation with enriched item, warehouse/bin/batch, audit, and source reference details
   */
  async getReservationById(
    reservationId: string,
    companyId: string
  ): Promise<ReservationDTO> {
    const validated = GetReservationByIdRequestSchema.parse({ reservationId });
    if (!/^\d+$/.test(validated.reservationId) || !/^\d+$/.test(companyId)) {
      throw new Error(`Invalid stock reservation identifier.`);
    }

    const res = await prisma.stockReservation.findFirst({
      where: {
        id: BigInt(validated.reservationId),
        companyId: BigInt(companyId),
      },
      select: { id: true },
    });

    if (!res) {
      throw new Error(`Stock reservation #${validated.reservationId} not found.`);
    }

    return this.mapReservationDto(res.id, prisma, true);
  }

  private async resolveReferenceSummary(
    companyId: bigint,
    referenceType: string,
    referenceId: string | null,
    client: any = prisma
  ): Promise<ReservationReferenceSummary | null> {
    if (!referenceId) return null;

    if (referenceType === 'SALES_ORDER') {
      const order = await client.salesOrder.findFirst({
        where: { companyId, orderNumber: referenceId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          customer: { select: { name: true } },
        },
      });
      if (!order) return null;
      return {
        entityType: 'SALES_ORDER',
        entityId: order.id.toString(),
        documentNumber: order.orderNumber,
        status: order.status,
        subtitle: order.customer?.name ? `Customer: ${order.customer.name}` : null,
        routePath: `/sales/orders/${order.id.toString()}`,
      };
    }

    if (referenceType === 'TRANSFER_ORDER') {
      const transfer = await client.inventoryTransfer.findFirst({
        where: { companyId, transferNumber: referenceId },
        select: {
          id: true,
          transferNumber: true,
          status: true,
          sourceWarehouse: { select: { name: true } },
          destinationWarehouse: { select: { name: true } },
        },
      });
      if (!transfer) return null;
      const routeLabel =
        transfer.sourceWarehouse?.name && transfer.destinationWarehouse?.name
          ? `${transfer.sourceWarehouse.name} -> ${transfer.destinationWarehouse.name}`
          : null;
      return {
        entityType: 'TRANSFER_ORDER',
        entityId: transfer.id.toString(),
        documentNumber: transfer.transferNumber,
        status: transfer.status,
        subtitle: routeLabel,
        routePath: `/inventory/transfers/${transfer.id.toString()}`,
      };
    }

    return null;
  }

  private async mapReservationDto(
    reservationId: bigint,
    client: any = prisma,
    includeReferenceSummary = false
  ): Promise<ReservationDTO> {
    const res = await client.stockReservation.findUniqueOrThrow({
      where: { id: reservationId },
      include: {
        createdByEmployee: { select: { firstName: true, lastName: true } },
        cancelledByEmployee: { select: { firstName: true, lastName: true } },
        lines: {
          include: {
            inventoryItem: {
              select: {
                inventoryCode: true,
                productVariant: { select: { variantName: true, sku: true } },
                stockUom: { select: { code: true, symbol: true, name: true } },
              },
            },
            warehouse: { select: { name: true, warehouseCode: true } },
            location: { select: { locationCode: true, name: true } },
            batch: { select: { batchNumber: true, expiryDate: true } },
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    const referenceSummary = includeReferenceSummary
      ? await this.resolveReferenceSummary(
          res.companyId,
          res.referenceType,
          res.referenceId,
          client
        )
      : undefined;

    return {
      id: res.id.toString(),
      companyId: res.companyId.toString(),
      reservationNumber: res.reservationNumber,
      referenceType: res.referenceType as any,
      referenceId: res.referenceId,
      status: res.status as any,
      expiresAt: res.expiresAt.toISOString(),
      notes: res.notes,
      createdByEmployeeName: res.createdByEmployee
        ? `${res.createdByEmployee.firstName} ${res.createdByEmployee.lastName}`.trim()
        : null,
      cancelledByEmployeeName: res.cancelledByEmployee
        ? `${res.cancelledByEmployee.firstName} ${res.cancelledByEmployee.lastName}`.trim()
        : null,
      createdAt: res.createdAt.toISOString(),
      updatedAt: res.updatedAt.toISOString(),
      ...(referenceSummary !== undefined ? { referenceSummary } : {}),
      lines: (res.lines as any[]).map((l: any) => {
        const reserved = new Decimal(l.quantityReserved.toString());
        const fulfilled = new Decimal(l.quantityFulfilled.toString());
        const released = new Decimal(l.quantityReleased.toString());
        const remaining = Decimal.max(0, reserved.minus(fulfilled).minus(released));
        const variantName = l.inventoryItem.productVariant?.variantName;
        const uomCode =
          l.inventoryItem.stockUom?.symbol || l.inventoryItem.stockUom?.code || null;

        return {
          id: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          inventoryCode: l.inventoryItem.inventoryCode,
          itemName: variantName || l.inventoryItem.inventoryCode,
          sku: l.inventoryItem.productVariant?.sku ?? null,
          uomCode,
          uomName: l.inventoryItem.stockUom?.name ?? null,
          warehouseId: l.warehouseId.toString(),
          warehouseName: l.warehouse.name,
          warehouseCode: l.warehouse.warehouseCode ?? null,
          locationId: l.locationId ? l.locationId.toString() : null,
          locationCode: l.location?.locationCode ?? null,
          locationName: l.location?.name ?? null,
          batchId: l.batchId ? l.batchId.toString() : null,
          batchNumber: l.batch?.batchNumber ?? null,
          batchExpiryDate: l.batch?.expiryDate
            ? new Date(l.batch.expiryDate).toISOString()
            : null,
          quantityRequested: l.quantityRequested.toString(),
          quantityReserved: l.quantityReserved.toString(),
          quantityFulfilled: l.quantityFulfilled.toString(),
          quantityReleased: l.quantityReleased.toString(),
          quantityRemaining: remaining.toFixed(4),
        };
      }),
    };
  }
}
