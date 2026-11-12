/**
 * Transfer Discrepancy Reconciliation & Compensating Adjustment Service
 * Feature: 011-inventory-transfers (US9: T064)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import {
  ResolveExceptionSchema,
  type ResolveExceptionInput,
} from '../schemas/transfer-exception.schema';
import { transferSettingsService } from './transfer-settings.service';
import { transferAuditService } from './transfer-audit.service';
import {
  toTransferDecimal,
  formatQty4,
  formatCost4,
  calculateOutstandingInTransit,
  calculateRemainingToDispatch,
} from '../utils/transfer-math';

export class TransferReconciliationService {
  private stockPostingEngine = new StockPostingEngine();

  /**
   * Resolves an open or proposed transfer exception with strict Separation of Duties:
   * - The controller approving the resolution (resolvedByEmployeeId) MUST NOT be the assigned investigator.
   * - For SHORTAGE exceptions, executes the compensating StockPostingEngine movement out of
   *   the Singleton Virtual Transit Warehouse (IN_TRANSIT) so zero unapproved stock ever remains stranded.
   * - Transitions the parent transfer to COMPLETED once all items and exceptions are settled.
   */
  async resolveException(
    input: ResolveExceptionInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = ResolveExceptionSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const exceptionId = BigInt(validated.exceptionId);
    const resolvedByEmployeeId = BigInt(validated.resolvedByEmployeeId);

    const executeReconciliation = async (tx: Prisma.TransactionClient) => {
      const exc = await tx.inventoryTransferException.findFirst({
        where: {
          id: exceptionId,
          transfer: { companyId },
        },
        include: {
          transfer: {
            include: {
              items: true,
            },
          },
          transferItem: true,
        },
      });

      if (!exc) {
        throw new Error(`Transfer exception #${exceptionId.toString()} not found.`);
      }

      if (exc.status === 'RESOLVED' || exc.status === 'CLOSED') {
        return {
          exception: exc,
          transfer: exc.transfer,
          adjustmentTransactionId: exc.adjustmentTransactionId?.toString() ?? null,
          idempotentReplay: true,
        };
      }

      // Enforce Separation of Duties: Controller resolving the investigation cannot be the investigator
      if (
        exc.assignedInvestigatorEmployeeId &&
        exc.assignedInvestigatorEmployeeId === resolvedByEmployeeId
      ) {
        throw new Error(
          `Separation of Duties violation: Controller (#${resolvedByEmployeeId.toString()}) cannot approve and resolve an investigation they conducted themselves.`
        );
      }

      if (!validated.approveResolution) {
        const rejectedExc = await tx.inventoryTransferException.update({
          where: { id: exc.id },
          data: {
            status: 'UNDER_INVESTIGATION',
            resolutionNotes:
              validated.resolutionNotes ?? 'Proposed resolution rejected by controller; returned for further investigation.',
          },
        });

        await transferAuditService.recordStatusChange(
          {
            transferId: exc.transferId,
            fromStatus: exc.transfer.status as any,
            toStatus: exc.transfer.status as any,
            action: 'REJECT_EXCEPTION_RESOLUTION',
            actorEmployeeId: resolvedByEmployeeId,
            comments: validated.resolutionNotes ?? `Rejected proposed resolution for ${exc.exceptionNumber}`,
            metadata: {
              exceptionId: exc.id.toString(),
              exceptionNumber: exc.exceptionNumber,
            },
          },
          tx
        );

        return {
          exception: rejectedExc,
          transfer: exc.transfer,
          adjustmentTransactionId: null,
          idempotentReplay: false,
        };
      }

      const finalResolution =
        validated.resolution ?? exc.proposedResolution ?? 'CONFIRMED_CARRIER_LOSS';

      const settings = await transferSettingsService.getOrCreateSettings(companyId, tx);
      const transitWarehouseId = BigInt(settings.transitWarehouseId);

      let adjustmentTransactionId: bigint | null = null;
      const discrepancyQty = formatQty4(exc.quantityDiscrepancy.toString());
      const unitCost = formatCost4(exc.transferItem.unitCost?.toString() ?? '0.0000');

      if (
        exc.category === 'SHORTAGE' &&
        toTransferDecimal(discrepancyQty).greaterThan(0)
      ) {
        // Resolve batchId in Virtual Transit Warehouse IN_TRANSIT balance if batch-tracked
        let resolvedBatchId: bigint | null = null;
        if (exc.dispatchId) {
          const dItem = await tx.inventoryTransferDispatchItem.findFirst({
            where: {
              dispatchId: exc.dispatchId,
              transferItemId: exc.transferItemId,
            },
          });
          if (dItem?.batchId) {
            resolvedBatchId = dItem.batchId;
          }
        }

        if (!resolvedBatchId) {
          const transitBalance = await tx.stockBalance.findFirst({
            where: {
              companyId,
              warehouseId: transitWarehouseId,
              inventoryItemId: exc.transferItem.inventoryItemId,
              stockStatus: 'IN_TRANSIT',
              quantityOnHand: { gte: discrepancyQty },
            },
            orderBy: { quantityOnHand: 'desc' },
          });
          if (transitBalance) {
            resolvedBatchId = transitBalance.batchId;
          }
        }

        const idempKey =
          validated.idempotencyKey ?? `TRF-EXC-RES-${exc.exceptionNumber}`;

        if (
          finalResolution === 'LATE_DELIVERY_LOCATED' ||
          finalResolution === 'RECEIVING_COUNT_ERROR'
        ) {
          // Move from Virtual Transit Warehouse (IN_TRANSIT) into Destination Warehouse (AVAILABLE)
          const postRes = await this.stockPostingEngine.postTransaction(
            {
              companyId: companyId.toString(),
              warehouseId: transitWarehouseId.toString(),
              destinationWarehouseId: exc.transfer.destinationWarehouseId.toString(),
              transactionType: 'TRANSFER_RECEIPT',
              referenceType: 'INVENTORY_TRANSFER_EXCEPTION',
              referenceId: exc.exceptionNumber,
              notes: `Late delivery / count error reconciliation for ${exc.exceptionNumber} (${finalResolution})`,
              idempotencyKey: idempKey,
              lines: [
                {
                  inventoryItemId: exc.transferItem.inventoryItemId.toString(),
                  warehouseId: transitWarehouseId.toString(),
                  batchId: resolvedBatchId ? resolvedBatchId.toString() : null,
                  stockStatus: 'IN_TRANSIT',
                  quantity: discrepancyQty,
                  direction: 'OUT',
                  unitCost,
                  notes: `Clear in-transit shortage ${exc.exceptionNumber}`,
                },
                {
                  inventoryItemId: exc.transferItem.inventoryItemId.toString(),
                  warehouseId: exc.transfer.destinationWarehouseId.toString(),
                  batchId: resolvedBatchId ? resolvedBatchId.toString() : null,
                  stockStatus: 'AVAILABLE',
                  quantity: discrepancyQty,
                  direction: 'IN',
                  unitCost,
                  notes: `Receive located shortage ${exc.exceptionNumber}`,
                },
              ],
            },
            resolvedByEmployeeId.toString(),
            tx
          );
          adjustmentTransactionId = BigInt(postRes.transactionId);

          const nextGood = toTransferDecimal(
            exc.transferItem.quantityReceivedGood.toString()
          ).plus(toTransferDecimal(discrepancyQty));

          await tx.inventoryTransferItem.update({
            where: { id: exc.transferItem.id },
            data: {
              quantityReceivedGood: formatQty4(nextGood),
            },
          });
        } else if (finalResolution === 'RETURN_TO_SOURCE') {
          // Return from Virtual Transit Warehouse (IN_TRANSIT) back to Source Warehouse (AVAILABLE)
          const postRes = await this.stockPostingEngine.postTransaction(
            {
              companyId: companyId.toString(),
              warehouseId: transitWarehouseId.toString(),
              destinationWarehouseId: exc.transfer.sourceWarehouseId.toString(),
              transactionType: 'TRANSFER_RECEIPT',
              referenceType: 'INVENTORY_TRANSFER_EXCEPTION',
              referenceId: exc.exceptionNumber,
              notes: `Return to source reconciliation for ${exc.exceptionNumber}`,
              idempotencyKey: idempKey,
              lines: [
                {
                  inventoryItemId: exc.transferItem.inventoryItemId.toString(),
                  warehouseId: transitWarehouseId.toString(),
                  batchId: resolvedBatchId ? resolvedBatchId.toString() : null,
                  stockStatus: 'IN_TRANSIT',
                  quantity: discrepancyQty,
                  direction: 'OUT',
                  unitCost,
                  notes: `Return in-transit shortage ${exc.exceptionNumber} to source`,
                },
                {
                  inventoryItemId: exc.transferItem.inventoryItemId.toString(),
                  warehouseId: exc.transfer.sourceWarehouseId.toString(),
                  batchId: resolvedBatchId ? resolvedBatchId.toString() : null,
                  stockStatus: 'AVAILABLE',
                  quantity: discrepancyQty,
                  direction: 'IN',
                  unitCost,
                  notes: `Restock returned transit discrepancy ${exc.exceptionNumber}`,
                },
              ],
            },
            resolvedByEmployeeId.toString(),
            tx
          );
          adjustmentTransactionId = BigInt(postRes.transactionId);

          const nextReconciled = toTransferDecimal(
            exc.transferItem.quantityReconciledLoss.toString()
          ).plus(toTransferDecimal(discrepancyQty));

          await tx.inventoryTransferItem.update({
            where: { id: exc.transferItem.id },
            data: {
              quantityReconciledLoss: formatQty4(nextReconciled),
            },
          });
        } else {
          // CONFIRMED_CARRIER_LOSS, CONFIRMED_TRANSIT_THEFT, INVENTORY_WRITE_OFF:
          // Post compensating STOCK_ADJUSTMENT OUT from Virtual Transit Warehouse (IN_TRANSIT)
          const postRes = await this.stockPostingEngine.postTransaction(
            {
              companyId: companyId.toString(),
              warehouseId: transitWarehouseId.toString(),
              transactionType: 'STOCK_ADJUSTMENT',
              referenceType: 'INVENTORY_TRANSFER_EXCEPTION',
              referenceId: exc.exceptionNumber,
              notes: `Compensating transit loss write-off (${finalResolution}) for ${exc.exceptionNumber}`,
              idempotencyKey: idempKey,
              lines: [
                {
                  inventoryItemId: exc.transferItem.inventoryItemId.toString(),
                  warehouseId: transitWarehouseId.toString(),
                  batchId: resolvedBatchId ? resolvedBatchId.toString() : null,
                  stockStatus: 'IN_TRANSIT',
                  quantity: discrepancyQty,
                  direction: 'OUT',
                  unitCost,
                  notes: `Approved transit shortage write-off (${finalResolution})`,
                },
              ],
            },
            resolvedByEmployeeId.toString(),
            tx
          );
          adjustmentTransactionId = BigInt(postRes.transactionId);

          const nextLoss = toTransferDecimal(
            exc.transferItem.quantityReconciledLoss.toString()
          ).plus(toTransferDecimal(discrepancyQty));

          await tx.inventoryTransferItem.update({
            where: { id: exc.transferItem.id },
            data: {
              quantityReconciledLoss: formatQty4(nextLoss),
            },
          });
        }
      }

      const resolvedException = await tx.inventoryTransferException.update({
        where: { id: exc.id },
        data: {
          proposedResolution: finalResolution,
          resolutionNotes: validated.resolutionNotes ?? exc.resolutionNotes,
          resolvedByEmployeeId,
          resolvedAt: new Date(),
          adjustmentTransactionId,
          status: 'RESOLVED',
        },
        include: {
          assignedInvestigator: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          resolvedBy: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          adjustmentTransaction: true,
        },
      });

      if (exc.receiptId) {
        const otherOpenOnReceipt = await tx.inventoryTransferException.count({
          where: {
            receiptId: exc.receiptId,
            status: { in: ['OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED'] },
          },
        });
        if (otherOpenOnReceipt === 0) {
          await tx.inventoryTransferReceipt.update({
            where: { id: exc.receiptId },
            data: { status: 'RECONCILED' },
          });
        }
      }

      if (exc.dispatchId) {
        const dispatch = await tx.inventoryTransferDispatch.findUnique({
          where: { id: exc.dispatchId },
          include: { items: true },
        });
        if (dispatch) {
          const refreshedTransferItems = await tx.inventoryTransferItem.findMany({
            where: { transferId: exc.transferId },
          });
          const allTransitAccounted = refreshedTransferItems.every((ti) =>
            toTransferDecimal(
              calculateOutstandingInTransit({
                quantityDispatched: ti.quantityDispatched.toString(),
                quantityReceivedGood: ti.quantityReceivedGood.toString(),
                quantityReceivedDamaged: ti.quantityReceivedDamaged.toString(),
                quantityReconciledLoss: ti.quantityReconciledLoss.toString(),
              })
            ).lessThanOrEqualTo(0)
          );
          if (allTransitAccounted) {
            await tx.inventoryTransferDispatch.update({
              where: { id: dispatch.id },
              data: { status: 'FULLY_RECEIVED' },
            });
          }
        }
      }

      // Re-evaluate parent transfer status
      const remainingOpenShortages = await tx.inventoryTransferException.count({
        where: {
          transferId: exc.transferId,
          category: 'SHORTAGE',
          status: { in: ['OPEN', 'UNDER_INVESTIGATION', 'RESOLUTION_PROPOSED'] },
        },
      });

      const updatedItems = await tx.inventoryTransferItem.findMany({
        where: { transferId: exc.transferId },
      });

      const anyRemainingToDispatch = updatedItems.some((ti) =>
        toTransferDecimal(
          calculateRemainingToDispatch({
            quantityApproved: ti.quantityApproved.toString(),
            quantityDispatched: ti.quantityDispatched.toString(),
            quantityCancelled: ti.quantityCancelled.toString(),
          })
        ).greaterThan(0)
      );

      const anyOutstandingInTransit = updatedItems.some((ti) =>
        toTransferDecimal(
          calculateOutstandingInTransit({
            quantityDispatched: ti.quantityDispatched.toString(),
            quantityReceivedGood: ti.quantityReceivedGood.toString(),
            quantityReceivedDamaged: ti.quantityReceivedDamaged.toString(),
            quantityReconciledLoss: ti.quantityReconciledLoss.toString(),
          })
        ).greaterThan(0)
      );

      let nextTransferStatus = exc.transfer.status;
      if (remainingOpenShortages > 0) {
        nextTransferStatus = 'UNDER_INVESTIGATION';
      } else if (!anyRemainingToDispatch && !anyOutstandingInTransit) {
        nextTransferStatus = 'COMPLETED';
      } else {
        nextTransferStatus = 'PARTIALLY_RECEIVED';
      }

      const updatedTransfer = await tx.inventoryTransfer.update({
        where: { id: exc.transferId },
        data: {
          status: nextTransferStatus,
          ...(nextTransferStatus === 'COMPLETED' ? { completedAt: new Date() } : {}),
        },
        include: { items: true },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: exc.transferId,
          fromStatus: exc.transfer.status as any,
          toStatus: nextTransferStatus as any,
          action: 'RESOLVE_EXCEPTION',
          actorEmployeeId: resolvedByEmployeeId,
          comments: `Resolved exception ${exc.exceptionNumber} via ${finalResolution}. ${
            validated.resolutionNotes ?? ''
          }`.trim(),
          metadata: {
            exceptionId: exc.id.toString(),
            exceptionNumber: exc.exceptionNumber,
            resolution: finalResolution,
            adjustmentTransactionId: adjustmentTransactionId?.toString() ?? null,
          },
        },
        tx
      );

      return {
        exception: resolvedException,
        transfer: updatedTransfer,
        adjustmentTransactionId: adjustmentTransactionId?.toString() ?? null,
        idempotentReplay: false,
      };
    };

    if (externalTx) {
      return await executeReconciliation(externalTx);
    }

    return await prisma.$transaction(executeReconciliation);
  }
}

export const transferReconciliationService = new TransferReconciliationService();

