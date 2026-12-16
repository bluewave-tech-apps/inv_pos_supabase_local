import { createFileRoute } from '@tanstack/react-router'
import {
  describePgTarget,
  formatPgErrorDiagnostics,
} from '@/lib/db/pg-config.server'
import { pgPool } from '@/lib/db/prisma'

const DB_CHECK_TIMEOUT_MS = 5000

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
          const probeResult = await Promise.race([
            pgPool.query<{
              ok: number
              has_resolver: boolean
              has_schema_validator: boolean
            }>(
              `SELECT
                 1 AS ok,
                 to_regprocedure('bluewave_core.resolve_user_tenant_context_raw(uuid, text)') IS NOT NULL AS has_resolver,
                 to_regprocedure('bluewave_core.validate_tenant_schema_ready(text)') IS NOT NULL AS has_schema_validator`,
            ),
            new Promise<never>((_resolve, reject) => {
              timeoutId = setTimeout(
                () => reject(new Error('Database readiness probe timed out')),
                DB_CHECK_TIMEOUT_MS,
              )
            }),
          ])

          const row = probeResult.rows[0]
          const controlPlaneReady = Boolean(
            row?.has_resolver && row?.has_schema_validator,
          )

          if (!controlPlaneReady) {
            console.warn('[api/ready] Control-plane functions missing:', {
              hasResolver: Boolean(row?.has_resolver),
              hasSchemaValidator: Boolean(row?.has_schema_validator),
              target: describePgTarget(),
            })
            return new Response(
              JSON.stringify({
                status: 'not_ready',
                db: 'ok',
                controlPlane: 'missing',
                latencyMs: Date.now() - start,
                timestamp: new Date().toISOString(),
              }),
              { status: 503, headers: NO_CACHE_HEADERS },
            )
          }

          return new Response(
            JSON.stringify({
              status: 'ready',
              db: 'ok',
              controlPlane: 'ok',
              latencyMs: Date.now() - start,
              timestamp: new Date().toISOString(),
            }),
            { status: 200, headers: NO_CACHE_HEADERS },
          )
        } catch (err) {
          console.error(
            '[api/ready] Readiness check failed:',
            formatPgErrorDiagnostics(err, { elapsedMs: Date.now() - start }),
          )
          return new Response(
            JSON.stringify({
              status: 'not_ready',
              db: 'error',
              controlPlane: 'error',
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
