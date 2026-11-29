/**
 * Refund Inventory Disposition Service (T048).
 * Splits received/inspected quantities across dispositions (RESTOCK, QUARANTINE,
 * DAMAGED, SCRAP, RETURN_TO_SUPPLIER, HOLD), invokes TransactionPostingEngine.postSalesReturnStock
 * exclusively (never mutating stock_balances directly), enforces atomic
 * `WHERE inventory_movement_id IS NULL` duplicate guards, and links PurchaseReturn when needed.
 */

import Decimal from 'decimal.js'
import type {
  Prisma,
  RefundDispositionType,
  ReturnDisposition,
  ReturnProductCondition,
} from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service'
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service'
import type { RecordDispositionsInput } from '../schemas/refund.schema'
import type { RefundRequestDTO } from '../types/refund.types'
import { refundAuthorizationService, type RefundActorContext } from './refund-authorization.service'
import { recordRefundStatusHistory } from './refund-status.service'
import { syncLinkedSalesReturnInTx } from './refund-sales-return-sync.service'
import { RefundConflictError, RefundNotFoundError, refundService } from './refund.service'

function mapDispositionToLedgerParams(disp: RefundDispositionType): {
  condition: ReturnProductCondition
  disposition: ReturnDisposition
} {
  switch (disp) {
    case 'RESTOCK':
      return { condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }
    case 'DAMAGED':
      return { condition: 'DAMAGED', disposition: 'RESTOCK_DAMAGED' }
    case 'QUARANTINE':
      return { condition: 'QUARANTINE', disposition: 'MOVE_TO_QUARANTINE' }
    case 'SCRAP':
      return { condition: 'DAMAGED', disposition: 'SCRAP_AFTER_APPROVAL' }
    case 'RETURN_TO_SUPPLIER':
      return { condition: 'DEFECTIVE', disposition: 'RETURN_TO_SUPPLIER' }
    case 'HOLD':
    default:
      return { condition: 'QUARANTINE', disposition: 'WRITE_OFF_PENDING' }
  }
}

