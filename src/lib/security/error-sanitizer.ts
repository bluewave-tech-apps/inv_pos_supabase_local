/**
 * Centralized API Error Sanitizer
 *
 * Prevents leaking Prisma queries, PostgreSQL SQLSTATE codes, stack traces,
 * filesystem paths, or connection strings in HTTP error responses while
 * preserving intentional domain, validation, and authorization messages.
 *
 * @module lib/security/error-sanitizer
 */

const PRISMA_ERROR_NAME_RE =
  /^PrismaClient(KnownRequestError|UnknownRequestError|RustPanicError|InitializationError|ValidationError)$/
const PRISMA_CODE_RE = /^P\d{4}$/
const PG_SQLSTATE_RE = /^[0-9A-Z]{5}$/
const INTERNAL_LEAK_RE =
  /(\bSELECT\b[\s\S]+\bFROM\b|\bINSERT\s+INTO\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|prisma\.|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|postgres(ql)?:\/\/|\bat\s+[^\n]+\([^)]+:\d+:\d+\)|Invalid `prisma\.|Unique constraint failed on the)/i

export interface SanitizedErrorResult {
  message: string
  isInternalError: boolean
}

export function sanitizeClientErrorMessage(
  error: unknown,
  fallbackMessage = 'Internal server error',
): SanitizedErrorResult {
  if (!error || typeof error !== 'object') {
    const raw = typeof error === 'string' ? error : ''
    if (raw && INTERNAL_LEAK_RE.test(raw)) {
      console.error('[api-error] Suppressed internal error string:', raw)
      return { message: fallbackMessage, isInternalError: true }
    }
    return { message: raw || fallbackMessage, isInternalError: false }
  }

  const errObj = error as {
    name?: unknown
    code?: unknown
    message?: unknown
    clientVersion?: unknown
  }
  const name = typeof errObj.name === 'string' ? errObj.name : ''
  const code = typeof errObj.code === 'string' ? errObj.code : ''
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj.message === 'string'
        ? errObj.message
        : ''

  const isPrismaOrDb =
    PRISMA_ERROR_NAME_RE.test(name) ||
    PRISMA_CODE_RE.test(code) ||
    PG_SQLSTATE_RE.test(code) ||
    typeof errObj.clientVersion === 'string'

  if (isPrismaOrDb || INTERNAL_LEAK_RE.test(rawMessage)) {
    console.error('[api-error] Suppressed internal database/system error:', {
      name,
      code,
      message: rawMessage,
    })
    return { message: fallbackMessage, isInternalError: true }
  }

  return {
    message: rawMessage || fallbackMessage,
    isInternalError: false,
  }
}
