import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { SubmitCountEntrySchema } from '@/modules/stock-count/schemas/count-entry.schema'

const OfflineStockCountSyncBodySchema = z.object({
  entries: z.array(
    SubmitCountEntrySchema.extend({
      queueId: z.string().optional(),
      queuedAt: z.string().optional(),
      counterEmployeeId: z.string(),
    })
  ),
})

export const Route = createFileRoute('/api/stock-count/offline/sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const rawBody = await request.json()
          const parsed = OfflineStockCountSyncBodySchema.parse(rawBody)

          const { countExecutionService } = await import(
            '@/modules/stock-count/services/count-execution.service'
          )

          // Group queued entries by counterEmployeeId so attribution stays accurate
          const byEmployee = new Map<string, typeof parsed.entries>()
          for (const entry of parsed.entries) {
            const list = byEmployee.get(entry.counterEmployeeId) ?? []
            list.push(entry)
            byEmployee.set(entry.counterEmployeeId, list)
          }

          const syncedQueueIds: string[] = []
          const failed: Array<{ queueId?: string; error: string }> = []

          for (const [counterEmployeeId, entries] of byEmployee.entries()) {
            for (const item of entries) {
              try {
                const { queueId, queuedAt: _queuedAt, counterEmployeeId: _emp, ...input } = item
                await countExecutionService.submitEntry(input, counterEmployeeId)
                if (queueId) syncedQueueIds.push(queueId)
              } catch (err) {
                failed.push({
                  queueId: item.queueId,
                  error: err instanceof Error ? err.message : 'Failed to sync count entry',
                })
              }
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
                'Cache-Control': 'no-store',
              },
            }
          )
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Stock count offline sync failed'
          const status = message.toLowerCase().includes('unauthorized') ? 401 : 400
          return new Response(JSON.stringify({ ok: false, error: message }), {
            status,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          })
        }
      },
    },
  },
})
