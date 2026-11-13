import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { jsonCreated, jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { ConfigureTerminalPrinterSchema } from '@/modules/pos/schemas/pos-terminals.schema'

export const Route = createFileRoute('/api/pos/printers/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posDeviceService } = await import('@/modules/pos/services/pos-device.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.device.view',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const printers = await posDeviceService.listPrinters({
            companyId: ctx.companyId,
            terminalId,
            activeOnly: url.searchParams.get('activeOnly') === 'true',
          })

          return jsonOk({ printers })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request)
          const parsed = z
            .object({ printerId: z.string().uuid().optional() })
            .merge(ConfigureTerminalPrinterSchema)
            .parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posDeviceService } = await import('@/modules/pos/services/pos-device.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.device.manage',
            terminalId: parsed.posTerminalId,
            requireAssignedToTerminal: false,
          })

          const { printerId, ...payload } = parsed
          const printer = await posDeviceService.configurePrinter({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            printerId,
            data: payload,
          })

          return jsonCreated({ printer })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

