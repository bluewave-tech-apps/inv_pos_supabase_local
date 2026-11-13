import { createFileRoute } from '@tanstack/react-router'
import { jsonCreated, jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { PosDeviceStatusSchema, RegisterPosDeviceSchema } from '@/modules/pos/schemas/pos-terminals.schema'

export const Route = createFileRoute('/api/pos/devices/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posDeviceService } = await import('@/modules/pos/services/pos-device.service')

          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.device.view',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const rawStatus = url.searchParams.get('status')
          const status = rawStatus ? PosDeviceStatusSchema.parse(rawStatus) : undefined
          const devices = await posDeviceService.listDevices({
            companyId: ctx.companyId,
            branchId: url.searchParams.get('branchId') ?? undefined,
            storeId: url.searchParams.get('storeId') ?? undefined,
            terminalId,
            status,
            search: url.searchParams.get('search') ?? undefined,
          })

          return jsonOk({ devices })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const parsed = RegisterPosDeviceSchema.parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posDeviceService } = await import('@/modules/pos/services/pos-device.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.device.manage',
            terminalId: parsed.posTerminalId ?? undefined,
            requireAssignedToTerminal: false,
          })

          const device = await posDeviceService.registerDevice({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            data: parsed,
          })

          return jsonCreated({ device })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

