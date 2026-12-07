/**
 * POS Cash Drawer Session & Daily Reconciliation Service
 * Feature: 010-transactions-management (US3: T030)
 */

import { randomUUID } from 'node:crypto';
import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { stageEventInOutbox } from '@/lib/events/outbox';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  toDecimal,
  formatDecimal2,
  formatDecimal4,
  calculateCashVariance,
  calculateDenominationsTotal,
} from '@/modules/transactions/utils/currency-math';
import {
  OpenPOSSessionRequestSchema,
  ClosePOSSessionRequestSchema,
  ReconcilePOSSessionRequestSchema,
  POSCashMovementRequestSchema,
  type OpenPOSSessionRequest,
  type ClosePOSSessionRequest,
  type ReconcilePOSSessionRequest,
  type POSCashMovementRequest,
} from '../schemas/pos.schema';
import {
  ClosePosSessionV2Schema,
  HandoverShiftSchema,
  OpenPosSessionV2Schema,
  StartEmployeeShiftSchema,
} from '../schemas/pos-registers.schema';
import type { PosEmployeeShiftDto, PosSessionDto } from '../types/pos.types';
import { posAuditService } from './pos-audit.service';
import { posAuthorizationService } from './pos-authorization.service';
import { posPinService } from './pos-pin.service';
import {
  MIN_OVERRIDE_REASON_LENGTH,
  type PreviousClosedSessionCarryover,
} from '../utils/pos-opening-float';

