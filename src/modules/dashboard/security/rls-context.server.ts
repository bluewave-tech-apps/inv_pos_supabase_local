/**
 * PostgreSQL RLS Defense-in-Depth Transaction Context Helper (Server-Only)
 * Feature: 021-company-dashboard-api
 *
 * Sets `SET LOCAL ROLE authenticated`, propagates `request.jwt.claim.sub` /
 * `request.jwt.claims` AND `app.current_tenant_id` / `app.current_schema` inside
 * a transaction bound to the validated tenant schema.
 *
 * @module modules/dashboard/security/rls-context.server
 */

import type { Prisma } from '@/generated/prisma/client'
import { getPrismaForSchema } from '@/lib/db/prisma'
import { getActiveTenantRequestStore } from '@/lib/db/tenant-request-store.server'

export async function withDashboardRlsContext<T>(
  authUserId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const store = getActiveTenantRequestStore()
  const schemaName = store?.schemaName ?? 'public'
  const tenantId = store?.tenantContext?.tenantId ?? ''
  const scopedPrisma = getPrismaForSchema(schemaName)

  const claimsJson = JSON.stringify({
    sub: authUserId,
    role: 'authenticated',
    ...(tenantId ? { tenant_id: tenantId } : {}),
  })

  return scopedPrisma.$transaction(async (tx) => {
    if (tenantId) {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`
    }
    await tx.$executeRaw`SELECT set_config('app.current_schema', ${schemaName}, true)`
    await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${authUserId}, true)`
    await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${claimsJson}, true)`
    await tx.$executeRaw`SET LOCAL ROLE authenticated`
    return fn(tx)
  })
}
