import { PrismaClient } from '../../generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  pgPool?: pg.Pool
}

const DEV_FALLBACK_DATABASE_URL =
  'postgresql://postgres:a67ff0910bd113c20dc8d25515a92eb0@localhost:5433/inventory'

function resolveConnectionString(): string | undefined {
  const configured = process.env.DATABASE_URL || process.env.DIRECT_URL
  if (configured) {
    return configured
  }

  if (process.env.NODE_ENV !== 'production') {
    return DEV_FALLBACK_DATABASE_URL
  }

  console.error(
    '[Prisma] Neither DATABASE_URL nor DIRECT_URL is set in production environment.',
  )
  return undefined
}

function resolveSslConfig(): pg.PoolConfig['ssl'] {
  const rawSsl = process.env.PG_SSL?.trim().toLowerCase()
  if (!rawSsl) {
    return undefined
  }
  if (rawSsl === 'no-verify') {
    return { rejectUnauthorized: false }
  }
  if (rawSsl === 'true' || rawSsl === 'require') {
    return {
      rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false',
    }
  }
  return undefined
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

const connectionString = resolveConnectionString()

const pool =
  globalForPrisma.pgPool ??
  (() => {
    const createdPool = new pg.Pool({
      connectionString,
      max: parsePositiveInt(process.env.PG_POOL_MAX, 10),
      idleTimeoutMillis: parsePositiveInt(process.env.PG_IDLE_TIMEOUT_MS, 30000),
      connectionTimeoutMillis: parsePositiveInt(
        process.env.PG_CONNECTION_TIMEOUT_MS,
        5000,
      ),
      ssl: resolveSslConfig(),
    })

    createdPool.on('error', (err) => {
      console.error('[Prisma][pg.Pool] Unexpected idle client error:', err)
    })

    return createdPool
  })()

const adapter = new PrismaPg(pool)

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
  globalForPrisma.pgPool = pool
}

export const pgPool = pool

export async function closePrismaPool(): Promise<void> {
  await prisma.$disconnect()
  await pool.end()
}

// Allow JSON.stringify to handle BigInt values natively
if (!('toJSON' in BigInt.prototype)) {
  ;(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
    return this.toString()
  }
}

export default prisma
