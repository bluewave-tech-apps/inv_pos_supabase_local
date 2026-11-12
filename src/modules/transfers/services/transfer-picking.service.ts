/**
 * Warehouse Transfer Picking Service (Barcode, Batch Expiry & Serial Verification)
 * Feature: 011-inventory-transfers (US3: T029)
 *
 * Records physical staging and verification at the source warehouse without
 * prematurely deducting stock_balances.quantity_on_hand.
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import {
  CreatePickingSlipSchema,
  ScanPickingItemSchema,
  CompletePickingSlipSchema,
  type CreatePickingSlipInput,
  type ScanPickingItemInput,
  type CompletePickingSlipInput,
} from '../schemas/transfer-picking.schema';
import { transferAuditService } from './transfer-audit.service';
import { toTransferDecimal, formatQty4 } from '../utils/transfer-math';

const PICKABLE_TRANSFER_STATUSES = new Set([
  'APPROVED',
  'PARTIALLY_PICKED',
  'PICKED',
  'PARTIALLY_DISPATCHED',
]);

export class TransferPickingService {
  private generatePickingNumber(): string {
    const year = new Date().getFullYear();
    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `PCK-${year}-${stamp}${rand}`;
  }

  /**
   * Creates a picking slip for an approved transfer request and assigns a warehouse picker.
   */
  async createPickingSlip(
    input: CreatePickingSlipInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CreatePickingSlipSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const transferId = BigInt(validated.transferId);
    const assignedPickerId = BigInt(validated.assignedPickerEmployeeId);
    const actorId = validated.actorEmployeeId
      ? BigInt(validated.actorEmployeeId)
      : assignedPickerId;

    const executeCreate = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: {
            orderBy: { id: 'asc' },
          },
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (!PICKABLE_TRANSFER_STATUSES.has(transfer.status)) {
        throw new Error(
          `Cannot create picking slip for transfer ${transfer.transferNumber} in ${transfer.status} status.`
        );
      }

      // Determine remaining unpicked quantities per transfer line
      const pickingLinePayloads: Array<{
        transferItemId: bigint;
        inventoryItemId: bigint;
        locationId: bigint | null;
        batchId: bigint | null;
        quantityToPick: string;
      }> = [];

      for (const item of transfer.items) {
        const approved = toTransferDecimal(item.quantityApproved.toString());
        const picked = toTransferDecimal(item.quantityPicked.toString());
        const cancelled = toTransferDecimal(item.quantityCancelled.toString());
        const remainingToPick = approved.minus(picked).minus(cancelled);

        if (remainingToPick.greaterThan(0)) {
          // Suggest bin location / batch from source warehouse available stock balance (FEFO/FIFO)
          const suggestedBalance = await tx.stockBalance.findFirst({
            where: {
              companyId,
              warehouseId: transfer.sourceWarehouseId,
              inventoryItemId: item.inventoryItemId,
              stockStatus: 'AVAILABLE',
              quantityOnHand: { gt: 0 },
            },
            orderBy: { id: 'asc' },
          });

          pickingLinePayloads.push({
            transferItemId: item.id,
            inventoryItemId: item.inventoryItemId,
            locationId: suggestedBalance?.locationId ?? null,
            batchId: suggestedBalance?.batchId ?? null,
            quantityToPick: formatQty4(remainingToPick),
          });
        }
      }

      if (pickingLinePayloads.length === 0) {
        throw new Error(
          `All approved quantities for transfer ${transfer.transferNumber} have already been picked.`
        );
      }

      const pickingNumber = this.generatePickingNumber();

      const picking = await tx.inventoryTransferPicking.create({
        data: {
          transferId: transfer.id,
          pickingNumber,
          assignedPickerEmployeeId: assignedPickerId,
          status: 'ASSIGNED',
          notes: validated.notes ?? null,
          items: {
            create: pickingLinePayloads.map((p) => ({
              transferItemId: p.transferItemId,
              inventoryItemId: p.inventoryItemId,
              locationId: p.locationId,
              batchId: p.batchId,
              quantityToPick: p.quantityToPick,
              quantityPicked: '0.0000',
            })),
          },
        },
        include: {
          assignedPicker: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          items: {
            include: {
              inventoryItem: {
                select: {
                  id: true,
                  inventoryCode: true,
                  trackingPolicy: true,
                  productVariant: {
                    select: { id: true, sku: true, variantName: true },
                  },
                },
              },
              location: { select: { id: true, locationCode: true, name: true } },
              batch: { select: { id: true, batchNumber: true, expiryDate: true } },
            },
          },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: transfer.status as any,
          toStatus: transfer.status as any,
          action: 'CREATE_PICKING_SLIP',
          actorEmployeeId: actorId,
          comments: `Created picking slip ${pickingNumber}`,
          metadata: {
            pickingId: picking.id.toString(),
            pickingNumber,
            assignedPickerEmployeeId: assignedPickerId.toString(),
          },
        },
        tx
      );

      return picking;
    };

    if (externalTx) {
      return await executeCreate(externalTx);
    }

    return await prisma.$transaction(executeCreate);
  }

  /**
   * Scans and verifies a picking line item:
   * - Validates barcode against InventoryCode, Variant SKU, Product Primary SKU, or ProductBarcode
   * - Validates batch existence, ACTIVE status, non-expired date, and source warehouse stock
   * - Validates serial numbers uniqueness, count, and IN_STOCK/REGISTERED/RESERVED availability
   */
  async scanPickingItem(
    input: ScanPickingItemInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = ScanPickingItemSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const pickingId = BigInt(validated.pickingId);
    const pickingItemId = BigInt(validated.pickingItemId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);
    const qtyPickedDec = toTransferDecimal(validated.quantityPicked);

    const executeScan = async (tx: Prisma.TransactionClient) => {
      const picking = await tx.inventoryTransferPicking.findUnique({
        where: { id: pickingId },
        include: {
          transfer: true,
        },
      });

      if (!picking || picking.transfer.companyId !== companyId) {
        throw new Error(`Picking slip #${pickingId.toString()} not found.`);
      }

      if (picking.status === 'COMPLETED' || picking.status === 'CANCELLED') {
        throw new Error(
          `Cannot scan items on picking slip ${picking.pickingNumber} in ${picking.status} state.`
        );
      }

      const pickingItem = await tx.inventoryTransferPickingItem.findFirst({
        where: { id: pickingItemId, pickingId: picking.id },
        include: {
          inventoryItem: {
            include: {
              trackingPolicy: true,
              productVariant: {
                include: {
                  product: {
                    include: {
                      barcodes: { where: { isActive: true } },
                    },
                  },
                  barcodes: { where: { isActive: true } },
                },
              },
            },
          },
        },
      });

      if (!pickingItem) {
        throw new Error(`Picking line #${pickingItemId.toString()} not found.`);
      }

      const qtyToPickDec = toTransferDecimal(pickingItem.quantityToPick.toString());
      if (qtyPickedDec.greaterThan(qtyToPickDec)) {
        throw new Error(
          `Picked quantity (${qtyPickedDec.toFixed(4)}) cannot exceed quantity to pick (${qtyToPickDec.toFixed(4)}).`
        );
      }

      const invItem = pickingItem.inventoryItem;

      // 1. Barcode Validation
      if (validated.barcodeScanned) {
        const scanned = validated.barcodeScanned.trim();
        const validCodes = new Set<string>([
          invItem.inventoryCode,
          invItem.productVariant.sku,
          invItem.productVariant.variantCode,
          invItem.productVariant.product.primarySku,
          invItem.productVariant.product.productCode,
          ...invItem.productVariant.barcodes.map((b) => b.barcode),
          ...invItem.productVariant.product.barcodes.map((b) => b.barcode),
        ]);

        if (!validCodes.has(scanned)) {
          throw new Error(
            `Barcode mismatch: Scanned barcode "${scanned}" does not match item ${invItem.inventoryCode} (${invItem.productVariant.sku}).`
          );
        }
      }

      // 2. Batch Validation
      const isBatchTracked = invItem.trackingPolicy?.isBatchTracked ?? false;
      const effectiveBatchId = validated.batchId
        ? BigInt(validated.batchId)
        : pickingItem.batchId;

      if (isBatchTracked && qtyPickedDec.greaterThan(0) && !effectiveBatchId) {
        throw new Error(
          `Batch selection is required for batch-tracked item ${invItem.inventoryCode}.`
        );
      }

      if (effectiveBatchId) {
        const batch = await tx.inventoryBatch.findFirst({
          where: {
            id: effectiveBatchId,
            companyId,
            inventoryItemId: invItem.id,
          },
        });

        if (!batch) {
          throw new Error(
            `Batch #${effectiveBatchId.toString()} not found for item ${invItem.inventoryCode}.`
          );
        }

        if (batch.status !== 'ACTIVE') {
          throw new Error(
            `Batch ${batch.batchNumber} is in ${batch.status} status and cannot be picked for transfer.`
          );
        }

        if (batch.expiryDate && batch.expiryDate.getTime() < Date.now()) {
          throw new Error(
            `Batch ${batch.batchNumber} is expired (${batch.expiryDate.toISOString().slice(0, 10)}) and cannot be picked.`
          );
        }

        // Verify source warehouse has sufficient physical stock on hand for this batch
        const batchBalances = await tx.stockBalance.findMany({
          where: {
            companyId,
            warehouseId: picking.transfer.sourceWarehouseId,
            inventoryItemId: invItem.id,
            batchId: batch.id,
            stockStatus: 'AVAILABLE',
          },
        });

        const totalBatchOnHand = batchBalances.reduce(
          (acc, b) => acc.plus(toTransferDecimal(b.quantityOnHand.toString())),
          toTransferDecimal(0)
        );

        if (qtyPickedDec.greaterThan(totalBatchOnHand)) {
          throw new Error(
            `Insufficient stock in batch ${batch.batchNumber} at source warehouse: requested ${qtyPickedDec.toFixed(4)}, on hand ${totalBatchOnHand.toFixed(4)}.`
          );
        }
      }

      // 3. Serial Number Validation
      const isSerialTracked = invItem.trackingPolicy?.isSerialTracked ?? false;
      const serials = validated.serialNumbers ?? null;

      if (isSerialTracked && qtyPickedDec.greaterThan(0)) {
        if (!serials || serials.length === 0) {
          throw new Error(
            `Serial numbers must be scanned for serial-tracked item ${invItem.inventoryCode}.`
          );
        }
      }

      if (serials && serials.length > 0) {
        const uniqueSerials = new Set(serials);
        if (uniqueSerials.size !== serials.length) {
          throw new Error('Duplicate serial numbers detected in picking scan.');
        }

        if (!qtyPickedDec.equals(serials.length)) {
          throw new Error(
            `Serial count mismatch: ${serials.length} serial numbers scanned, but picked quantity is ${qtyPickedDec.toFixed(4)}.`
          );
        }

        const dbSerials = await tx.inventorySerialNumber.findMany({
          where: {
            companyId,
            inventoryItemId: invItem.id,
            serialNumber: { in: serials },
          },
        });

        if (dbSerials.length !== serials.length) {
          const foundSet = new Set(dbSerials.map((s) => s.serialNumber));
          const missing = serials.filter((s) => !foundSet.has(s));
          throw new Error(
            `Unrecognized serial number(s) for item ${invItem.inventoryCode}: ${missing.join(', ')}`
          );
        }

        const invalidSerial = dbSerials.find(
          (s) =>
            s.status !== 'IN_STOCK' &&
            s.status !== 'REGISTERED' &&
            s.status !== 'RESERVED'
        );
        if (invalidSerial) {
          throw new Error(
            `Serial number ${invalidSerial.serialNumber} is in ${invalidSerial.status} status and is not available for picking.`
          );
        }

        if (effectiveBatchId) {
          const wrongBatchSerial = dbSerials.find(
            (s) => s.batchId !== null && s.batchId !== effectiveBatchId
          );
          if (wrongBatchSerial) {
            throw new Error(
              `Serial number ${wrongBatchSerial.serialNumber} belongs to a different batch.`
            );
          }
        }

        // Update lastScannedByEmployeeId on scanned serials
        await tx.inventorySerialNumber.updateMany({
          where: {
            id: { in: dbSerials.map((s) => s.id) },
          },
          data: {
            lastScannedByEmployeeId: actorEmployeeId,
          },
        });
      }

      // Transition picking slip to IN_PROGRESS if currently ASSIGNED
      if (picking.status === 'ASSIGNED') {
        await tx.inventoryTransferPicking.update({
          where: { id: picking.id },
          data: {
            status: 'IN_PROGRESS',
            startedAt: picking.startedAt ?? new Date(),
          },
        });
      }

      const updatedItem = await tx.inventoryTransferPickingItem.update({
        where: { id: pickingItem.id },
        data: {
          quantityPicked: formatQty4(qtyPickedDec),
          ...(validated.barcodeScanned !== undefined && {
            barcodeScanned: validated.barcodeScanned,
          }),
          ...(validated.locationId !== undefined && {
            locationId: validated.locationId ? BigInt(validated.locationId) : null,
          }),
          ...(effectiveBatchId !== undefined && {
            batchId: effectiveBatchId ?? null,
          }),
          ...(serials !== null && {
            serialNumbers: serials,
          }),
        },
        include: {
          inventoryItem: { select: { id: true, inventoryCode: true } },
          location: { select: { id: true, locationCode: true, name: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
        },
      });

      return updatedItem;
    };

    if (externalTx) {
      return await executeScan(externalTx);
    }

    return await prisma.$transaction(executeScan);
  }

  /**
   * Completes a picking session, updates cumulative quantityPicked on transfer items,
   * and transitions the transfer to PARTIALLY_PICKED or PICKED without deducting stock_balances.
   */
  async completePickingSlip(
    input: CompletePickingSlipInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CompletePickingSlipSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const pickingId = BigInt(validated.pickingId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);

    const executeComplete = async (tx: Prisma.TransactionClient) => {
      const picking = await tx.inventoryTransferPicking.findUnique({
        where: { id: pickingId },
        include: {
          transfer: {
            include: { items: true },
          },
          items: true,
        },
      });

      if (!picking || picking.transfer.companyId !== companyId) {
        throw new Error(`Picking slip #${pickingId.toString()} not found.`);
      }

      if (picking.status === 'COMPLETED') {
        return picking;
      }

      if (picking.status === 'CANCELLED') {
        throw new Error(`Cannot complete cancelled picking slip ${picking.pickingNumber}.`);
      }

      const totalPickedInSession = picking.items.reduce(
        (acc, i) => acc.plus(toTransferDecimal(i.quantityPicked.toString())),
        toTransferDecimal(0)
      );

      if (totalPickedInSession.lessThanOrEqualTo(0)) {
        throw new Error(
          `Cannot complete picking slip ${picking.pickingNumber} with zero picked quantity.`
        );
      }

      // Mark picking slip COMPLETED
      const completedPicking = await tx.inventoryTransferPicking.update({
        where: { id: picking.id },
        data: {
          status: 'COMPLETED',
          startedAt: picking.startedAt ?? new Date(),
          completedAt: new Date(),
          ...(validated.notes && { notes: validated.notes }),
        },
        include: {
          items: true,
        },
      });

      // Increment cumulative quantityPicked on parent InventoryTransferItem rows
      for (const pItem of picking.items) {
        const sessionQty = toTransferDecimal(pItem.quantityPicked.toString());
        if (sessionQty.greaterThan(0)) {
          const parentItem = picking.transfer.items.find(
            (ti) => ti.id === pItem.transferItemId
          );
          if (parentItem) {
            const currentPicked = toTransferDecimal(parentItem.quantityPicked.toString());
            const approved = toTransferDecimal(parentItem.quantityApproved.toString());
            const nextPicked = currentPicked.plus(sessionQty);

            if (nextPicked.greaterThan(approved)) {
              throw new Error(
                `Cumulative picked quantity (${nextPicked.toFixed(4)}) would exceed approved quantity (${approved.toFixed(4)}).`
              );
            }

            await tx.inventoryTransferItem.update({
              where: { id: parentItem.id },
              data: {
                quantityPicked: formatQty4(nextPicked),
              },
            });
          }
        }
      }

      // Re-evaluate transfer status
      const updatedTransferItems = await tx.inventoryTransferItem.findMany({
        where: { transferId: picking.transferId },
      });

      const allFullyPicked = updatedTransferItems.every((i) => {
        const approved = toTransferDecimal(i.quantityApproved.toString()).minus(
          toTransferDecimal(i.quantityCancelled.toString())
        );
        const picked = toTransferDecimal(i.quantityPicked.toString());
        return picked.greaterThanOrEqualTo(approved);
      });

      let nextTransferStatus = picking.transfer.status;
      if (
        picking.transfer.status === 'APPROVED' ||
        picking.transfer.status === 'PARTIALLY_PICKED' ||
        picking.transfer.status === 'PICKED'
      ) {
        nextTransferStatus = allFullyPicked ? 'PICKED' : 'PARTIALLY_PICKED';
      }

      const updatedTransfer = await tx.inventoryTransfer.update({
        where: { id: picking.transferId },
        data: {
          status: nextTransferStatus,
        },
        include: {
          items: true,
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: picking.transferId,
          fromStatus: picking.transfer.status as any,
          toStatus: nextTransferStatus as any,
          action: 'COMPLETE_PICKING',
          actorEmployeeId,
          comments:
            validated.notes ??
            `Completed picking slip ${picking.pickingNumber} (${totalPickedInSession.toFixed(4)} units staged)`,
          metadata: {
            pickingId: picking.id.toString(),
            pickingNumber: picking.pickingNumber,
            totalPickedQuantity: formatQty4(totalPickedInSession),
          },
        },
        tx
      );

      return {
        picking: completedPicking,
        transfer: updatedTransfer,
      };
    };

    if (externalTx) {
      return await executeComplete(externalTx);
    }

    return await prisma.$transaction(executeComplete);
  }

  /**
   * Lists picking slips for a transfer.
   */
  async listPickingsByTransfer(companyId: string | bigint, transferId: string | bigint) {
    const compId = BigInt(companyId);
    const tId = BigInt(transferId);

    return await prisma.inventoryTransferPicking.findMany({
      where: {
        transferId: tId,
        transfer: { companyId: compId },
      },
      include: {
        assignedPicker: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        items: {
          include: {
            inventoryItem: {
              select: {
                id: true,
                inventoryCode: true,
                trackingPolicy: true,
                productVariant: { select: { id: true, sku: true, variantName: true } },
              },
            },
            location: { select: { id: true, locationCode: true, name: true } },
            batch: { select: { id: true, batchNumber: true, expiryDate: true } },
          },
        },
      },
      orderBy: { id: 'desc' },
    });
  }
}

export const transferPickingService = new TransferPickingService();

