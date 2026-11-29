/**
 * Physical Return Receiving & Quality Inspection Service (T047).
 * Handles flexible return warehouses, serial/batch verification,
 * condition assessment, and 3-track inventory/workflow transitions.
 */

import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import type { InspectRefundItemsInput, ReceiveRefundItemsInput } from '../schemas/refund.schema'
import type { RefundRequestDTO } from '../types/refund.types'
import { refundAuthorizationService, type RefundActorContext } from './refund-authorization.service'
import {
  assertInventoryTransition,
  assertWorkflowTransition,
  recordRefundStatusHistory,
} from './refund-status.service'
import { syncLinkedSalesReturnInTx } from './refund-sales-return-sync.service'
import { RefundConflictError, RefundNotFoundError, refundService } from './refund.service'

export class RefundInspectionService {
  /**
   * Records physical receipt of returned items at the target warehouse.
   */
  async receiveItems(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: ReceiveRefundItemsInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const warehouseId = BigInt(input.warehouseId)

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: { items: true },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.inventory.receive', {
        branchId: request.branchId,
        warehouseId,
      })

      const warehouse = await tx.warehouse.findFirst({
        where: { id: warehouseId, branch: { companyId: actor.companyId } },
        select: { id: true },
      })
      if (!warehouse) {
        throw new RefundNotFoundError(`Warehouse ${warehouseId.toString()} not found`)
      }

      if (!request.requiresPhysicalReturn) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} does not require physical return receiving`,
        )
      }

      const allowedStatuses = ['APPROVED', 'RECEIVED', 'INSPECTION_PENDING', 'PROCESSING']
      if (!allowedStatuses.includes(request.status)) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} in status ${request.status} cannot receive items`,
        )
      }

      await tx.$queryRaw`
        SELECT id FROM public.refund_items
        WHERE refund_id = ${id}
        FOR UPDATE
      `

      for (const recItem of input.items) {
        const item = request.items.find((it) => it.id.toString() === recItem.refundItemId)
        if (!item) {
          throw new RefundNotFoundError(`Refund item ${recItem.refundItemId} not found`)
        }

        const delta = new Decimal(recItem.receivedQuantity)
        const currentRec = new Decimal(item.receivedQuantity.toString())
        const maxQty = new Decimal(item.quantity.toString())

        if (delta.lte(0) || currentRec.plus(delta).gt(maxQty)) {
          throw new RefundConflictError(
            `Received quantity exceeds refundable quantity for refund item ${item.id.toString()}`,
          )
        }

        if (recItem.serialNumbers && recItem.serialNumbers.length > 0) {
          if (!new Decimal(recItem.serialNumbers.length).eq(delta)) {
            throw new RefundConflictError(
              `Serial numbers count (${recItem.serialNumbers.length}) must match received quantity (${delta.toFixed(4)})`,
            )
          }
        }

        if (recItem.batchId) {
          const batch = await tx.inventoryBatch.findFirst({
            where: { id: BigInt(recItem.batchId), companyId: actor.companyId },
            select: { id: true },
          })
          if (!batch) {
            throw new RefundNotFoundError(`Batch ${recItem.batchId} not found for company`)
          }
        }

        await tx.refundItem.update({
          where: { id: item.id },
          data: {
            receivedQuantity: currentRec.plus(delta).toFixed(4),
            batchId: recItem.batchId ? BigInt(recItem.batchId) : item.batchId,
            serialNumbers:
              recItem.serialNumbers && recItem.serialNumbers.length > 0
                ? recItem.serialNumbers
                : (item.serialNumbers ?? undefined),
          },
        })
      }

      const targetWorkflowStatus = request.requiresInspection ? 'INSPECTION_PENDING' : 'RECEIVED'
      const targetInventoryStatus = request.requiresInspection
        ? 'INSPECTION_PENDING'
        : 'RECEIVED'

      if (request.inventoryStatus === 'NOT_RECEIVED') {
        assertInventoryTransition(request.inventoryStatus, 'RECEIVED')
        if (targetInventoryStatus === 'INSPECTION_PENDING') {
          assertInventoryTransition('RECEIVED', 'INSPECTION_PENDING')
        }
      }

      const nextWorkflow =
        request.status === 'APPROVED'
          ? 'RECEIVED'
          : request.status === 'RECEIVED' && request.requiresInspection
            ? 'INSPECTION_PENDING'
            : request.status

      if (nextWorkflow !== request.status) {
        assertWorkflowTransition(request.status, nextWorkflow)
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          status:
            request.status === 'APPROVED' && request.requiresInspection
              ? 'INSPECTION_PENDING'
              : nextWorkflow,
          inventoryStatus: targetInventoryStatus,
        },
      })

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus:
          request.status === 'APPROVED' && request.requiresInspection
            ? 'INSPECTION_PENDING'
            : nextWorkflow,
        changedBy: actor.employeeId,
        changeReason: `Items received at warehouse ${warehouseId.toString()}`,
        metadata: {
          warehouseId: warehouseId.toString(),
          targetWorkflowStatus,
        },
      })

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: `Items received at warehouse ${warehouseId.toString()}`,
      })

      await tx.eventOutbox.create({
        data: {
          eventType: 'refund.items_received',
          aggregateType: 'RefundRequest',
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status:
              request.status === 'APPROVED' && request.requiresInspection
                ? 'INSPECTION_PENDING'
                : nextWorkflow,
            paymentStatus: request.paymentStatus,
            inventoryStatus: targetInventoryStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            warehouseId: warehouseId.toString(),
          },
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }

  /**
   * Inspects received return items (verifying condition, serial numbers, and batches)
   * and transitions inventoryStatus to DISPOSITION_PENDING.
   */
  async inspectItems(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: InspectRefundItemsInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const warehouseId = BigInt(input.warehouseId)

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: { items: true },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.inventory.inspect', {
        branchId: request.branchId,
        warehouseId,
      })

      const allowedStatuses = ['RECEIVED', 'INSPECTION_PENDING', 'INSPECTED', 'PROCESSING']
      if (!allowedStatuses.includes(request.status)) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} in status ${request.status} cannot be inspected`,
        )
      }

      await tx.$queryRaw`
        SELECT id FROM public.refund_items
        WHERE refund_id = ${id}
        FOR UPDATE
      `

      for (const insp of input.inspections) {
        const item = request.items.find((it) => it.id.toString() === insp.refundItemId)
        if (!item) {
          throw new RefundNotFoundError(`Refund item ${insp.refundItemId} not found`)
        }

        const inspectedQty = new Decimal(insp.inspectedQuantity)
        const receivedQty = new Decimal(item.receivedQuantity.toString())
        if (inspectedQty.lte(0) || inspectedQty.gt(receivedQty)) {
          throw new RefundConflictError(
            `Inspected quantity (${inspectedQty.toFixed(4)}) exceeds received quantity (${receivedQty.toFixed(4)}) for item ${item.id.toString()}`,
          )
        }

        if (insp.verifiedSerialNumbers && insp.verifiedSerialNumbers.length > 0) {
          if (!new Decimal(insp.verifiedSerialNumbers.length).eq(inspectedQty)) {
            throw new RefundConflictError(
              `Verified serial numbers count must equal inspected quantity (${inspectedQty.toFixed(4)})`,
            )
          }
        }

        if (insp.verifiedBatchId) {
          const batch = await tx.inventoryBatch.findFirst({
            where: { id: BigInt(insp.verifiedBatchId), companyId: actor.companyId },
            select: { id: true },
          })
          if (!batch) {
            throw new RefundNotFoundError(`Batch ${insp.verifiedBatchId} not found for company`)
          }
        }

        await tx.refundInspection.create({
          data: {
            refundId: id,
            refundItemId: item.id,
            warehouseId,
            inspectedBy: actor.employeeId,
            inspectionStatus: insp.inspectionStatus,
            productCondition: insp.productCondition,
            inspectedQuantity: inspectedQty.toFixed(4),
            verifiedSerialNumbers:
              insp.verifiedSerialNumbers && insp.verifiedSerialNumbers.length > 0
                ? insp.verifiedSerialNumbers
                : undefined,
            verifiedBatchId: insp.verifiedBatchId ? BigInt(insp.verifiedBatchId) : null,
            inspectionNotes: insp.inspectionNotes ?? null,
          },
        })

        await tx.refundItem.update({
          where: { id: item.id },
          data: {
            condition: insp.productCondition,
            batchId: insp.verifiedBatchId ? BigInt(insp.verifiedBatchId) : item.batchId,
            serialNumbers:
              insp.verifiedSerialNumbers && insp.verifiedSerialNumbers.length > 0
                ? insp.verifiedSerialNumbers
                : (item.serialNumbers ?? undefined),
          },
        })
      }

      if (request.status === 'RECEIVED') {
        assertWorkflowTransition('RECEIVED', 'INSPECTED')
      } else if (request.status === 'INSPECTION_PENDING') {
        assertWorkflowTransition('INSPECTION_PENDING', 'INSPECTED')
      }

      const nextWorkflow =
        request.status === 'RECEIVED' || request.status === 'INSPECTION_PENDING'
          ? 'INSPECTED'
          : request.status

      const nextInvStatus =
        request.inventoryStatus === 'PROCESSED' || request.inventoryStatus === 'PARTIALLY_PROCESSED'
          ? request.inventoryStatus
          : 'DISPOSITION_PENDING'

      await tx.refundRequest.update({
        where: { id },
        data: {
          status: nextWorkflow,
          inventoryStatus: nextInvStatus,
        },
      })

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus: nextWorkflow,
        changedBy: actor.employeeId,
        changeReason: 'Return quality inspection completed',
        metadata: { warehouseId: warehouseId.toString() },
      })

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: 'Return quality inspection completed',
      })

      await tx.eventOutbox.create({
        data: {
          eventType: 'refund.inspected',
          aggregateType: 'RefundRequest',
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status: nextWorkflow,
            paymentStatus: request.paymentStatus,
            inventoryStatus: nextInvStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            warehouseId: warehouseId.toString(),
          },
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }
}

export const refundInspectionService = new RefundInspectionService()
