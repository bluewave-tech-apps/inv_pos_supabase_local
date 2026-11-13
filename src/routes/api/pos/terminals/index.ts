import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import type { PosTerminalStatus, PosTerminalType } from '@/modules/pos/types/pos.types'

export const Route = createFileRoute('/api/pos/terminals/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.view',
          })

          const result = await posTerminalService.listTerminalsV2({
            companyId: ctx.companyId,
            branchId: url.searchParams.get('branchId') ?? undefined,
            storeId: url.searchParams.get('storeId') ?? undefined,
            status: (url.searchParams.get('status') as PosTerminalStatus) ?? undefined,
            terminalType:
              (url.searchParams.get('terminalType') as PosTerminalType) ?? undefined,
            search: url.searchParams.get('search') ?? undefined,
            includeDeleted: url.searchParams.get('includeDeleted') === 'true',
            page: Number(url.searchParams.get('page') ?? '1'),
            pageSize: Number(url.searchParams.get('pageSize') ?? '20'),
            sortBy: (url.searchParams.get('sortBy') as any) ?? 'terminalCode',
            sortDir: (url.searchParams.get('sortDir') as any) ?? 'asc',
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const initialStatus = body.initialStatus === 'ACTIVE' ? 'ACTIVE' : 'DRAFT'
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission:
              initialStatus === 'ACTIVE' ? 'pos.terminal.activate' : 'pos.terminal.create',
          })
          const created = await posTerminalService.createTerminalV2({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: body,
            initialStatus,
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

