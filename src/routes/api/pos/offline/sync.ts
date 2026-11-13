import { createFileRoute } from '@tanstack/react-router'
import { SyncOfflineOperationsSchema } from '@/modules/pos/schemas/pos.schema'
import type { PosOfflineOperationStatus } from '@/modules/pos/types/pos.types'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/offline/sync')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const branchId = url.searchParams.get('branchId') ?? undefined
          const status = (url.searchParams.get('status') ?? undefined) as
            | PosOfflineOperationStatus
            | undefined

          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posOfflineSyncService } = await import(
            '@/modules/pos/services/pos-offline-sync.service'
          )

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.offline.queue.view',
            branchId,
            terminalId,
            requireAssignedToTerminal: false,
          })

          const summary = await posOfflineSyncService.listOfflineOperations({
            companyId: ctx.companyId,
            terminalId,
            branchId,
            status,
          })

          return jsonOk(summary)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const parsed = SyncOfflineOperationsSchema.parse(body)

          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posOfflineSyncService } = await import(
            '@/modules/pos/services/pos-offline-sync.service'
          )

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.offline.sync',
            legacyAliasPermission: 'pos.offline.transact',
            terminalId: parsed.posTerminalId,
          })

          const result = await posOfflineSyncService.queueAndSyncOfflineOperations({
            companyId: ctx.companyId,
            cashierEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            enforceRbac: true,
            data: parsed,
          })

          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

