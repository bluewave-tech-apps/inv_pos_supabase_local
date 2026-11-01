import { createFileRoute } from '@tanstack/react-router'
import { prisma } from '@/lib/db/prisma'
import { processOutboxQueue } from '@/lib/events/outbox'
import { defaultSecurityHeaders } from '@/lib/security/headers'

export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async () => {
        const outbox = await prisma.eventOutbox.findMany({
          orderBy: { createdAt: 'desc' },
          take: 20,
        })

        return new Response(JSON.stringify(outbox), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ...defaultSecurityHeaders,
          },
        })
      },
      POST: async () => {
        const processed = await processOutboxQueue(50)
        return new Response(
          JSON.stringify({ success: true, processedCount: processed }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ...defaultSecurityHeaders,
            },
          },
        )
      },
    },
  },
})