export class PosSessionService {
  /**
   * Retrieves the latest closed session (CLOSED, RECONCILED, or FORCE_CLOSED) for a terminal
   * to carry over its closing cash balance as the next session's opening float.
   */
  async getLastClosedSessionForTerminal(
    params: { companyId: string | bigint; terminalId: string },
    tx?: Prisma.TransactionClient
  ): Promise<PreviousClosedSessionCarryover | null> {
    const db = tx ?? prisma;
    const lastClosed = await db.posSession.findFirst({
      where: {
        companyId: BigInt(String(params.companyId)),
        terminalId: params.terminalId,
        status: { in: ['CLOSED', 'RECONCILED', 'FORCE_CLOSED'] },
      },
      include: {
        cashierEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ closedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
    });

    if (!lastClosed) {
      return null;
    }

    const usedExpectedFallback = lastClosed.actualCash === null;
    const carriedDec = toDecimal(
      (lastClosed.actualCash ?? lastClosed.expectedCash).toString()
    );

    return {
      previousSessionId: lastClosed.id.toString(),
      status: lastClosed.status as 'CLOSED' | 'RECONCILED' | 'FORCE_CLOSED',
      closedAt: lastClosed.closedAt ? lastClosed.closedAt.toISOString() : null,
      actualCash: lastClosed.actualCash
        ? formatDecimal4(lastClosed.actualCash.toString())
        : null,
      expectedCash: formatDecimal4(lastClosed.expectedCash.toString()),
      carriedOverAmount: formatDecimal4(carriedDec),
      usedExpectedFallback,
      cashierName: lastClosed.cashierEmployee
        ? `${lastClosed.cashierEmployee.firstName} ${lastClosed.cashierEmployee.lastName}`.trim()
        : '',
    };
  }

  /**
   * Open a new POS Cash Drawer Session with opening float
   */
  async openSession(
    input: OpenPOSSessionRequest,
    actorEmployeeId?: string
  ) {
    const validated = OpenPOSSessionRequestSchema.parse(input);

    return await prisma.$transaction(async (tx) => {
      const terminal = await tx.posTerminal.findUnique({
        where: { id: validated.posTerminalId },
        include: { branch: true },
      });

      if (!terminal || !terminal.isActive) {
        throw new Error(`POS Terminal #${validated.posTerminalId} is inactive or not found.`);
      }

      // Check for existing OPEN session on this terminal
      const existingOpen = await tx.posSession.findFirst({
        where: {
          terminalId: terminal.id,
          status: 'OPEN',
        },
      });

      if (existingOpen) {
        throw new Error(
          `Terminal ${terminal.terminalCode} already has an active OPEN session (#${existingOpen.id.toString()}). Close it before opening a new shift.`
        );
      }

      const cashierIdStr = validated.cashierEmployeeId || actorEmployeeId;
      let cashierEmpId: bigint;
      if (cashierIdStr) {
        cashierEmpId = BigInt(cashierIdStr);
      } else {
        const emp = await tx.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
        cashierEmpId = emp.id;
      }

      const openingFloatDec = toDecimal(validated.openingFloat);
      const previousClosed = await this.getLastClosedSessionForTerminal(
        { companyId: terminal.companyId, terminalId: terminal.id },
        tx
      );
      const previousClosedDec = previousClosed
        ? toDecimal(previousClosed.carriedOverAmount)
        : null;
      const varianceDec = previousClosedDec
        ? openingFloatDec.minus(previousClosedDec)
        : null;
      const isOverridden = Boolean(varianceDec && !varianceDec.isZero());
      const trimmedNotes = validated.notes?.trim() ?? '';

      if (isOverridden && previousClosedDec) {
        if (trimmedNotes.length < MIN_OVERRIDE_REASON_LENGTH) {
          throw new Error(
            `Opening float (${formatDecimal2(openingFloatDec)}) differs from previous closed amount (${formatDecimal2(previousClosedDec)}) on terminal ${terminal.terminalCode}. A reason of at least ${MIN_OVERRIDE_REASON_LENGTH} characters is required in notes.`
          );
        }
        if (validated.confirmFloatOverride === false) {
          throw new Error(
            `Opening float override on terminal ${terminal.terminalCode} must be explicitly confirmed.`
          );
        }
      }

      const session = await tx.posSession.create({
        data: {
          companyId: terminal.companyId,
          terminalId: terminal.id,
          cashierEmployeeId: cashierEmpId,
          status: 'OPEN',
          openingFloat: new Prisma.Decimal(formatDecimal4(openingFloatDec)),
          expectedCash: new Prisma.Decimal(formatDecimal4(openingFloatDec)),
          totalSales: new Prisma.Decimal('0.0000'),
          totalReturns: new Prisma.Decimal('0.0000'),
          closingNotes: trimmedNotes || null,
        },
        include: {
          terminal: true,
          cashierEmployee: true,
          cashMovements: true,
        },
      });

      if (openingFloatDec.greaterThan(0)) {
        await tx.posSessionCashMovement.create({
          data: {
            posSessionId: session.id,
            movementType: 'OPENING_FLOAT',
            amount: new Prisma.Decimal(formatDecimal4(openingFloatDec)),
            reason:
              isOverridden && previousClosedDec
                ? `Opening drawer float (override from previous closed ${formatDecimal2(previousClosedDec)}): ${trimmedNotes}`
                : trimmedNotes || 'Opening drawer float',
            authorizedByEmployeeId: cashierEmpId,
          },
        });
      }

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: cashierEmpId,
          eventType: 'POS_SESSION_OPENED',
          targetEntityType: 'PosSession',
          targetEntityId: session.id.toString(),
          newValues: {
            terminalCode: terminal.terminalCode,
            openingFloat: formatDecimal4(openingFloatDec),
            previousSessionId: previousClosed?.previousSessionId ?? null,
            previousClosedAmount: previousClosed?.carriedOverAmount ?? null,
            previousClosedSource: previousClosed
              ? previousClosed.usedExpectedFallback
                ? 'expectedCash'
                : 'actualCash'
              : null,
            openingFloatOverridden: isOverridden,
            openingFloatVariance: varianceDec ? formatDecimal4(varianceDec) : null,
            overrideReason: isOverridden ? trimmedNotes : null,
          },
          reason: isOverridden ? trimmedNotes : null,
        },
        tx
      );

      return this.mapSessionDTO(session);
    });
  }

  /**
   * Record non-sale cash movement (CASH_IN or CASH_OUT) during an OPEN session
   */
  async recordCashMovement(
    input: POSCashMovementRequest,
    actorEmployeeId?: string
  ) {
    const validated = POSCashMovementRequestSchema.parse(input);
    const sessionId = BigInt(validated.posSessionId);

    return await prisma.$transaction(async (tx) => {
      const session = await tx.posSession.findUnique({
        where: { id: sessionId },
        include: { terminal: true, cashierEmployee: true },
      });

      if (!session) {
        throw new Error(`POS Session #${validated.posSessionId} not found.`);
      }
      if (session.status !== 'OPEN') {
        throw new Error(
          `Cannot record cash movement on session #${session.id.toString()} in ${session.status} status.`
        );
      }

      const amountDec = toDecimal(validated.amount);
      const currentExpected = toDecimal(session.expectedCash.toString());

      if (validated.movementType === 'CASH_OUT' && amountDec.greaterThan(currentExpected)) {
        throw new Error(
          `Insufficient drawer cash for CASH_OUT: requested ${formatDecimal4(
            amountDec
          )}, expected cash in drawer ${formatDecimal4(currentExpected)}.`
        );
      }

      const nextExpected =
        validated.movementType === 'CASH_IN'
          ? currentExpected.plus(amountDec)
          : currentExpected.minus(amountDec);

      const authEmpId = validated.approvedByEmployeeId
        ? BigInt(validated.approvedByEmployeeId)
        : actorEmployeeId
          ? BigInt(actorEmployeeId)
          : session.cashierEmployeeId;

      const movement = await tx.posSessionCashMovement.create({
        data: {
          posSessionId: session.id,
          movementType: validated.movementType,
          amount: new Prisma.Decimal(formatDecimal4(amountDec)),
          reason: validated.reason,
          authorizedByEmployeeId: authEmpId,
        },
      });

      const updatedSession = await tx.posSession.update({
        where: { id: session.id },
        data: {
          expectedCash: new Prisma.Decimal(formatDecimal4(nextExpected)),
        },
        include: {
          terminal: true,
          cashierEmployee: true,
          cashMovements: true,
        },
      });

      return {
        movement: {
          id: movement.id.toString(),
          movementType: movement.movementType,
          amount: formatDecimal4(movement.amount.toString()),
          reason: movement.reason,
          createdAt: movement.createdAt.toISOString(),
        },
        session: this.mapSessionDTO(updatedSession),
      };
    });
  }

  /**
   * Close an OPEN POS Session, computing expected vs actual cash variance
   */
  async closeSession(
    input: ClosePOSSessionRequest,
    actorEmployeeId?: string
  ) {
    const validated = ClosePOSSessionRequestSchema.parse(input);
    const sessionId = BigInt(validated.posSessionId);

    return await prisma.$transaction(async (tx) => {
      const session = await tx.posSession.findUnique({
        where: { id: sessionId },
        include: {
          terminal: true,
          cashierEmployee: true,
          cashMovements: true,
        },
      });

      if (!session) {
        throw new Error(`POS Session #${validated.posSessionId} not found.`);
      }

      if (session.status !== 'OPEN') {
        throw new Error(`POS Session #${session.id.toString()} is already ${session.status}.`);
      }

      let actualCashStr = validated.actualCash;
      if (
        validated.cashDenominations &&
        Object.keys(validated.cashDenominations).length > 0
      ) {
        actualCashStr = calculateDenominationsTotal(validated.cashDenominations);
      }

      const actualDec = toDecimal(actualCashStr);
      const expectedDec = toDecimal(session.expectedCash.toString());
      const varianceStr = calculateCashVariance(actualDec.toFixed(4), expectedDec.toFixed(4));
      const varianceDec = toDecimal(varianceStr);

      const closed = await tx.posSession.update({
        where: { id: session.id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          actualCash: new Prisma.Decimal(formatDecimal4(actualDec)),
          cashVariance: new Prisma.Decimal(formatDecimal4(varianceDec)),
          closingNotes: validated.closingNotes ?? session.closingNotes,
        },
        include: {
          terminal: true,
          cashierEmployee: true,
          reconciledByEmployee: true,
          cashMovements: true,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmployeeId || session.cashierEmployeeId,
          eventType: 'POS_SESSION_CLOSED',
          targetEntityType: 'PosSession',
          targetEntityId: closed.id.toString(),
          newValues: {
            expectedCash: formatDecimal4(expectedDec),
            actualCash: formatDecimal4(actualDec),
            cashVariance: formatDecimal4(varianceDec),
            requiresManagerSignOff: !varianceDec.isZero(),
          },
        },
        tx
      );

      return this.mapSessionDTO(closed);
    });
  }

  /**
   * Store Manager Sign-Off & Reconciliation of a CLOSED or FORCE_CLOSED session
   */
  async reconcileSession(input: ReconcilePOSSessionRequest) {
    const validated = ReconcilePOSSessionRequestSchema.parse(input);
    const sessionId = BigInt(validated.posSessionId);
    const managerEmpId = BigInt(validated.managerEmployeeId);

    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.pos_sessions
        WHERE id = ${sessionId}
        FOR UPDATE
      `;

      const session = await tx.posSession.findUnique({
        where: { id: sessionId },
        include: {
          terminal: true,
          cashierEmployee: true,
        },
      });

      if (!session || (validated.companyId && session.companyId !== BigInt(validated.companyId))) {
        throw new Error(`POS Session #${validated.posSessionId} not found.`);
      }

      if (session.status !== 'CLOSED' && session.status !== 'FORCE_CLOSED') {
        throw new Error(
          `POS Session #${session.id.toString()} must be CLOSED or FORCE_CLOSED before reconciliation (current: ${session.status}).`
        );
      }

      const manager = await tx.employee.findUnique({
        where: { id: managerEmpId },
        select: {
          id: true,
          status: true,
          primaryBranch: { select: { companyId: true } },
        },
      });

      if (!manager) {
        throw new Error(
          `Reconciling manager employee #${managerEmpId.toString()} does not exist.`
        );
      }

      if (manager.status !== 'ACTIVE') {
        throw new Error(
          `Reconciling manager employee #${managerEmpId.toString()} is not ACTIVE (current: ${manager.status}).`
        );
      }

      if (manager.primaryBranch.companyId !== session.companyId) {
        throw new Error(
          `Reconciling manager employee #${managerEmpId.toString()} does not belong to this company.`
        );
      }

      const varianceDec = toDecimal(session.cashVariance?.toString() || '0');
      if (!varianceDec.isZero()) {
        transactionAuditService.enforceSeparationOfDuties({
          creatorEmployeeId: session.cashierEmployeeId,
          approverEmployeeId: managerEmpId,
          documentType: 'POS Session Variance Sign-Off',
          documentNumber: session.id.toString(),
        });

        if (session.endedByEmployeeId && session.endedByEmployeeId !== session.cashierEmployeeId) {
          transactionAuditService.enforceSeparationOfDuties({
            creatorEmployeeId: session.endedByEmployeeId,
            approverEmployeeId: managerEmpId,
            documentType: 'POS Session Variance Sign-Off',
            documentNumber: session.id.toString(),
          });
        }
      }

      const reconciled = await tx.posSession.update({
        where: { id: session.id },
        data: {
          status: 'RECONCILED',
          reconciledByEmployeeId: managerEmpId,
          reconciledAt: new Date(),
          closingNotes: validated.notes
            ? `${session.closingNotes ? session.closingNotes + ' | ' : ''}Manager: ${validated.notes}`
            : session.closingNotes,
        },
        include: {
          terminal: true,
          cashierEmployee: true,
          reconciledByEmployee: true,
          cashMovements: true,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: managerEmpId,
          eventType: 'POS_SESSION_RECONCILED',
          targetEntityType: 'PosSession',
          targetEntityId: reconciled.id.toString(),
          newValues: {
            status: 'RECONCILED',
            cashVariance: formatDecimal4(varianceDec),
          },
          reason: validated.notes ?? null,
        },
        tx
      );

      return this.mapSessionDTO(reconciled);
    });
  }

  /**
   * List POS Sessions with filters
   */
  async listSessions(params: {
    companyId: string;
    terminalId?: string;
    status?: string;
    limit?: number;
  }) {
    const sessions = await prisma.posSession.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.terminalId ? { terminalId: params.terminalId } : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: {
        terminal: true,
        cashierEmployee: true,
        reconciledByEmployee: true,
        cashMovements: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { openedAt: 'desc' },
      take: params.limit || 50,
    });

    return sessions.map((s) => this.mapSessionDTO(s));
  }

  private mapSessionDTO(session: any) {
    const varianceDec = session.cashVariance
      ? toDecimal(session.cashVariance.toString())
      : null;

    return {
      id: session.id.toString(),
      companyId: session.companyId.toString(),
      terminalId: session.terminalId,
      terminalCode: session.terminal?.terminalCode || '',
      terminalName: session.terminal?.name || '',
      cashierEmployeeId: session.cashierEmployeeId.toString(),
      cashierName: session.cashierEmployee
        ? `${session.cashierEmployee.firstName} ${session.cashierEmployee.lastName}`.trim()
        : '',
      status: session.status,
      openedAt: session.openedAt.toISOString(),
      closedAt: session.closedAt ? session.closedAt.toISOString() : null,
      openingFloat: formatDecimal4(session.openingFloat.toString()),
      expectedCash: formatDecimal4(session.expectedCash.toString()),
      actualCash: session.actualCash ? formatDecimal4(session.actualCash.toString()) : null,
      cashVariance: varianceDec ? formatDecimal4(varianceDec) : null,
      requiresManagerSignOff: varianceDec ? !varianceDec.isZero() : false,
      totalSales: formatDecimal4(session.totalSales.toString()),
      totalReturns: formatDecimal4(session.totalReturns.toString()),
      closingNotes: session.closingNotes,
      reconciledByEmployeeId: session.reconciledByEmployeeId
        ? session.reconciledByEmployeeId.toString()
        : null,
      reconciledByName: session.reconciledByEmployee
        ? `${session.reconciledByEmployee.firstName} ${session.reconciledByEmployee.lastName}`.trim()
        : null,
      reconciledAt: session.reconciledAt ? session.reconciledAt.toISOString() : null,
      movements: (session.cashMovements || []).map((m: any) => ({
        id: m.id.toString(),
        movementType: m.movementType,
        amount: formatDecimal4(m.amount.toString()),
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  /**
   * V2 (Feature 014): Open an independent POS Terminal Operating Session with FOR UPDATE concurrency safety.
   * Register session is optional and can be shared/detached independently from terminal shifts.
   */
  async openOperatingSession(params: {
    companyId: string | bigint;
    actorEmployeeId: string | bigint;
    data: unknown;
  }): Promise<{ session: PosSessionDto; shift: PosEmployeeShiftDto }> {
    const companyId = BigInt(String(params.companyId));
    const actorId = BigInt(String(params.actorEmployeeId));
    const validated = OpenPosSessionV2Schema.parse(params.data);

    const result = await prisma.$transaction(async (tx) => {
      const lockedTerminals = await tx.$queryRaw<
        Array<{
          id: string;
          branch_id: bigint;
          store_id: string;
          terminal_code: string;
          status: string;
          is_active: boolean;
        }>
      >`
        SELECT id, branch_id, store_id, terminal_code, status::text, is_active
        FROM public.pos_terminals
        WHERE id = ${validated.terminalId}
          AND company_id = ${companyId}
          AND deleted_at IS NULL
        FOR UPDATE
      `;
      const terminal = lockedTerminals[0];
      if (!terminal || !terminal.is_active || terminal.status !== 'ACTIVE') {
        throw new Error(
          `POS Terminal #${validated.terminalId} must be ACTIVE to start an operating session.`
        );
      }

      if (validated.deviceId) {
        const device = await tx.posDevice.findFirst({
          where: { id: validated.deviceId, companyId },
          select: { id: true, status: true, revokedAt: true, posTerminalId: true },
        });
        if (!device || device.revokedAt || device.status !== 'ACTIVE') {
          throw new Error('POS device is revoked or inactive and cannot start a session.');
        }
        if (device.posTerminalId && device.posTerminalId !== terminal.id) {
          throw new Error('POS device is paired to a different terminal.');
        }
      }

      const existingOpen = await tx.posSession.findFirst({
        where: { terminalId: terminal.id, status: 'OPEN' },
        select: { id: true },
      });
      if (existingOpen) {
        throw new Error(
          `Terminal ${terminal.terminal_code} already has an active OPEN session (#${existingOpen.id.toString()}).`
        );
      }

      let registerSessionId: bigint | null = null;
      if (validated.registerSessionId) {
        const regSess = await tx.posRegisterSession.findFirst({
          where: {
            id: BigInt(validated.registerSessionId),
            companyId,
            storeId: terminal.store_id,
            status: 'OPEN',
          },
          select: { id: true },
        });
        if (!regSess) {
          throw new Error(
            `Register Session #${validated.registerSessionId} is not OPEN in this terminal's store.`
          );
        }
        registerSessionId = regSess.id;
      }

      const openingFloatDec = toDecimal(validated.openingFloat || '0');
      const createdSession = await tx.posSession.create({
        data: {
          companyId,
          terminalId: terminal.id,
          deviceId: validated.deviceId ?? null,
          registerSessionId,
          cashierEmployeeId: actorId,
          startedByEmployeeId: actorId,
          status: 'OPEN',
          openingFloat: new Prisma.Decimal(formatDecimal4(openingFloatDec)),
          expectedCash: new Prisma.Decimal(formatDecimal4(openingFloatDec)),
          totalSales: new Prisma.Decimal('0.0000'),
          totalReturns: new Prisma.Decimal('0.0000'),
          closingNotes: validated.notes ?? null,
        },
        include: {
          terminal: { select: { terminalCode: true, name: true } },
          cashierEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      const existingShift = await tx.posEmployeeShift.findFirst({
        where: { posTerminalId: terminal.id, employeeId: actorId, status: 'ACTIVE' },
      });

      const activeShift =
        existingShift ??
        (await tx.posEmployeeShift.create({
          data: {
            companyId,
            branchId: terminal.branch_id,
            storeId: terminal.store_id,
            posTerminalId: terminal.id,
            posSessionId: createdSession.id,
            registerSessionId,
            employeeId: actorId,
            status: 'ACTIVE',
            notes: validated.notes ?? 'Auto-started with POS operating session',
          },
          include: {
            employee: { select: { firstName: true, lastName: true } },
            handedOverToEmployee: { select: { firstName: true, lastName: true } },
          },
        }));

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: terminal.id,
        eventType: 'POS_OPERATING_SESSION_OPENED',
        targetEntityType: 'POS_SESSION',
        targetEntityId: createdSession.id.toString(),
        newValues: {
          terminalId: terminal.id,
          registerSessionId: registerSessionId?.toString() ?? null,
          shiftId: activeShift.id.toString(),
        },
      });

      await stageEventInOutbox(
        {
          id: randomUUID(),
          eventType: 'pos.session.opened',
          aggregateType: 'POS_SESSION',
          aggregateId: createdSession.id.toString(),
          payload: {
            companyId: companyId.toString(),
            branchId: terminal.branch_id.toString(),
            terminalId: terminal.id,
            posSessionId: createdSession.id.toString(),
            registerSessionId: registerSessionId?.toString(),
            employeeId: actorId.toString(),
            sessionNumber: createdSession.id.toString(),
            status: 'OPEN',
          },
        },
        tx
      );

      return { createdSession, activeShift };
    });

    return {
      session: this.mapSessionV2Dto(result.createdSession),
      shift: this.mapShiftDto(result.activeShift),
    };
  }

  /**
   * V2 (Feature 014): Closes or Force-Closes a POS Terminal Operating Session without forcing cash register close.
   */
  async closeOperatingSession(params: {
    companyId: string | bigint;
    actorEmployeeId: string | bigint;
    data: unknown;
  }): Promise<PosSessionDto> {
    const companyId = BigInt(String(params.companyId));
    const actorId = BigInt(String(params.actorEmployeeId));
    const validated = ClosePosSessionV2Schema.parse(params.data);
    const sessionId = BigInt(validated.posSessionId);

    if (validated.forceClose && (!validated.forceCloseReason || validated.forceCloseReason.trim().length < 3)) {
      throw new Error('Force close requires an explicit reason of at least 3 characters.');
    }

    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.pos_sessions
        WHERE id = ${sessionId} AND company_id = ${companyId}
        FOR UPDATE
      `;
      const existing = await tx.posSession.findUnique({
        where: { id: sessionId },
        include: {
          terminal: { select: { branchId: true, terminalCode: true, name: true } },
        },
      });
      if (!existing || existing.companyId !== companyId) {
        throw new Error(`POS Session #${validated.posSessionId} not found.`);
      }
      if (existing.status !== 'OPEN') {
        throw new Error(`POS Session #${existing.id.toString()} is already ${existing.status}.`);
      }

      const now = new Date();
      const nextStatus = validated.forceClose ? 'FORCE_CLOSED' : 'CLOSED';
      const actualDec =
        validated.actualCash !== undefined && validated.actualCash !== null
          ? toDecimal(validated.actualCash)
          : null;
      const expectedDec = toDecimal(existing.expectedCash.toString());
      const varianceDec = actualDec ? actualDec.minus(expectedDec) : null;

      const updated = await tx.posSession.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          closedAt: now,
          endedByEmployeeId: validated.forceClose ? null : actorId,
          forceClosedByEmployeeId: validated.forceClose ? actorId : null,
          forceCloseReason: validated.forceClose ? validated.forceCloseReason?.trim() ?? null : null,
          closingNotes: validated.closingNotes ?? existing.closingNotes,
          ...(actualDec ? { actualCash: new Prisma.Decimal(formatDecimal4(actualDec)) } : {}),
          ...(varianceDec ? { cashVariance: new Prisma.Decimal(formatDecimal4(varianceDec)) } : {}),
        },
        include: {
          terminal: { select: { terminalCode: true, name: true } },
          cashierEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await tx.posEmployeeShift.updateMany({
        where: { posSessionId: existing.id, status: 'ACTIVE' },
        data: {
          status: validated.forceClose ? 'FORCE_ENDED' : 'ENDED',
          endedAt: now,
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: existing.terminalId,
        eventType: validated.forceClose
          ? 'POS_OPERATING_SESSION_FORCE_CLOSED'
          : 'POS_OPERATING_SESSION_CLOSED',
        targetEntityType: 'POS_SESSION',
        targetEntityId: existing.id.toString(),
        newValues: {
          status: nextStatus,
          forceCloseReason: validated.forceCloseReason ?? null,
        },
      });

      await stageEventInOutbox(
        {
          id: randomUUID(),
          eventType: 'pos.session.closed',
          aggregateType: 'POS_SESSION',
          aggregateId: existing.id.toString(),
          payload: {
            companyId: companyId.toString(),
            branchId: existing.terminal.branchId.toString(),
            terminalId: existing.terminalId,
            posSessionId: existing.id.toString(),
            registerSessionId: existing.registerSessionId?.toString(),
            employeeId: actorId.toString(),
            sessionNumber: existing.id.toString(),
            status: nextStatus,
          },
        },
        tx
      );

      return updated;
    });

    return this.mapSessionV2Dto(saved);
  }

  /**
   * Starts an independent Cashier Employee Shift without forcing a new register session.
   */
  async startEmployeeShift(params: {
    companyId: string | bigint;
    actorEmployeeId: string | bigint;
    employeeId?: string | bigint;
    data: unknown;
  }): Promise<PosEmployeeShiftDto> {
    const companyId = BigInt(String(params.companyId));
    const targetEmpId = BigInt(String(params.employeeId ?? params.actorEmployeeId));
    const validated = StartEmployeeShiftSchema.parse(params.data);

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
      select: { id: true, branchId: true, storeId: true, status: true },
    });
    if (!terminal || terminal.status !== 'ACTIVE') {
      throw new Error(`POS Terminal #${validated.terminalId} must be ACTIVE.`);
    }

    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.posEmployeeShift.findFirst({
        where: { posTerminalId: terminal.id, employeeId: targetEmpId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (existing) {
        throw new Error(
          `Employee #${targetEmpId.toString()} already has an ACTIVE shift (#${existing.id.toString()}) on this terminal.`
        );
      }

      const shift = await tx.posEmployeeShift.create({
        data: {
          companyId,
          branchId: terminal.branchId,
          storeId: terminal.storeId,
          posTerminalId: terminal.id,
          posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
          registerSessionId: validated.registerSessionId
            ? BigInt(validated.registerSessionId)
            : null,
          employeeId: targetEmpId,
          status: 'ACTIVE',
          notes: validated.notes ?? null,
        },
        include: {
          employee: { select: { firstName: true, lastName: true } },
          handedOverToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: BigInt(String(params.actorEmployeeId)),
        targetEmployeeId: targetEmpId,
        terminalId: terminal.id,
        eventType: 'POS_SHIFT_STARTED',
        targetEntityType: 'POS_EMPLOYEE_SHIFT',
        targetEntityId: shift.id.toString(),
        newValues: { terminalId: terminal.id, employeeId: targetEmpId.toString() },
      });

      return shift;
    });

    return this.mapShiftDto(created);
  }

  async endEmployeeShift(params: {
    companyId: string | bigint;
    actorEmployeeId: string | bigint;
    shiftId: string | bigint;
    forceEnd?: boolean;
    notes?: string | null;
  }): Promise<PosEmployeeShiftDto> {
    const companyId = BigInt(String(params.companyId));
    const actorId = BigInt(String(params.actorEmployeeId));
    const shiftId = BigInt(String(params.shiftId));

    const updated = await prisma.$transaction(async (tx) => {
      const shift = await tx.posEmployeeShift.findFirst({
        where: { id: shiftId, companyId },
      });
      if (!shift) throw new Error(`Employee Shift #${shiftId.toString()} not found.`);
      if (shift.status !== 'ACTIVE') {
        throw new Error(`Shift #${shiftId.toString()} is already ${shift.status}.`);
      }

      const nextStatus = params.forceEnd ? 'FORCE_ENDED' : 'ENDED';
      const saved = await tx.posEmployeeShift.update({
        where: { id: shift.id },
        data: {
          status: nextStatus,
          endedAt: new Date(),
          notes: params.notes ?? shift.notes,
        },
        include: {
          employee: { select: { firstName: true, lastName: true } },
          handedOverToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        targetEmployeeId: shift.employeeId,
        terminalId: shift.posTerminalId,
        eventType: params.forceEnd ? 'POS_SHIFT_FORCE_ENDED' : 'POS_SHIFT_ENDED',
        targetEntityType: 'POS_EMPLOYEE_SHIFT',
        targetEntityId: shift.id.toString(),
      });

      return saved;
    });

    return this.mapShiftDto(updated);
  }

  /**
   * Handover active Cashier Shift to incoming employee with RBAC + ABAC + PIN challenge,
   * preserving the same open cash register session seamlessly.
   */
  async handoverEmployeeShift(params: {
    companyId: string | bigint;
    actorEmployeeId: string | bigint;
    data: unknown;
  }): Promise<{ closedShift: PosEmployeeShiftDto; nextShift: PosEmployeeShiftDto }> {
    const companyId = BigInt(String(params.companyId));
    const actorId = BigInt(String(params.actorEmployeeId));
    const validated = HandoverShiftSchema.parse(params.data);
    const shiftId = BigInt(validated.shiftId);
    const targetEmpId = BigInt(validated.targetEmployeeId);

    const currentShift = await prisma.posEmployeeShift.findFirst({
      where: { id: shiftId, companyId },
    });
    if (!currentShift) {
      throw new Error(`Shift #${validated.shiftId} not found.`);
    }
    if (currentShift.status !== 'ACTIVE') {
      throw new Error(`Shift #${validated.shiftId} is ${currentShift.status} and cannot be handed over.`);
    }
    if (currentShift.employeeId === targetEmpId) {
      throw new Error('Cannot hand over a shift to the exact same employee.');
    }

    await posAuthorizationService.assertAccess({
      companyId,
      employeeId: targetEmpId,
      terminalId: currentShift.posTerminalId,
      requiredPermission: 'pos.pin.verify',
      requireActiveTerminal: true,
      requireAssignedToTerminal: true,
    });

    await posPinService.verifyEmployeePin(
      companyId,
      currentShift.posTerminalId,
      targetEmpId,
      validated.targetEmployeePin,
      'CASHIER_SWITCH'
    );

    const handoverResult = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.pos_employee_shifts
        WHERE id = ${currentShift.id} AND company_id = ${companyId}
        FOR UPDATE
      `;
      const locked = await tx.posEmployeeShift.findUnique({ where: { id: currentShift.id } });
      if (!locked || locked.status !== 'ACTIVE') {
        throw new Error(`Shift #${currentShift.id.toString()} is no longer ACTIVE.`);
      }

      const now = new Date();
      const closedShift = await tx.posEmployeeShift.update({
        where: { id: locked.id },
        data: {
          status: 'HANDED_OVER',
          endedAt: now,
          handedOverToEmployeeId: targetEmpId,
          notes: validated.notes ?? locked.notes,
        },
        include: {
          employee: { select: { firstName: true, lastName: true } },
          handedOverToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      const nextShift = await tx.posEmployeeShift.create({
        data: {
          companyId,
          branchId: locked.branchId,
          storeId: locked.storeId,
          posTerminalId: locked.posTerminalId,
          posSessionId: locked.posSessionId,
          registerSessionId: locked.registerSessionId,
          employeeId: targetEmpId,
          handedOverFromShiftId: locked.id,
          status: 'ACTIVE',
          notes: validated.notes ?? `Handover from shift #${locked.id.toString()}`,
        },
        include: {
          employee: { select: { firstName: true, lastName: true } },
          handedOverToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      if (locked.posSessionId) {
        await tx.posSession.updateMany({
          where: { id: locked.posSessionId, status: 'OPEN' },
          data: {
            cashierEmployeeId: targetEmpId,
            lastActivityAt: now,
          },
        });
      }

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        targetEmployeeId: targetEmpId,
        terminalId: locked.posTerminalId,
        eventType: 'POS_SHIFT_HANDED_OVER',
        targetEntityType: 'POS_EMPLOYEE_SHIFT',
        targetEntityId: closedShift.id.toString(),
        newValues: {
          fromShiftId: closedShift.id.toString(),
          toShiftId: nextShift.id.toString(),
          fromEmployeeId: locked.employeeId.toString(),
          toEmployeeId: targetEmpId.toString(),
          registerSessionId: locked.registerSessionId?.toString() ?? null,
        },
      });

      return { closedShift, nextShift };
    });

    return {
      closedShift: this.mapShiftDto(handoverResult.closedShift),
      nextShift: this.mapShiftDto(handoverResult.nextShift),
    };
  }

  async listOperatingSessions(params: {
    companyId: string | bigint;
    terminalId?: string;
    registerSessionId?: string | bigint;
    status?: string;
    limit?: number;
  }): Promise<PosSessionDto[]> {
    const companyId = BigInt(String(params.companyId));
    const rows = await prisma.posSession.findMany({
      where: {
        companyId,
        ...(params.terminalId ? { terminalId: params.terminalId } : {}),
        ...(params.registerSessionId
          ? { registerSessionId: BigInt(String(params.registerSessionId)) }
          : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: {
        terminal: { select: { terminalCode: true, name: true } },
        cashierEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: params.limit ?? 50,
    });
    return rows.map((r) => this.mapSessionV2Dto(r));
  }

  async listEmployeeShifts(params: {
    companyId: string | bigint;
    terminalId?: string;
    registerSessionId?: string | bigint;
    employeeId?: string | bigint;
    status?: string;
    limit?: number;
  }): Promise<PosEmployeeShiftDto[]> {
    const companyId = BigInt(String(params.companyId));
    const rows = await prisma.posEmployeeShift.findMany({
      where: {
        companyId,
        ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        ...(params.registerSessionId
          ? { registerSessionId: BigInt(String(params.registerSessionId)) }
          : {}),
        ...(params.employeeId ? { employeeId: BigInt(String(params.employeeId)) } : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: {
        employee: { select: { firstName: true, lastName: true } },
        handedOverToEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: params.limit ?? 50,
    });
    return rows.map((s) => this.mapShiftDto(s));
  }

  private mapSessionV2Dto(row: any): PosSessionDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      terminalId: row.terminalId,
      terminalCode: row.terminal?.terminalCode,
      terminalName: row.terminal?.name,
      deviceId: row.deviceId ?? null,
      registerSessionId: row.registerSessionId?.toString() ?? null,
      cashierEmployeeId: row.cashierEmployeeId.toString(),
      cashierName: row.cashierEmployee
        ? `${row.cashierEmployee.firstName} ${row.cashierEmployee.lastName}`.trim()
        : undefined,
      startedByEmployeeId: row.startedByEmployeeId?.toString() ?? null,
      endedByEmployeeId: row.endedByEmployeeId?.toString() ?? null,
      forceClosedByEmployeeId: row.forceClosedByEmployeeId?.toString() ?? null,
      forceCloseReason: row.forceCloseReason ?? null,
      status: row.status,
      openingFloat: Number(row.openingFloat.toString()),
      expectedCash: Number(row.expectedCash.toString()),
      actualCash: row.actualCash !== null && row.actualCash !== undefined ? Number(row.actualCash.toString()) : null,
      cashVariance:
        row.cashVariance !== null && row.cashVariance !== undefined
          ? Number(row.cashVariance.toString())
          : null,
      totalSales: Number(row.totalSales.toString()),
      totalReturns: Number(row.totalReturns.toString()),
      closingNotes: row.closingNotes ?? null,
      reconciledByEmployeeId: row.reconciledByEmployeeId?.toString() ?? null,
      reconciledAt: row.reconciledAt ? row.reconciledAt.toISOString() : null,
      openedAt: row.openedAt.toISOString(),
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
      lastActivityAt: row.lastActivityAt.toISOString(),
    };
  }

  private mapShiftDto(row: any): PosEmployeeShiftDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      posTerminalId: row.posTerminalId,
      posSessionId: row.posSessionId?.toString() ?? null,
      registerSessionId: row.registerSessionId?.toString() ?? null,
      employeeId: row.employeeId.toString(),
      employeeName: row.employee
        ? `${row.employee.firstName} ${row.employee.lastName}`.trim()
        : undefined,
      handedOverFromShiftId: row.handedOverFromShiftId?.toString() ?? null,
      handedOverToEmployeeId: row.handedOverToEmployeeId?.toString() ?? null,
      handedOverToName: row.handedOverToEmployee
        ? `${row.handedOverToEmployee.firstName} ${row.handedOverToEmployee.lastName}`.trim()
        : null,
      status: row.status,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt ? row.endedAt.toISOString() : null,
      salesCount: row.salesCount,
      salesTotal: Number(row.salesTotal.toString()),
      returnsTotal: Number(row.returnsTotal.toString()),
      notes: row.notes ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

export const posSessionService = new PosSessionService();

