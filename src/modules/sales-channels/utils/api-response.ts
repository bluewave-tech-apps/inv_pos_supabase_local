/**
 * Shared HTTP Response & Error Serialization Helpers for Sales Channels API Routes
 * Feature: 015-sales-channels-management
 */

import { defaultSecurityHeaders } from '@/lib/security/headers'
import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer'
import { AuthGuardError } from '@/modules/auth/services/request-guard.server'
import { ZodError } from 'zod'
import { SalesChannelAuthError } from '../services/sales-channel-auth.service'

export function serializeBigInts<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_key, val) => (typeof val === 'bigint' ? val.toString() : val))
  ) as T
}

export function jsonOk(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(serializeBigInts(payload)), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      ...defaultSecurityHeaders,
    },
  })
}

export function jsonCreated(payload: unknown): Response {
  return jsonOk(payload, 201)
}

export function jsonError(error: unknown, fallbackStatus = 400): Response {
  if (error instanceof AuthGuardError) {
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status: error.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof SalesChannelAuthError) {
    const status = error.code === 'UNAUTHORIZED' ? 401 : 403
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof ZodError) {
    return new Response(
      JSON.stringify({
        error: error.issues.map((i) => i.message).join('; '),
        code: 'VALIDATION_ERROR',
        issues: error.issues,
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...defaultSecurityHeaders,
        },
      }
    )
  }

  const errObj = error as { code?: string; message?: string }
  const sanitized = sanitizeClientErrorMessage(error, 'Unexpected server error')
  if (sanitized.isInternalError) {
    return new Response(
      JSON.stringify({ error: sanitized.message, code: 'INTERNAL_ERROR' }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          ...defaultSecurityHeaders,
        },
      }
    )
  }

  const message = sanitized.message
  const lower = message.toLowerCase()
  let status = fallbackStatus
  let code = errObj?.code

  if (code === 'CHANNEL_HAS_HISTORICAL_TRANSACTIONS' || lower.includes('channel_has_historical_transactions')) {
    status = 409
    code = 'CHANNEL_HAS_HISTORICAL_TRANSACTIONS'
  } else if (lower.includes('unauthorized') || lower.includes('forbidden')) {
    status = 403
  } else if (lower.includes('not found')) {
    status = 404
  } else if (
    lower.includes('conflict') ||
    lower.includes('already exists') ||
    lower.includes('duplicate') ||
    lower.includes('unique constraint') ||
    lower.includes('immutable') ||
    lower.includes('overlap')
  ) {
    status = 409
  } else if (
    lower.includes('currency mismatch') ||
    lower.includes('currency_mismatch') ||
    lower.includes('allow_negative_stock') ||
    lower.includes('allocation_exceeds') ||
    lower.includes('invalid_fulfillment') ||
    lower.includes('payment_method_not_allowed') ||
    lower.includes('not active') ||
    lower.includes('cannot publish')
  ) {
    status = 422
  }

  return new Response(
    JSON.stringify(code ? { error: message, code } : { error: message }),
    {
      status,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    }
  )
}

export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request
): Promise<T> {
  try {
    const text = await request.text()
    if (!text.trim()) return {} as T
    return JSON.parse(text) as T
  } catch {
    return {} as T
  }
}

