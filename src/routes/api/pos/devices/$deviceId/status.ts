import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { PosDeviceStatusSchema } from '@/modules/pos/schemas/pos-terminals.schema'

const DeviceActionBodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('STATUS'),
    status: PosDeviceStatusSchema,
    revocationReason: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal('HEARTBEAT'),
    ipAddress: z.string().max(45).optional().nullable(),
    appVersion: z.string().max(40).optional().nullable(),
  }),
  z.object({
    action: z.literal('ASSIGN_TERMINAL'),
    terminalId: z.string().min(1).nullable(),
  }),
])

export const Route = createFileRoute('/api/pos/devices/$deviceId/status')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const parsed = DeviceActionBodySchema.parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posDeviceService } = await import('@/modules/pos/services/pos-device.service')

          if (parsed.action === 'HEARTBEAT') {
            const ctx = await requireAuthorizedPosContext({
              requiredPermission: 'pos.device.view',
              requireAssignedToTerminal: false,
            })
            const device = await posDeviceService.recordHeartbeat({
              companyId: ctx.companyId,
              deviceId: params.deviceId,
              ipAddress: parsed.ipAddress,
              appVersion: parsed.appVersion,
            })
            return jsonOk({ device })
          }

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.device.manage',
            requireAssignedToTerminal: false,
          })

          if (parsed.action === 'ASSIGN_TERMINAL') {
            const device = await posDeviceService.assignDeviceToTerminal({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              deviceId: params.deviceId,
              terminalId: parsed.terminalId,
            })
            return jsonOk({ device })
          }

          const device = await posDeviceService.updateDeviceStatus({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            data: {
              deviceId: params.deviceId,
              status: parsed.status,
              revocationReason: parsed.revocationReason,
            },
          })
          return jsonOk({ device })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

