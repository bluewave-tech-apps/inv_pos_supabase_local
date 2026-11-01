import { createFileRoute } from '@tanstack/react-router'
import { eventBus } from '@/lib/events/event-bus'
import { defaultSecurityHeaders } from '@/lib/security/headers'

export const Route = createFileRoute('/api/webhooks/supabase')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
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