export class RefundInventoryService {
  /**
   * Records split dispositions for returned items and posts immutable inventory movements
   * exclusively via TransactionPostingEngine.postSalesReturnStock.
   */
  async recordDispositions(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: RecordDispositionsInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const sequenceService = new DocumentSequenceService()

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          items: true,
          inspections: true,
        },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.inventory.dispose', {
        branchId: request.branchId,
      })

      if (!request.requiresPhysicalReturn) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} is REFUND_WITHOUT_RETURN and cannot post stock dispositions`,
        )
      }

      if (request.requiresInspection && request.inspections.length === 0) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} requires inspection before recording inventory dispositions`,
        )
      }

      // Lock refund_items to serialize split allocations
      await tx.$queryRaw`
        SELECT id FROM public.refund_items
        WHERE refund_id = ${id}
        FOR UPDATE
      `

      const refreshedItems = await tx.refundItem.findMany({ where: { refundId: id } })
      const addedByItem = new Map<string, Decimal>()

      for (const disp of input.dispositions) {
        const warehouseId = BigInt(disp.warehouseId)

        if (disp.dispositionType === 'RESTOCK') {
          await refundAuthorizationService.assertPermission(actor, 'refunds.inventory.restock', {
            branchId: request.branchId,
            warehouseId,
          })
        } else if (disp.dispositionType === 'SCRAP' || disp.dispositionType === 'DAMAGED') {
          await refundAuthorizationService.assertPermission(
            actor,
            'refunds.inventory.write_off',
            { branchId: request.branchId, warehouseId },
          )
        } else {
          await refundAuthorizationService.assertPermission(actor, 'refunds.inventory.dispose', {
            branchId: request.branchId,
            warehouseId,
          })
        }

        const item = refreshedItems.find((it) => it.id.toString() === disp.refundItemId)
        if (!item) {
          throw new RefundNotFoundError(`Refund item ${disp.refundItemId} not found`)
        }

        const qtyDec = new Decimal(disp.quantity)
        const pendingAdd = (addedByItem.get(item.id.toString()) ?? new Decimal(0)).plus(qtyDec)
        const currentDisposed = new Decimal(item.disposedQuantity.toString())
        const receivedDec = new Decimal(item.receivedQuantity.toString())

        if (currentDisposed.plus(pendingAdd).gt(receivedDec)) {
          throw new RefundConflictError(
            `Total disposed quantity (${currentDisposed.plus(pendingAdd).toFixed(4)}) cannot exceed received quantity (${receivedDec.toFixed(4)}) for item ${item.id.toString()}`,
          )
        }
        addedByItem.set(item.id.toString(), pendingAdd)
      }

      // Post each disposition through TransactionPostingEngine with atomic duplicate movement guard
      for (const disp of input.dispositions) {
        const item = refreshedItems.find((it) => it.id.toString() === disp.refundItemId)!
        const warehouseId = BigInt(disp.warehouseId)
        let purchaseReturnId: bigint | null = null

        if (disp.dispositionType === 'RETURN_TO_SUPPLIER' && disp.purchaseReceiptLineId) {
          const prLine = await tx.purchaseReceiptLine.findUnique({
            where: { id: BigInt(disp.purchaseReceiptLineId) },
            include: { purchaseReceipt: true },
          })
          if (prLine && prLine.purchaseReceipt.companyId === actor.companyId) {
            const prNumber = await sequenceService.nextNumber(
              {
                companyId: actor.companyId,
                branchId: request.branchId,
                documentType: 'PURCHASE_RETURN',
              },
              tx,
            )
            const unitCost = prLine.actualSupplierPriceBase ?? item.unitPrice
            const lineTotal = new Decimal(unitCost.toString()).mul(new Decimal(disp.quantity))
            const createdPr = await tx.purchaseReturn.create({
              data: {
                companyId: actor.companyId,
                branchId: request.branchId,
                purchaseOrderId: prLine.purchaseReceipt.purchaseOrderId,
                purchaseReceiptId: prLine.purchaseReceipt.id,
                supplierId: prLine.purchaseReceipt.supplierId,
                returnNumber: prNumber,
                returnDate: new Date(),
                status: 'DRAFT',
                totalCost: lineTotal.toFixed(4),
                createdByEmployeeId: actor.employeeId,
                notes: `Auto-generated from Refund ${request.refundNumber}`,
                lines: {
                  create: [
                    {
                      purchaseReceiptLineId: prLine.id,
                      inventoryItemId: item.inventoryItemId,
                      warehouseId,
                      quantity: new Decimal(disp.quantity).toFixed(4),
                      unitCost: new Decimal(unitCost.toString()).toFixed(4),
                      lineTotal: lineTotal.toFixed(4),
                      reason: disp.notes ?? 'Refund return to supplier',
                    },
                  ],
                },
              },
            })
            purchaseReturnId = createdPr.id
          }
        }

        const dispRow = await tx.refundItemDisposition.create({
          data: {
            refundId: id,
            refundItemId: item.id,
            warehouseId,
            warehouseLocationId: disp.warehouseLocationId ? BigInt(disp.warehouseLocationId) : null,
            dispositionType: disp.dispositionType,
            quantity: new Decimal(disp.quantity).toFixed(4),
            batchId: disp.batchId ? BigInt(disp.batchId) : item.batchId,
            serialNumbers:
              disp.serialNumbers && disp.serialNumbers.length > 0
                ? disp.serialNumbers
                : (item.serialNumbers ?? undefined),
            purchaseReturnId,
            processedBy: actor.employeeId,
            notes: disp.notes ?? null,
          },
        })

        // Post inventory movement exclusively via TransactionPostingEngine (StockLedger -> StockBalance)
        const ledgerMapped = mapDispositionToLedgerParams(disp.dispositionType)
        const invTx = await transactionPostingEngine.postSalesReturnStock(
          {
            companyId: actor.companyId.toString(),
            warehouseId: warehouseId.toString(),
            salesReturnId: request.salesReturnId?.toString() ?? id.toString(),
            returnNumber: request.refundNumber,
            idempotencyKey: `rfd-disp-${id.toString()}-${dispRow.id.toString()}`,
            actorEmployeeId: actor.employeeId.toString(),
            lines: [
              {
                inventoryItemId: item.inventoryItemId.toString(),
                destinationWarehouseId: warehouseId.toString(),
                destinationLocationId: disp.warehouseLocationId ?? null,
                batchId: disp.batchId ?? item.batchId?.toString() ?? null,
                quantity: new Decimal(disp.quantity).toFixed(4),
                condition: ledgerMapped.condition,
                disposition: ledgerMapped.disposition,
                serialNumbers: disp.serialNumbers,
                notes:
                  disp.notes ??
                  `Refund ${request.refundNumber} disposition ${disp.dispositionType}`,
              },
            ],
          },
          tx,
        )

        // Atomic duplicate movement guard: link movement only if inventory_movement_id IS NULL
        const updatedIds = await tx.$queryRaw<Array<{ id: bigint }>>`
          UPDATE public.refund_item_dispositions
          SET inventory_movement_id = ${BigInt(invTx.transactionId)}
          WHERE id = ${dispRow.id}
            AND inventory_movement_id IS NULL
          RETURNING id
        `
        if (updatedIds.length === 0) {
          throw new RefundConflictError(
            `Duplicate inventory posting detected on disposition ${dispRow.id.toString()}`,
          )
        }
      }

      // Increment disposed_quantity per refund item
      for (const [itemIdStr, addedDec] of addedByItem.entries()) {
        await tx.refundItem.update({
          where: { id: BigInt(itemIdStr) },
          data: {
            disposedQuantity: {
              increment: addedDec.toFixed(4),
            },
          },
        })
      }

      const finalItems = await tx.refundItem.findMany({ where: { refundId: id } })
      const allDisposed = finalItems.every((it) =>
        new Decimal(it.disposedQuantity.toString()).gte(new Decimal(it.quantity.toString())),
      )

      const nextInventoryStatus = allDisposed ? 'PROCESSED' : 'PARTIALLY_PROCESSED'
      const paymentComplete = request.paymentStatus === 'REFUNDED'
      const nextStatus =
        allDisposed && paymentComplete
          ? 'COMPLETED'
          : allDisposed
            ? request.status === 'INSPECTED' || request.status === 'RECEIVED'
              ? 'PROCESSING'
              : request.status
            : 'PROCESSING'

      await tx.refundRequest.update({
        where: { id },
        data: {
          inventoryStatus: nextInventoryStatus,
          status: nextStatus,
          ...(nextStatus === 'COMPLETED' ? { completedAt: new Date() } : {}),
        },
      })

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus: nextStatus,
        changedBy: actor.employeeId,
        changeReason: `Recorded ${input.dispositions.length} inventory disposition(s)`,
        metadata: {
          inventoryStatus: nextInventoryStatus,
        },
      })

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: `Recorded ${input.dispositions.length} inventory disposition(s)`,
      })

      await tx.eventOutbox.create({
        data: {
          eventType: 'refund.inventory_processed',
          aggregateType: 'RefundRequest',
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status: nextStatus,
            paymentStatus: request.paymentStatus,
            inventoryStatus: nextInventoryStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            dispositionCount: input.dispositions.length,
          },
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }

  /**
   * Idempotency/double-post guard: attempts to post a disposition row that already
   * has inventoryMovementId populated are atomically rejected.
   */
  async assertDispositionNotPosted(dispositionId: string | bigint): Promise<void> {
    const updated = await prisma.$queryRaw<Array<{ id: bigint }>>`
      SELECT id FROM public.refund_item_dispositions
      WHERE id = ${BigInt(dispositionId)}
        AND inventory_movement_id IS NULL
    `
    if (updated.length === 0) {
      throw new RefundConflictError(
        `Disposition ${dispositionId.toString()} has already been posted to inventory ledger`,
      )
    }
  }
}

export const refundInventoryService = new RefundInventoryService()
