import { defaultSecurityHeaders } from '@/lib/security/headers'
import { ZodError } from 'zod'
import { PosAuthorizationError } from '../services/pos-authorization.service'
import { PosPinError } from '../services/pos-pin.service'

export function serializeBigInts<T>(data: T): any {
  return JSON.parse(
    JSON.stringify(data, (_key, val) => (typeof val === 'bigint' ? val.toString() : val))
  )
}

export function jsonOk(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(serializeBigInts(payload)), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...defaultSecurityHeaders,
    },
  })
}

export function jsonCreated(payload: unknown): Response {
  return jsonOk(payload, 201)
}

export function jsonError(error: unknown, fallbackStatus = 400): Response {
  if (error instanceof PosAuthorizationError) {
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof PosPinError) {
    const status =
      error.code === 'PIN_LOCKED' ? 423 : error.code === 'INVALID_PIN' ? 401 : 400
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof ZodError) {
    return new Response(
      JSON.stringify({ error: error.issues.map((i) => i.message).join('; '), issues: error.issues }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...defaultSecurityHeaders,
        },
      }
    )
  }

  const message = error instanceof Error ? error.message : 'Unexpected server error'
  const lower = message.toLowerCase()
  let status = fallbackStatus
  if (lower.includes('unauthorized') || lower.includes('forbidden')) status = 403
  else if (lower.includes('not found')) status = 404
  else if (
    lower.includes('conflict') ||
    lower.includes('already exists') ||
    lower.includes('already active') ||
    lower.includes('already open') ||
    lower.includes('locked')
  ) {
    status = 409
  }

  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...defaultSecurityHeaders,
    },
  })
}

export async function parseJsonBody<T = Record<string, any>>(request: Request): Promise<T> {
  try {
    const text = await request.text()
    if (!text.trim()) return {} as T
    return JSON.parse(text) as T
  } catch {
    return {} as T
  }
}
