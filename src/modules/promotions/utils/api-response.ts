import { defaultSecurityHeaders } from '@/lib/security/headers'
import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer'
import { AuthGuardError } from '@/modules/auth/services/request-guard.server'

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

  const sanitized = sanitizeClientErrorMessage(error, 'Unexpected server error')
  if (sanitized.isInternalError) {
    return new Response(JSON.stringify({ error: sanitized.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        ...defaultSecurityHeaders,
      },
    })
  }

  const message = sanitized.message
  const lower = message.toLowerCase()
  let status = fallbackStatus
  if (lower.includes('unauthorized')) status = 401
  else if (
    lower.includes('forbidden') ||
    lower.includes('segregation of duties')
  )
    status = 403
  else if (lower.includes('not found')) status = 404
  else if (lower.includes('conflict') || lower.includes('already exists') || lower.includes('locked')) status = 409

  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      ...defaultSecurityHeaders,
    },
  })
}

export async function parseJsonBody(request: Request): Promise<Record<string, any>> {
  try {
    const text = await request.text()
    if (!text.trim()) return {}
    return JSON.parse(text)
  } catch {
    return {}
  }
}
