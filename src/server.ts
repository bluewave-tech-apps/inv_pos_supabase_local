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
import {
  bindTenantContextToCurrentRequest,
  runWithTenantRequestScope,
} from '@/lib/db/tenant-request-store.server'
import { resolveAuthenticatedUserFromRequest } from '@/modules/auth/services/auth-session.server'
import { assertSameOriginRequest } from '@/modules/auth/services/request-guard.server'
import { resolveTenantContext } from '@/modules/tenant-context/services/tenant-context-resolver.server'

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

    const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(
      request.method.toUpperCase(),
    )
    const isWebhookPath =
      pathname.startsWith('/api/webhooks/') ||
      pathname.startsWith('/webhooks/') ||
      /^\/api\/sales-channels\/[^/]+\/webhooks\//.test(pathname)
    const shouldPrebindTenantContext =
      isApiOrServerFn &&
      !pathname.startsWith('/api/ready') &&
      !isWebhookPath

    let response = await runWithTenantRequestScope(async () => {
      if (shouldPrebindTenantContext) {
        try {
          const authUser = await resolveAuthenticatedUserFromRequest(request)
          if (authUser) {
            const tenantContext = await resolveTenantContext({
              authUserId: authUser.id,
              email: authUser.email,
              emailConfirmed: Boolean(authUser.email_confirmed_at),
              request,
              bypassCache: isStateChanging,
            })
            bindTenantContextToCurrentRequest(tenantContext)
          }
        } catch (err) {
          console.warn('[server] Non-fatal request-boundary tenant binding error:', err)
        }
      }
      return await handler(request, opts)
    })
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
