/**
 * Refund -> SalesReturn & PosActionApproval Synchronization Service
 *
 * Ensures actions taken in the Refunds module (approve, reject, receive, inspect,
 * dispose, pay, exchange, cancel, reverse) stay synchronized with linked POS
 * SalesReturn and PosActionApproval records, and manages `sales_invoice_lines.returned_quantity`
 * reservations consistently without double-posting stock or financial ledgers.
 */

import Decimal from 'decimal.js'
import {
  Prisma,
  type RefundStatus,
  type SalesReturnStatus,
} from '@/generated/prisma/client'

export function isLinkedToSalesReturn(request: {
  salesReturnId?: bigint | null
}): boolean {
  return request.salesReturnId !== null && request.salesReturnId !== undefined
}

export function mapRefundToSalesReturnStatus(
  refundStatus: RefundStatus,
): SalesReturnStatus {
  switch (refundStatus) {
    case 'DRAFT':
      return 'DRAFT'
    case 'REQUESTED':
    case 'PENDING_APPROVAL':
      return 'SUBMITTED'
    case 'APPROVED':
    case 'RECEIVED':
    case 'INSPECTION_PENDING':
    case 'INSPECTED':
    case 'PROCESSING':
    case 'PARTIALLY_COMPLETED':
      return 'APPROVED'
    case 'COMPLETED':
    case 'CLOSED':
      return 'POSTED'
    case 'REJECTED':
    case 'CANCELLED':
      return 'REJECTED'
  }
}

export interface SyncLinkedSalesReturnParams {
  refundId: bigint
  actorEmployeeId: bigint
  reason?: string | null
}

/**
 * Synchronizes the linked SalesReturn, any pending PosActionApproval rows,
 * and `sales_invoice_lines.returned_quantity` reservations inside the caller's transaction.
 * Never calls `postSalesReturn` (inventory and payment ledgers are handled by Refunds services).
 */
