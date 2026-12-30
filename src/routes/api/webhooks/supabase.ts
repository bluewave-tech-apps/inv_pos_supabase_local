import crypto from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { eventBus } from '@/lib/events/event-bus'
import { defaultSecurityHeaders } from '@/lib/security/headers'

function verifySharedSecret(request: Request, expectedSecret: string | undefined): boolean {
  if (!expectedSecret) return false
  const headerSecret = request.headers.get('x-supabase-webhook-secret')
  const authHeader = request.headers.get('authorization')
  const bearerSecret = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  const supplied = headerSecret || bearerSecret
  if (!supplied) return false

  const a = Buffer.from(supplied, 'utf8')
  const b = Buffer.from(expectedSecret, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export const Route = createFileRoute('/api/webhooks/supabase')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (!verifySharedSecret(request, process.env.SUPABASE_WEBHOOK_SECRET)) {
            return new Response(JSON.stringify({ error: 'Unauthorized webhook request' }), {
              status: 401,
              headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store, no-cache, must-revalidate, private',
                ...defaultSecurityHeaders,
              },
            })
          }

          const body = await request.json()

          // Trigger internal event bus dispatch if valid webhook payload
          if (body?.type && body?.record) {
            await eventBus.publish({
              id: crypto.randomUUID(),
              eventType: `supabase.${body.table}.${body.type.toLowerCase()}`,
              aggregateType: body.table,
              aggregateId: body.record.id || 'unknown',
              timestamp: new Date().toISOString(),
              payload: body.record,
            } as any)
          }

          return new Response(JSON.stringify({ received: true }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ...defaultSecurityHeaders,
            },
          })
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          })
        }
      },
    },
  },
})
