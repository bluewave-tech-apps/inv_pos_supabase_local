import fs from 'node:fs'
import { PrismaClient, Prisma, $Enums } from '../../generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import {
  assertValidSchemaName,
  getActiveTenantRequestStore,
  TenantSchemaError,
} from './tenant-request-store.server'

const MAX_SCHEMA_PRISMA_CLIENTS = 50

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  pgPool?: pg.Pool
  pgConnectionString?: string
  pgSslFingerprint?: string
  prismaSchemaFingerprint?: string
  schemaPrismaClients?: Map<string, PrismaClient>
}

export function resolveDatabaseConnectionString(
  sslConfig: pg.PoolConfig['ssl'] = resolvePgSslConfig(),
): string {
  const configured =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim()
  if (!configured) {
    throw new Error(
      '[Prisma] Neither DATABASE_URL nor DIRECT_URL is configured. Check your environment configuration.',
    )
  }

  if (sslConfig === false) {
    try {
      const parsed = new URL(configured)
      for (const key of Array.from(parsed.searchParams.keys())) {
        const lower = key.toLowerCase()
        if (lower === 'sslmode' || lower === 'ssl') {
          parsed.searchParams.delete(key)
        }
      }
      return parsed.toString()
    } catch {
      return configured
    }
  }

  return configured
}

