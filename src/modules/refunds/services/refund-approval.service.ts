/**
 * Multi-level Refund Approval & Rejection Service (T035).
 * Enforces RBAC authority, strict Segregation of Duties (no self-approval),
 * sequential multi-level approval completion, and invoice quantity release on rejection.
 */

import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import type { RefundApprovalDecisionInput, RefundRejectInput } from '../schemas/refund.schema'
import type { RefundRequestDTO } from '../types/refund.types'
import {
  refundAuthorizationService,
  RefundForbiddenError,
  type RefundActorContext,
} from './refund-authorization.service'
import { assertWorkflowTransition, recordRefundStatusHistory } from './refund-status.service'
import { isLinkedToSalesReturn, syncLinkedSalesReturnInTx } from './refund-sales-return-sync.service'
import { RefundConflictError, RefundNotFoundError, refundService } from './refund.service'

export class RefundApprovalService {
  /**
   * Approves the next pending approval level on a refund request.
   * When all required levels are approved, transitions the request to APPROVED.
   */
  async approveRefund(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: RefundApprovalDecisionInput = {},
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: { approvals: { orderBy: { approvalLevel: 'asc' } } },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.approval.approve', {
        branchId: request.branchId,
      })

      // Strict Segregation of Duties: creator/requester can NEVER approve own request
      refundAuthorizationService.assertNotSelfApproval(request.createdBy, actor.employeeId)

      if (request.status !== 'PENDING_APPROVAL' && request.status !== 'REQUESTED') {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} is in status ${request.status} and cannot be approved`,
        )
      }

      if (request.policyOverrideApplied) {
        await refundAuthorizationService.assertPermission(
          actor,
          'refunds.approval.override_policy',
          { branchId: request.branchId },
        )
      }
      if (request.isWithoutInvoice) {
        await refundAuthorizationService.assertPermission(
          actor,
          'refunds.approval.approve_without_receipt',
          { branchId: request.branchId },
        )
      }
      if (request.refundType === 'REFUND_WITHOUT_RETURN') {
        await refundAuthorizationService.assertPermission(
          actor,
          'refunds.approval.approve_without_return',
          { branchId: request.branchId },
        )
      }

      // Check monetary authority limit unless actor holds override_limit permission
      const scope = await refundAuthorizationService.resolveScope(actor)
      const totalDec = new Decimal(request.totalAmount.toString())
      if (
        scope.maxRefundAmountLimit !== null &&
        totalDec.gt(new Decimal(scope.maxRefundAmountLimit)) &&
        !scope.permissions.has('refunds.exception.override_limit')
      ) {
        throw new RefundForbiddenError(
          `Refund amount ${totalDec.toFixed(2)} exceeds role approval limit (${scope.maxRefundAmountLimit})`,
          'refunds.exception.override_limit',
        )
      }

      const pendingApprovals = request.approvals.filter((a) => a.decision === 'PENDING')
      const currentLevelRow = pendingApprovals[0] ?? null

      if (currentLevelRow) {
        if (
          currentLevelRow.assignedApproverId !== null &&
          currentLevelRow.assignedApproverId !== actor.employeeId
        ) {
          const isAdminFallback = await refundAuthorizationService.isSuperAdmin(actor.employeeId)
          if (!isAdminFallback) {
            throw new RefundForbiddenError(
              'This approval level is assigned to another designated approver.',
              'refunds.approval.approve',
            )
          }
        }
        if (currentLevelRow.approvalLevel >= 2) {
          await refundAuthorizationService.assertPermission(
            actor,
            'refunds.approval.approve_high_value',
            { branchId: request.branchId },
          )
        }
        refundAuthorizationService.assertNotSelfApproval(
          currentLevelRow.requestedBy,
          actor.employeeId,
        )

        // Prevent same supervisor from rubber-stamping multiple sequential levels on the same refund
        const alreadyApprovedByActor = request.approvals.some(
          (a) => a.decision === 'APPROVED' && a.approvedBy === actor.employeeId,
        )
        if (alreadyApprovedByActor) {
          throw new RefundForbiddenError(
            'A different senior approver is required for subsequent approval levels',
            'refunds.approval.approve_high_value',
          )
        }

        await tx.refundApproval.update({
          where: { id: currentLevelRow.id },
          data: {
            decision: 'APPROVED',
            approvedBy: actor.employeeId,
            comments: input.comments ?? null,
            decidedAt: new Date(),
          },
        })
      }

      const remainingLevels = pendingApprovals.length > 0 ? pendingApprovals.length - 1 : 0
      const approvedAmountDec = input.approvedAmount
        ? Decimal.min(new Decimal(input.approvedAmount), totalDec)
        : totalDec

      if (approvedAmountDec.lte(0) && totalDec.gt(0)) {
        throw new RefundConflictError('Approved amount must be greater than zero')
      }

      if (remainingLevels === 0) {
        assertWorkflowTransition(request.status, 'APPROVED')

        await tx.refundRequest.update({
          where: { id },
          data: {
            status: 'APPROVED',
            approvedAmount: approvedAmountDec.toFixed(4),
            approvedBy: actor.employeeId,
            approvedAt: new Date(),
          },
        })

        await recordRefundStatusHistory(tx, {
          refundId: id,
          previousStatus: request.status,
          newStatus: 'APPROVED',
          changedBy: actor.employeeId,
          changeReason: input.comments ?? 'All approval levels satisfied',
          metadata: {
            approvalLevel: currentLevelRow?.approvalLevel ?? 1,
            approvedAmount: approvedAmountDec.toFixed(4),
          },
        })

        await tx.eventOutbox.create({
          data: {
            eventType: 'refund.approved',
            aggregateType: 'RefundRequest',
            aggregateId: id.toString(),
            payload: {
              companyId: actor.companyId.toString(),
              branchId: request.branchId.toString(),
              refundId: id.toString(),
              refundNumber: request.refundNumber,
              refundType: request.refundType,
              refundSource: request.refundSource,
              status: 'APPROVED',
              paymentStatus: request.paymentStatus,
              inventoryStatus: request.inventoryStatus,
              totalAmount: approvedAmountDec.toFixed(4),
              currencyId: request.currencyId,
              actorEmployeeId: actor.employeeId.toString(),
            },
          },
        })

        await syncLinkedSalesReturnInTx(tx, {
          refundId: id,
          actorEmployeeId: actor.employeeId,
          reason: input.comments ?? 'Approved in Refunds module',
        })
      } else {
        // Multi-level: stays PENDING_APPROVAL until next approver acts
        await recordRefundStatusHistory(tx, {
          refundId: id,
          previousStatus: request.status,
          newStatus: 'PENDING_APPROVAL',
          changedBy: actor.employeeId,
          changeReason: `Approval level ${currentLevelRow?.approvalLevel ?? 1} granted; ${remainingLevels} level(s) remaining`,
          metadata: { approvalLevel: currentLevelRow?.approvalLevel ?? 1 },
        })

        const nextLevelRow = pendingApprovals[1] ?? null

        await tx.eventOutbox.create({
          data: {
            eventType: 'refund.approval_required',
            aggregateType: 'RefundRequest',
            aggregateId: id.toString(),
            payload: {
              companyId: actor.companyId.toString(),
              branchId: request.branchId.toString(),
              refundId: id.toString(),
              refundNumber: request.refundNumber,
              refundType: request.refundType,
              refundSource: request.refundSource,
              status: 'PENDING_APPROVAL',
              paymentStatus: request.paymentStatus,
              inventoryStatus: request.inventoryStatus,
              totalAmount: request.totalAmount.toString(),
              currencyId: request.currencyId,
              actorEmployeeId: actor.employeeId.toString(),
              approvalLevel: nextLevelRow?.approvalLevel ?? (currentLevelRow?.approvalLevel ?? 1) + 1,
              requestedBy: request.createdBy.toString(),
              ...(nextLevelRow?.assignedApproverId
                ? { assignedApproverId: nextLevelRow.assignedApproverId.toString() }
                : {}),
            },
          },
        })
      }

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: remainingLevels === 0 ? 'REFUND_APPROVED' : 'REFUND_LEVEL_APPROVED',
          targetEntityType: 'RefundRequest',
          targetEntityId: id.toString(),
          newValues: {
            approvalLevel: currentLevelRow?.approvalLevel ?? 1,
            approvedAmount: approvedAmountDec.toFixed(4),
            finalApproved: remainingLevels === 0,
          },
          reason: input.comments ?? null,
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }

  /**
   * Rejects a pending refund request and releases reserved `returned_quantity` on invoice lines.
   */
  async rejectRefund(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: RefundRejectInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          items: true,
          approvals: { orderBy: { approvalLevel: 'asc' } },
        },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.approval.reject', {
        branchId: request.branchId,
      })

      refundAuthorizationService.assertNotSelfApproval(request.createdBy, actor.employeeId)
      assertWorkflowTransition(request.status, 'REJECTED')

      const currentPendingApproval = request.approvals.find((a) => a.decision === 'PENDING') ?? null
      if (
        currentPendingApproval?.assignedApproverId !== null &&
        currentPendingApproval?.assignedApproverId !== undefined &&
        currentPendingApproval.assignedApproverId !== actor.employeeId
      ) {
        const isAdminFallback = await refundAuthorizationService.isSuperAdmin(actor.employeeId)
        if (!isAdminFallback) {
          throw new RefundForbiddenError(
            'This approval level is assigned to another designated approver.',
            'refunds.approval.reject',
          )
        }
      }

      const rejectionReason = input.reason ?? input.comments ?? 'Rejected by approver'

      await tx.refundApproval.updateMany({
        where: { refundId: id, decision: 'PENDING' },
        data: {
          decision: 'REJECTED',
          approvedBy: actor.employeeId,
          comments: rejectionReason,
          decidedAt: new Date(),
        },
      })

      // Release reserved returned_quantity on sales_invoice_lines (linked SalesReturn refunds manage this in syncLinkedSalesReturnInTx)
      if (request.salesInvoiceId && !request.isWithoutInvoice && !isLinkedToSalesReturn(request)) {
        await tx.$queryRaw`
          SELECT id FROM public.sales_invoice_lines
          WHERE sales_invoice_id = ${request.salesInvoiceId}
          FOR UPDATE
        `
        for (const item of request.items) {
          if (item.salesItemId) {
            await tx.salesInvoiceLine.update({
              where: { id: item.salesItemId },
              data: {
                returnedQuantity: {
                  decrement: item.quantity,
                },
              },
            })
          }
        }
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          status: 'REJECTED',
          paymentStatus: 'CANCELLED',
        },
      })

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: rejectionReason,
      })

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus: 'REJECTED',
        changedBy: actor.employeeId,
        changeReason: rejectionReason,
      })

      await tx.eventOutbox.create({
        data: {
          eventType: 'refund.rejected',
          aggregateType: 'RefundRequest',
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status: 'REJECTED',
            paymentStatus: 'CANCELLED',
            inventoryStatus: request.inventoryStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            reason: rejectionReason,
          },
        },
      })

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: 'REFUND_REJECTED',
          targetEntityType: 'RefundRequest',
          targetEntityId: id.toString(),
          oldValues: { status: request.status },
          newValues: { status: 'REJECTED' },
          reason: rejectionReason,
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }
}

export const refundApprovalService = new RefundApprovalService()
