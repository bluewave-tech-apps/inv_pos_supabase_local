import 'dotenv/config'
import { PrismaClient } from '../../generated/prisma/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  pgPool?: pg.Pool
}

const connectionString =
  process.env.DIRECT_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:a67ff0910bd113c20dc8d25515a92eb0@localhost:5433/inventory'

const pool =
  globalForPrisma.pgPool ??
  new pg.Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  })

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

// Allow JSON.stringify to handle BigInt values natively
if (!('toJSON' in BigInt.prototype)) {
  ;(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
    return this.toString()
  }
}

export default prisma