export function resolvePgSslConfig(): pg.PoolConfig['ssl'] {
  const rawSsl = process.env.PG_SSL?.trim().toLowerCase()
  if (!rawSsl) {
    return undefined
  }
  if (
    rawSsl === 'false' ||
    rawSsl === 'disable' ||
    rawSsl === 'off' ||
    rawSsl === '0'
  ) {
    return false
  }
  if (rawSsl === 'no-verify') {
    return { rejectUnauthorized: false }
  }
  if (rawSsl === 'true' || rawSsl === 'require') {
    const rejectUnauthorized = process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false'
    const caPath = process.env.PG_SSL_CA_PATH?.trim()
    const ca = caPath && fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : undefined
    return {
      rejectUnauthorized,
      ...(ca ? { ca } : {}),
    }
  }
  return undefined
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

export function resolvePgConnectionTimeoutMs(): number {
  return parsePositiveInt(process.env.PG_CONNECTION_TIMEOUT_MS, 10000)
}

function computeSslFingerprint(sslConfig: pg.PoolConfig['ssl']): string {
  if (sslConfig === false) return 'false'
  if (sslConfig === undefined) return 'undefined'
  if (typeof sslConfig === 'boolean') return String(sslConfig)
  return JSON.stringify({
    rejectUnauthorized: sslConfig.rejectUnauthorized ?? true,
    hasCa: Boolean(sslConfig.ca),
  })
}

function computePrismaSchemaFingerprint(): string {
  const parts: string[] = []

  if (Prisma && typeof Prisma === 'object') {
    const prismaRecord = Prisma as Record<string, unknown>
    if (prismaRecord.ModelName && typeof prismaRecord.ModelName === 'object') {
      parts.push(
        `models:${Object.keys(prismaRecord.ModelName as Record<string, unknown>)
          .sort()
          .join(',')}`,
      )
    }
    for (const [key, value] of Object.entries(prismaRecord)
      .filter(([k]) => k.endsWith('ScalarFieldEnum'))
      .sort(([a], [b]) => a.localeCompare(b))) {
      const fields =
        value && typeof value === 'object'
          ? Object.keys(value as Record<string, unknown>)
              .sort()
              .join(',')
          : ''
      parts.push(`${key}:${fields}`)
    }
  }

  if ($Enums && typeof $Enums === 'object') {
    for (const [key, value] of Object.entries(
      $Enums as Record<string, unknown>,
    ).sort(([a], [b]) => a.localeCompare(b))) {
      const values =
        value && typeof value === 'object'
          ? Object.values(value as Record<string, unknown>)
              .map(String)
              .sort()
              .join(',')
          : ''
      parts.push(`enum:${key}:${values}`)
    }
  }

  parts.push('adapter:tenant-scoped-search-path-v1')

  return parts.length > 0 ? parts.join('|') : 'default'
}

const connectionString = resolveDatabaseConnectionString()

function disposeSchemaClientMap(): void {
  if (!globalForPrisma.schemaPrismaClients) return
  for (const client of globalForPrisma.schemaPrismaClients.values()) {
    void client.$disconnect().catch(() => {})
  }
  globalForPrisma.schemaPrismaClients.clear()
}

function initializePrismaAndPool(targetConnectionString: string): {
  prismaClient: PrismaClient
  poolInstance: pg.Pool
} {
  const targetSchemaFingerprint = computePrismaSchemaFingerprint()
  const targetSslConfig = resolvePgSslConfig()
  const targetSslFingerprint = computeSslFingerprint(targetSslConfig)

  if (
    globalForPrisma.prisma &&
    globalForPrisma.pgPool &&
    globalForPrisma.pgConnectionString === targetConnectionString &&
    globalForPrisma.pgSslFingerprint === targetSslFingerprint &&
    globalForPrisma.prismaSchemaFingerprint === targetSchemaFingerprint &&
    globalForPrisma.prisma instanceof PrismaClient
  ) {
    return {
      prismaClient: globalForPrisma.prisma,
      poolInstance: globalForPrisma.pgPool,
    }
  }

  disposeSchemaClientMap()

  // Tear down stale pool/client if connection string or generated Prisma schema/client changed during dev reload
  if (globalForPrisma.prisma) {
    const stalePrisma = globalForPrisma.prisma
    void stalePrisma.$disconnect().catch((err) => {
      console.warn('[Prisma] Failed to disconnect stale PrismaClient:', err)
    })
  }
  if (globalForPrisma.pgPool) {
    const stalePool = globalForPrisma.pgPool
    void stalePool.end().catch((err) => {
      console.warn('[Prisma] Failed to end stale pg.Pool:', err)
    })
  }

  const createdPool = new pg.Pool({
    connectionString: targetConnectionString,
    max: parsePositiveInt(process.env.PG_POOL_MAX, 10),
    idleTimeoutMillis: parsePositiveInt(process.env.PG_IDLE_TIMEOUT_MS, 30000),
    connectionTimeoutMillis: resolvePgConnectionTimeoutMs(),
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ssl: targetSslConfig,
  })

  createdPool.on('error', (err) => {
    console.error('[Prisma][pg.Pool] Unexpected idle client error:', err)
  })

  const adapter = new PrismaPg(createdPool, { disposeExternalPool: false })
  const createdPrisma = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

  // Persist singleton references in all environments so prod-server's graceful shutdown
  // can call closeDbPoolsIfActive() on globalThis.pgPool and drain connections cleanly.
  globalForPrisma.prisma = createdPrisma
  globalForPrisma.pgPool = createdPool
  globalForPrisma.pgConnectionString = targetConnectionString
  globalForPrisma.pgSslFingerprint = targetSslFingerprint
  globalForPrisma.prismaSchemaFingerprint = targetSchemaFingerprint

  return {
    prismaClient: createdPrisma,
    poolInstance: createdPool,
  }
}

const { prismaClient: defaultPrisma, poolInstance } =
  initializePrismaAndPool(connectionString)

export const pgPool = poolInstance

const schemaClientCache: Map<string, PrismaClient> =
  globalForPrisma.schemaPrismaClients ?? new Map<string, PrismaClient>()
globalForPrisma.schemaPrismaClients = schemaClientCache

class TenantScopedPrismaPg extends PrismaPg {
  private readonly tenantSchema: string

  constructor(pool: pg.Pool, schema: string) {
    super(pool, {
      schema,
      disposeExternalPool: false,
    })
    this.tenantSchema = assertValidSchemaName(schema)
  }

  override async connect(): Promise<Awaited<ReturnType<PrismaPg['connect']>>> {
    const baseAdapter = await super.connect()
    const searchPathSql = `SET LOCAL search_path TO "${this.tenantSchema}", public, extensions`

    const startScopedTransaction: typeof baseAdapter.startTransaction = async (
      isolationLevel,
    ) => {
      const tx = await baseAdapter.startTransaction(isolationLevel)
      try {
        await tx.executeRaw({ sql: searchPathSql, args: [], argTypes: [] })
        return tx
      } catch (error) {
        try {
          await tx.executeRaw({ sql: 'ROLLBACK', args: [], argTypes: [] })
        } catch {
          // Ignore secondary rollback errors
        }
        await tx.rollback()
        throw error
      }
    }

    const runInScopedTx = async <T>(
      operation: (
        tx: Awaited<ReturnType<typeof baseAdapter.startTransaction>>,
      ) => Promise<T>,
    ): Promise<T> => {
      const tx = await startScopedTransaction()
      try {
        const result = await operation(tx)
        await tx.executeRaw({ sql: 'COMMIT', args: [], argTypes: [] })
        await tx.commit()
        return result
      } catch (error) {
        try {
          await tx.executeRaw({ sql: 'ROLLBACK', args: [], argTypes: [] })
        } catch {
          // Ignore secondary rollback errors
        }
        await tx.rollback()
        throw error
      }
    }

    return new Proxy(baseAdapter, {
      get(target, prop) {
        if (prop === 'startTransaction') {
          return startScopedTransaction
        }
        if (prop === 'queryRaw') {
          return (query: Parameters<typeof baseAdapter.queryRaw>[0]) =>
            runInScopedTx((tx) => tx.queryRaw(query))
        }
        if (prop === 'executeRaw') {
          return (query: Parameters<typeof baseAdapter.executeRaw>[0]) =>
            runInScopedTx((tx) => tx.executeRaw(query))
        }
        const value = Reflect.get(target, prop, target)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
  }
}

/**
 * Returns a schema-scoped PrismaClient backed by the shared pg.Pool.
 * Validates schemaName strictly before constructing or returning the client.
 */
export function getPrismaForSchema(schemaName: string): PrismaClient {
  const validSchema = assertValidSchemaName(schemaName)
  if (validSchema === 'public') {
    return defaultPrisma
  }

  const existing = schemaClientCache.get(validSchema)
  if (existing) {
    // Refresh LRU order
    schemaClientCache.delete(validSchema)
    schemaClientCache.set(validSchema, existing)
    return existing
  }

  if (schemaClientCache.size >= MAX_SCHEMA_PRISMA_CLIENTS) {
    const oldestKey = schemaClientCache.keys().next().value
    if (oldestKey) {
      const oldestClient = schemaClientCache.get(oldestKey)
      schemaClientCache.delete(oldestKey)
      if (oldestClient) {
        void oldestClient.$disconnect().catch(() => {})
      }
    }
  }

  const adapter = new TenantScopedPrismaPg(pgPool, validSchema)

  const scopedClient = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

  schemaClientCache.set(validSchema, scopedClient)
  return scopedClient
}

export function getDefaultPrismaClient(): PrismaClient {
  return defaultPrisma
}

function resolveActivePrismaClient(): PrismaClient {
  const store = getActiveTenantRequestStore()
  if (!store) {
    return defaultPrisma
  }
  if (store.schemaName) {
    return store.schemaName === 'public'
      ? defaultPrisma
      : getPrismaForSchema(store.schemaName)
  }
  if (store.authUserId) {
    throw new TenantSchemaError(
      'Authenticated request attempted tenant database access without a validated active tenant schema.',
    )
  }
  return defaultPrisma
}

/**
 * Transparent schema-routing Prisma proxy.
 * Routes all model queries and transactions to the validated tenant schema
 * bound to the active AsyncLocalStorage request context, defaulting to `public`.
 */
export const prisma: PrismaClient = new Proxy(defaultPrisma, {
  get(_target, prop) {
    const active = resolveActivePrismaClient()
    const value = Reflect.get(active, prop, active)
    return typeof value === 'function' ? value.bind(active) : value
  },
})

export async function closePrismaPool(): Promise<void> {
  for (const client of schemaClientCache.values()) {
    await client.$disconnect().catch(() => {})
  }
  schemaClientCache.clear()
  await defaultPrisma.$disconnect()
  await pgPool.end()
  globalForPrisma.prisma = undefined
  globalForPrisma.pgPool = undefined
  globalForPrisma.pgConnectionString = undefined
  globalForPrisma.pgSslFingerprint = undefined
  globalForPrisma.prismaSchemaFingerprint = undefined
  globalForPrisma.schemaPrismaClients = undefined
}

// Allow JSON.stringify to handle BigInt values natively
if (!('toJSON' in BigInt.prototype)) {
  (BigInt.prototype as unknown as { toJSON: () => string }).toJSON =
    function () {
      return this.toString()
    }
}

export default prisma
