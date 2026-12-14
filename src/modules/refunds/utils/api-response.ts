/**
 * BigInt & Decimal safe API response helpers for Refund Management routes.
 */

import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer'
import { AuthGuardError } from '@/modules/auth/services/request-guard.server'

export function serializeJsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => {
      if (typeof v === 'bigint') return v.toString()
      if (v && typeof v === 'object' && 'toFixed' in v && typeof v.toFixed === 'function') {
        return v.toString()
      }
      return v
    }),
  ) as T
}

export function jsonOk(data: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(serializeJsonSafe(data)), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
}

export function jsonCreated(data: unknown): Response {
  return new Response(JSON.stringify(serializeJsonSafe(data)), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function jsonError(err: unknown): Response {
  if (err instanceof AuthGuardError) {
    return new Response(
      JSON.stringify({ error: err.message, code: err.code }),
      {
        status: err.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        },
      },
    )
  }

  const errorObj = err as {
    status?: number
    code?: string
    message?: string
    name?: string
    issues?: unknown
  }

  let status = errorObj?.status ?? 500
  if (errorObj?.name === 'ZodError') status = 400
  if (errorObj?.code === 'P2002') status = 409
  if (errorObj?.code === 'P2025') status = 404

  const sanitized = sanitizeClientErrorMessage(err, 'Internal server error')
  const message = sanitized.message

  return new Response(
    JSON.stringify({
      error: message,
      code: sanitized.isInternalError ? 'INTERNAL_ERROR' : (errorObj?.code ?? 'REFUND_ERROR'),
      ...(errorObj?.issues && !sanitized.isInternalError ? { issues: errorObj.issues } : {}),
    }),
    {
      status: sanitized.isInternalError && status === 500 ? 500 : status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      },
    },
  )
}

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  const text = await request.text()
  if (!text) return {} as T
  return JSON.parse(text) as T
}
