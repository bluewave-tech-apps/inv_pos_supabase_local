import {
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
import { applyPwaCacheHeaders, applySecurityHeaders } from '@/lib/security/headers'
import {
  applyRateLimitHeaders,
  enforceRequestRateLimit,
} from '@/lib/rate-limit/middleware.server'
import type { RateLimitDecision } from '@/lib/rate-limit/types'
import { runWithTenantRequestScope } from '@/lib/db/tenant-request-store.server'
import { assertSameOriginRequest } from '@/modules/auth/services/request-guard.server'

const handler = createStartHandler(defaultStreamHandler)

function attachRateLimitHeadersSafely(
  response: Response,
  decision: RateLimitDecision,
): Response {
  try {
    applyRateLimitHeaders(response.headers, decision)
    return response
  } catch {
    const mutableHeaders = new Headers(response.headers)
    applyRateLimitHeaders(mutableHeaders, decision)
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: mutableHeaders,
    })
  }
}

export default createServerEntry({
  async fetch(request, opts) {
    const parsedUrl = new URL(request.url)
    const pathname = parsedUrl.pathname
    const isHttps = parsedUrl.protocol === 'https:'
    const isApiOrServerFn =
      pathname.startsWith('/api/') || pathname.startsWith('/_serverFn')

    let rateLimitDecision: RateLimitDecision | null = null

    if (isApiOrServerFn) {
      const csrfCheck = assertSameOriginRequest(request)
      if (!csrfCheck.ok) {
        const headers = new Headers({
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        })
        applySecurityHeaders(headers, { isHttps })
        return new Response(
          JSON.stringify({
            error: csrfCheck.reason,
            code: 'CSRF_ORIGIN_MISMATCH',
          }),
          { status: 403, headers },
        )
      }

      const rateLimitResult = await enforceRequestRateLimit(request, { isHttps })
      if (!rateLimitResult.allowed && rateLimitResult.response) {
        return rateLimitResult.response
      }
      rateLimitDecision = rateLimitResult.decision
    }

    let response = await runWithTenantRequestScope(async () => await handler(request, opts))
    if (rateLimitDecision) {
      response = attachRateLimitHeadersSafely(response, rateLimitDecision)
    }
    applySecurityHeaders(response.headers, { isHttps })
    applyPwaCacheHeaders(pathname, response.headers)
    if (isApiOrServerFn && !response.headers.has('Cache-Control')) {
      response.headers.set(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, private',
      )
    }
    return response
  },
})