export async function syncLinkedSalesReturnInTx(
  tx: Prisma.TransactionClient,
  params: SyncLinkedSalesReturnParams,
): Promise<void> {
  const refund = await tx.refundRequest.findUnique({
    where: { id: params.refundId },
    select: {
      id: true,
      companyId: true,
      refundNumber: true,
      status: true,
      salesReturnId: true,
      approvedBy: true,
      approvedAt: true,
    },
  })

  if (!refund || !refund.salesReturnId) {
    return
  }

  await tx.$queryRaw`
    SELECT id FROM public.sales_returns
    WHERE id = ${refund.salesReturnId}
    FOR UPDATE
  `

  const salesReturn = await tx.salesReturn.findUnique({
    where: { id: refund.salesReturnId },
    include: { lines: true },
  })

  if (!salesReturn) {
    return
  }

  const targetStatus = mapRefundToSalesReturnStatus(refund.status)
  const effectiveTargetStatus: SalesReturnStatus =
    salesReturn.status === 'POSTED' && targetStatus === 'APPROVED'
      ? 'POSTED'
      : targetStatus

  const wasReserved =
    salesReturn.status === 'APPROVED' || salesReturn.status === 'POSTED'
  const willBeReserved =
    effectiveTargetStatus === 'APPROVED' || effectiveTargetStatus === 'POSTED'

  if (wasReserved !== willBeReserved && salesReturn.lines.length > 0) {
    await tx.$queryRaw`
      SELECT id FROM public.sales_invoice_lines
      WHERE sales_invoice_id = ${salesReturn.originalSalesInvoiceId}
      FOR UPDATE
    `

    const qtyByInvoiceLine = new Map<bigint, Decimal>()
    for (const line of salesReturn.lines) {
      const prev = qtyByInvoiceLine.get(line.salesInvoiceLineId) ?? new Decimal(0)
      qtyByInvoiceLine.set(
        line.salesInvoiceLineId,
        prev.plus(new Decimal(line.quantity.toString())),
      )
    }

    if (!wasReserved && willBeReserved) {
      for (const [invoiceLineId, qtyDec] of qtyByInvoiceLine.entries()) {
        await tx.salesInvoiceLine.update({
          where: { id: invoiceLineId },
          data: {
            returnedQuantity: {
              increment: new Prisma.Decimal(qtyDec.toFixed(4)),
            },
          },
        })
      }
    } else if (wasReserved && !willBeReserved) {
      const invoiceLines = await tx.salesInvoiceLine.findMany({
        where: { id: { in: Array.from(qtyByInvoiceLine.keys()) } },
        select: { id: true, returnedQuantity: true },
      })
      const invLineMap = new Map(invoiceLines.map((l) => [l.id, l]))

      for (const [invoiceLineId, qtyDec] of qtyByInvoiceLine.entries()) {
        const currentInvLine = invLineMap.get(invoiceLineId)
        if (!currentInvLine) continue
        const currentRet = new Decimal(currentInvLine.returnedQuantity.toString())
        const nextRet = Decimal.max(new Decimal(0), currentRet.minus(qtyDec))
        await tx.salesInvoiceLine.update({
          where: { id: invoiceLineId },
          data: {
            returnedQuantity: new Prisma.Decimal(nextRet.toFixed(4)),
          },
        })
      }
    }
  }

  const statusChanged = salesReturn.status !== effectiveTargetStatus
  const now = new Date()

  const updateData: Prisma.SalesReturnUpdateInput = {}
  if (statusChanged) {
    updateData.status = effectiveTargetStatus
  }

  if (effectiveTargetStatus === 'APPROVED' || effectiveTargetStatus === 'POSTED') {
    if (!salesReturn.approvedByEmployeeId) {
      const approverId = refund.approvedBy ?? params.actorEmployeeId
      updateData.approvedByEmployee = { connect: { id: approverId } }
    }
    if (!salesReturn.approvedAt) {
      updateData.approvedAt = refund.approvedAt ?? now
    }
  }

  if (effectiveTargetStatus === 'POSTED' && !salesReturn.isRefunded) {
    updateData.isRefunded = true
  }

  if (effectiveTargetStatus === 'REJECTED') {
    if (salesReturn.isRefunded) {
      updateData.isRefunded = false
    }
    const nextRejectionReason =
      params.reason ?? salesReturn.rejectionReason ?? 'Refund rejected/cancelled'
    if (nextRejectionReason !== salesReturn.rejectionReason) {
      updateData.rejectionReason = nextRejectionReason
    }
  }

  if (Object.keys(updateData).length > 0) {
    await tx.salesReturn.update({
      where: { id: salesReturn.id },
      data: updateData,
    })
  }

  if (
    effectiveTargetStatus === 'APPROVED' ||
    effectiveTargetStatus === 'POSTED'
  ) {
    await tx.posActionApproval.updateMany({
      where: {
        companyId: refund.companyId,
        referenceEntityType: 'SALES_RETURN',
        referenceEntityId: salesReturn.id.toString(),
        status: 'PENDING',
      },
      data: {
        status: 'APPROVED',
        approverEmployeeId: refund.approvedBy ?? params.actorEmployeeId,
        decisionNotes: params.reason ?? 'Approved via Refunds module',
        decidedAt: now,
      },
    })
  } else if (effectiveTargetStatus === 'REJECTED') {
    await tx.posActionApproval.updateMany({
      where: {
        companyId: refund.companyId,
        referenceEntityType: 'SALES_RETURN',
        referenceEntityId: salesReturn.id.toString(),
        status: 'PENDING',
      },
      data: {
        status: refund.status === 'CANCELLED' ? 'CANCELLED' : 'REJECTED',
        approverEmployeeId: params.actorEmployeeId,
        decisionNotes: params.reason ?? 'Rejected/Cancelled via Refunds module',
        decidedAt: now,
      },
    })
  }

  if (statusChanged) {
    await tx.securityAuditLog.create({
      data: {
        actorEmployeeId: params.actorEmployeeId,
        eventType: 'POS_RETURN_SYNCED_FROM_REFUND',
        targetEntityType: 'SalesReturn',
        targetEntityId: salesReturn.id.toString(),
        oldValues: { status: salesReturn.status },
        newValues: {
          status: effectiveTargetStatus,
          refundStatus: refund.status,
          refundNumber: refund.refundNumber,
        },
        reason: params.reason ?? null,
      },
    })
  }
}
