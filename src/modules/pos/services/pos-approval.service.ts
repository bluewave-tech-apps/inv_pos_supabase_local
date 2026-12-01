/**
 * POS Action Approval & Inline Supervisor Override Service
 * Feature: 014-pos-management-module (US5: T042)
 *
 * Integrates PosActionApproval + ApprovalPolicy + ApprovalAction + PosPinService
 * with strict Separation of Duties (SoD) and immutable audit logging.
 */

import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { posAuditService } from './pos-audit.service';
import { posAuthorizationService, PosAuthorizationError } from './pos-authorization.service';
import { posPinService } from './pos-pin.service';
import { priceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service';
import {
  GrantPosActionApprovalSchema,
  RequestPosApprovalSchema,
  RespondPosApprovalSchema,
} from '../schemas/pos-rbac.schema';
import type {
  PosActionApprovalDto,
  PosApprovalOperationType,
  PosApprovalStatus,
  PosJsonObject,
} from '../types/pos.types';

const OPERATION_OVERRIDE_PERMISSION: Record<PosApprovalOperationType, string> = {
  MANUAL_DISCOUNT: 'pos.discount.override',
  PRICE_OVERRIDE: 'pos.price.override',
  MINIMUM_PRICE_EXCEPTION: 'sales.pricing.minimum_price.override',
  STOCK_OVERRIDE: 'pos.stock.override',
  REFUND_OVERRIDE: 'pos.return.override',
  PAYMENT_VOID: 'pos.payment.void',
  REGISTER_VARIANCE: 'pos.register_session.reconcile',
  FORCE_CLOSE_SESSION: 'pos.session.force_close',
  FORCE_CLOSE_REGISTER: 'pos.register_session.force_close',
  OFFLINE_CONFLICT: 'pos.offline.conflict.resolve',
};

export class PosApprovalService {
  /**
   * Create an async supervisor approval request in PENDING status.
   */
  async requestApproval(params: {
    companyId: string | bigint;
    requestedByEmployeeId: string | bigint;
    authUserId?: string | null;
    enforceRbac?: boolean;
    data: unknown;
  }): Promise<PosActionApprovalDto> {
    const companyId = BigInt(String(params.companyId));
    const requesterId = BigInt(String(params.requestedByEmployeeId));
    const validated = RequestPosApprovalSchema.parse(params.data);

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
      select: { id: true, branchId: true, storeId: true },
    });
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.terminalId} not found.`);
    }

    if (params.enforceRbac) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: requesterId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.approval.request',
        terminalId: terminal.id,
        posSessionId: validated.posSessionId ?? undefined,
        registerSessionId: validated.registerSessionId ?? undefined,
      });
    }

    const policy = await prisma.approvalPolicy.findFirst({
      where: {
        isActive: true,
        documentType: { in: ['POS_ACTION', validated.operationType] },
        OR: [{ branchId: null }, { branchId: terminal.branchId }],
      },
      orderBy: [{ branchId: 'desc' }, { approvalLevel: 'asc' }],
    });

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const approval = await tx.posActionApproval.create({
        data: {
          companyId,
          branchId: terminal.branchId,
          storeId: terminal.storeId,
          posTerminalId: terminal.id,
          posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
          registerSessionId: validated.registerSessionId
            ? BigInt(validated.registerSessionId)
            : null,
          approvalPolicyId: policy?.id ?? null,
          operationType: validated.operationType,
          referenceEntityType: validated.referenceEntityType,
          referenceEntityId: validated.referenceEntityId || terminal.id,
          requestedByEmployeeId: requesterId,
          status: 'PENDING',
          requestedAmount: validated.requestedAmount
            ? new Prisma.Decimal(Number(validated.requestedAmount).toFixed(4))
            : null,
          requestedPercent: validated.requestedPercent
            ? new Prisma.Decimal(Number(validated.requestedPercent).toFixed(2))
            : null,
          inventoryItemId: validated.inventoryItemId
            ? BigInt(validated.inventoryItemId)
            : null,
          expectedUnitPrice: validated.expectedUnitPrice
            ? new Prisma.Decimal(Number(validated.expectedUnitPrice).toFixed(4))
            : null,
          minimumSellingPrice: validated.minimumSellingPrice
            ? new Prisma.Decimal(Number(validated.minimumSellingPrice).toFixed(4))
            : null,
          approvalContextHash: validated.approvalContextHash ?? null,
          reason: validated.reason,
          metadata: (validated.metadata as Prisma.InputJsonValue) ?? undefined,
          expiresAt,
        },
        include: {
          requestedByEmployee: { select: { firstName: true, lastName: true } },
          approverEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: requesterId,
        eventType: 'POS_APPROVAL_REQUESTED',
        targetEntityType: 'POS_APPROVAL',
        targetEntityId: approval.id,
        terminalId: terminal.id,
        reason: validated.reason,
        newValues: {
          operationType: approval.operationType,
          referenceEntityType: approval.referenceEntityType,
          referenceEntityId: approval.referenceEntityId,
          requestedAmount: approval.requestedAmount?.toString() ?? null,
          requestedPercent: approval.requestedPercent?.toString() ?? null,
        },
        domainEvent: {
          eventType: 'pos.approval.requested',
          aggregateType: 'PosActionApproval',
          aggregateId: approval.id,
          payload: {
            companyId: companyId.toString(),
            terminalId: terminal.id,
            approvalId: approval.id,
            operationType: approval.operationType,
            status: 'PENDING',
            requestedByEmployeeId: requesterId.toString(),
            reasonCode: validated.reason.slice(0, 64),
          },
        },
      });

      if (
        ['PRICE_OVERRIDE', 'MANUAL_DISCOUNT', 'MINIMUM_PRICE_EXCEPTION'].includes(
          approval.operationType
        )
      ) {
        await priceChangeAuditService.recordEventInTx(tx, {
          companyId,
          eventType:
            approval.operationType === 'MINIMUM_PRICE_EXCEPTION'
              ? 'MINIMUM_PRICE_VIOLATION'
              : 'APPROVAL_REQUESTED',
          actorEmployeeId: requesterId,
          requestedPrice: approval.expectedUnitPrice?.toString() ?? null,
          minimumSellingPrice: approval.minimumSellingPrice?.toString() ?? null,
          overrideReason: validated.reason,
          approvalRequestId: approval.id,
          approvalSource: 'POS_ACTION_APPROVAL',
        });
      }

      return approval;
    });

    return this.mapApprovalDto(created);
  }

  /**
   * Approve or reject a PENDING PosActionApproval with mandatory Separation of Duties.
   */
  async decideApproval(params: {
    companyId: string | bigint;
    approverEmployeeId: string | bigint;
    authUserId?: string | null;
    enforceRbac?: boolean;
    data: unknown;
  }): Promise<PosActionApprovalDto> {
    const companyId = BigInt(String(params.companyId));
    const approverId = BigInt(String(params.approverEmployeeId));
    const validated = RespondPosApprovalSchema.parse(params.data);

    const existing = await prisma.posActionApproval.findFirst({
      where: { id: validated.approvalId, companyId },
    });
    if (!existing) {
      throw new Error(`POS Approval #${validated.approvalId} not found.`);
    }

    if (existing.status !== 'PENDING') {
      throw new Error(
        `POS Approval #${validated.approvalId} is already in ${existing.status} state.`
      );
    }

    if (existing.expiresAt && existing.expiresAt.getTime() < Date.now()) {
      await prisma.posActionApproval.update({
        where: { id: existing.id },
        data: { status: 'EXPIRED' },
      });
      throw new Error(`POS Approval #${validated.approvalId} has expired.`);
    }

    // Strict SoD: requester cannot approve or reject their own override request
    posAuthorizationService.assertSeparationOfDuties(
      existing.requestedByEmployeeId,
      approverId,
      `POS ${existing.operationType} approval`
    );

    if (
      validated.decision === 'APPROVED' &&
      existing.operationType === 'REFUND_OVERRIDE' &&
      existing.referenceEntityType === 'SALES_RETURN' &&
      /^\d+$/.test(existing.referenceEntityId)
    ) {
      const linkedRefund = await prisma.refundRequest.findFirst({
        where: { salesReturnId: BigInt(existing.referenceEntityId) },
        select: { refundNumber: true },
      });
      if (linkedRefund) {
        throw new PosAuthorizationError(
          `POS return approval is managed in the Refunds module (${linkedRefund.refundNumber}). Approve it from the Refunds module.`,
          'APPROVAL_REQUIRED'
        );
      }
    }

    if (params.enforceRbac !== false) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: approverId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.approval.decide',
        terminalId: existing.posTerminalId,
        requireAssignedToTerminal: false,
      });

      if (validated.decision === 'APPROVED') {
        const opPerm = OPERATION_OVERRIDE_PERMISSION[existing.operationType as PosApprovalOperationType];
        if (opPerm) {
          await posAuthorizationService.assertAccess({
            companyId,
            employeeId: approverId,
            authUserId: params.authUserId,
            requiredPermission: opPerm,
            terminalId: existing.posTerminalId,
            requestedDiscountPercent: existing.requestedPercent
              ? Number(existing.requestedPercent.toString())
              : undefined,
            requestedRefundAmount: existing.requestedAmount
              ? Number(existing.requestedAmount.toString())
              : undefined,
            requireAssignedToTerminal: false,
          });
        }
      }
    }

    if (validated.approverPin) {
      await posPinService.verifyEmployeePin(
        companyId,
        existing.posTerminalId,
        approverId,
        validated.approverPin,
        'SUPERVISOR_OVERRIDE'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      let row: any;
      if (typeof tx.posActionApproval.updateMany === 'function') {
        const claimed = await tx.posActionApproval.updateMany({
          where: { id: existing.id, status: 'PENDING' },
          data: {
            status: validated.decision,
            approverEmployeeId: approverId,
            decisionNotes: validated.decisionNotes ?? null,
            decidedAt: new Date(),
          },
        });
        if (claimed.count === 0) {
          throw new Error(
            `POS Approval #${validated.approvalId} was already decided concurrently.`
          );
        }
        row = await tx.posActionApproval.findUniqueOrThrow({
          where: { id: existing.id },
          include: {
            requestedByEmployee: { select: { firstName: true, lastName: true } },
            approverEmployee: { select: { firstName: true, lastName: true } },
          },
        });
      } else {
        row = await tx.posActionApproval.update({
          where: { id: existing.id },
          data: {
            status: validated.decision,
            approverEmployeeId: approverId,
            decisionNotes: validated.decisionNotes ?? null,
            decidedAt: new Date(),
          },
          include: {
            requestedByEmployee: { select: { firstName: true, lastName: true } },
            approverEmployee: { select: { firstName: true, lastName: true } },
          },
        });
      }

      await tx.approvalAction.create({
        data: {
          policyId: existing.approvalPolicyId,
          documentType: existing.operationType,
          documentId: existing.id,
          approverEmployeeId: approverId,
          action: validated.decision,
          comments: validated.decisionNotes ?? existing.reason,
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: approverId,
        targetEmployeeId: existing.requestedByEmployeeId,
        eventType:
          validated.decision === 'APPROVED'
            ? 'POS_APPROVAL_APPROVED'
            : 'POS_APPROVAL_REJECTED',
        targetEntityType: 'POS_APPROVAL',
        targetEntityId: row.id,
        terminalId: existing.posTerminalId,
        reason: validated.decisionNotes ?? existing.reason,
        newValues: {
          operationType: row.operationType,
          status: row.status,
          approverEmployeeId: approverId.toString(),
        },
        domainEvent: {
          eventType: 'pos.approval.completed',
          aggregateType: 'PosActionApproval',
          aggregateId: row.id,
          payload: {
            companyId: companyId.toString(),
            terminalId: existing.posTerminalId,
            approvalId: row.id,
            operationType: row.operationType,
            status: row.status,
            requestedByEmployeeId: existing.requestedByEmployeeId.toString(),
            approvedByEmployeeId: approverId.toString(),
            reasonCode: (validated.decisionNotes ?? existing.reason).slice(0, 64),
          },
        },
      });

      if (
        ['PRICE_OVERRIDE', 'MANUAL_DISCOUNT', 'MINIMUM_PRICE_EXCEPTION'].includes(
          row.operationType
        )
      ) {
        await priceChangeAuditService.recordEventInTx(tx, {
          companyId,
          eventType:
            validated.decision === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
          actorEmployeeId: approverId,
          approverEmployeeId: approverId,
          approvedPrice:
            validated.decision === 'APPROVED' && row.expectedUnitPrice != null
              ? row.expectedUnitPrice.toString()
              : null,
          minimumSellingPrice:
            row.minimumSellingPrice != null ? row.minimumSellingPrice.toString() : null,
          overrideReason: validated.decisionNotes ?? existing.reason,
          approvalRequestId: row.id,
          approvalSource: 'POS_ACTION_APPROVAL',
        });
      }

      return row;
    });

    return this.mapApprovalDto(updated);
  }

  /**
   * Perform an inline supervisor PIN override at the cashier register.
   * Verifies supervisor PIN, enforces SoD, checks supervisor RBAC, and issues
   * a pre-approved PosActionApproval record ready to consume.
   */
  async grantInlinePinOverride(params: {
    companyId: string | bigint;
    requestedByEmployeeId: string | bigint;
    enforceRbac?: boolean;
    data: unknown;
  }): Promise<PosActionApprovalDto> {
    const companyId = BigInt(String(params.companyId));
    const requesterId = BigInt(String(params.requestedByEmployeeId));
    const validated = GrantPosActionApprovalSchema.parse(params.data);
    const approverId = BigInt(validated.approverEmployeeId);

    // 1. Strict Separation of Duties
    posAuthorizationService.assertSeparationOfDuties(
      requesterId,
      approverId,
      `inline supervisor override (${validated.operationType})`
    );

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
      select: { id: true, branchId: true, storeId: true },
    });
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.terminalId} not found.`);
    }

    // 2. Verify supervisor PIN with lockout protection
    await posPinService.verifyEmployeePin(
      companyId,
      terminal.id,
      approverId,
      validated.approverPin,
      'SUPERVISOR_OVERRIDE'
    );

    // 3. Enforce supervisor RBAC & approval threshold caps
    if (params.enforceRbac !== false) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: approverId,
        requiredPermission: 'pos.approval.pin_override',
        terminalId: terminal.id,
        requireAssignedToTerminal: false,
      });

      const opPerm = OPERATION_OVERRIDE_PERMISSION[validated.operationType];
      if (opPerm) {
        await posAuthorizationService.assertAccess({
          companyId,
          employeeId: approverId,
          requiredPermission: opPerm,
          terminalId: terminal.id,
          requestedDiscountPercent: validated.requestedPercent
            ? Number(validated.requestedPercent)
            : undefined,
          requestedRefundAmount: validated.requestedAmount
            ? Number(validated.requestedAmount)
            : undefined,
          requireAssignedToTerminal: false,
        });
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const approval = await tx.posActionApproval.create({
        data: {
          companyId,
          branchId: terminal.branchId,
          storeId: terminal.storeId,
          posTerminalId: terminal.id,
          posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
          registerSessionId: validated.registerSessionId
            ? BigInt(validated.registerSessionId)
            : null,
          operationType: validated.operationType,
          referenceEntityType: validated.referenceEntityType,
          referenceEntityId: validated.referenceEntityId || terminal.id,
          requestedByEmployeeId: requesterId,
          approverEmployeeId: approverId,
          status: 'APPROVED',
          requestedAmount: validated.requestedAmount
            ? new Prisma.Decimal(Number(validated.requestedAmount).toFixed(4))
            : null,
          requestedPercent: validated.requestedPercent
            ? new Prisma.Decimal(Number(validated.requestedPercent).toFixed(2))
            : null,
          inventoryItemId: validated.inventoryItemId
            ? BigInt(validated.inventoryItemId)
            : null,
          expectedUnitPrice: validated.expectedUnitPrice
            ? new Prisma.Decimal(Number(validated.expectedUnitPrice).toFixed(4))
            : null,
          minimumSellingPrice: validated.minimumSellingPrice
            ? new Prisma.Decimal(Number(validated.minimumSellingPrice).toFixed(4))
            : null,
          approvalContextHash: validated.approvalContextHash ?? null,
          reason: validated.reason,
          decisionNotes: 'Inline Supervisor PIN Override verified',
          decidedAt: now,
          expiresAt,
        },
        include: {
          requestedByEmployee: { select: { firstName: true, lastName: true } },
          approverEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await tx.approvalAction.create({
        data: {
          documentType: validated.operationType,
          documentId: approval.id,
          approverEmployeeId: approverId,
          action: 'APPROVED',
          comments: `Inline PIN override: ${validated.reason}`,
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: approverId,
        targetEmployeeId: requesterId,
        eventType: 'POS_PIN_OVERRIDE_APPROVED',
        targetEntityType: 'POS_APPROVAL',
        targetEntityId: approval.id,
        terminalId: terminal.id,
        reason: validated.reason,
        newValues: {
          operationType: approval.operationType,
          referenceEntityId: approval.referenceEntityId,
          requestedAmount: approval.requestedAmount?.toString() ?? null,
          requestedPercent: approval.requestedPercent?.toString() ?? null,
        },
        domainEvent: {
          eventType: 'pos.approval.completed',
          aggregateType: 'PosActionApproval',
          aggregateId: approval.id,
          payload: {
            companyId: companyId.toString(),
            terminalId: terminal.id,
            approvalId: approval.id,
            operationType: approval.operationType,
            status: 'APPROVED',
            requestedByEmployeeId: requesterId.toString(),
            approvedByEmployeeId: approverId.toString(),
            reasonCode: validated.reason.slice(0, 64),
          },
        },
      });

      if (
        ['PRICE_OVERRIDE', 'MANUAL_DISCOUNT', 'MINIMUM_PRICE_EXCEPTION'].includes(
          approval.operationType
        )
      ) {
        await priceChangeAuditService.recordEventInTx(tx, {
          companyId,
          eventType: 'APPROVAL_GRANTED',
          actorEmployeeId: approverId,
          approverEmployeeId: approverId,
          approvedPrice: approval.expectedUnitPrice?.toString() ?? null,
          minimumSellingPrice: approval.minimumSellingPrice?.toString() ?? null,
          overrideReason: validated.reason,
          approvalRequestId: approval.id,
          approvalSource: 'POS_ACTION_APPROVAL',
        });
      }

      return approval;
    });

    return this.mapApprovalDto(created);
  }

  /**
   * Validates that a referenced PosActionApproval is APPROVED, matches operationType,
   * has not expired, and satisfies Separation of Duties.
   */
  async assertValidApprovalInTx(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint;
      approvalId: string;
      expectedOperations: PosApprovalOperationType[];
      requesterEmployeeId: string | bigint;
    }
  ) {
    const row = await tx.posActionApproval.findFirst({
      where: {
        id: params.approvalId,
        companyId: params.companyId,
      },
    });
    if (!row) {
      throw new PosAuthorizationError(
        `Approval record #${params.approvalId} not found.`,
        'APPROVAL_REQUIRED'
      );
    }
    if (!params.expectedOperations.includes(row.operationType as PosApprovalOperationType)) {
      throw new PosAuthorizationError(
        `Approval operation ${row.operationType} is invalid for this action.`,
        'RBAC_DENIED'
      );
    }
    if (row.status !== 'APPROVED') {
      throw new PosAuthorizationError(
        `Approval #${params.approvalId} is ${row.status} and cannot authorize this action.`,
        'APPROVAL_REQUIRED'
      );
    }
    if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
      throw new PosAuthorizationError(
        `Approval #${params.approvalId} has expired.`,
        'APPROVAL_REQUIRED'
      );
    }
    if (row.approverEmployeeId && row.approverEmployeeId === BigInt(String(params.requesterEmployeeId))) {
      throw new PosAuthorizationError(
        'Separation of duties violation: requester cannot use a self-approved record.',
        'SELF_APPROVAL_FORBIDDEN'
      );
    }
    return row;
  }

  async listApprovals(params: {
    companyId: string | bigint;
    terminalId?: string;
    branchId?: string;
    status?: PosApprovalStatus;
    operationType?: PosApprovalOperationType;
    limit?: number;
  }): Promise<PosActionApprovalDto[]> {
    const companyId = BigInt(String(params.companyId));
    const now = new Date();

    await prisma.posActionApproval.updateMany({
      where: {
        companyId,
        status: 'PENDING',
        expiresAt: { lt: now },
      },
      data: { status: 'EXPIRED' },
    });

    const rows = await prisma.posActionApproval.findMany({
      where: {
        companyId,
        ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.status ? { status: params.status } : {}),
        ...(params.operationType ? { operationType: params.operationType } : {}),
      },
      include: {
        requestedByEmployee: { select: { firstName: true, lastName: true } },
        approverEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { requestedAt: 'desc' },
      take: params.limit ?? 100,
    });

    return rows.map((r) => this.mapApprovalDto(r));
  }

  private mapApprovalDto(row: any): PosActionApprovalDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      posTerminalId: row.posTerminalId,
      posSessionId: row.posSessionId ? row.posSessionId.toString() : null,
      registerSessionId: row.registerSessionId ? row.registerSessionId.toString() : null,
      approvalPolicyId: row.approvalPolicyId ?? null,
      operationType: row.operationType,
      referenceEntityType: row.referenceEntityType,
      referenceEntityId: row.referenceEntityId,
      requestedByEmployeeId: row.requestedByEmployeeId.toString(),
      requestedByName: row.requestedByEmployee
        ? `${row.requestedByEmployee.firstName} ${row.requestedByEmployee.lastName}`.trim()
        : undefined,
      approverEmployeeId: row.approverEmployeeId ? row.approverEmployeeId.toString() : null,
      approverName: row.approverEmployee
        ? `${row.approverEmployee.firstName} ${row.approverEmployee.lastName}`.trim()
        : null,
      status: row.status,
      requestedAmount: row.requestedAmount ? Number(row.requestedAmount.toString()) : null,
      requestedPercent: row.requestedPercent ? Number(row.requestedPercent.toString()) : null,
      reason: row.reason,
      decisionNotes: row.decisionNotes ?? null,
      metadata: (row.metadata as PosJsonObject) ?? null,
      requestedAt: row.requestedAt.toISOString(),
      decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    };
  }
}

export const posApprovalService = new PosApprovalService();
