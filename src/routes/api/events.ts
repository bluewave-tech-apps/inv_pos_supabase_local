import { createFileRoute } from '@tanstack/react-router'
import { defaultSecurityHeaders } from '@/lib/security/headers'

export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async () => {
        const { prisma } = await import('@/lib/db/prisma')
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
        const { processOutboxQueue } = await import('@/lib/events/outbox')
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
