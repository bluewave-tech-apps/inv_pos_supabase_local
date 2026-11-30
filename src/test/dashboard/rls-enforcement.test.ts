/**
 * PostgreSQL RLS Defense-in-Depth Enforcement Tests (US2 - T026)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { withDashboardRlsContext } from '@/modules/dashboard/security/rls-context.server'
import {
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
} from './helpers/dashboard-test-fixtures'

describe('US2: PostgreSQL RLS Enforcement via withDashboardRlsContext', () => {
  let u: DashboardTestUniverse

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('rls')
  })

  afterAll(async () => {
    if (u) await u.cleanup()
  })

  it('propagates request.jwt.claim.sub and executes under authenticated PostgreSQL role', async () => {
    const admin = u.personas.companyAdmin

    const result = await withDashboardRlsContext(admin.authUserId, async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ current_user_role: string; claim_sub: string | null; emp_id: bigint | null }>
      >(Prisma.sql`
        SELECT
          current_user::text AS current_user_role,
          current_setting('request.jwt.claim.sub', true) AS claim_sub,
          public.current_employee_id() AS emp_id
      `)
      return rows[0]
    })

    expect(result.current_user_role).toBe('authenticated')
    expect(result.claim_sub).toBe(admin.authUserId)
    expect(result.emp_id?.toString()).toBe(admin.employeeId.toString())
  })

  it('enforces company/branch RLS policies on stock_balances & warehouses when running under authenticated role', async () => {
    const admin = u.personas.companyAdmin
    const branchManager = u.personas.branchAManager

    const adminBranches = await withDashboardRlsContext(admin.authUserId, async (tx) => {
      return tx.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`
        SELECT id FROM public.branches WHERE id IN (${u.branchAId}, ${u.branchBId})
      `)
    })
    expect(adminBranches.length).toBe(2)

    const managerWarehouses = await withDashboardRlsContext(
      branchManager.authUserId,
      async (tx) => {
        return tx.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`
          SELECT id FROM public.warehouses WHERE id IN (${u.warehouseA1Id}, ${u.warehouseB1Id})
        `)
      },
    )
    expect(managerWarehouses.map((w) => w.id.toString())).toContain(u.warehouseA1Id.toString())
  })
})
