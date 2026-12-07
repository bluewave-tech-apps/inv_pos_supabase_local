import { PrismaClient, Prisma, $Enums } from "../../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: pg.Pool;
  pgConnectionString?: string;
  prismaSchemaFingerprint?: string;
};

function resolveConnectionString(): string {
  const configured = process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!configured) {
    throw new Error(
      "[Prisma] Neither DATABASE_URL nor DIRECT_URL is configured. Check your environment configuration.",
    );
  }

  return configured;
}

function resolveSslConfig(): pg.PoolConfig["ssl"] {
  const rawSsl = process.env.PG_SSL?.trim().toLowerCase();
  if (!rawSsl) {
    return undefined;
  }
  if (rawSsl === "no-verify") {
    return { rejectUnauthorized: false };
  }
  if (rawSsl === "true" || rawSsl === "require") {
    return {
      rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  }
  return undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function computePrismaSchemaFingerprint(): string {
  const parts: string[] = [];

  if (Prisma && typeof Prisma === "object") {
    const prismaRecord = Prisma as Record<string, unknown>;
    if (prismaRecord.ModelName && typeof prismaRecord.ModelName === "object") {
      parts.push(
        `models:${Object.keys(prismaRecord.ModelName as Record<string, unknown>)
          .sort()
          .join(",")}`,
      );
    }
    for (const [key, value] of Object.entries(prismaRecord)
      .filter(([k]) => k.endsWith("ScalarFieldEnum"))
      .sort(([a], [b]) => a.localeCompare(b))) {
      const fields =
        value && typeof value === "object"
          ? Object.keys(value as Record<string, unknown>)
              .sort()
              .join(",")
          : "";
      parts.push(`${key}:${fields}`);
    }
  }

  if ($Enums && typeof $Enums === "object") {
    for (const [key, value] of Object.entries(
      $Enums as Record<string, unknown>,
    ).sort(([a], [b]) => a.localeCompare(b))) {
      const values =
        value && typeof value === "object"
          ? Object.values(value as Record<string, unknown>)
              .map(String)
              .sort()
              .join(",")
          : "";
      parts.push(`enum:${key}:${values}`);
    }
  }

  return parts.length > 0 ? parts.join("|") : "default";
}

const connectionString = resolveConnectionString();

function initializePrismaAndPool(targetConnectionString: string): {
  prismaClient: PrismaClient;
  poolInstance: pg.Pool;
} {
  const targetSchemaFingerprint = computePrismaSchemaFingerprint();

  if (
    globalForPrisma.prisma &&
    globalForPrisma.pgPool &&
    globalForPrisma.pgConnectionString === targetConnectionString &&
    globalForPrisma.prismaSchemaFingerprint === targetSchemaFingerprint &&
    globalForPrisma.prisma instanceof PrismaClient
  ) {
    return {
      prismaClient: globalForPrisma.prisma,
      poolInstance: globalForPrisma.pgPool,
    };
  }

  // Tear down stale pool/client if connection string or generated Prisma schema/client changed during dev reload
  if (globalForPrisma.prisma) {
    const stalePrisma = globalForPrisma.prisma;
    void stalePrisma.$disconnect().catch((err) => {
      console.warn("[Prisma] Failed to disconnect stale PrismaClient:", err);
    });
  }
  if (globalForPrisma.pgPool) {
    const stalePool = globalForPrisma.pgPool;
    void stalePool.end().catch((err) => {
      console.warn("[Prisma] Failed to end stale pg.Pool:", err);
    });
  }

  const createdPool = new pg.Pool({
    connectionString: targetConnectionString,
    max: parsePositiveInt(process.env.PG_POOL_MAX, 10),
    idleTimeoutMillis: parsePositiveInt(process.env.PG_IDLE_TIMEOUT_MS, 30000),
    connectionTimeoutMillis: parsePositiveInt(
      process.env.PG_CONNECTION_TIMEOUT_MS,
      5000,
    ),
    ssl: resolveSslConfig(),
  });

  createdPool.on("error", (err) => {
    console.error("[Prisma][pg.Pool] Unexpected idle client error:", err);
  });

  const adapter = new PrismaPg(createdPool);
  const createdPrisma = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = createdPrisma;
    globalForPrisma.pgPool = createdPool;
    globalForPrisma.pgConnectionString = targetConnectionString;
    globalForPrisma.prismaSchemaFingerprint = targetSchemaFingerprint;
  }

  return {
    prismaClient: createdPrisma,
    poolInstance: createdPool,
  };
}

const { prismaClient, poolInstance } =
  initializePrismaAndPool(connectionString);

export const prisma = prismaClient;

export const pgPool = poolInstance;

export async function closePrismaPool(): Promise<void> {
  await prisma.$disconnect();
  await pgPool.end();
  globalForPrisma.prisma = undefined;
  globalForPrisma.pgPool = undefined;
  globalForPrisma.pgConnectionString = undefined;
  globalForPrisma.prismaSchemaFingerprint = undefined;
}

// Allow JSON.stringify to handle BigInt values natively
if (!("toJSON" in BigInt.prototype)) {
  (BigInt.prototype as unknown as { toJSON: () => string }).toJSON =
    function () {
      return this.toString();
    };
}

export default prisma;
