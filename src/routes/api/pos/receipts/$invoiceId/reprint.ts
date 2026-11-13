import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

const ReprintSchema = z
  .object({
    copyCount: z.number().int().min(1).max(5).default(1),
    printerName: z.string().max(100).optional(),
  })
  .optional()

export const Route = createFileRoute('/api/pos/receipts/$invoiceId/reprint')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = ReprintSchema.parse(await parseJsonBody(request))
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.receipt.reprint',
            requireAssignedToTerminal: false,
          })

          const log = await posSalesService.reprintReceipt({
            companyId: ctx.companyId.toString(),
            invoiceId: params.invoiceId,
            employeeId: ctx.employeeId.toString(),
            copyCount: body?.copyCount,
            printerName: body?.printerName,
            enforceRbac: true,
            authUserId: ctx.userId ?? undefined,
          })
          return jsonOk({ printLog: log }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

