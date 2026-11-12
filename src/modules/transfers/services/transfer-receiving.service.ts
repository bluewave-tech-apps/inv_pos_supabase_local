/**
 * Transfer Destination Receiving, Inspection, Quarantine Routing & Shortage Trigger Service
 * Feature: 011-inventory-transfers (US5: T043, US7: T054, US8: T058)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import {
  PostTransferReceiptSchema,
  type PostTransferReceiptInput,
} from '../schemas/transfer-receiving.schema';
import { transferSettingsService } from './transfer-settings.service';
import { transferExceptionService } from './transfer-exception.service';
import { transferAuditService } from './transfer-audit.service';
import {
  toTransferDecimal,
  formatQty4,
  formatCost4,
  calculateOutstandingInTransit,
  calculateRemainingToDispatch,
} from '../utils/transfer-math';

const RECEIVABLE_STATUSES = new Set([
  'PARTIALLY_DISPATCHED',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
  'UNDER_INVESTIGATION',
]);

export class TransferReceivingService {
  private stockPostingEngine = new StockPostingEngine();

  private generateReceiptNumber(): string {
    const year = new Date().getFullYear();
    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `RCV-${year}-${stamp}${rand}`;
  }

  /**
   * Posts a destination transfer receipt:
   * 1. Enforces idempotency via idempotencyKey.
   * 2. Validates quantities against remaining unreceived in-transit balances (blocking over-receipt unless allowed).
   * 3. Enforces mandatory damage reason & photo evidence when damaged units > 0 and requirePhotoOnDamage is enabled.
   * 4. Atomically posts TRANSFER_RECEIPT via StockPostingEngine:
   *    - Deducts (good + damaged) OUT from Singleton Virtual Transit Warehouse (IN_TRANSIT)
   *    - Adds good IN to Destination Warehouse (AVAILABLE)
   *    - Adds damaged IN to Destination Warehouse Quarantine Location (DAMAGED)
   * 5. Leaves any missing/shortage quantity inside Virtual Transit Warehouse (IN_TRANSIT) and
   *    automatically opens a non-silent SHORTAGE investigation case.
   */
  async postReceipt(
    input: PostTransferReceiptInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = PostTransferReceiptSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const transferId = BigInt(validated.transferId);
    const receivedByEmployeeId = BigInt(validated.receivedByEmployeeId);

    // 1. Top-level idempotency check
    const existingReceipt = await (externalTx ?? prisma).inventoryTransferReceipt.findUnique({
      where: { idempotencyKey: validated.idempotencyKey },
      include: {
        items: true,
        transfer: {
          include: {
            items: true,
            exceptions: true,
          },
        },
      },
    });

    if (existingReceipt) {
      return {
        receipt: existingReceipt,
        transfer: existingReceipt.transfer,
        exceptions: existingReceipt.transfer.exceptions,
        inventoryTransactionId: existingReceipt.inventoryTransactionId?.toString() ?? null,
        idempotentReplay: true,
      };
    }

    const executeReceipt = async (tx: Prisma.TransactionClient) => {
      // Lock transfer header FOR UPDATE
      await tx.$queryRaw`
        SELECT id, status
        FROM public.inventory_transfers
        WHERE id = ${transferId} AND company_id = ${companyId}
        FOR UPDATE
      `;

      const duplicateInsideLock = await tx.inventoryTransferReceipt.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          items: true,
          transfer: {
            include: {
              items: true,
              exceptions: true,
            },
          },
        },
      });

      if (duplicateInsideLock) {
        return {
          receipt: duplicateInsideLock,
          transfer: duplicateInsideLock.transfer,
          exceptions: duplicateInsideLock.transfer.exceptions,
          inventoryTransactionId: duplicateInsideLock.inventoryTransactionId?.toString() ?? null,
          idempotentReplay: true,
        };
      }

      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: {
            include: {
              inventoryItem: {
                include: {
                  productVariant: {
                    include: {
                      barcodes: { where: { isActive: true } },
                    },
                  },
                },
              },
            },
          },
          dispatches: {
            include: {
              items: true,
              receipts: {
                include: { items: true },
              },
            },
            orderBy: { id: 'asc' },
          },
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (!RECEIVABLE_STATUSES.has(transfer.status)) {
        throw new Error(
          `Cannot post receipt for transfer ${transfer.transferNumber} in ${transfer.status} state.`
        );
      }

      // Resolve target dispatch
      let targetDispatch = validated.dispatchId
        ? transfer.dispatches.find((d) => d.id === BigInt(validated.dispatchId!))
        : transfer.dispatches.find((d) => d.status !== 'FULLY_RECEIVED') ??
          transfer.dispatches[transfer.dispatches.length - 1];

      if (!targetDispatch) {
        throw new Error(
          `No outbound dispatch shipment found for transfer ${transfer.transferNumber}.`
        );
      }

      const settings = await transferSettingsService.getOrCreateSettings(companyId, tx);
      const transitWarehouseId = BigInt(settings.transitWarehouseId);

      const transferItemMap = new Map(transfer.items.map((i) => [i.id.toString(), i]));

      interface PreparedReceiptLine {
        transferItem: (typeof transfer.items)[number];
        inventoryItemId: bigint;
        batchId: bigint | null;
        destinationLocationId: bigint | null;
        damagedLocationId: bigint | null;
        quantityReceivedGood: string;
        quantityReceivedDamaged: string;
        quantityShortage: string;
        unitCost: string;
        serialNumbersGood: string[] | null;
        damageReason: string | null;
        damagePhotoUrls: string[] | null;
      }

      const preparedLines: PreparedReceiptLine[] = [];

      for (const reqLine of validated.lines) {
        const tItem = transferItemMap.get(String(reqLine.transferItemId));
        if (!tItem) {
          throw new Error(
            `Transfer item #${String(reqLine.transferItemId)} does not belong to transfer ${transfer.transferNumber}.`
          );
        }

        // Verify barcode if scanned
        if (reqLine.barcodeScanned) {
          const validBarcodes = new Set<string>([
            tItem.inventoryItem.inventoryCode,
            tItem.inventoryItem.productVariant.sku,
            tItem.inventoryItem.productVariant.variantCode,
            ...tItem.inventoryItem.productVariant.barcodes.map((b) => b.barcode),
          ]);
          if (!validBarcodes.has(reqLine.barcodeScanned.trim())) {
            throw new Error(
              `Barcode mismatch during receiving: scanned "${reqLine.barcodeScanned}" does not match item ${tItem.inventoryItem.inventoryCode}.`
            );
          }
        }

        const goodDec = toTransferDecimal(reqLine.quantityReceivedGood ?? '0.0000');
        const damagedDec = toTransferDecimal(reqLine.quantityReceivedDamaged ?? '0.0000');
        const declaredShortageDec = toTransferDecimal(
          reqLine.quantityShortageDeclared ?? '0.0000'
        );
        const totalPhysicalDec = goodDec.plus(damagedDec);

        // Calculate remaining unreceived in-transit balance for this item
        const outstandingInTransitStr = calculateOutstandingInTransit({
          quantityDispatched: tItem.quantityDispatched.toString(),
          quantityReceivedGood: tItem.quantityReceivedGood.toString(),
          quantityReceivedDamaged: tItem.quantityReceivedDamaged.toString(),
          quantityReconciledLoss: tItem.quantityReconciledLoss.toString(),
        });
        const outstandingDec = toTransferDecimal(outstandingInTransitStr);

        if (totalPhysicalDec.greaterThan(outstandingDec) && !settings.allowOverReceipt) {
          throw new Error(
            `Over-receipt is prohibited by company transfer policy: attempting to receive ${totalPhysicalDec.toFixed(4)} units when only ${outstandingDec.toFixed(4)} units are in transit for item ${tItem.inventoryItem.inventoryCode}.`
          );
        }

        // Enforce mandatory damage reason & photo evidence when damaged > 0
        if (damagedDec.greaterThan(0)) {
          if (!reqLine.damageReason || reqLine.damageReason.trim().length === 0) {
            throw new Error(
              `Damage reason is mandatory when receiving damaged units for item ${tItem.inventoryItem.inventoryCode}.`
            );
          }
          if (
            settings.requirePhotoOnDamage &&
            (!reqLine.damagePhotoUrls || reqLine.damagePhotoUrls.length === 0)
          ) {
            throw new Error(
              `Photographic evidence (damagePhotoUrls) is required by company policy when receiving damaged goods for item ${tItem.inventoryItem.inventoryCode}.`
            );
          }
        }

        // Resolve batchId from request or target dispatch item
        let resolvedBatchId = reqLine.batchId ? BigInt(reqLine.batchId) : null;
        if (!resolvedBatchId) {
          const dItem = targetDispatch.items.find((di) => di.transferItemId === tItem.id);
          if (dItem?.batchId) {
            resolvedBatchId = dItem.batchId;
          }
        }

        // Resolve quarantine location if damaged > 0
        let resolvedDamagedLocationId = reqLine.damagedLocationId
          ? BigInt(reqLine.damagedLocationId)
          : null;
        if (damagedDec.greaterThan(0) && !resolvedDamagedLocationId) {
          resolvedDamagedLocationId =
            await transferSettingsService.getOrCreateQuarantineLocation(
              transfer.destinationWarehouseId,
              tx
            );
        }

        // Determine shortage on this receipt line:
        // Either explicitly declared, or if isFinalReceiptForShipment is true, any remaining unreceived quantity on the target dispatch item
        let shortageDec = declaredShortageDec;
        if (shortageDec.equals(0) && validated.isFinalReceiptForShipment) {
          const dispatchItemQty = targetDispatch.items
            .filter((di) => di.transferItemId === tItem.id)
            .reduce(
              (acc, di) => acc.plus(toTransferDecimal(di.quantityDispatched.toString())),
              toTransferDecimal(0)
            );
          const alreadyReceivedOnThisDispatch = targetDispatch.receipts
            .flatMap((r) => r.items)
            .filter((ri) => ri.transferItemId === tItem.id)
            .reduce(
              (acc, ri) =>
                acc
                  .plus(toTransferDecimal(ri.quantityReceivedGood.toString()))
                  .plus(toTransferDecimal(ri.quantityReceivedDamaged.toString())),
              toTransferDecimal(0)
            );
          const remOnDispatch = dispatchItemQty.minus(alreadyReceivedOnThisDispatch);
          const unreceivedAfterThis = remOnDispatch.minus(totalPhysicalDec);
          if (unreceivedAfterThis.greaterThan(0)) {
            shortageDec = unreceivedAfterThis;
          }
        }

        const unitCost = formatCost4(tItem.unitCost?.toString() ?? '0.0000');

        preparedLines.push({
          transferItem: tItem,
          inventoryItemId: tItem.inventoryItemId,
          batchId: resolvedBatchId,
          destinationLocationId: reqLine.destinationLocationId
            ? BigInt(reqLine.destinationLocationId)
            : null,
          damagedLocationId: resolvedDamagedLocationId,
          quantityReceivedGood: formatQty4(goodDec),
          quantityReceivedDamaged: formatQty4(damagedDec),
          quantityShortage: formatQty4(shortageDec),
          unitCost,
          serialNumbersGood: reqLine.serialNumbers ?? null,
          damageReason: reqLine.damageReason ?? null,
          damagePhotoUrls: reqLine.damagePhotoUrls ?? null,
        });
      }

      // Check partial receipt policy if not accounting for full in-transit quantity
      const isPartialWithoutShortage = preparedLines.some((pl) => {
        const outstandingBefore = toTransferDecimal(
          calculateOutstandingInTransit({
            quantityDispatched: pl.transferItem.quantityDispatched.toString(),
            quantityReceivedGood: pl.transferItem.quantityReceivedGood.toString(),
            quantityReceivedDamaged: pl.transferItem.quantityReceivedDamaged.toString(),
            quantityReconciledLoss: pl.transferItem.quantityReconciledLoss.toString(),
          })
        );
        const accountedNow = toTransferDecimal(pl.quantityReceivedGood)
          .plus(toTransferDecimal(pl.quantityReceivedDamaged))
          .plus(toTransferDecimal(pl.quantityShortage));
        return accountedNow.lessThan(outstandingBefore);
      });

      if (isPartialWithoutShortage && !settings.allowPartialReceipt) {
        throw new Error(
          `Partial receipt is disabled by company transfer policy for transfer ${transfer.transferNumber}.`
        );
      }

      const receiptNumber = this.generateReceiptNumber();

      // Build StockPostingEngine lines for physical units actually received (good + damaged).
      // Missing/shortage units are NEVER deducted from Virtual Transit Warehouse here!
      const engineLines: Array<{
        inventoryItemId: string;
        warehouseId: string;
        locationId?: string | null;
        batchId?: string | null;
        stockStatus: 'IN_TRANSIT' | 'AVAILABLE' | 'DAMAGED';
        quantity: string;
        direction: 'OUT' | 'IN';
        unitCost: string;
        notes?: string;
      }> = [];

      for (const pl of preparedLines) {
        const goodDec = toTransferDecimal(pl.quantityReceivedGood);
        const damagedDec = toTransferDecimal(pl.quantityReceivedDamaged);
        const totalPhysicalDec = goodDec.plus(damagedDec);

        if (totalPhysicalDec.greaterThan(0)) {
          // 1. Deduct physical received quantity OUT from Singleton Virtual Transit Warehouse (IN_TRANSIT)
          engineLines.push({
            inventoryItemId: pl.inventoryItemId.toString(),
            warehouseId: transitWarehouseId.toString(),
            locationId: null,
            batchId: pl.batchId ? pl.batchId.toString() : null,
            stockStatus: 'IN_TRANSIT',
            quantity: formatQty4(totalPhysicalDec),
            direction: 'OUT',
            unitCost: pl.unitCost,
            notes: `Transfer receipt ${receiptNumber} OUT from Virtual Transit Warehouse`,
          });

          // 2. Add good quantity IN to Destination Warehouse (AVAILABLE)
          if (goodDec.greaterThan(0)) {
            engineLines.push({
              inventoryItemId: pl.inventoryItemId.toString(),
              warehouseId: transfer.destinationWarehouseId.toString(),
              locationId: pl.destinationLocationId
                ? pl.destinationLocationId.toString()
                : null,
              batchId: pl.batchId ? pl.batchId.toString() : null,
              stockStatus: 'AVAILABLE',
              quantity: formatQty4(goodDec),
              direction: 'IN',
              unitCost: pl.unitCost,
              notes: `Transfer receipt ${receiptNumber} IN good stock to destination warehouse`,
            });
          }

          // 3. Add damaged quantity IN to Destination Warehouse Quarantine Location (DAMAGED)
          if (damagedDec.greaterThan(0)) {
            engineLines.push({
              inventoryItemId: pl.inventoryItemId.toString(),
              warehouseId: transfer.destinationWarehouseId.toString(),
              locationId: pl.damagedLocationId ? pl.damagedLocationId.toString() : null,
              batchId: pl.batchId ? pl.batchId.toString() : null,
              stockStatus: 'DAMAGED',
              quantity: formatQty4(damagedDec),
              direction: 'IN',
              unitCost: pl.unitCost,
              notes: `Transfer receipt ${receiptNumber} IN damaged stock to quarantine (${pl.damageReason ?? 'Damaged'})`,
            });
          }
        }
      }

      let inventoryTransactionId: bigint | null = null;
      if (engineLines.length > 0) {
        const postRes = await this.stockPostingEngine.postTransaction(
          {
            companyId: companyId.toString(),
            warehouseId: transitWarehouseId.toString(),
            destinationWarehouseId: transfer.destinationWarehouseId.toString(),
            transactionType: 'TRANSFER_RECEIPT',
            referenceType: 'INVENTORY_TRANSFER_RECEIPT',
            referenceId: receiptNumber,
            notes:
              validated.notes ??
              `Transfer ${transfer.transferNumber} receipt ${receiptNumber} at destination warehouse`,
            idempotencyKey: `TRF-RCV-TX-${validated.idempotencyKey}`,
            lines: engineLines,
          },
          receivedByEmployeeId.toString(),
          tx
        );
        inventoryTransactionId = BigInt(postRes.transactionId);
      }

      const hasAnyShortageOrDamage = preparedLines.some(
        (pl) =>
          toTransferDecimal(pl.quantityShortage).greaterThan(0) ||
          toTransferDecimal(pl.quantityReceivedDamaged).greaterThan(0)
      );

      // Create InventoryTransferReceipt & InventoryTransferReceiptItem records
      const createdReceipt = await tx.inventoryTransferReceipt.create({
        data: {
          transferId: transfer.id,
          dispatchId: targetDispatch.id,
          receiptNumber,
          receivedByEmployeeId,
          inventoryTransactionId,
          status: hasAnyShortageOrDamage ? 'EXCEPTION_PENDING' : 'RECEIVED',
          receivedAt: new Date(),
          notes: validated.notes ?? null,
          idempotencyKey: validated.idempotencyKey,
          items: {
            create: preparedLines.map((pl) => ({
              transferItemId: pl.transferItem.id,
              inventoryItemId: pl.inventoryItemId,
              destinationLocationId: pl.destinationLocationId,
              damagedLocationId: pl.damagedLocationId,
              batchId: pl.batchId,
              quantityReceivedGood: pl.quantityReceivedGood,
              quantityReceivedDamaged: pl.quantityReceivedDamaged,
              serialNumbersGood: pl.serialNumbersGood ?? undefined,
              damageReason: pl.damageReason,
              damagePhotoUrls: pl.damagePhotoUrls ?? undefined,
            })),
          },
        },
        include: {
          items: true,
          receivedBy: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
      });

      const createdExceptions = [];

      // Update cumulative quantities on InventoryTransferItem & auto-open exceptions
      for (const pl of preparedLines) {
        const nextGood = toTransferDecimal(
          pl.transferItem.quantityReceivedGood.toString()
        ).plus(toTransferDecimal(pl.quantityReceivedGood));
        const nextDamaged = toTransferDecimal(
          pl.transferItem.quantityReceivedDamaged.toString()
        ).plus(toTransferDecimal(pl.quantityReceivedDamaged));

        await tx.inventoryTransferItem.update({
          where: { id: pl.transferItem.id },
          data: {
            quantityReceivedGood: formatQty4(nextGood),
            quantityReceivedDamaged: formatQty4(nextDamaged),
          },
        });

        // Auto-open DAMAGED_GOODS exception when damaged > 0 (T060)
        if (toTransferDecimal(pl.quantityReceivedDamaged).greaterThan(0)) {
          const totalPhysical = toTransferDecimal(pl.quantityReceivedGood).plus(
            toTransferDecimal(pl.quantityReceivedDamaged)
          );
          const dmgExc = await transferExceptionService.createExceptionCase(
            {
              transferId: transfer.id,
              dispatchId: targetDispatch.id,
              receiptId: createdReceipt.id,
              transferItemId: pl.transferItem.id,
              category: 'DAMAGED_GOODS',
              quantityExpected: formatQty4(totalPhysical),
              quantityActual: pl.quantityReceivedGood,
              quantityDiscrepancy: pl.quantityReceivedDamaged,
              investigationNotes: pl.damageReason ?? 'Damaged goods segregated into quarantine on receipt',
              evidenceDocumentUrls: pl.damagePhotoUrls,
              actorEmployeeId: receivedByEmployeeId,
            },
            tx
          );
          createdExceptions.push(dmgExc);
        }

        // Auto-open SHORTAGE exception when shortage > 0 (T063)
        if (toTransferDecimal(pl.quantityShortage).greaterThan(0)) {
          const physicalReceived = toTransferDecimal(pl.quantityReceivedGood).plus(
            toTransferDecimal(pl.quantityReceivedDamaged)
          );
          const expectedForReceipt = physicalReceived.plus(
            toTransferDecimal(pl.quantityShortage)
          );
          const shortExc = await transferExceptionService.createExceptionCase(
            {
              transferId: transfer.id,
              dispatchId: targetDispatch.id,
              receiptId: createdReceipt.id,
              transferItemId: pl.transferItem.id,
              category: 'SHORTAGE',
              quantityExpected: formatQty4(expectedForReceipt),
              quantityActual: formatQty4(physicalReceived),
              quantityDiscrepancy: pl.quantityShortage,
              investigationNotes:
                validated.notes ??
                `Transit shortage of ${pl.quantityShortage} units detected on receipt ${receiptNumber}. Units remain in WH-TRANSIT-VIRTUAL pending investigation.`,
              actorEmployeeId: receivedByEmployeeId,
            },
            tx
          );
          createdExceptions.push(shortExc);
        }
      }

      // Update target dispatch status
      const allReceiptsForDispatch = await tx.inventoryTransferReceipt.findMany({
        where: { dispatchId: targetDispatch.id },
        include: { items: true },
      });

      const isDispatchFullyReceived = targetDispatch.items.every((dItem) => {
        const totalReceivedForDItem = allReceiptsForDispatch
          .flatMap((r) => r.items)
          .filter((ri) => ri.transferItemId === dItem.transferItemId)
          .reduce(
            (acc, ri) =>
              acc
                .plus(toTransferDecimal(ri.quantityReceivedGood.toString()))
                .plus(toTransferDecimal(ri.quantityReceivedDamaged.toString())),
            toTransferDecimal(0)
          );
        return totalReceivedForDItem.greaterThanOrEqualTo(
          toTransferDecimal(dItem.quantityDispatched.toString())
        );
      });

      await tx.inventoryTransferDispatch.update({
        where: { id: targetDispatch.id },
        data: {
          status: isDispatchFullyReceived ? 'FULLY_RECEIVED' : 'PARTIALLY_RECEIVED',
        },
      });

      // Evaluate parent transfer status
      const refreshedItems = await tx.inventoryTransferItem.findMany({
        where: { transferId: transfer.id },
      });

      const openShortageCount = await tx.inventoryTransferException.count({
        where: {
          transferId: transfer.id,
          category: 'SHORTAGE',
          status: { in: ['OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED'] },
        },
      });

      const anyRemainingToDispatch = refreshedItems.some((ti) =>
        toTransferDecimal(
          calculateRemainingToDispatch({
            quantityApproved: ti.quantityApproved.toString(),
            quantityDispatched: ti.quantityDispatched.toString(),
            quantityCancelled: ti.quantityCancelled.toString(),
          })
        ).greaterThan(0)
      );

      const anyOutstandingInTransit = refreshedItems.some((ti) =>
        toTransferDecimal(
          calculateOutstandingInTransit({
            quantityDispatched: ti.quantityDispatched.toString(),
            quantityReceivedGood: ti.quantityReceivedGood.toString(),
            quantityReceivedDamaged: ti.quantityReceivedDamaged.toString(),
            quantityReconciledLoss: ti.quantityReconciledLoss.toString(),
          })
        ).greaterThan(0)
      );

      let nextTransferStatus:
        | 'UNDER_INVESTIGATION'
        | 'PARTIALLY_RECEIVED'
        | 'COMPLETED' = 'PARTIALLY_RECEIVED';

      if (openShortageCount > 0) {
        nextTransferStatus = 'UNDER_INVESTIGATION';
      } else if (!anyRemainingToDispatch && !anyOutstandingInTransit) {
        nextTransferStatus = 'COMPLETED';
      } else {
        nextTransferStatus = 'PARTIALLY_RECEIVED';
      }

      const updatedTransfer = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: nextTransferStatus,
          ...(nextTransferStatus === 'COMPLETED' ? { completedAt: new Date() } : {}),
        },
        include: {
          items: true,
          exceptions: true,
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: transfer.status as any,
          toStatus: nextTransferStatus as any,
          action: 'POST_RECEIPT',
          actorEmployeeId: receivedByEmployeeId,
          comments:
            validated.notes ??
            `Posted destination receipt ${receiptNumber} (${preparedLines.length} lines)`,
          metadata: {
            receiptId: createdReceipt.id.toString(),
            receiptNumber,
            dispatchId: targetDispatch.id.toString(),
            inventoryTransactionId: inventoryTransactionId?.toString() ?? null,
            exceptionsCreated: createdExceptions.map((e) => e.exceptionNumber),
          },
        },
        tx
      );

      return {
        receipt: createdReceipt,
        transfer: updatedTransfer,
        exceptions: createdExceptions,
        inventoryTransactionId: inventoryTransactionId?.toString() ?? null,
        idempotentReplay: false,
      };
    };

    if (externalTx) {
      return await executeReceipt(externalTx);
    }

    return await prisma.$transaction(executeReceipt);
  }

  /**
   * Lists all receipts for a transfer.
   */
  async listReceiptsByTransfer(companyId: string | bigint, transferId: string | bigint) {
    const compId = BigInt(companyId);
    const tId = BigInt(transferId);

    return await prisma.inventoryTransferReceipt.findMany({
      where: {
        transferId: tId,
        transfer: { companyId: compId },
      },
      include: {
        receivedBy: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        dispatch: {
          select: { id: true, dispatchNumber: true, carrierName: true },
        },
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            destinationLocation: { select: { id: true, locationCode: true, name: true } },
            damagedLocation: { select: { id: true, locationCode: true, name: true } },
            batch: { select: { id: true, batchNumber: true } },
          },
        },
      },
      orderBy: { id: 'desc' },
    });
  }
}

export const transferReceivingService = new TransferReceivingService();

