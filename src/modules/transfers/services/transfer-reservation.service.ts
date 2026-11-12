/**
 * Transfer Stock Reservation Lifecycle Service
 * Feature: 011-inventory-transfers (US2: T022)
 *
 * Delegates all stock reservation mutations to StockReservationsService
 * with deterministic ordering and pessimistic row locking.
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { StockReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import type { ReservationDTO } from '@/modules/stock-balance/types/stock-balance.types';
import { formatQty4, toTransferDecimal } from '../utils/transfer-math';

export class TransferReservationService {
  private stockReservations = new StockReservationsService();

  /**
   * Reserves source warehouse stock for all items in a transfer upon approval.
   * Sorts lines deterministically by inventoryItemId ASC to prevent deadlocks
   * under concurrent approvals.
   */
  async reserveForTransfer(
    transferId: string | bigint,
    actorEmployeeId?: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<ReservationDTO> {
    const db = externalTx ?? prisma;
    const tId = BigInt(transferId);

    const transfer = await db.inventoryTransfer.findUniqueOrThrow({
      where: { id: tId },
      include: {
        items: {
          orderBy: { inventoryItemId: 'asc' },
        },
      },
    });

    // Idempotency check: if an active reservation already exists for this transferNumber, return it
    const existingRes = await db.stockReservation.findFirst({
      where: {
        companyId: transfer.companyId,
        referenceType: 'TRANSFER_ORDER',
        referenceId: transfer.transferNumber,
        status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED', 'PARTIALLY_RELEASED'] },
      },
      orderBy: { id: 'desc' },
    });

    if (existingRes) {
      const existingLines = await db.stockReservationLine.findMany({
        where: { reservationId: existingRes.id },
      });
      return {
        id: existingRes.id.toString(),
        companyId: existingRes.companyId.toString(),
        reservationNumber: existingRes.reservationNumber,
        referenceType: 'TRANSFER_ORDER',
        referenceId: existingRes.referenceId,
        status: existingRes.status as any,
        expiresAt: existingRes.expiresAt.toISOString(),
        notes: existingRes.notes,
        createdByEmployeeName: null,
        createdAt: existingRes.createdAt.toISOString(),
        updatedAt: existingRes.updatedAt.toISOString(),
        lines: existingLines.map((l) => ({
          id: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          inventoryCode: '',
          itemName: '',
          warehouseId: l.warehouseId.toString(),
          warehouseName: '',
          locationId: l.locationId ? l.locationId.toString() : null,
          locationCode: null,
          batchId: l.batchId ? l.batchId.toString() : null,
          batchNumber: null,
          quantityRequested: l.quantityRequested.toString(),
          quantityReserved: l.quantityReserved.toString(),
          quantityFulfilled: l.quantityFulfilled.toString(),
          quantityReleased: l.quantityReleased.toString(),
          quantityRemaining: toTransferDecimal(l.quantityReserved.toString())
            .minus(toTransferDecimal(l.quantityFulfilled.toString()))
            .minus(toTransferDecimal(l.quantityReleased.toString()))
            .toFixed(4),
        })),
      };
    }

    // Default reservation expiry: 30 days from approval
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const sortedItems = [...transfer.items].sort((a, b) =>
      a.inventoryItemId < b.inventoryItemId ? -1 : a.inventoryItemId > b.inventoryItemId ? 1 : 0
    );

    return await this.stockReservations.createReservation(
      {
        companyId: transfer.companyId.toString(),
        referenceType: 'TRANSFER_ORDER',
        referenceId: transfer.transferNumber,
        expiresAt,
        allowPartialAllocation: false,
        notes: `Automated source stock reservation for transfer ${transfer.transferNumber}`,
        lines: sortedItems.map((item) => {
          const qtyToReserve = toTransferDecimal(item.quantityApproved.toString()).greaterThan(0)
            ? formatQty4(item.quantityApproved.toString())
            : formatQty4(item.quantityRequested.toString());

          return {
            inventoryItemId: item.inventoryItemId.toString(),
            warehouseId: transfer.sourceWarehouseId.toString(),
            locationId: null,
            batchId: null,
            quantityRequested: qtyToReserve,
          };
        }),
      },
      actorEmployeeId ? actorEmployeeId.toString() : undefined,
      externalTx
    );
  }

  /**
   * Releases all remaining active reservations for a transfer (e.g., on cancellation).
   */
  async releaseAllForTransfer(
    transferId: string | bigint,
    reason: string,
    actorEmployeeId?: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<ReservationDTO[]> {
    const db = externalTx ?? prisma;
    const tId = BigInt(transferId);

    const transfer = await db.inventoryTransfer.findUniqueOrThrow({
      where: { id: tId },
    });

    const reservations = await db.stockReservation.findMany({
      where: {
        companyId: transfer.companyId,
        referenceType: 'TRANSFER_ORDER',
        referenceId: transfer.transferNumber,
        status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED', 'PARTIALLY_RELEASED'] },
      },
      include: { lines: true },
    });

    const results: ReservationDTO[] = [];
    for (const res of reservations) {
      const released = await this.stockReservations.releaseReservation(
        {
          reservationId: res.id.toString(),
          reason,
        },
        actorEmployeeId ? actorEmployeeId.toString() : undefined,
        externalTx
      );
      results.push(released);
    }

    return results;
  }

  /**
   * Releases specific quantities per inventoryItemId from the transfer's active reservation
   * (used during partial or full dispatch posting, or when closing remaining un-dispatched balance).
   */
  async releaseQuantitiesForTransferItems(
    params: {
      companyId: bigint;
      transferNumber: string;
      itemsToRelease: Array<{
        inventoryItemId: bigint;
        quantityToRelease: string;
      }>;
      reason: string;
      actorEmployeeId?: string | bigint;
    },
    externalTx?: Prisma.TransactionClient
  ): Promise<void> {
    const db = externalTx ?? prisma;

    const reservations = await db.stockReservation.findMany({
      where: {
        companyId: params.companyId,
        referenceType: 'TRANSFER_ORDER',
        referenceId: params.transferNumber,
        status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED', 'PARTIALLY_RELEASED'] },
      },
      include: {
        lines: {
          orderBy: { id: 'asc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    if (reservations.length === 0) {
      return;
    }

    for (const res of reservations) {
      const releaseLines: Array<{ reservationLineId: string; quantityToRelease: string }> = [];

      for (const reqItem of params.itemsToRelease) {
        let needed = toTransferDecimal(reqItem.quantityToRelease);
        if (needed.lessThanOrEqualTo(0)) continue;

        const matchingLines = res.lines.filter(
          (l) => l.inventoryItemId === reqItem.inventoryItemId
        );

        for (const resLine of matchingLines) {
          if (needed.lessThanOrEqualTo(0)) break;

          const reserved = toTransferDecimal(resLine.quantityReserved.toString());
          const fulfilled = toTransferDecimal(resLine.quantityFulfilled.toString());
          const released = toTransferDecimal(resLine.quantityReleased.toString());
          const remaining = reserved.minus(fulfilled).minus(released);

          if (remaining.lessThanOrEqualTo(0)) continue;

          const take = needed.lessThan(remaining) ? needed : remaining;
          needed = needed.minus(take);

          releaseLines.push({
            reservationLineId: resLine.id.toString(),
            quantityToRelease: formatQty4(take),
          });
        }
      }

      if (releaseLines.length > 0) {
        await this.stockReservations.releaseReservation(
          {
            reservationId: res.id.toString(),
            reason: params.reason,
            lines: releaseLines,
          },
          params.actorEmployeeId ? params.actorEmployeeId.toString() : undefined,
          externalTx
        );
      }
    }
  }

  /**
   * Queries active reservation lines for a transfer.
   */
  async getTransferReservations(
    companyId: string | bigint,
    transferNumber: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const db = externalTx ?? prisma;
    return await db.stockReservation.findMany({
      where: {
        companyId: BigInt(companyId),
        referenceType: 'TRANSFER_ORDER',
        referenceId: transferNumber,
      },
      include: {
        lines: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            warehouse: { select: { id: true, warehouseCode: true, name: true } },
            location: { select: { id: true, locationCode: true, name: true } },
            batch: { select: { id: true, batchNumber: true } },
          },
        },
      },
      orderBy: { id: 'desc' },
    });
  }
}

export const transferReservationService = new TransferReservationService();

