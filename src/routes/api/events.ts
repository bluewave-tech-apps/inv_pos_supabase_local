import { createFileRoute } from '@tanstack/react-router'
import { defaultSecurityHeaders } from '@/lib/security/headers'
import {
  AuthGuardError,
  requireAuthenticatedContext,
} from '@/modules/auth/services/request-guard.server'

function jsonAuthError(err: unknown): Response {
  const status = err instanceof AuthGuardError ? err.status : 401
  const message = err instanceof Error ? err.message : 'Unauthorized'
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      ...defaultSecurityHeaders,
    },
  })
}

export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireAuthenticatedContext({
            requireSuperAdmin: true,
            request,
          })
          const { prisma } = await import('@/lib/db/prisma')
          const outbox = await prisma.eventOutbox.findMany({
            orderBy: { createdAt: 'desc' },
            take: 20,
          })

          return new Response(JSON.stringify(outbox), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, no-cache, must-revalidate, private',
              ...defaultSecurityHeaders,
            },
          })
        } catch (err) {
          return jsonAuthError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          await requireAuthenticatedContext({
            requiredPermission: ['security.audit_logs.view', 'system.settings.view'],
            requireSuperAdmin: true,
            request,
          })
          const { processOutboxQueue } = await import('@/lib/events/outbox')
          const processed = await processOutboxQueue(50)
          return new Response(
            JSON.stringify({ success: true, processedCount: processed }),
            {
              status: 200,
              headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store, no-cache, must-revalidate, private',
                ...defaultSecurityHeaders,
              },
            },
          )
        } catch (err) {
          return jsonAuthError(err)
        }
      },
    },
  },
})
