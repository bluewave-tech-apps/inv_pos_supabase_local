/**
 * Transfer Multi-Tier Approval, Separation of Duties & Atomic Stock Reservation Service
 * Feature: 011-inventory-transfers (US1: T015, US2: T023)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import {
  ApproveTransferRequestSchema,
  RejectTransferRequestSchema,
  ReturnTransferForCorrectionSchema,
  type ApproveTransferRequestInput,
  type RejectTransferRequestInput,
  type ReturnTransferForCorrectionInput,
} from '../schemas/transfer-request.schema';
import { transferReservationService } from './transfer-reservation.service';
import { transferAuditService } from './transfer-audit.service';
import { toTransferDecimal, formatCost4, formatQty4 } from '../utils/transfer-math';

export interface ApprovalRequirementEvaluation {
  requiredLevels: number;
  allowSelfApproval: boolean;
  matchedPolicyId: string | null;
  totalRequestedQty: string;
  totalEstimatedValue: string;
}

export class TransferApprovalService {
  /**
   * Evaluates applicable ApprovalPolicy rules for a given transfer to determine
   * required approval tiers and whether self-approval is permitted.
   */
  async evaluateApprovalRequirements(
    transferId: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<ApprovalRequirementEvaluation> {
    const db = externalTx ?? prisma;
    const tId = BigInt(transferId);

    const transfer = await db.inventoryTransfer.findUniqueOrThrow({
      where: { id: tId },
      include: {
        items: true,
        sourceWarehouse: { select: { id: true, branchId: true } },
      },
    });

    let totalQty = toTransferDecimal(0);
    let totalVal = toTransferDecimal(0);

    for (const item of transfer.items) {
      const qty = toTransferDecimal(item.quantityRequested.toString());
      const cost = toTransferDecimal(item.unitCost?.toString() ?? '0');
      totalQty = totalQty.plus(qty);
      totalVal = totalVal.plus(qty.times(cost));
    }

    const settings = await db.inventoryTransferSetting.findUnique({
      where: { companyId: transfer.companyId },
    });

    // Fetch active approval policies for INVENTORY_TRANSFER
    const policies = await db.approvalPolicy.findMany({
      where: {
        documentType: 'INVENTORY_TRANSFER',
        isActive: true,
        OR: [
          { warehouseId: null, branchId: null },
          { warehouseId: transfer.sourceWarehouseId },
          { branchId: transfer.sourceWarehouse.branchId },
          ...(settings?.approvalPolicyId ? [{ id: settings.approvalPolicyId }] : []),
        ],
      },
      orderBy: { approvalLevel: 'asc' },
    });

    let requiredLevels = 1;
    let allowSelfApproval = false;
    let matchedPolicyId: string | null = settings?.approvalPolicyId ?? null;

    for (const policy of policies) {
      const minAmt = policy.minAmount ? toTransferDecimal(policy.minAmount.toString()) : null;
      const maxAmt = policy.maxAmount ? toTransferDecimal(policy.maxAmount.toString()) : null;
      const minQty = policy.minQuantity ? toTransferDecimal(policy.minQuantity.toString()) : null;
      const maxQty = policy.maxQuantity ? toTransferDecimal(policy.maxQuantity.toString()) : null;

      const amtMatches =
        (minAmt === null || totalVal.greaterThanOrEqualTo(minAmt)) &&
        (maxAmt === null || totalVal.lessThanOrEqualTo(maxAmt));
      const qtyMatches =
        (minQty === null || totalQty.greaterThanOrEqualTo(minQty)) &&
        (maxQty === null || totalQty.lessThanOrEqualTo(maxQty));

      if (amtMatches && qtyMatches) {
        if (policy.approvalLevel > requiredLevels) {
          requiredLevels = policy.approvalLevel;
        }
        matchedPolicyId = policy.id;
        allowSelfApproval = policy.allowSelfApproval;
      }
    }

    return {
      requiredLevels,
      allowSelfApproval,
      matchedPolicyId,
      totalRequestedQty: formatQty4(totalQty),
      totalEstimatedValue: formatCost4(totalVal),
    };
  }

  /**
   * Approves a transfer request.
   * - Enforces Separation of Duties (requester cannot self-approve unless policy explicitly allows).
   * - Supports multi-tier sequential approval levels.
   * - On final approval tier, atomically reserves source warehouse stock with pessimistic locking.
   */
  async approveTransfer(
    input: ApproveTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = ApproveTransferRequestSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const approverEmployeeId = BigInt(validated.approverEmployeeId);
    const requestedLevel = validated.approvalLevel ?? 1;

    const executeApprove = async (tx: Prisma.TransactionClient) => {
      // Lock the transfer header row FOR UPDATE to serialize concurrent approvals of the same transfer
      const lockedTransferRows: Array<{ id: bigint; status: string }> = await tx.$queryRaw`
        SELECT id, status
        FROM public.inventory_transfers
        WHERE id = ${transferId} AND company_id = ${companyId}
        FOR UPDATE
      `;

      if (!lockedTransferRows || lockedTransferRows.length === 0) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      const transfer = await tx.inventoryTransfer.findUniqueOrThrow({
        where: { id: transferId },
        include: {
          items: {
            orderBy: { inventoryItemId: 'asc' },
          },
        },
      });

      // Idempotency: if already APPROVED and idempotencyKey matches or same approver re-submits
      if (transfer.status === 'APPROVED') {
        const reservations = await transferReservationService.getTransferReservations(
          companyId,
          transfer.transferNumber,
          tx
        );
        return {
          transfer,
          reservation: reservations[0] ?? null,
          isFinalApproval: true,
        };
      }

      if (transfer.status !== 'PENDING_APPROVAL') {
        throw new Error(
          `Cannot approve transfer ${transfer.transferNumber} in ${transfer.status} state. Only PENDING_APPROVAL transfers can be approved.`
        );
      }

      // Evaluate approval policy & Separation of Duties
      const evaluation = await this.evaluateApprovalRequirements(transfer.id, tx);

      if (!evaluation.allowSelfApproval && transfer.requestedByEmployeeId === approverEmployeeId) {
        throw new Error(
          `Separation of Duties violation: Requester (Employee #${approverEmployeeId.toString()}) cannot self-approve transfer ${transfer.transferNumber}.`
        );
      }

      // Check prior approval actions on this transfer
      const priorApprovals = await tx.approvalAction.findMany({
        where: {
          documentType: 'INVENTORY_TRANSFER',
          documentId: transfer.id.toString(),
          action: 'APPROVED',
        },
        orderBy: { approvalLevel: 'asc' },
      });

      // If multi-tier approval, prevent the same approver from approving multiple tiers
      if (
        !evaluation.allowSelfApproval &&
        priorApprovals.some((a) => a.approverEmployeeId === approverEmployeeId)
      ) {
        throw new Error(
          `Separation of Duties violation: Employee #${approverEmployeeId.toString()} has already approved a previous tier for transfer ${transfer.transferNumber}.`
        );
      }

      const effectiveLevel = Math.max(requestedLevel, priorApprovals.length + 1);

      // Record approval action in approval_actions
      await tx.approvalAction.create({
        data: {
          policyId: evaluation.matchedPolicyId,
          documentType: 'INVENTORY_TRANSFER',
          documentId: transfer.id.toString(),
          approverEmployeeId,
          action: 'APPROVED',
          approvalLevel: effectiveLevel,
          comments: validated.comments ?? null,
        },
      });

      const isFinalApproval = effectiveLevel >= evaluation.requiredLevels;

      if (!isFinalApproval) {
        // Intermediate tier approved; remains in PENDING_APPROVAL awaiting higher tier
        await transferAuditService.recordStatusChange(
          {
            transferId: transfer.id,
            fromStatus: 'PENDING_APPROVAL',
            toStatus: 'PENDING_APPROVAL',
            action: `APPROVE_TIER_${effectiveLevel}`,
            actorEmployeeId: approverEmployeeId,
            comments:
              validated.comments ??
              `Tier ${effectiveLevel} of ${evaluation.requiredLevels} approved`,
            metadata: {
              approvalLevel: effectiveLevel,
              requiredLevels: evaluation.requiredLevels,
            },
          },
          tx
        );

        return {
          transfer,
          reservation: null,
          isFinalApproval: false,
        };
      }

      // Final tier reached: update quantityApproved on all items
      for (const item of transfer.items) {
        await tx.inventoryTransferItem.update({
          where: { id: item.id },
          data: {
            quantityApproved: item.quantityRequested,
          },
        });
      }

      // Trigger atomic source warehouse stock reservation (US2: T023)
      // Uses pessimistic SELECT ... FOR UPDATE on stock_balances; throws if insufficient available stock
      const reservation = await transferReservationService.reserveForTransfer(
        transfer.id,
        approverEmployeeId,
        tx
      );

      // Transition transfer status to APPROVED
      const updatedTransfer = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'APPROVED',
          approvedAt: new Date(),
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              productVariant: { select: { id: true, sku: true, variantName: true } },
              uom: { select: { id: true, code: true, name: true } },
            },
          },
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'APPROVED',
          action: 'APPROVE',
          actorEmployeeId: approverEmployeeId,
          comments: validated.comments ?? 'Transfer approved and source stock reserved',
          metadata: {
            approvalLevel: effectiveLevel,
            reservationId: reservation.id,
            reservationNumber: reservation.reservationNumber,
          },
        },
        tx
      );

      return {
        transfer: updatedTransfer,
        reservation,
        isFinalApproval: true,
      };
    };

    if (externalTx) {
      return await executeApprove(externalTx);
    }

    return await prisma.$transaction(executeApprove);
  }

  /**
   * Rejects a pending transfer request with a mandatory reason.
   * Ensures zero stock reservations are created.
   */
  async rejectTransfer(
    input: RejectTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = RejectTransferRequestSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const approverEmployeeId = BigInt(validated.approverEmployeeId);

    const executeReject = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (transfer.status !== 'PENDING_APPROVAL') {
        throw new Error(
          `Cannot reject transfer ${transfer.transferNumber} in ${transfer.status} state.`
        );
      }

      const evaluation = await this.evaluateApprovalRequirements(transfer.id, tx);

      await tx.approvalAction.create({
        data: {
          policyId: evaluation.matchedPolicyId,
          documentType: 'INVENTORY_TRANSFER',
          documentId: transfer.id.toString(),
          approverEmployeeId,
          action: 'REJECTED',
          approvalLevel: 1,
          comments: validated.rejectionReason,
        },
      });

      const updated = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'REJECTED',
          notes: transfer.notes
            ? `${transfer.notes}\n[Rejected]: ${validated.rejectionReason}`
            : `[Rejected]: ${validated.rejectionReason}`,
        },
        include: {
          items: true,
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'REJECTED',
          action: 'REJECT',
          actorEmployeeId: approverEmployeeId,
          comments: validated.rejectionReason,
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeReject(externalTx);
    }

    return await prisma.$transaction(executeReject);
  }

  /**
   * Returns a pending transfer request back to DRAFT for correction.
   */
  async returnForCorrection(
    input: ReturnTransferForCorrectionInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = ReturnTransferForCorrectionSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const approverEmployeeId = BigInt(validated.approverEmployeeId);

    const executeReturn = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (transfer.status !== 'PENDING_APPROVAL') {
        throw new Error(
          `Cannot return transfer ${transfer.transferNumber} for correction from ${transfer.status} state.`
        );
      }

      await tx.approvalAction.create({
        data: {
          documentType: 'INVENTORY_TRANSFER',
          documentId: transfer.id.toString(),
          approverEmployeeId,
          action: 'RETURNED',
          approvalLevel: 1,
          comments: validated.correctionReason,
        },
      });

      const updated = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'DRAFT',
        },
        include: {
          items: true,
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'DRAFT',
          action: 'RETURN_FOR_CORRECTION',
          actorEmployeeId: approverEmployeeId,
          comments: validated.correctionReason,
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeReturn(externalTx);
    }

    return await prisma.$transaction(executeReturn);
  }

  /**
   * Lists pending transfer requests in the approval queue.
   */
  async listPendingApprovals(companyId: string | bigint, warehouseId?: string | bigint) {
    const compId = BigInt(companyId);
    return await prisma.inventoryTransfer.findMany({
      where: {
        companyId: compId,
        status: 'PENDING_APPROVAL',
        ...(warehouseId
          ? {
              OR: [
                { sourceWarehouseId: BigInt(warehouseId) },
                { destinationWarehouseId: BigInt(warehouseId) },
              ],
            }
          : {}),
      },
      include: {
        sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        requestedBy: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            productVariant: { select: { id: true, sku: true, variantName: true } },
            uom: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: [{ priority: 'desc' }, { submittedAt: 'asc' }],
    });
  }
}

export const transferApprovalService = new TransferApprovalService();
