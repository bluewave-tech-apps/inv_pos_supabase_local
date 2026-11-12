/**
 * Transfer Dispatch Posting & Atomic Virtual Transit Warehouse Relocation Service
 * Feature: 011-inventory-transfers (US4: T036, US6: T049)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import {
  PostTransferDispatchSchema,
  type PostTransferDispatchInput,
} from '../schemas/transfer-dispatch.schema';
import { transferSettingsService } from './transfer-settings.service';
import { transferReservationService } from './transfer-reservation.service';
import { transferAuditService } from './transfer-audit.service';
import {
  toTransferDecimal,
  formatQty4,
  formatCost4,
  calculateRemainingToDispatch,
} from '../utils/transfer-math';

const DISPATCHABLE_STATUSES = new Set([
  'APPROVED',
  'PARTIALLY_PICKED',
  'PICKED',
  'PARTIALLY_DISPATCHED',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
]);

export class TransferDispatchService {
  private stockPostingEngine = new StockPostingEngine();

  private generateDispatchNumber(): string {
    const year = new Date().getFullYear();
    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `DSP-${year}-${stamp}${rand}`;
  }

  /**
   * Posts a transfer dispatch:
   * 1. Enforces idempotency via idempotencyKey.
   * 2. Validates partial dispatch policy and remaining approved quantities.
   * 3. Releases proportional source warehouse reservation.
   * 4. Atomically posts TRANSFER_DISPATCH via StockPostingEngine:
   *    - OUT from Source Warehouse (AVAILABLE)
   *    - IN to Company-Wide Virtual Transit Warehouse (IN_TRANSIT)
   *    preserving source unit cost valuation.
   * 5. Updates cumulative quantityDispatched and transitions transfer to PARTIALLY_DISPATCHED or IN_TRANSIT.
   */
  async postDispatch(
    input: PostTransferDispatchInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = PostTransferDispatchSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const transferId = BigInt(validated.transferId);
    const dispatchedByEmployeeId = BigInt(validated.dispatchedByEmployeeId);

    // 1. Top-level idempotency check before opening transaction
    const existingDispatch = await (externalTx ?? prisma).inventoryTransferDispatch.findUnique({
      where: { idempotencyKey: validated.idempotencyKey },
      include: {
        items: true,
        transfer: {
          include: { items: true },
        },
      },
    });

    if (existingDispatch) {
      return {
        dispatch: existingDispatch,
        transfer: existingDispatch.transfer,
        inventoryTransactionId: existingDispatch.inventoryTransactionId?.toString() ?? null,
        idempotentReplay: true,
      };
    }

    const executeDispatch = async (tx: Prisma.TransactionClient) => {
      // Lock transfer header FOR UPDATE
      await tx.$queryRaw`
        SELECT id, status
        FROM public.inventory_transfers
        WHERE id = ${transferId} AND company_id = ${companyId}
        FOR UPDATE
      `;

      // Re-check idempotency inside lock
      const duplicateInsideLock = await tx.inventoryTransferDispatch.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          items: true,
          transfer: { include: { items: true } },
        },
      });
      if (duplicateInsideLock) {
        return {
          dispatch: duplicateInsideLock,
          transfer: duplicateInsideLock.transfer,
          inventoryTransactionId: duplicateInsideLock.inventoryTransactionId?.toString() ?? null,
          idempotentReplay: true,
        };
      }

      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: {
            orderBy: { id: 'asc' },
          },
          pickings: {
            where: { status: 'COMPLETED' },
            include: { items: true },
          },
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (!DISPATCHABLE_STATUSES.has(transfer.status)) {
        throw new Error(
          `Cannot post dispatch for transfer ${transfer.transferNumber} in ${transfer.status} state.`
        );
      }

      const settings = await transferSettingsService.getOrCreateSettings(companyId, tx);
      const transitWarehouseId = BigInt(settings.transitWarehouseId);

      const transferItemMap = new Map(transfer.items.map((i) => [i.id.toString(), i]));

      interface PreparedDispatchLine {
        transferItem: (typeof transfer.items)[number];
        inventoryItemId: bigint;
        locationId: bigint | null;
        batchId: bigint | null;
        quantityDispatched: string;
        unitCost: string;
        serialNumbers: string[] | null;
      }

      const preparedLines: PreparedDispatchLine[] = [];

      for (const reqLine of validated.lines) {
        const tItem = transferItemMap.get(String(reqLine.transferItemId));
        if (!tItem) {
          throw new Error(
            `Transfer item #${String(reqLine.transferItemId)} does not belong to transfer ${transfer.transferNumber}.`
          );
        }

        const remToDispatch = calculateRemainingToDispatch({
          quantityApproved: tItem.quantityApproved.toString(),
          quantityDispatched: tItem.quantityDispatched.toString(),
          quantityCancelled: tItem.quantityCancelled.toString(),
        });

        const reqQtyDec = toTransferDecimal(reqLine.quantityDispatched);
        const remQtyDec = toTransferDecimal(remToDispatch);

        if (reqQtyDec.greaterThan(remQtyDec)) {
          throw new Error(
            `Dispatch quantity (${reqQtyDec.toFixed(4)}) exceeds remaining un-dispatched approved quantity (${remQtyDec.toFixed(4)}) for transfer item #${tItem.id.toString()}.`
          );
        }

        // Resolve locationId and batchId from request, completed picking items, or available source stock balance
        let resolvedLocationId = reqLine.locationId ? BigInt(reqLine.locationId) : null;
        let resolvedBatchId = reqLine.batchId ? BigInt(reqLine.batchId) : null;
        let resolvedSerials = reqLine.serialNumbers ?? null;

        if (!resolvedBatchId || !resolvedLocationId || !resolvedSerials) {
          for (const pck of transfer.pickings) {
            const pLine = pck.items.find((pi) => pi.transferItemId === tItem.id);
            if (pLine) {
              if (!resolvedLocationId && pLine.locationId) resolvedLocationId = pLine.locationId;
              if (!resolvedBatchId && pLine.batchId) resolvedBatchId = pLine.batchId;
              if (!resolvedSerials && Array.isArray(pLine.serialNumbers)) {
                resolvedSerials = pLine.serialNumbers as string[];
              }
            }
          }
        }

        // Check source stock balance row to ensure locationId / batchId match existing balance row if unspecified
        if (resolvedLocationId === null || resolvedBatchId === null) {
          const matchingBalance = await tx.stockBalance.findFirst({
            where: {
              companyId,
              warehouseId: transfer.sourceWarehouseId,
              inventoryItemId: tItem.inventoryItemId,
              ...(resolvedBatchId ? { batchId: resolvedBatchId } : {}),
              stockStatus: 'AVAILABLE',
              quantityOnHand: { gte: reqLine.quantityDispatched },
            },
            orderBy: { quantityOnHand: 'desc' },
          });
          if (matchingBalance) {
            if (resolvedLocationId === null) resolvedLocationId = matchingBalance.locationId;
            if (resolvedBatchId === null) resolvedBatchId = matchingBalance.batchId;
          }
        }

        const unitCost = formatCost4(tItem.unitCost?.toString() ?? '0.0000');

        preparedLines.push({
          transferItem: tItem,
          inventoryItemId: tItem.inventoryItemId,
          locationId: resolvedLocationId,
          batchId: resolvedBatchId,
          quantityDispatched: formatQty4(reqQtyDec),
          unitCost,
          serialNumbers: resolvedSerials,
        });
      }

      // Check if this dispatch is partial and whether company settings allow partial dispatch
      const isPartialDispatch = transfer.items.some((tItem) => {
        const dispatchedInThisCall = preparedLines
          .filter((pl) => pl.transferItem.id === tItem.id)
          .reduce(
            (acc, pl) => acc.plus(toTransferDecimal(pl.quantityDispatched)),
            toTransferDecimal(0)
          );
        const remBefore = toTransferDecimal(
          calculateRemainingToDispatch({
            quantityApproved: tItem.quantityApproved.toString(),
            quantityDispatched: tItem.quantityDispatched.toString(),
            quantityCancelled: tItem.quantityCancelled.toString(),
          })
        );
        return dispatchedInThisCall.lessThan(remBefore);
      });

      if (isPartialDispatch && !settings.allowPartialDispatch) {
        throw new Error(
          `Partial dispatch is disabled by company transfer policy for transfer ${transfer.transferNumber}.`
        );
      }

      // 2. Release proportional source warehouse stock reservation before physical deduction
      await transferReservationService.releaseQuantitiesForTransferItems(
        {
          companyId,
          transferNumber: transfer.transferNumber,
          itemsToRelease: preparedLines.map((pl) => ({
            inventoryItemId: pl.inventoryItemId,
            quantityToRelease: pl.quantityDispatched,
          })),
          reason: `Dispatched on transfer ${transfer.transferNumber}`,
          actorEmployeeId: dispatchedByEmployeeId,
        },
        tx
      );

      // 3. Post atomic TRANSFER_DISPATCH via StockPostingEngine:
      //    - OUT from Source Warehouse (AVAILABLE)
      //    - IN to Singleton Virtual Transit Warehouse (IN_TRANSIT)
      const dispatchNumber = this.generateDispatchNumber();
      const engineLines: Array<{
        inventoryItemId: string;
        warehouseId: string;
        locationId?: string | null;
        batchId?: string | null;
        stockStatus: 'AVAILABLE' | 'IN_TRANSIT';
        quantity: string;
        direction: 'OUT' | 'IN';
        unitCost: string;
        notes?: string;
      }> = [];

      for (const pl of preparedLines) {
        // Deduct from Source Warehouse AVAILABLE
        engineLines.push({
          inventoryItemId: pl.inventoryItemId.toString(),
          warehouseId: transfer.sourceWarehouseId.toString(),
          locationId: pl.locationId ? pl.locationId.toString() : null,
          batchId: pl.batchId ? pl.batchId.toString() : null,
          stockStatus: 'AVAILABLE',
          quantity: pl.quantityDispatched,
          direction: 'OUT',
          unitCost: pl.unitCost,
          notes: `Transfer dispatch ${dispatchNumber} OUT from source warehouse`,
        });

        // Add to Singleton Virtual Transit Warehouse IN_TRANSIT
        engineLines.push({
          inventoryItemId: pl.inventoryItemId.toString(),
          warehouseId: transitWarehouseId.toString(),
          locationId: null,
          batchId: pl.batchId ? pl.batchId.toString() : null,
          stockStatus: 'IN_TRANSIT',
          quantity: pl.quantityDispatched,
          direction: 'IN',
          unitCost: pl.unitCost,
          notes: `Transfer dispatch ${dispatchNumber} IN to Virtual Transit Warehouse`,
        });
      }

      const postResult = await this.stockPostingEngine.postTransaction(
        {
          companyId: companyId.toString(),
          warehouseId: transfer.sourceWarehouseId.toString(),
          destinationWarehouseId: transitWarehouseId.toString(),
          transactionType: 'TRANSFER_DISPATCH',
          referenceType: 'INVENTORY_TRANSFER_DISPATCH',
          referenceId: dispatchNumber,
          notes:
            validated.notes ??
            `Transfer ${transfer.transferNumber} dispatch ${dispatchNumber} to Virtual Transit Warehouse`,
          idempotencyKey: `TRF-DSP-TX-${validated.idempotencyKey}`,
          lines: engineLines,
        },
        dispatchedByEmployeeId.toString(),
        tx
      );

      // 4. Create InventoryTransferDispatch & InventoryTransferDispatchItem records
      const createdDispatch = await tx.inventoryTransferDispatch.create({
        data: {
          transferId: transfer.id,
          dispatchNumber,
          dispatchedByEmployeeId,
          carrierName: validated.carrierName ?? null,
          driverName: validated.driverName ?? null,
          driverPhone: validated.driverPhone ?? null,
          vehiclePlateNumber: validated.vehiclePlateNumber ?? null,
          manifestNumber: validated.manifestNumber ?? `MNF-${dispatchNumber}`,
          trackingNumber: validated.trackingNumber ?? null,
          trackingUrl: validated.trackingUrl ?? null,
          inventoryTransactionId: BigInt(postResult.transactionId),
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
          notes: validated.notes ?? null,
          idempotencyKey: validated.idempotencyKey,
          items: {
            create: preparedLines.map((pl) => ({
              transferItemId: pl.transferItem.id,
              inventoryItemId: pl.inventoryItemId,
              batchId: pl.batchId,
              quantityDispatched: pl.quantityDispatched,
              unitCost: pl.unitCost,
              serialNumbers: pl.serialNumbers ?? undefined,
            })),
          },
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              batch: { select: { id: true, batchNumber: true } },
            },
          },
          dispatchedBy: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
      });

      // 5. Update cumulative quantityDispatched (and quantityPicked if needed) on parent transfer items
      for (const pl of preparedLines) {
        const currentDispatched = toTransferDecimal(
          pl.transferItem.quantityDispatched.toString()
        );
        const currentPicked = toTransferDecimal(pl.transferItem.quantityPicked.toString());
        const nextDispatched = currentDispatched.plus(toTransferDecimal(pl.quantityDispatched));
        const nextPicked = currentPicked.lessThan(nextDispatched)
          ? nextDispatched
          : currentPicked;

        await tx.inventoryTransferItem.update({
          where: { id: pl.transferItem.id },
          data: {
            quantityDispatched: formatQty4(nextDispatched),
            quantityPicked: formatQty4(nextPicked),
          },
        });
      }

      // 6. Re-evaluate transfer status
      const refreshedItems = await tx.inventoryTransferItem.findMany({
        where: { transferId: transfer.id },
      });

      const anyRemainingToDispatch = refreshedItems.some((item) =>
        toTransferDecimal(
          calculateRemainingToDispatch({
            quantityApproved: item.quantityApproved.toString(),
            quantityDispatched: item.quantityDispatched.toString(),
            quantityCancelled: item.quantityCancelled.toString(),
          })
        ).greaterThan(0)
      );

      const nextStatus = anyRemainingToDispatch ? 'PARTIALLY_DISPATCHED' : 'IN_TRANSIT';

      const updatedTransfer = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: nextStatus,
        },
        include: {
          items: true,
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: transfer.status as any,
          toStatus: nextStatus as any,
          action: 'POST_DISPATCH',
          actorEmployeeId: dispatchedByEmployeeId,
          comments:
            validated.notes ??
            `Posted dispatch ${dispatchNumber} (${preparedLines.length} lines) to Virtual Transit Warehouse`,
          metadata: {
            dispatchId: createdDispatch.id.toString(),
            dispatchNumber,
            inventoryTransactionId: postResult.transactionId,
            transitWarehouseId: transitWarehouseId.toString(),
            carrierName: validated.carrierName ?? null,
            trackingNumber: validated.trackingNumber ?? null,
          },
        },
        tx
      );

      return {
        dispatch: createdDispatch,
        transfer: updatedTransfer,
        inventoryTransactionId: postResult.transactionId,
        idempotentReplay: false,
      };
    };

    if (externalTx) {
      return await executeDispatch(externalTx);
    }

    return await prisma.$transaction(executeDispatch);
  }

  /**
   * Lists all dispatches for a transfer.
   */
  async listDispatchesByTransfer(companyId: string | bigint, transferId: string | bigint) {
    const compId = BigInt(companyId);
    const tId = BigInt(transferId);

    return await prisma.inventoryTransferDispatch.findMany({
      where: {
        transferId: tId,
        transfer: { companyId: compId },
      },
      include: {
        dispatchedBy: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            batch: { select: { id: true, batchNumber: true } },
          },
        },
        receipts: {
          select: {
            id: true,
            receiptNumber: true,
            status: true,
            receivedAt: true,
          },
        },
      },
      orderBy: { id: 'desc' },
    });
  }
}

export const transferDispatchService = new TransferDispatchService();

