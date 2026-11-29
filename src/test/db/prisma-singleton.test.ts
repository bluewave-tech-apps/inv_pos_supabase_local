import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const {
  mockPoolEnd,
  mockPoolOn,
  mockDisconnect,
  poolCtorCalls,
  clientCtorCalls,
  MockPrismaClientV1,
  MockPrismaClientV2,
  mockPrismaState,
} = vi.hoisted(() => {
  const mockPoolEnd = vi.fn().mockResolvedValue(undefined)
  const mockPoolOn = vi.fn()
  const mockDisconnect = vi.fn().mockResolvedValue(undefined)
  const poolCtorCalls: Array<{ connectionString?: string }> = []
  const clientCtorCalls: string[] = []

  class MockPrismaClientV1 {
    $disconnect = mockDisconnect
    constructor(_opts: unknown) {
      clientCtorCalls.push('v1')
    }
  }

  class MockPrismaClientV2 {
    $disconnect = mockDisconnect
    constructor(_opts: unknown) {
      clientCtorCalls.push('v2')
    }
  }

  const mockPrismaState: {
    PrismaClient: typeof MockPrismaClientV1 | typeof MockPrismaClientV2
    Prisma: Record<string, unknown>
    $Enums: Record<string, unknown>
  } = {
    PrismaClient: MockPrismaClientV1,
    Prisma: {
      ModelName: { Warehouse: 'Warehouse' },
      WarehouseScalarFieldEnum: { id: 'id', warehouseCode: 'warehouseCode' },
    },
    $Enums: {},
  }

  return {
    mockPoolEnd,
    mockPoolOn,
    mockDisconnect,
    poolCtorCalls,
    clientCtorCalls,
    MockPrismaClientV1,
    MockPrismaClientV2,
    mockPrismaState,
  }
})

vi.mock('pg', () => {
  class MockPool {
    on = mockPoolOn
    end = mockPoolEnd
    constructor(opts: { connectionString?: string }) {
      poolCtorCalls.push(opts)
    }
  }
  return {
    default: { Pool: MockPool },
    Pool: MockPool,
  }
})

vi.mock('@prisma/adapter-pg', () => {
  class MockPrismaPg {
    constructor(_pool: unknown) {}
  }
  return { PrismaPg: MockPrismaPg }
})

vi.mock('../../generated/prisma/client.ts', () => ({
  get PrismaClient() {
    return mockPrismaState.PrismaClient
  },
  get Prisma() {
    return mockPrismaState.Prisma
  },
  get $Enums() {
    return mockPrismaState.$Enums
  },
}))

describe('Prisma singleton connectionString & schema invalidation', () => {
  const originalDbUrl = process.env.DATABASE_URL
  const originalDirectUrl = process.env.DIRECT_URL
  const globalForPrisma = globalThis as unknown as {
    prisma?: unknown
    pgPool?: unknown
    pgConnectionString?: string
    prismaSchemaFingerprint?: string
  }

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    poolCtorCalls.length = 0
    clientCtorCalls.length = 0
    globalForPrisma.prisma = undefined
    globalForPrisma.pgPool = undefined
    globalForPrisma.pgConnectionString = undefined
    globalForPrisma.prismaSchemaFingerprint = undefined
    mockPrismaState.PrismaClient = MockPrismaClientV1
    mockPrismaState.Prisma = {
      ModelName: { Warehouse: 'Warehouse' },
      WarehouseScalarFieldEnum: { id: 'id', warehouseCode: 'warehouseCode' },
    }
    mockPrismaState.$Enums = {}
  })

  afterEach(() => {
    if (originalDbUrl === undefined) {
      delete process.env.DATABASE_URL
    } else {
      process.env.DATABASE_URL = originalDbUrl
    }
    if (originalDirectUrl === undefined) {
      delete process.env.DIRECT_URL
    } else {
      process.env.DIRECT_URL = originalDirectUrl
    }
  })

  it('throws when neither DATABASE_URL nor DIRECT_URL is set', async () => {
    delete process.env.DATABASE_URL
    delete process.env.DIRECT_URL

    await expect(import('@/lib/db/prisma')).rejects.toThrow(
      /Neither DATABASE_URL nor DIRECT_URL is configured/,
    )
  })

  it('reuses cached pool & client when connectionString and schema are unchanged, and recreates when connectionString changes', async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5433/inventory'

    const mod1 = await import('@/lib/db/prisma')
    expect(poolCtorCalls).toHaveLength(1)
    expect(clientCtorCalls).toHaveLength(1)

    vi.resetModules()
    const mod2 = await import('@/lib/db/prisma')
    expect(mod2.prisma).toBe(mod1.prisma)
    expect(mod2.pgPool).toBe(mod1.pgPool)
    expect(poolCtorCalls).toHaveLength(1)

    // Simulate .env port change (6433 -> 5433 or vice versa)
    process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5434/inventory'
    vi.resetModules()
    const mod3 = await import('@/lib/db/prisma')

    expect(mod3.prisma).not.toBe(mod1.prisma)
    expect(mod3.pgPool).not.toBe(mod1.pgPool)
    expect(poolCtorCalls).toHaveLength(2)
    expect(poolCtorCalls[1]?.connectionString).toContain('localhost:5434')
    expect(mockDisconnect).toHaveBeenCalledTimes(1)
    expect(mockPoolEnd).toHaveBeenCalledTimes(1)
  })

  it('invalidates and recreates client when generated Prisma schema fields change', async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5433/inventory'

    const mod1 = await import('@/lib/db/prisma')
    expect(clientCtorCalls).toEqual(['v1'])

    // Simulate `prisma generate` adding `deletedAt` to WarehouseScalarFieldEnum
    mockPrismaState.Prisma = {
      ModelName: { Warehouse: 'Warehouse' },
      WarehouseScalarFieldEnum: {
        id: 'id',
        warehouseCode: 'warehouseCode',
        deletedAt: 'deletedAt',
      },
    }

    vi.resetModules()
    const mod2 = await import('@/lib/db/prisma')

    expect(mod2.prisma).not.toBe(mod1.prisma)
    expect(mod2.pgPool).not.toBe(mod1.pgPool)
    expect(clientCtorCalls).toEqual(['v1', 'v1'])
    expect(mockDisconnect).toHaveBeenCalledTimes(1)
    expect(mockPoolEnd).toHaveBeenCalledTimes(1)
  })

  it('invalidates and recreates client when PrismaClient constructor changes', async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:pw@localhost:5433/inventory'

    const mod1 = await import('@/lib/db/prisma')
    expect(mod1.prisma).toBeInstanceOf(MockPrismaClientV1)

    // Simulate `prisma generate` producing a new PrismaClient class with identical scalar fields
    mockPrismaState.PrismaClient = MockPrismaClientV2

    vi.resetModules()
    const mod2 = await import('@/lib/db/prisma')

    expect(mod2.prisma).not.toBe(mod1.prisma)
    expect(mod2.prisma).toBeInstanceOf(MockPrismaClientV2)
    expect(clientCtorCalls).toEqual(['v1', 'v2'])
    expect(mockDisconnect).toHaveBeenCalledTimes(1)
    expect(mockPoolEnd).toHaveBeenCalledTimes(1)
  })
})
