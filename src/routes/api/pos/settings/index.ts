import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import {
  BulkUpsertPosSettingsSchema,
  PosSettingGroupSchema,
  UpsertPosSettingSchema,
} from '@/modules/pos/schemas/pos-terminals.schema'

export const Route = createFileRoute('/api/pos/settings/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const rawGroup = url.searchParams.get('group')
          const settingGroup = rawGroup ? PosSettingGroupSchema.parse(rawGroup) : undefined
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSettingsService } = await import('@/modules/pos/services/pos-settings.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.settings.view',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const resolved = await posSettingsService.resolveEffectiveSettings({
            companyId: ctx.companyId,
            branchId: url.searchParams.get('branchId') ?? undefined,
            storeId: url.searchParams.get('storeId') ?? undefined,
            posTerminalId: terminalId,
            settingGroup,
          })

          return jsonOk(resolved)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSettingsService } = await import('@/modules/pos/services/pos-settings.service')

          if (Array.isArray(body.entries)) {
            const parsed = BulkUpsertPosSettingsSchema.parse(body)
            const ctx = await requireAuthorizedPosContext({
              requiredPermission: 'pos.settings.manage',
              terminalId: parsed.posTerminalId ?? undefined,
              requireAssignedToTerminal: false,
            })
            const settings = await posSettingsService.bulkUpsertSettings({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              data: parsed,
            })
            return jsonOk({ settings })
          }

          const parsed = UpsertPosSettingSchema.parse(body)
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.settings.manage',
            terminalId: parsed.posTerminalId ?? undefined,
            requireAssignedToTerminal: false,
          })
          const setting = await posSettingsService.upsertSetting({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            data: parsed,
          })
          return jsonOk({ setting })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

