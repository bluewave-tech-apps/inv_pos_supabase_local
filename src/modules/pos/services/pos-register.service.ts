/**
 * POS Cash Registers, Terminal Pairings, Register Sessions & Variance Reconciliation Service
 * Feature: 014-pos-management-module (US3: T030)
 */

import { randomUUID } from 'node:crypto'
import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import {
  CloseRegisterSessionSchema,
  CreateCashRegisterSchema,
  OpenRegisterSessionSchema,
  PairTerminalRegisterSchema,
  ReconcileRegisterSessionSchema,
  RegisterCashMovementSchema,
  UpdateCashRegisterSchema,
} from '../schemas/pos-registers.schema'
import type {
  PosCashMovementDto,
  PosCashRegisterDto,
  PosRegisterSessionDto,
  PosTerminalRegisterLinkDto,
} from '../types/pos.types'
import {
  calculateCashVariance,
  calculateDenominationSum,
  calculateExpectedCash,
  isVarianceWithinTolerance,
  toDecimal,
} from '../utils/pos-math'
import { posAuditService } from './pos-audit.service'
import { PosAuthorizationError } from './pos-authorization.service'

export class PosRegisterService {
  async listCashRegisters(params: {
    companyId: string | bigint
    storeId?: string
    branchId?: string | bigint
    search?: string
  }): Promise<
    Array<
      PosCashRegisterDto & {
        storeName: string
        branchName: string
        currencyCode: string
        pairedTerminals: PosTerminalRegisterLinkDto[]
      }
    >
  > {
    const companyId = BigInt(String(params.companyId))
    const rows = await prisma.posCashRegister.findMany({
      where: {
        companyId,
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.branchId ? { branchId: BigInt(String(params.branchId)) } : {}),
        ...(params.search?.trim()
          ? {
              OR: [
                { registerCode: { contains: params.search.trim(), mode: 'insensitive' } },
                { name: { contains: params.search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        store: { select: { name: true } },
        branch: { select: { name: true } },
        currency: { select: { code: true } },
        terminalLinks: {
          where: { isActive: true },
          include: {
            posTerminal: { select: { id: true, terminalCode: true, name: true } },
          },
        },
        registerSessions: {
          where: { status: { in: ['OPEN', 'CLOSING', 'PENDING_VARIANCE_APPROVAL'] } },
          orderBy: { openedAt: 'desc' },
          take: 1,
          include: {
            openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
            closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
      orderBy: [{ registerCode: 'asc' }],
    })

    return rows.map((row) => ({
      ...this.mapRegisterDto(row, row.registerSessions[0] ?? null),
      storeName: row.store.name,
      branchName: row.branch.name,
      currencyCode: row.currency.code,
      pairedTerminals: row.terminalLinks.map((link) => ({
        id: link.id,
        companyId: link.companyId.toString(),
        posTerminalId: link.posTerminalId,
        cashRegisterId: link.cashRegisterId,
        registerCode: row.registerCode,
        registerName: row.name,
        isDefault: link.isDefault,
        isActive: link.isActive,
        assignedByEmployeeId: link.assignedByEmployeeId?.toString() ?? null,
        createdAt: link.createdAt.toISOString(),
        updatedAt: link.updatedAt.toISOString(),
      })),
    }))
  }

  async createCashRegister(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosCashRegisterDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = CreateCashRegisterSchema.parse(params.data)
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const store = await prisma.store.findFirst({
      where: {
        id: validated.storeId,
        branch: { companyId },
      },
      select: { id: true, branchId: true, name: true },
    })
    if (!store) {
      throw new Error(`Store #${validated.storeId} not found in company scope.`)
    }

    const currency = await prisma.currency.findUnique({
      where: { id: validated.currencyId },
      select: { id: true },
    })
    if (!currency) {
      throw new Error(`Currency #${validated.currencyId} not found.`)
    }

    const created = await prisma.$transaction(async (tx) => {
      const register = await tx.posCashRegister.create({
        data: {
          companyId,
          branchId: store.branchId,
          storeId: store.id,
          registerCode: validated.registerCode,
          name: validated.name,
          currencyId: validated.currencyId,
          status: 'ACTIVE',
          isActive: true,
          createdByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_CASH_REGISTER_CREATED',
        targetEntityType: 'POS_CASH_REGISTER',
        targetEntityId: register.id,
        newValues: {
          storeId: store.id,
          registerCode: register.registerCode,
          name: register.name,
          currencyId: register.currencyId,
        },
      })

      return register
    })

    return this.mapRegisterDto(created, null)
  }

  async updateCashRegister(params: {
    companyId: string | bigint
    registerId: string
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosCashRegisterDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = UpdateCashRegisterSchema.parse(params.data)
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.posCashRegister.findFirst({
        where: { id: params.registerId, companyId },
      })
      if (!existing) {
        throw new Error(`Cash Register #${params.registerId} not found.`)
      }

      if (
        (validated.isActive === false ||
          validated.status === 'INACTIVE' ||
          validated.status === 'RETIRED') &&
        existing.isActive
      ) {
        const openSession = await tx.posRegisterSession.findFirst({
          where: {
            cashRegisterId: existing.id,
            status: { in: ['OPEN', 'CLOSING', 'PENDING_VARIANCE_APPROVAL'] },
          },
          select: { id: true, status: true },
        })
        if (openSession) {
          throw new Error(
            `Cannot deactivate cash register while session #${openSession.id.toString()} is ${openSession.status}.`
          )
        }
      }

      const saved = await tx.posCashRegister.update({
        where: { id: existing.id },
        data: {
          ...(validated.registerCode !== undefined ? { registerCode: validated.registerCode } : {}),
          ...(validated.name !== undefined ? { name: validated.name } : {}),
          ...(validated.currencyId !== undefined ? { currencyId: validated.currencyId } : {}),
          ...(validated.status !== undefined ? { status: validated.status } : {}),
          ...(validated.isActive !== undefined ? { isActive: validated.isActive } : {}),
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_CASH_REGISTER_UPDATED',
        targetEntityType: 'POS_CASH_REGISTER',
        targetEntityId: saved.id,
        oldValues: {
          name: existing.name,
          status: existing.status,
          isActive: existing.isActive,
        },
        newValues: {
          name: saved.name,
          status: saved.status,
          isActive: saved.isActive,
        },
      })

      return saved
    })

    return this.mapRegisterDto(updated, null)
  }

  /**
   * Pairs a POS terminal with a Store-level cash register (Flexible N:M store pairing).
   */
  async pairTerminalRegister(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalRegisterLinkDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = PairTerminalRegisterSchema.parse(params.data)
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const result = await prisma.$transaction(async (tx) => {
      const [terminal, register] = await Promise.all([
        tx.posTerminal.findFirst({
          where: { id: validated.posTerminalId, companyId, deletedAt: null },
          select: { id: true, storeId: true, terminalCode: true },
        }),
        tx.posCashRegister.findFirst({
          where: { id: validated.cashRegisterId, companyId },
          select: { id: true, storeId: true, registerCode: true, name: true },
        }),
      ])

      if (!terminal) {
        throw new Error(`POS Terminal #${validated.posTerminalId} not found.`)
      }
      if (!register) {
        throw new Error(`Cash Register #${validated.cashRegisterId} not found.`)
      }
      if (terminal.storeId !== register.storeId) {
        throw new Error(
          `Cash Register ${register.registerCode} belongs to a different store than terminal ${terminal.terminalCode}.`
        )
      }

      if (validated.isDefault && validated.isActive) {
        await tx.posTerminalRegister.updateMany({
          where: {
            posTerminalId: terminal.id,
            cashRegisterId: { not: register.id },
            isDefault: true,
          },
          data: { isDefault: false },
        })
      }

      const link = await tx.posTerminalRegister.upsert({
        where: {
          posTerminalId_cashRegisterId: {
            posTerminalId: terminal.id,
            cashRegisterId: register.id,
          },
        },
        create: {
          companyId,
          posTerminalId: terminal.id,
          cashRegisterId: register.id,
          isDefault: validated.isDefault,
          isActive: validated.isActive,
          assignedByEmployeeId: actorId,
        },
        update: {
          isDefault: validated.isDefault,
          isActive: validated.isActive,
          assignedByEmployeeId: actorId,
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: terminal.id,
        eventType: 'POS_TERMINAL_REGISTER_PAIRED',
        targetEntityType: 'POS_TERMINAL_REGISTER',
        targetEntityId: link.id,
        newValues: {
          posTerminalId: terminal.id,
          cashRegisterId: register.id,
          isDefault: link.isDefault,
          isActive: link.isActive,
        },
      })

      return link
    })

    return {
      id: result.id,
      companyId: result.companyId.toString(),
      posTerminalId: result.posTerminalId,
      cashRegisterId: result.cashRegisterId,
      registerCode: result.cashRegister.registerCode,
      registerName: result.cashRegister.name,
      isDefault: result.isDefault,
      isActive: result.isActive,
      assignedByEmployeeId: result.assignedByEmployeeId?.toString() ?? null,
      createdAt: result.createdAt.toISOString(),
      updatedAt: result.updatedAt.toISOString(),
    }
  }

  /**
   * Concurrency-safe drawer opening with FOR UPDATE lock on pos_cash_registers.
   */
  async openRegisterSession(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<PosRegisterSessionDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const validated = OpenRegisterSessionSchema.parse(params.data)
    const openingFloatDec = toDecimal(validated.openingBalance)
    if (openingFloatDec.lt(0)) {
      throw new Error('Opening balance cannot be negative.')
    }

    const sessionRow = await prisma.$transaction(async (tx) => {
      // Acquire row lock on pos_cash_registers to prevent concurrent duplicate OPEN drawer sessions
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string
          branch_id: bigint
          store_id: string
          status: string
          is_active: boolean
          register_code: string
          name: string
        }>
      >`
        SELECT id::text, branch_id, store_id, status::text, is_active, register_code, name
        FROM public.pos_cash_registers
        WHERE id = ${validated.cashRegisterId}::uuid
          AND company_id = ${companyId}
        FOR UPDATE
      `
      const register = lockedRows[0]
      if (!register) {
        throw new Error(`Cash Register #${validated.cashRegisterId} not found.`)
      }
      if (!register.is_active || register.status !== 'ACTIVE') {
        throw new Error(
          `Cash Register ${register.register_code} is ${register.status} and cannot be opened.`
        )
      }

      if (validated.posTerminalId) {
        const terminal = await tx.posTerminal.findFirst({
          where: { id: validated.posTerminalId, companyId, deletedAt: null },
          select: { id: true, storeId: true, status: true },
        })
        if (!terminal || terminal.status !== 'ACTIVE') {
          throw new Error(
            `Terminal #${validated.posTerminalId} must be ACTIVE to open a register session.`
          )
        }
        if (terminal.storeId !== register.store_id) {
          throw new Error(
            `Cash Register ${register.register_code} belongs to a different store than terminal #${validated.posTerminalId}.`
          )
        }
        const pairing = await tx.posTerminalRegister.findFirst({
          where: {
            posTerminalId: terminal.id,
            cashRegisterId: register.id,
            isActive: true,
          },
          select: { id: true },
        })
        if (!pairing) {
          throw new Error(
            `Cash Register ${register.register_code} is not paired with terminal #${validated.posTerminalId}.`
          )
        }
      }

      const existingOpen = await tx.posRegisterSession.findFirst({
        where: {
          cashRegisterId: register.id,
          status: { in: ['OPEN', 'CLOSING'] },
        },
        select: { id: true, status: true },
      })
      if (existingOpen) {
        throw new Error(
          `Cash Register ${register.register_code} already has an active ${existingOpen.status} session (#${existingOpen.id.toString()}).`
        )
      }

      const openingStr = openingFloatDec.toFixed(4)
      const created = await tx.posRegisterSession.create({
        data: {
          companyId,
          branchId: register.branch_id,
          storeId: register.store_id,
          cashRegisterId: register.id,
          posTerminalId: validated.posTerminalId ?? null,
          openedByEmployeeId: actorId,
          status: 'OPEN',
          openingBalance: new Prisma.Decimal(openingStr),
          cashSalesTotal: new Prisma.Decimal('0.0000'),
          cashRefundsTotal: new Prisma.Decimal('0.0000'),
          cashInTotal: new Prisma.Decimal('0.0000'),
          cashOutTotal: new Prisma.Decimal('0.0000'),
          adjustmentTotal: new Prisma.Decimal('0.0000'),
          expectedCash: new Prisma.Decimal(openingStr),
          closingNotes: validated.notes ?? null,
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
          openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
      })

      await tx.posSessionCashMovement.create({
        data: {
          registerSessionId: created.id,
          movementType: 'OPENING_FLOAT',
          amount: new Prisma.Decimal(openingStr),
          reason: validated.notes || 'Register opening cash float',
          authorizedByEmployeeId: actorId,
          performedByEmployeeId: actorId,
          referenceType: 'POS_REGISTER_SESSION',
          referenceId: created.id.toString(),
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: validated.posTerminalId ?? null,
        eventType: 'POS_REGISTER_SESSION_OPENED',
        targetEntityType: 'POS_REGISTER_SESSION',
        targetEntityId: created.id.toString(),
        newValues: {
          cashRegisterId: register.id,
          registerCode: register.register_code,
          openingBalance: openingStr,
        },
      })

      await stageEventInOutbox(
        {
          id: randomUUID(),
          eventType: 'pos.register.opened',
          aggregateType: 'POS_REGISTER_SESSION',
          aggregateId: created.id.toString(),
          payload: {
            companyId: companyId.toString(),
            branchId: register.branch_id.toString(),
            storeId: register.store_id,
            registerId: register.id,
            registerSessionId: created.id.toString(),
            terminalId: validated.posTerminalId ?? undefined,
            employeeId: actorId.toString(),
            openingFloat: Number(openingFloatDec.toFixed(4)),
          },
        },
        tx
      )

      return created
    })

    return this.mapRegisterSessionDto(sessionRow)
  }

  /**
   * Append-only CASH_IN, CASH_OUT, or ADJUSTMENT ledger entry updating register expected cash.
   */
  async recordRegisterCashMovement(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<{ movement: PosCashMovementDto; registerSession: PosRegisterSessionDto | null }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const validated = RegisterCashMovementSchema.parse(params.data)

    if (!validated.registerSessionId && !validated.posSessionId) {
      throw new Error('Either registerSessionId or posSessionId is required for a cash movement.')
    }

    const amountDec = toDecimal(validated.amount)
    if (
      (validated.movementType === 'CASH_IN' || validated.movementType === 'CASH_OUT') &&
      amountDec.lte(0)
    ) {
      throw new Error(`${validated.movementType} amount must be strictly positive.`)
    }
    if (validated.movementType === 'ADJUSTMENT' && amountDec.isZero()) {
      throw new Error('ADJUSTMENT amount cannot be zero.')
    }

    const authEmployeeId = validated.authorizedByEmployeeId
      ? BigInt(validated.authorizedByEmployeeId)
      : actorId

    return prisma.$transaction(async (tx) => {
      let lockedRegId: bigint | null = validated.registerSessionId
        ? BigInt(validated.registerSessionId)
        : null
      const posSessionId = validated.posSessionId ? BigInt(validated.posSessionId) : null

      if (!lockedRegId && posSessionId) {
        const ps = await tx.posSession.findFirst({
          where: { id: posSessionId, companyId },
          select: { registerSessionId: true, status: true },
        })
        if (!ps) throw new Error(`POS Session #${posSessionId.toString()} not found.`)
        if (ps.status !== 'OPEN') {
          throw new Error(`POS Session #${posSessionId.toString()} is ${ps.status}.`)
        }
        lockedRegId = ps.registerSessionId
      }

      let updatedRegSession: PosRegisterSessionDto | null = null

      if (lockedRegId) {
        await tx.$queryRaw`
          SELECT id
          FROM public.pos_register_sessions
          WHERE id = ${lockedRegId} AND company_id = ${companyId}
          FOR UPDATE
        `
        const regSession = await tx.posRegisterSession.findUnique({
          where: { id: lockedRegId },
        })
        if (!regSession || regSession.companyId !== companyId) {
          throw new Error(`Register Session #${lockedRegId.toString()} not found.`)
        }
        if (regSession.status !== 'OPEN') {
          throw new Error(
            `Cannot record cash movement on register session #${regSession.id.toString()} in ${regSession.status} status.`
          )
        }

        const currentExpected = toDecimal(regSession.expectedCash.toString())
        if (validated.movementType === 'CASH_OUT' && amountDec.gt(currentExpected)) {
          throw new Error(
            `Insufficient drawer cash for CASH_OUT: requested ${amountDec.toFixed(4)}, expected ${currentExpected.toFixed(4)}.`
          )
        }

        const nextCashIn = toDecimal(regSession.cashInTotal.toString()).plus(
          validated.movementType === 'CASH_IN' ? amountDec : 0
        )
        const nextCashOut = toDecimal(regSession.cashOutTotal.toString()).plus(
          validated.movementType === 'CASH_OUT' ? amountDec : 0
        )
        const nextAdj = toDecimal(regSession.adjustmentTotal.toString()).plus(
          validated.movementType === 'ADJUSTMENT' ? amountDec : 0
        )
        const nextExpected = calculateExpectedCash({
          openingFloat: regSession.openingBalance.toString(),
          cashSales: regSession.cashSalesTotal.toString(),
          cashIn: nextCashIn,
          cashRefunds: regSession.cashRefundsTotal.toString(),
          cashOut: nextCashOut,
          adjustments: nextAdj,
        })

        const savedReg = await tx.posRegisterSession.update({
          where: { id: regSession.id },
          data: {
            cashInTotal: new Prisma.Decimal(nextCashIn.toFixed(4)),
            cashOutTotal: new Prisma.Decimal(nextCashOut.toFixed(4)),
            adjustmentTotal: new Prisma.Decimal(nextAdj.toFixed(4)),
            expectedCash: new Prisma.Decimal(nextExpected.toFixed(4)),
          },
          include: {
            cashRegister: { select: { registerCode: true, name: true } },
            openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
            closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          },
        })
        updatedRegSession = this.mapRegisterSessionDto(savedReg)
      }

      if (posSessionId) {
        const ps = await tx.posSession.findFirst({
          where: { id: posSessionId, companyId },
        })
        if (!ps || ps.status !== 'OPEN') {
          throw new Error(`POS Session #${posSessionId.toString()} is not OPEN.`)
        }
        const delta =
          validated.movementType === 'CASH_IN'
            ? amountDec
            : validated.movementType === 'CASH_OUT'
              ? amountDec.negated()
              : amountDec
        const nextPsExpected = toDecimal(ps.expectedCash.toString()).plus(delta)
        await tx.posSession.update({
          where: { id: ps.id },
          data: {
            expectedCash: new Prisma.Decimal(nextPsExpected.toFixed(4)),
            lastActivityAt: new Date(),
          },
        })
      }

      const movement = await tx.posSessionCashMovement.create({
        data: {
          posSessionId,
          registerSessionId: lockedRegId,
          movementType: validated.movementType,
          amount: new Prisma.Decimal(amountDec.toFixed(4)),
          reason: validated.reason,
          authorizedByEmployeeId: authEmployeeId,
          performedByEmployeeId: actorId,
          referenceType: lockedRegId ? 'POS_REGISTER_SESSION' : 'POS_SESSION',
          referenceId: (lockedRegId ?? posSessionId)!.toString(),
        },
        include: {
          performedByEmployee: { select: { firstName: true, lastName: true } },
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_CASH_MOVEMENT_RECORDED',
        targetEntityType: 'POS_CASH_MOVEMENT',
        targetEntityId: movement.id.toString(),
        newValues: {
          registerSessionId: lockedRegId?.toString() ?? null,
          posSessionId: posSessionId?.toString() ?? null,
          movementType: validated.movementType,
          amount: amountDec.toFixed(4),
          reason: validated.reason,
        },
      })

      return {
        movement: this.mapCashMovementDto(movement),
        registerSession: updatedRegSession,
      }
    })
  }

  /**
   * Concurrency-safe closing & expected/actual cash variance check with denomination support.
   */
  async closeRegisterSession(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
    denominations?: Record<string, number>
  }): Promise<PosRegisterSessionDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const validated = CloseRegisterSessionSchema.parse(params.data)
    const regSessionId = BigInt(validated.registerSessionId)

    const actualDec =
      params.denominations && Object.keys(params.denominations).length > 0
        ? calculateDenominationSum(params.denominations)
        : toDecimal(validated.actualCash)

    const closed = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM public.pos_register_sessions
        WHERE id = ${regSessionId} AND company_id = ${companyId}
        FOR UPDATE
      `
      const session = await tx.posRegisterSession.findUnique({
        where: { id: regSessionId },
      })
      if (!session || session.companyId !== companyId) {
        throw new Error(`Register Session #${validated.registerSessionId} not found.`)
      }
      if (session.status !== 'OPEN') {
        throw new Error(
          `Register Session #${session.id.toString()} is already ${session.status} and cannot be closed again.`
        )
      }

      const expectedDec = calculateExpectedCash({
        openingFloat: session.openingBalance.toString(),
        cashSales: session.cashSalesTotal.toString(),
        cashIn: session.cashInTotal.toString(),
        cashRefunds: session.cashRefundsTotal.toString(),
        cashOut: session.cashOutTotal.toString(),
        adjustments: session.adjustmentTotal.toString(),
      })

      const toleranceSetting = await tx.posSetting.findFirst({
        where: {
          companyId,
          settingGroup: 'REGISTER',
          settingKey: 'cash_variance_tolerance_amount',
          OR: [
            ...(session.posTerminalId ? [{ posTerminalId: session.posTerminalId }] : []),
            { storeId: session.storeId },
            { branchId: session.branchId },
            { scopeType: 'COMPANY' },
          ],
        },
        orderBy: { updatedAt: 'desc' },
      })
      const toleranceAmount = toleranceSetting ? Number(toleranceSetting.settingValue) || 0 : 0

      const { variance, withinTolerance } = isVarianceWithinTolerance(
        actualDec,
        expectedDec,
        toleranceAmount
      )

      let varianceApproved = withinTolerance
      let nextStatus: 'CLOSED' | 'PENDING_VARIANCE_APPROVAL' = withinTolerance
        ? 'CLOSED'
        : 'PENDING_VARIANCE_APPROVAL'

      if (!withinTolerance && validated.varianceApprovalId) {
        const approval = await tx.posActionApproval.findFirst({
          where: {
            id: validated.varianceApprovalId,
            companyId,
            operationType: 'REGISTER_VARIANCE',
            status: 'APPROVED',
          },
        })
        if (!approval) {
          throw new Error('Supplied varianceApprovalId is invalid or not APPROVED.')
        }
        if (approval.approverEmployeeId === actorId) {
          throw new PosAuthorizationError(
            'Separation of duties: cannot self-approve your own register variance.',
            'RBAC_DENIED'
          )
        }
        varianceApproved = true
        nextStatus = 'CLOSED'
      }

      const now = new Date()
      const saved = await tx.posRegisterSession.update({
        where: { id: session.id },
        data: {
          status: nextStatus,
          closedByEmployeeId: actorId,
          closedAt: now,
          expectedCash: new Prisma.Decimal(expectedDec.toFixed(4)),
          actualCash: new Prisma.Decimal(actualDec.toFixed(4)),
          cashVariance: new Prisma.Decimal(variance.toFixed(4)),
          closingNotes: validated.closingNotes ?? session.closingNotes,
          varianceApproved,
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
          openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
      })

      if (nextStatus === 'PENDING_VARIANCE_APPROVAL') {
        let approvalTerminalId = session.posTerminalId
        if (!approvalTerminalId) {
          const fallbackLink = await tx.posTerminalRegister.findFirst({
            where: { cashRegisterId: session.cashRegisterId, isActive: true },
            select: { posTerminalId: true },
          })
          approvalTerminalId = fallbackLink?.posTerminalId ?? null
        }

        if (approvalTerminalId) {
          await tx.posActionApproval.create({
            data: {
              companyId,
              branchId: session.branchId,
              storeId: session.storeId,
              posTerminalId: approvalTerminalId,
              registerSessionId: session.id,
              operationType: 'REGISTER_VARIANCE',
              referenceEntityType: 'POS_REGISTER_SESSION',
              referenceEntityId: session.id.toString(),
              requestedByEmployeeId: actorId,
              status: 'PENDING',
              requestedAmount: new Prisma.Decimal(variance.toFixed(4)),
              reason:
                validated.closingNotes ||
                `Cash variance of ${variance.toFixed(4)} exceeds tolerance ${toleranceAmount}`,
              metadata: {
                expectedCash: expectedDec.toFixed(4),
                actualCash: actualDec.toFixed(4),
                toleranceAmount,
              },
            },
          })
        }

        await stageEventInOutbox(
          {
            id: randomUUID(),
            eventType: 'pos.register.variance_detected',
            aggregateType: 'POS_REGISTER_SESSION',
            aggregateId: session.id.toString(),
            payload: {
              companyId: companyId.toString(),
              branchId: session.branchId.toString(),
              registerId: session.cashRegisterId,
              registerSessionId: session.id.toString(),
              expectedCash: Number(expectedDec.toFixed(4)),
              actualCash: Number(actualDec.toFixed(4)),
              varianceAmount: Number(variance.toFixed(4)),
              toleranceAmount,
              closedByEmployeeId: actorId.toString(),
            },
          },
          tx
        )
      }

      await stageEventInOutbox(
        {
          id: randomUUID(),
          eventType: 'pos.register.closed',
          aggregateType: 'POS_REGISTER_SESSION',
          aggregateId: session.id.toString(),
          payload: {
            companyId: companyId.toString(),
            branchId: session.branchId.toString(),
            storeId: session.storeId,
            registerId: session.cashRegisterId,
            registerSessionId: session.id.toString(),
            terminalId: session.posTerminalId ?? undefined,
            employeeId: actorId.toString(),
            expectedCash: Number(expectedDec.toFixed(4)),
            actualCash: Number(actualDec.toFixed(4)),
          },
        },
        tx
      )

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: session.posTerminalId,
        eventType: 'POS_REGISTER_SESSION_CLOSED',
        targetEntityType: 'POS_REGISTER_SESSION',
        targetEntityId: session.id.toString(),
        newValues: {
          status: nextStatus,
          expectedCash: expectedDec.toFixed(4),
          actualCash: actualDec.toFixed(4),
          cashVariance: variance.toFixed(4),
          varianceApproved,
        },
      })

      return saved
    })

    return this.mapRegisterSessionDto(closed)
  }

  async forceCloseRegisterSession(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    registerSessionId: string | bigint
    actualCash?: string | null
    reason: string
  }): Promise<PosRegisterSessionDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const regSessionId = BigInt(String(params.registerSessionId))
    if (!params.reason || params.reason.trim().length < 3) {
      throw new Error('A force-close reason of at least 3 characters is required.')
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.pos_register_sessions
        WHERE id = ${regSessionId} AND company_id = ${companyId}
        FOR UPDATE
      `
      const session = await tx.posRegisterSession.findUnique({ where: { id: regSessionId } })
      if (!session || session.companyId !== companyId) {
        throw new Error(`Register Session #${regSessionId.toString()} not found.`)
      }
      if (!['OPEN', 'CLOSING', 'PENDING_VARIANCE_APPROVAL'].includes(session.status)) {
        throw new Error(`Register Session #${session.id.toString()} is already ${session.status}.`)
      }

      const expectedDec = calculateExpectedCash({
        openingFloat: session.openingBalance.toString(),
        cashSales: session.cashSalesTotal.toString(),
        cashIn: session.cashInTotal.toString(),
        cashRefunds: session.cashRefundsTotal.toString(),
        cashOut: session.cashOutTotal.toString(),
        adjustments: session.adjustmentTotal.toString(),
      })

      const actualDec =
        params.actualCash !== undefined && params.actualCash !== null
          ? toDecimal(params.actualCash)
          : session.actualCash !== null
            ? toDecimal(session.actualCash.toString())
            : null

      const varianceDec = actualDec ? calculateCashVariance(actualDec, expectedDec) : null

      const saved = await tx.posRegisterSession.update({
        where: { id: session.id },
        data: {
          status: 'FORCE_CLOSED',
          forceClosedByEmployeeId: actorId,
          forceCloseReason: params.reason.trim(),
          closedAt: session.closedAt ?? new Date(),
          expectedCash: new Prisma.Decimal(expectedDec.toFixed(4)),
          ...(actualDec ? { actualCash: new Prisma.Decimal(actualDec.toFixed(4)) } : {}),
          ...(varianceDec ? { cashVariance: new Prisma.Decimal(varianceDec.toFixed(4)) } : {}),
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
          openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: session.posTerminalId,
        eventType: 'POS_REGISTER_SESSION_FORCE_CLOSED',
        targetEntityType: 'POS_REGISTER_SESSION',
        targetEntityId: session.id.toString(),
        newValues: {
          status: 'FORCE_CLOSED',
          forceCloseReason: params.reason.trim(),
        },
      })

      return saved
    })

    return this.mapRegisterSessionDto(updated)
  }

  /**
   * Manager sign-off & reconciliation with Separation of Duties on non-zero cash variance.
   */
  async reconcileRegisterSession(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    data: unknown
  }): Promise<PosRegisterSessionDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))
    const validated = ReconcileRegisterSessionSchema.parse(params.data)
    const regSessionId = BigInt(validated.registerSessionId)

    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.pos_register_sessions
        WHERE id = ${regSessionId} AND company_id = ${companyId}
        FOR UPDATE
      `
      const session = await tx.posRegisterSession.findUnique({ where: { id: regSessionId } })
      if (!session || session.companyId !== companyId) {
        throw new Error(`Register Session #${validated.registerSessionId} not found.`)
      }
      if (!['CLOSED', 'PENDING_VARIANCE_APPROVAL', 'FORCE_CLOSED'].includes(session.status)) {
        throw new Error(
          `Register Session #${session.id.toString()} in status ${session.status} cannot be reconciled.`
        )
      }

      const varianceDec = toDecimal(session.cashVariance?.toString() ?? '0')
      const closerId = session.closedByEmployeeId ?? session.openedByEmployeeId
      if (!varianceDec.isZero() && closerId === actorId) {
        throw new PosAuthorizationError(
          'Separation of duties: the operator who closed the register cannot approve/reconcile its variance.',
          'RBAC_DENIED'
        )
      }

      let nextExpected = toDecimal(session.expectedCash.toString())
      let nextAdj = toDecimal(session.adjustmentTotal.toString())
      if (validated.adjustmentAmount && Number(validated.adjustmentAmount) !== 0) {
        const adj = toDecimal(validated.adjustmentAmount)
        nextAdj = nextAdj.plus(adj)
        nextExpected = nextExpected.plus(adj)
        await tx.posSessionCashMovement.create({
          data: {
            registerSessionId: session.id,
            movementType: 'ADJUSTMENT',
            amount: new Prisma.Decimal(adj.toFixed(4)),
            reason: validated.decisionNotes || 'Reconciliation variance adjustment',
            authorizedByEmployeeId: actorId,
            performedByEmployeeId: actorId,
            referenceType: 'POS_REGISTER_RECONCILE',
            referenceId: session.id.toString(),
          },
        })
      }

      const updated = await tx.posRegisterSession.update({
        where: { id: session.id },
        data: {
          status: 'RECONCILED',
          reconciledByEmployeeId: actorId,
          reconciledAt: new Date(),
          varianceApproved: true,
          adjustmentTotal: new Prisma.Decimal(nextAdj.toFixed(4)),
          expectedCash: new Prisma.Decimal(nextExpected.toFixed(4)),
          closingNotes: validated.decisionNotes
            ? `${session.closingNotes ? `${session.closingNotes} | ` : ''}Reconcile: ${validated.decisionNotes}`
            : session.closingNotes,
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
          openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
      })

      await tx.posActionApproval.updateMany({
        where: {
          registerSessionId: session.id,
          operationType: 'REGISTER_VARIANCE',
          status: 'PENDING',
        },
        data: {
          status: 'APPROVED',
          approverEmployeeId: actorId,
          decidedAt: new Date(),
          decisionNotes: validated.decisionNotes ?? 'Approved during register reconciliation',
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        terminalId: session.posTerminalId,
        eventType: 'POS_REGISTER_SESSION_RECONCILED',
        targetEntityType: 'POS_REGISTER_SESSION',
        targetEntityId: session.id.toString(),
        newValues: {
          status: 'RECONCILED',
          cashVariance: varianceDec.toFixed(4),
          reconciledByEmployeeId: actorId.toString(),
        },
      })

      return updated
    })

    return this.mapRegisterSessionDto(saved)
  }

  async listRegisterSessions(params: {
    companyId: string | bigint
    storeId?: string
    branchId?: string | bigint
    cashRegisterId?: string
    status?: string
    limit?: number
  }): Promise<
    Array<
      PosRegisterSessionDto & {
        movements: PosCashMovementDto[]
      }
    >
  > {
    const companyId = BigInt(String(params.companyId))
    const rows = await prisma.posRegisterSession.findMany({
      where: {
        companyId,
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.branchId ? { branchId: BigInt(String(params.branchId)) } : {}),
        ...(params.cashRegisterId ? { cashRegisterId: params.cashRegisterId } : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: {
        cashRegister: { select: { registerCode: true, name: true } },
        openedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        closedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        cashMovements: {
          include: {
            performedByEmployee: { select: { firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { openedAt: 'desc' },
      take: params.limit ?? 50,
    })

    return rows.map((row) => ({
      ...this.mapRegisterSessionDto(row),
      movements: row.cashMovements.map((m) => this.mapCashMovementDto(m)),
    }))
  }

  private mapRegisterDto(row: any, activeSession: any | null): PosCashRegisterDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      registerCode: row.registerCode,
      name: row.name,
      currencyId: row.currencyId,
      status: row.status,
      isActive: row.isActive,
      createdByEmployeeId: row.createdByEmployeeId?.toString() ?? null,
      activeSession: activeSession ? this.mapRegisterSessionDto(activeSession) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapRegisterSessionDto(row: any): PosRegisterSessionDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      cashRegisterId: row.cashRegisterId,
      registerCode: row.cashRegister?.registerCode,
      registerName: row.cashRegister?.name,
      posTerminalId: row.posTerminalId ?? null,
      openedByEmployeeId: row.openedByEmployeeId.toString(),
      openedByName: row.openedByEmployee
        ? `${row.openedByEmployee.firstName} ${row.openedByEmployee.lastName}`.trim()
        : undefined,
      closedByEmployeeId: row.closedByEmployeeId?.toString() ?? null,
      closedByName: row.closedByEmployee
        ? `${row.closedByEmployee.firstName} ${row.closedByEmployee.lastName}`.trim()
        : null,
      reconciledByEmployeeId: row.reconciledByEmployeeId?.toString() ?? null,
      forceClosedByEmployeeId: row.forceClosedByEmployeeId?.toString() ?? null,
      openedAt: row.openedAt.toISOString(),
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
      reconciledAt: row.reconciledAt ? row.reconciledAt.toISOString() : null,
      status: row.status,
      openingBalance: Number(row.openingBalance.toString()),
      cashSalesTotal: Number(row.cashSalesTotal.toString()),
      cashRefundsTotal: Number(row.cashRefundsTotal.toString()),
      cashInTotal: Number(row.cashInTotal.toString()),
      cashOutTotal: Number(row.cashOutTotal.toString()),
      adjustmentTotal: Number(row.adjustmentTotal.toString()),
      expectedCash: Number(row.expectedCash.toString()),
      actualCash: row.actualCash !== null && row.actualCash !== undefined ? Number(row.actualCash.toString()) : null,
      cashVariance:
        row.cashVariance !== null && row.cashVariance !== undefined
          ? Number(row.cashVariance.toString())
          : null,
      closingNotes: row.closingNotes ?? null,
      forceCloseReason: row.forceCloseReason ?? null,
      varianceApproved: row.varianceApproved ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapCashMovementDto(m: any): PosCashMovementDto {
    return {
      id: m.id.toString(),
      posSessionId: m.posSessionId?.toString() ?? null,
      registerSessionId: m.registerSessionId?.toString() ?? null,
      movementType: m.movementType,
      amount: Number(m.amount.toString()),
      paymentTransactionId: m.paymentTransactionId?.toString() ?? null,
      reason: m.reason ?? null,
      authorizedByEmployeeId: m.authorizedByEmployeeId?.toString() ?? null,
      performedByEmployeeId: m.performedByEmployeeId?.toString() ?? null,
      performedByName: m.performedByEmployee
        ? `${m.performedByEmployee.firstName} ${m.performedByEmployee.lastName}`.trim()
        : undefined,
      referenceType: m.referenceType ?? null,
      referenceId: m.referenceId ?? null,
      createdAt: m.createdAt.toISOString(),
    }
  }
}

export const posRegisterService = new PosRegisterService()

