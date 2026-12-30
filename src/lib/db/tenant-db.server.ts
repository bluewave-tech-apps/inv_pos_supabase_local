/**
 * Server-Only Multi-Schema Tenant Database Access Layer
 *
 * Enforces strict schema validation, binds validated TenantContext inside
 * database transactions, propagates PostgreSQL session GUCs (`app.current_tenant_id`,
 * `app.current_schema`), and keeps `bluewave_core` queries parameterized.
 *
 * @module lib/db/tenant-db.server
 */

import type pg from 'pg'
import type { Prisma, PrismaClient } from '@/generated/prisma/client'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'
import { getPrismaForSchema, pgPool } from './prisma'
import {
  assertValidSchemaName,
  bindTenantContextToCurrentRequest,
  getActiveTenantRequestStore,
  isValidTenantSchemaName,
  runWithTenantRequestScope,
  TenantSchemaError,
  VALID_TENANT_SCHEMA_REGEX,
} from './tenant-request-store.server'

export {
  assertValidSchemaName,
  bindTenantContextToCurrentRequest,
  getActiveTenantRequestStore,
  getPrismaForSchema,
  isValidTenantSchemaName,
  runWithTenantRequestScope,
  TenantSchemaError,
  VALID_TENANT_SCHEMA_REGEX,
}

export class TenantDatabaseAccessError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code = 'TENANT_DB_ACCESS_DENIED', status = 403) {
    super(message)
    this.name = 'TenantDatabaseAccessError'
    this.code = code
    this.status = status
  }
}

/**
 * Parameterized query helper reserved for server-side `bluewave_core` control-plane operations.
 */
export async function queryBluewaveCore<T extends pg.QueryResultRow = pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return pgPool.query<T>(sql, params)
}

/**
 * Executes `fn` inside a Prisma transaction bound to the validated tenant schema.
 * Sets transaction-local PostgreSQL context GUCs (`app.current_tenant_id`, `app.current_schema`)
 * and optionally switches to `authenticated` role with JWT claims for RLS defense-in-depth.
 */
export async function withTenantDatabaseContext<T>(
  ctx: TenantContext,
  fn: (tx: Prisma.TransactionClient, client: PrismaClient) => Promise<T>,
  options: { enforceRls?: boolean } = {},
): Promise<T> {
  if (!ctx.access.authenticated || !ctx.tenantId) {
    throw new TenantDatabaseAccessError(
      'Authenticated tenant context is required for tenant database access.',
      'UNAUTHORIZED',
      401,
    )
  }

  if (!ctx.access.canAccessApplication || !ctx.access.schemaValidated || !ctx.schemaName) {
    throw new TenantDatabaseAccessError(
      ctx.access.userMessage || 'Tenant workspace access is not active.',
      ctx.access.decisionCode,
      403,
    )
  }

  const validSchema = assertValidSchemaName(ctx.schemaName)
  const scopedClient = getPrismaForSchema(validSchema)

  return scopedClient.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${ctx.tenantId}, true)`
    await tx.$executeRaw`SELECT set_config('app.current_schema', ${validSchema}, true)`

    if (options.enforceRls) {
      const claimsJson = JSON.stringify({
        sub: ctx.userId,
        role: 'authenticated',
        tenant_id: ctx.tenantId,
        schema_name: validSchema,
      })
      await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${ctx.userId}, true)`
      await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${claimsJson}, true)`
      await tx.$executeRaw`SET LOCAL ROLE authenticated`
    }

    return fn(tx, scopedClient)
  })
}
