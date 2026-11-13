import { createFileRoute } from '@tanstack/react-router'
import { ResolveOfflineConflictSchema } from '@/modules/pos/schemas/pos.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/offline/conflicts/$operationId/resolve')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request)
          const parsed = ResolveOfflineConflictSchema.parse({
            ...body,
            offlineOperationId: params.operationId,
          })

          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posOfflineSyncService } = await import(
            '@/modules/pos/services/pos-offline-sync.service'
          )

          const ctx = await requireAuthorizedPosContext({
            requiredPermission:
              parsed.resolution === 'DISCARD'
                ? 'pos.offline.conflict.discard'
                : 'pos.offline.conflict.resolve',
            legacyAliasPermission: 'pos.offline.conflict.resolve',
            requireAssignedToTerminal: false,
          })

          const operation = await posOfflineSyncService.resolveOfflineConflict({
            companyId: ctx.companyId,
            resolverEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            enforceRbac: true,
            data: parsed,
          })

          return jsonOk({ operation })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

