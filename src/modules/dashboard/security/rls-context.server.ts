/**
 * PostgreSQL RLS Defense-in-Depth Transaction Context Helper (Server-Only)
 * Feature: 021-company-dashboard-api
 *
 * Sets `SET LOCAL ROLE authenticated` and propagates `request.jwt.claim.sub` /
 * `request.jwt.claims` inside a transaction so PostgreSQL RLS policies and
 * `public.current_employee_id()` enforce isolation even when Prisma connects as owner.
 *
 * @module modules/dashboard/security/rls-context.server
 */

import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'

export async function withDashboardRlsContext<T>(
  authUserId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const claimsJson = JSON.stringify({
    sub: authUserId,
    role: 'authenticated',
  })

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${authUserId}, true)`
    await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${claimsJson}, true)`
    await tx.$executeRaw`SET LOCAL ROLE authenticated`
    return fn(tx)
  })
}
