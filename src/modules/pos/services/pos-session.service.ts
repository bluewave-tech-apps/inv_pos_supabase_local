/**
 * POS Cash Drawer Session & Daily Reconciliation Service
 * Feature: 010-transactions-management (US3: T030)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  toDecimal,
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

export class PosSessionService {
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
          closingNotes: validated.notes ?? null,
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
            reason: validated.notes || 'Opening drawer float',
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
          },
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
   * Store Manager Sign-Off & Reconciliation of a CLOSED session
   */
  async reconcileSession(input: ReconcilePOSSessionRequest) {
    const validated = ReconcilePOSSessionRequestSchema.parse(input);
    const sessionId = BigInt(validated.posSessionId);
    const managerEmpId = BigInt(validated.managerEmployeeId);

    return await prisma.$transaction(async (tx) => {
      const session = await tx.posSession.findUnique({
        where: { id: sessionId },
        include: {
          terminal: true,
          cashierEmployee: true,
        },
      });

      if (!session) {
        throw new Error(`POS Session #${validated.posSessionId} not found.`);
      }

      if (session.status !== 'CLOSED') {
        throw new Error(
          `POS Session #${session.id.toString()} must be CLOSED before reconciliation (current: ${session.status}).`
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
}

export const posSessionService = new PosSessionService();

