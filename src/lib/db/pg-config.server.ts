/**
 * Side-Effect-Free PostgreSQL Connection Config & Error Classification Helpers
 *
 * Centralizes SSL resolution, timeout defaults, sanitized target diagnostics,
 * and transient connection error detection without initializing pools at import time.
 *
 * @module lib/db/pg-config.server
 */

import fs from 'node:fs'
import type pg from 'pg'

export const DEFAULT_PG_CONNECTION_TIMEOUT_MS = 10_000
export const DEFAULT_PG_KEEPALIVE_INITIAL_DELAY_MS = 10_000

const TRANSIENT_PG_CODES = new Set([
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
])

const TRANSIENT_MESSAGE_SUBSTRINGS = [
  'connection terminated',
  'timeout exceeded when trying to connect',
  'timeout expired',
  'socket hang up',
]

export interface SanitizedPgTarget {
  host: string
  port: string
  database: string
  sslMode: string
  connectionTimeoutMs: number
  hasPgBouncerParam: boolean
}

export function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

export function resolvePgConnectionTimeoutMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveInt(
    env.PG_CONNECTION_TIMEOUT_MS,
    DEFAULT_PG_CONNECTION_TIMEOUT_MS,
  )
}

export function resolvePgSslConfig(
  env: NodeJS.ProcessEnv = process.env,
): pg.PoolConfig['ssl'] {
  const rawSsl = env.PG_SSL?.trim().toLowerCase()
  if (
    !rawSsl ||
    rawSsl === 'false' ||
    rawSsl === 'disable' ||
    rawSsl === 'off' ||
    rawSsl === '0'
  ) {
    return undefined
  }
  if (rawSsl === 'no-verify') {
    return { rejectUnauthorized: false }
  }
  if (rawSsl === 'true' || rawSsl === 'require') {
    const rejectUnauthorized = env.PG_SSL_REJECT_UNAUTHORIZED !== 'false'
    const caPath = env.PG_SSL_CA_PATH?.trim()
    const ca =
      caPath && fs.existsSync(caPath)
        ? fs.readFileSync(caPath, 'utf8')
        : undefined
    return {
      rejectUnauthorized,
      ...(ca ? { ca } : {}),
    }
  }
  return undefined
}

export function describePgTarget(
  rawConnectionString?: string,
  env: NodeJS.ProcessEnv = process.env,
): SanitizedPgTarget {
  const sslMode = env.PG_SSL?.trim().toLowerCase() || 'disabled'
  const connectionTimeoutMs = resolvePgConnectionTimeoutMs(env)
  const target = rawConnectionString || env.DATABASE_URL || env.DIRECT_URL

  if (!target) {
    return {
      host: 'unknown',
      port: 'unknown',
      database: 'unknown',
      sslMode,
      connectionTimeoutMs,
      hasPgBouncerParam: false,
    }
  }

  try {
    const parsed = new URL(target)
    const database = parsed.pathname.replace(/^\/+/, '') || 'postgres'
    return {
      host: parsed.hostname || 'unknown',
      port: parsed.port || '5432',
      database,
      sslMode,
      connectionTimeoutMs,
      hasPgBouncerParam: parsed.searchParams.has('pgbouncer'),
    }
  } catch {
    return {
      host: 'unknown',
      port: 'unknown',
      database: 'unknown',
      sslMode,
      connectionTimeoutMs,
      hasPgBouncerParam: false,
    }
  }
}

function getErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const record = err as { code?: unknown; errno?: unknown }
  if (typeof record.code === 'string' && record.code.trim().length > 0) {
    return record.code.trim()
  }
  if (typeof record.errno === 'string' && record.errno.trim().length > 0) {
    return record.errno.trim()
  }
  return undefined
}

function getErrorMessage(err: unknown): string | undefined {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    return typeof msg === 'string' ? msg : undefined
  }
  if (typeof err === 'string') return err
  return undefined
}

function redactConnectionCredentials(message: string | undefined): string | undefined {
  if (!message) return message
  return message.replace(
    /\b(postgres(?:ql)?):\/\/([^:\s/@]+):([^@\s/]+)@/gi,
    '$1://***:***@',
  )
}

export function isTransientPgConnectionError(err: unknown): boolean {
  let current: unknown = err
  for (let depth = 0; depth < 3 && current; depth++) {
    const code = getErrorCode(current)
    if (code && TRANSIENT_PG_CODES.has(code)) {
      return true
    }

    const message = getErrorMessage(current)?.toLowerCase()
    if (
      message &&
      TRANSIENT_MESSAGE_SUBSTRINGS.some((needle) => message.includes(needle))
    ) {
      return true
    }

    if (typeof current === 'object' && current !== null && 'cause' in current) {
      current = (current as { cause?: unknown }).cause
    } else {
      break
    }
  }
  return false
}

export function formatPgErrorDiagnostics(
  err: unknown,
  context?: {
    connectionString?: string
    elapsedMs?: number
    attempt?: number
  },
): Record<string, unknown> {
  const cause =
    err && typeof err === 'object' && 'cause' in err
      ? (err as { cause?: unknown }).cause
      : undefined

  return {
    code: getErrorCode(err) ?? null,
    message: redactConnectionCredentials(getErrorMessage(err)) ?? 'Unknown error',
    causeCode: getErrorCode(cause) ?? null,
    causeMessage: redactConnectionCredentials(getErrorMessage(cause)) ?? null,
    transient: isTransientPgConnectionError(err),
    ...(context?.elapsedMs !== undefined ? { elapsedMs: context.elapsedMs } : {}),
    ...(context?.attempt !== undefined ? { attempt: context.attempt } : {}),
    target: describePgTarget(context?.connectionString),
  }
}
