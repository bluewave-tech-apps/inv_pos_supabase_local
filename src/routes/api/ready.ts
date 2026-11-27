import { createFileRoute } from '@tanstack/react-router'
import { prisma } from '@/lib/db/prisma'

const DB_CHECK_TIMEOUT_MS = 3000

const NO_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

export const Route = createFileRoute('/api/ready')({
  server: {
    handlers: {
      GET: async () => {
        const start = Date.now()
        let timeoutId: ReturnType<typeof setTimeout> | undefined

        try {
          await Promise.race([
            prisma.$queryRaw`SELECT 1`,
            new Promise<never>((_resolve, reject) => {
              timeoutId = setTimeout(
                () => reject(new Error('Database readiness probe timed out')),
                DB_CHECK_TIMEOUT_MS,
              )
            }),
          ])

          return new Response(
            JSON.stringify({
              status: 'ready',
              db: 'ok',
              latencyMs: Date.now() - start,
              timestamp: new Date().toISOString(),
            }),
            { status: 200, headers: NO_CACHE_HEADERS },
          )
        } catch (err) {
          console.error('[api/ready] Readiness check failed:', err)
          return new Response(
            JSON.stringify({
              status: 'not_ready',
              db: 'error',
              timestamp: new Date().toISOString(),
            }),
            { status: 503, headers: NO_CACHE_HEADERS },
          )
        } finally {
          if (timeoutId !== undefined) {
            clearTimeout(timeoutId)
          }
        }
      },
    },
  },
})
