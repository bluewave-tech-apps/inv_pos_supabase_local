/**
 * 10-Persona RBAC & Scope Isolation Security Suite (US2 - T025)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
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

import * as authPermissionsRoute from '@/routes/api/dashboard/auth.permissions'
import * as overviewSummaryRoute from '@/routes/api/dashboard/overview/summary'

describe('US2: Dashboard RBAC, Scope Isolation & Financial Protection (10 Personas)', () => {
  let u: DashboardTestUniverse

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('rbac')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)
  })

  afterAll(async () => {
    if (u) await u.cleanup()
  })

  it('Persona 1: Unauthenticated requester receives 401 UNAUTHORIZED', async () => {
    const res = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      '/api/dashboard/overview/summary',
    )
    expect(res.status).toBe(401)
    expect(res.json.success).toBe(false)
    expect(res.json.error.code).toBe('UNAUTHORIZED')

    const permRes = await invokeDashboardRoute(
      authPermissionsRoute,
      'GET',
      '/api/dashboard/auth/permissions',
    )
    expect(permRes.status).toBe(401)
  })

  it('Persona 2: Authenticated employee without dashboard.view receives 403 FORBIDDEN', async () => {
    const res = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      '/api/dashboard/overview/summary',
      { token: u.personas.noDashboardView.token },
    )
    expect(res.status).toBe(403)
    expect(res.json.error.code).toBe('FORBIDDEN')
  })

  it('Persona 3: Overview-only user receives redacted financial metrics on overview', async () => {
    const res = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      '/api/dashboard/overview/summary',
      { token: u.personas.overviewOnly.token },
    )
    expect(res.status).toBe(200)
    expect(res.json.data.inventory.stock_valuation).toBeNull()
    expect(res.json.data.pos.cash_reconciliation_discrepancies).toBeNull()
  })

  it('Persona 6: Branch A manager is allowed Branch A and rejected with 403 SCOPE_VIOLATION on Branch B or Branch B warehouse', async () => {
    const okRes = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      `/api/dashboard/overview/summary?branch_id=${u.branchAId.toString()}`,
      { token: u.personas.branchAManager.token },
    )
    expect(okRes.status).toBe(200)

    const branchTamper = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      `/api/dashboard/overview/summary?branch_id=${u.branchBId.toString()}`,
      { token: u.personas.branchAManager.token },
    )
    expect(branchTamper.status).toBe(403)
    expect(branchTamper.json.error.code).toBe('SCOPE_VIOLATION')

    const whTamper = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      `/api/dashboard/overview/summary?warehouse_id=${u.warehouseB1Id.toString()}`,
      { token: u.personas.branchAManager.token },
    )
    expect(whTamper.status).toBe(403)
    expect(whTamper.json.error.code).toBe('SCOPE_VIOLATION')
  })

  it('Persona 7: Warehouse A1 clerk is rejected on Warehouse B1 and rejects mismatched branch+warehouse pair', async () => {
    const whTamper = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      `/api/dashboard/overview/summary?warehouse_id=${u.warehouseB1Id.toString()}`,
      { token: u.personas.warehouseA1Clerk.token },
    )
    expect(whTamper.status).toBe(403)
    expect(whTamper.json.error.code).toBe('SCOPE_VIOLATION')

    const mismatch = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      `/api/dashboard/overview/summary?branch_id=${u.branchBId.toString()}&warehouse_id=${u.warehouseA1Id.toString()}`,
      { token: u.personas.companyAdmin.token },
    )
    expect(mismatch.status).toBe(400)
    expect(mismatch.json.error.code).toBe('VALIDATION_ERROR')
  })

  it('Expired role assignment is strictly denied (effective_to in past)', async () => {
    const res = await invokeDashboardRoute(
      overviewSummaryRoute,
      'GET',
      '/api/dashboard/overview/summary',
      { token: u.personas.expiredAssignmentUser.token },
    )
    expect(res.status).toBe(403)
    expect(res.json.error.code).toBe('FORBIDDEN')
  })

  it('GET /api/dashboard/auth/permissions returns accurate permission booleans and scope lists', async () => {
    const res = await invokeDashboardRoute(
      authPermissionsRoute,
      'GET',
      '/api/dashboard/auth/permissions',
      { token: u.personas.branchAManager.token },
    )
    expect(res.status).toBe(200)
    expect(res.json.data.employee_id).toBe(u.personas.branchAManager.employeeId.toString())
    expect(res.json.data.permissions['dashboard.view']).toBe(true)
    expect(res.json.data.permissions['dashboard.inventory.valuation.view']).toBe(false)
    expect(res.json.data.scope.is_unrestricted).toBe(false)
    expect(res.json.data.scope.allowed_branch_ids).toContain(u.branchAId.toString())
    expect(res.json.data.scope.allowed_branch_ids).not.toContain(u.branchBId.toString())
    expect(res.json.data.scope.allowed_warehouse_ids).toContain(u.warehouseA1Id.toString())
    expect(res.json.data.scope.allowed_warehouse_ids).not.toContain(u.warehouseB1Id.toString())
  })
})
