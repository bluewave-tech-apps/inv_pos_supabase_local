/**
 * POS & Employee Shifts Dashboard API Tests (US6 - T078)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import {
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
} from './helpers/dashboard-test-fixtures'

const { tokenUserMap } = vi.hoisted(() => ({
  tokenUserMap: new Map<string, { id: string; email: string }>(),
}))

vi.mock('@/modules/auth/services/auth-session.server', async () => {
  const actual = await vi.importActual<
    typeof import('@/modules/auth/services/auth-session.server')
  >('@/modules/auth/services/auth-session.server')
  return {
    ...actual,
    resolveAuthenticatedUser: vi.fn(async (explicitToken?: string) => {
      if (!explicitToken) return null
      const u = tokenUserMap.get(explicitToken)
      return u ? ({ id: u.id, email: u.email } as any) : null
    }),
  }
})

import * as terminalsRoute from '@/routes/api/dashboard/pos/terminals'
import * as activeSessionsRoute from '@/routes/api/dashboard/pos/active-sessions'
import * as registerSessionsRoute from '@/routes/api/dashboard/pos/register-sessions'
import * as cashVariancesRoute from '@/routes/api/dashboard/pos/cash-variances'
import * as shiftsActiveRoute from '@/routes/api/dashboard/shifts/active'
import * as shiftsUpcomingRoute from '@/routes/api/dashboard/shifts/upcoming'
import * as shiftsAttendanceRoute from '@/routes/api/dashboard/shifts/attendance'

describe('US6: POS & Employee Shifts Dashboard APIs', () => {
  let u: DashboardTestUniverse
  let storeId: string
  let terminalActiveNoRegId: string
  let terminalWithRegId: string
  let cashRegisterId: string
  let closedRegSessionId: bigint
  let shiftId: bigint
  let calendarEventId: string

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('pos')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    const store = await prisma.store.create({
      data: {
        branchId: u.branchAId,
        storeCode: `STR-POS-${u.suffix}`,
        name: `POS Store ${u.suffix}`,
        currencyId: u.currencyId,
      },
    })
    storeId = store.id

    // Terminal 1: ACTIVE with NO open register session & NO device heartbeat
    const t1 = await prisma.posTerminal.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        assignedWarehouseId: u.warehouseA1Id,
        terminalCode: `TRM-1-${u.suffix}`,
        name: `Terminal 1 ${u.suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    })
    terminalActiveNoRegId = t1.id

    // Terminal 2: ACTIVE with closed register session (variance = -20)
    const t2 = await prisma.posTerminal.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        assignedWarehouseId: u.warehouseA1Id,
        terminalCode: `TRM-2-${u.suffix}`,
        name: `Terminal 2 ${u.suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    })
    terminalWithRegId = t2.id

    const reg = await prisma.posCashRegister.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        registerCode: `REG-${u.suffix}`,
        name: `Register 1 ${u.suffix}`,
        currencyId: u.currencyId,
        status: 'ACTIVE',
      },
    })
    cashRegisterId = reg.id

    // Formula check: opening 500 + cashSales 1200 + cashIn 50 - cashRefunds 100 - cashOut 150 + adj 0 = 1500 expected
    // Actual = 1480 -> variance = -20
    const rs = await prisma.posRegisterSession.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        cashRegisterId,
        posTerminalId: terminalWithRegId,
        openedByEmployeeId: u.personas.companyAdmin.employeeId,
        status: 'PENDING_VARIANCE_APPROVAL',
        openingBalance: 500,
        cashSalesTotal: 1200,
        cashRefundsTotal: 100,
        cashInTotal: 50,
        cashOutTotal: 150,
        adjustmentTotal: 0,
        expectedCash: 1500,
        actualCash: 1480,
        cashVariance: -20,
        closedAt: new Date(),
      },
    })
    closedRegSessionId = rs.id

    const shift = await prisma.posEmployeeShift.create({
      data: {
        companyId: u.companyId,
        branchId: u.branchAId,
        storeId,
        posTerminalId: terminalWithRegId,
        registerSessionId: closedRegSessionId,
        employeeId: u.personas.branchAManager.employeeId,
        status: 'ACTIVE',
        salesCount: 8,
        salesTotal: 1200,
        returnsTotal: 100,
      },
    })
    shiftId = shift.id

    const cal = await prisma.calendarEvent.create({
      data: {
        id: randomUUID(),
        storeId,
        title: `Morning Shift ${u.suffix}`,
        eventType: 'STAFF_SHIFT',
        start: new Date(Date.now() + 3_600_000),
        end: new Date(Date.now() + 28_800_000),
        status: 'CONFIRMED',
      },
    })
    calendarEventId = cal.id
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      if (calendarEventId) await tx.calendarEvent.deleteMany({ where: { id: calendarEventId } })
      if (shiftId) await tx.posEmployeeShift.deleteMany({ where: { id: shiftId } })
      if (closedRegSessionId) await tx.posRegisterSession.deleteMany({ where: { id: closedRegSessionId } })
      if (cashRegisterId) await tx.posCashRegister.deleteMany({ where: { id: cashRegisterId } })
      const tIds = [terminalActiveNoRegId, terminalWithRegId].filter(Boolean)
      if (tIds.length > 0) await tx.posTerminal.deleteMany({ where: { id: { in: tIds } } })
      if (storeId) await tx.store.deleteMany({ where: { id: storeId } })
    })
    await u.cleanup()
  })

  it('keeps POS Terminals, Register Sessions, and Employee Shifts strictly independent and omits fabricated online status', async () => {
    const [termRes, actSessRes] = await Promise.all([
      invokeDashboardRoute(
        terminalsRoute,
        'GET',
        `/api/dashboard/pos/terminals?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        activeSessionsRoute,
        'GET',
        `/api/dashboard/pos/active-sessions?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(termRes.status).toBe(200)
    const t1 = termRes.json.data.find((t: any) => t.terminal_id === terminalActiveNoRegId)
    expect(t1).toBeDefined()
    expect(t1.terminal_status).toBe('ACTIVE')
    expect(t1.active_register_session_id).toBeNull()
    expect(t1.device_last_seen_at).toBeNull()
    expect('is_online' in t1).toBe(false)

    // Neither terminal has an OPEN register session -> active-sessions is empty for Branch A
    expect(actSessRes.status).toBe(200)
    expect(actSessRes.json.data.length).toBe(0)
  })

  it('calculates expected cash & variance using pos-math.ts and Persona 5 redacts cash_variance without permission', async () => {
    const [varRes, regNoPerm, varDenied] = await Promise.all([
      invokeDashboardRoute(
        cashVariancesRoute,
        'GET',
        `/api/dashboard/pos/cash-variances?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        registerSessionsRoute,
        'GET',
        '/api/dashboard/pos/register-sessions',
        { token: u.personas.posNoCashVariance.token },
      ),
      invokeDashboardRoute(
        cashVariancesRoute,
        'GET',
        '/api/dashboard/pos/cash-variances',
        { token: u.personas.posNoCashVariance.token },
      ),
    ])

    expect(varRes.status).toBe(200)
    expect(Number(varRes.json.data[0].expected_closing_cash)).toBe(1500)
    expect(Number(varRes.json.data[0].cash_variance)).toBe(-20)

    expect(regNoPerm.status).toBe(200)
    expect(regNoPerm.json.data[0].cash_variance).toBeNull()
    expect(regNoPerm.json.data[0].actual_closing_cash).toBeNull()
    expect(varDenied.status).toBe(403)
  })

  it('returns active shifts, upcoming STAFF_SHIFT calendar events, and attendance with explicit data_source_note', async () => {
    const [shAct, shUp, shAtt] = await Promise.all([
      invokeDashboardRoute(
        shiftsActiveRoute,
        'GET',
        `/api/dashboard/shifts/active?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        shiftsUpcomingRoute,
        'GET',
        `/api/dashboard/shifts/upcoming?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
      invokeDashboardRoute(
        shiftsAttendanceRoute,
        'GET',
        `/api/dashboard/shifts/attendance?branch_id=${u.branchAId.toString()}`,
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(shAct.status).toBe(200)
    expect(shAct.json.data.length).toBe(1)
    expect(shUp.status).toBe(200)
    expect(shUp.json.data.some((e: any) => e.event_id === calendarEventId)).toBe(true)
    expect(shAtt.status).toBe(200)
    expect(shAtt.json.data.data_source_note).toContain('pos_employee_shifts')
  })
})
