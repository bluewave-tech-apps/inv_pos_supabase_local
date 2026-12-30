import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import {
  AuthGuardError,
  requireAuthenticatedContext,
} from '@/modules/auth/services/request-guard.server'
import { SubmitCountEntrySchema } from '@/modules/stock-count/schemas/count-entry.schema'

const OfflineStockCountSyncBodySchema = z.object({
  entries: z.array(
    SubmitCountEntrySchema.extend({
      queueId: z.string().optional(),
      queuedAt: z.string().optional(),
      counterEmployeeId: z.string().optional(),
    })
  ),
})

export const Route = createFileRoute('/api/stock-count/offline/sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: [
              'stock_count.active',
              'stock_count.recounts',
              'inventory.items.update',
            ],
            request,
          })
          const rawBody = await request.json()
          const parsed = OfflineStockCountSyncBodySchema.parse(rawBody)

          const { countExecutionService } = await import(
            '@/modules/stock-count/services/count-execution.service'
          )

          const sessionIds = Array.from(
            new Set(parsed.entries.map((entry) => String(entry.sessionId)))
          )
          const ownedSessions = sessionIds.length
            ? await prisma.inventoryCountSession.findMany({
                where: {
                  id: { in: sessionIds },
                  companyId: ctx.companyId,
                },
                select: { id: true },
              })
            : []
          const allowedSessionIds = new Set(ownedSessions.map((s) => s.id))

          const syncedQueueIds: string[] = []
          const failed: Array<{ queueId?: string; error: string }> = []
          const authoritativeCounterEmployeeId = ctx.employeeId.toString()

          for (const item of parsed.entries) {
            if (!allowedSessionIds.has(String(item.sessionId))) {
              failed.push({
                queueId: item.queueId,
                error: 'Forbidden: Stock count session does not belong to your company',
              })
              continue
            }
            try {
              const { queueId, queuedAt: _queuedAt, counterEmployeeId: _ignored, ...input } = item
              await countExecutionService.submitEntry(input, authoritativeCounterEmployeeId)
              if (queueId) syncedQueueIds.push(queueId)
            } catch (err) {
              failed.push({
                queueId: item.queueId,
                error: err instanceof Error ? err.message : 'Failed to sync count entry',
              })
            }
          }

          return new Response(
            JSON.stringify({
              ok: failed.length === 0,
              syncedCount: syncedQueueIds.length,
              failedCount: failed.length,
              syncedQueueIds,
              failed,
            }),
            {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store, no-cache, must-revalidate, private',
              },
            }
          )
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Stock count offline sync failed'
          const status =
            err instanceof AuthGuardError
              ? err.status
              : message.toLowerCase().includes('unauthorized')
                ? 401
                : 400
          return new Response(JSON.stringify({ ok: false, error: message }), {
            status,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store, no-cache, must-revalidate, private',
            },
          })
        }
      },
    },
  },
})
