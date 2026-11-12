/**
 * Transfer Cancellation & Reservation Release Service
 * Feature: 011-inventory-transfers (US2: T024)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import {
  CancelTransferRequestSchema,
  type CancelTransferRequestInput,
} from '../schemas/transfer-request.schema';
import { transferReservationService } from './transfer-reservation.service';
import { transferAuditService } from './transfer-audit.service';
import { toTransferDecimal } from '../utils/transfer-math';

const CANCELLABLE_STATUSES = new Set([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PARTIALLY_PICKED',
  'PICKED',
]);

export class TransferCancellationService {
  /**
   * Cancels an un-dispatched transfer and atomically releases any active source warehouse reservations.
   */
  async cancelTransfer(
    input: CancelTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CancelTransferRequestSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);

    const executeCancel = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: true,
          dispatches: { select: { id: true, dispatchNumber: true } },
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (transfer.status === 'CANCELLED') {
        return transfer;
      }

      const hasDispatchedQty = transfer.items.some((i) =>
        toTransferDecimal(i.quantityDispatched.toString()).greaterThan(0)
      );

      if (
        !CANCELLABLE_STATUSES.has(transfer.status) ||
        transfer.dispatches.length > 0 ||
        hasDispatchedQty
      ) {
        throw new Error(
          `Cannot cancel transfer ${transfer.transferNumber} in ${transfer.status} state because stock has already been dispatched or transfer is finalized.`
        );
      }

      const previousStatus = transfer.status;

      // Release all active stock reservations at the source warehouse
      await transferReservationService.releaseAllForTransfer(
        transfer.id,
        `Transfer ${transfer.transferNumber} cancelled: ${validated.cancellationReason}`,
        actorEmployeeId,
        tx
      );

      // Cancel any open picking tasks
      await tx.inventoryTransferPicking.updateMany({
        where: {
          transferId: transfer.id,
          status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
        },
        data: {
          status: 'CANCELLED',
        },
      });

      // Mark line items as cancelled
      for (const item of transfer.items) {
        await tx.inventoryTransferItem.update({
          where: { id: item.id },
          data: {
            quantityCancelled: item.quantityRequested,
          },
        });
      }

      // Transition transfer status to CANCELLED
      const updated = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: validated.cancellationReason,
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
          fromStatus: previousStatus as any,
          toStatus: 'CANCELLED',
          action: 'CANCEL',
          actorEmployeeId,
          comments: validated.cancellationReason,
          metadata: {
            reason: validated.cancellationReason,
          },
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeCancel(externalTx);
    }

    return await prisma.$transaction(executeCancel);
  }
}

export const transferCancellationService = new TransferCancellationService();

