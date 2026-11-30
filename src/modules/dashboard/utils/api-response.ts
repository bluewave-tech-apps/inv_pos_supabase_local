/**
 * BigInt / Decimal Safe JSON Serializer & Standard Dashboard Envelope Helpers
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/utils/api-response
 */

import { ZodError } from 'zod'
import { defaultSecurityHeaders } from '@/lib/security/headers'
import type {
  DashboardApiError,
  DashboardApiSuccess,
  DashboardErrorCode,
  DashboardPaginationMeta,
} from '../types/dashboard.types'
import { DashboardHttpError } from './dashboard-errors'

function isDecimalLike(val: unknown): val is { toFixed?: () => string; toString: () => string } {
  if (!val || typeof val !== 'object') return false
  const ctorName = (val as { constructor?: { name?: string } }).constructor?.name
  return ctorName === 'Decimal' || ('d' in val && 'e' in val && 's' in val && typeof (val as { toString?: unknown }).toString === 'function')
}

/**
 * Recursively convert BigInt, Prisma.Decimal, and Date instances into JSON-safe values
 * without floating-point precision loss.
 */
export function serializeDashboardValue<T>(value: T): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (isDecimalLike(value)) return value.toString()
  if (Array.isArray(value)) return value.map((item) => serializeDashboardValue(item))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = serializeDashboardValue(v)
      }
    }
    return out
  }
  return value
}

export function buildPaginationMeta(
  page: number,
  pageSize: number,
  totalItems: number,
): DashboardPaginationMeta {
  const safePageSize = Math.max(1, pageSize)
  const safeTotal = Math.max(0, totalItems)
  return {
    page: Math.max(1, page),
    page_size: safePageSize,
    total_items: safeTotal,
    total_pages: safeTotal === 0 ? 0 : Math.ceil(safeTotal / safePageSize),
  }
}

export function dashboardJsonOk<T>(
  data: T,
  options?: {
    status?: number
    filters?: Record<string, unknown>
    pagination?: DashboardPaginationMeta | null
    extraHeaders?: Record<string, string>
  },
): Response {
  const envelope: DashboardApiSuccess<unknown> = {
    success: true,
    data: serializeDashboardValue(data),
    meta: {
      generated_at: new Date().toISOString(),
      filters: (serializeDashboardValue(options?.filters ?? {}) as Record<string, unknown>) ?? {},
      pagination: options?.pagination ?? null,
    },
  }

  return new Response(JSON.stringify(envelope), {
    status: options?.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...defaultSecurityHeaders,
      ...(options?.extraHeaders ?? {}),
    },
  })
}

export function dashboardErrorResponse(
  status: number,
  code: DashboardErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Response {
  const payload: DashboardApiError = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details: serializeDashboardValue(details) as Record<string, unknown> } : {}),
    },
  }

  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...defaultSecurityHeaders,
    },
  })
}

/**
 * Map known errors cleanly and scrub unexpected internal errors so SQL, schema details,
 * credentials, or stack traces are never exposed in HTTP responses.
 */
export function dashboardJsonError(error: unknown): Response {
  if (error instanceof DashboardHttpError) {
    return dashboardErrorResponse(error.status, error.code, error.message, error.details)
  }

  if (error instanceof ZodError) {
    const fieldErrors = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
    return dashboardErrorResponse(
      400,
      'VALIDATION_ERROR',
      fieldErrors.map((f) => (f.path ? `${f.path}: ${f.message}` : f.message)).join('; ') ||
        'Invalid request parameters',
      { issues: fieldErrors },
    )
  }

  // Log unexpected failures server-side with sanitized summary; never leak internals to client
  if (error instanceof Error) {
    const msg = error.message
    if (msg.startsWith('UNAUTHORIZED:')) {
      return dashboardErrorResponse(401, 'UNAUTHORIZED', 'Authentication required')
    }
    if (msg.startsWith('FORBIDDEN:')) {
      return dashboardErrorResponse(403, 'FORBIDDEN', 'Insufficient permissions')
    }
    console.error('[DashboardAPI] Unexpected error:', {
      name: error.name,
      message: error.message,
    })
  } else {
    console.error('[DashboardAPI] Unexpected non-error rejection')
  }

  return dashboardErrorResponse(
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred while processing the dashboard request',
  )
}
