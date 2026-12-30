import { ZodError } from 'zod'
import { defaultSecurityHeaders } from '@/lib/security/headers'
import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer'
import { AuthGuardError } from '@/modules/auth/services/request-guard.server'
import { TaxDomainError } from '../types/tax.errors'

export function serializeTaxJson<T>(data: T): unknown {
  return JSON.parse(
    JSON.stringify(data, (_key, val) => (typeof val === 'bigint' ? val.toString() : val)),
  )
}

export function taxJsonOk(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(serializeTaxJson(payload)), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...defaultSecurityHeaders,
    },
  })
}

export function taxJsonError(error: unknown, fallbackStatus = 400): Response {
  if (error instanceof AuthGuardError) {
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status: error.status,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof TaxDomainError) {
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status: error.statusCode,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    })
  }

  if (error instanceof ZodError) {
    return new Response(
      JSON.stringify({
        error: error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '),
        code: 'VALIDATION_ERROR',
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...defaultSecurityHeaders,
        },
      },
    )
  }

  const sanitized = sanitizeClientErrorMessage(error, 'Unexpected tax server error')
  if (sanitized.isInternalError) {
    return new Response(JSON.stringify({ error: sanitized.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        ...defaultSecurityHeaders,
      },
    })
  }

  const message = sanitized.message
  const lower = message.toLowerCase()
  let status = fallbackStatus
  if (lower.includes('unauthorized')) status = 401
  else if (lower.includes('forbidden') || lower.includes('cross-company')) status = 403
  else if (lower.includes('not found')) status = 404
  else if (lower.includes('conflict') || lower.includes('overlap') || lower.includes('locked'))
    status = 409

  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...defaultSecurityHeaders,
    },
  })
}

export async function parseTaxJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const text = await request.text()
    if (!text.trim()) return {}
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return {}
  }
}
