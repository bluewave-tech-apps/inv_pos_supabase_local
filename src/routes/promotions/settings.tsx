import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionSettingsForm } from '@/modules/promotions/components/PromotionSettingsForm'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  getPromotionSettingsServerFn,
  resetPromotionSettingsServerFn,
  updatePromotionSettingsServerFn,
} from '@/modules/promotions/api/settings.api'
import { listPromotionAuditLogsServerFn } from '@/modules/promotions/api/reports.api'
import type { PromotionSettingsDto } from '@/modules/promotions/types/promotions.types'

export const Route = createFileRoute('/promotions/settings')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.settingsTitle'),
      description: i18n.t('promotions:meta.settingsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionSettingsRoute,
})

function PromotionSettingsRoute() {
  const { t } = useTranslation('promotions')
  const [settings, setSettings] = useState<PromotionSettingsDto | null>(null)
  const [history, setHistory] = useState<any[]>([])

  const load = async () => {
    const [s, logs] = await Promise.all([
      getPromotionSettingsServerFn({ data: { companyId: '1' } }),
      listPromotionAuditLogsServerFn({ data: { companyId: '1', entityType: 'PROMOTION_SETTING', limit: 20 } }).catch(
        () => ({ items: [] })
      ),
    ])
    setSettings(s as PromotionSettingsDto)
    setHistory(logs.items ?? [])
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <ScreenGuard screenKey="promotions.governance.settings">
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('settings.routeTitle')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('settings.routeSubtitle')}
          </p>
        </div>

        <PromotionSettingsForm
          settings={settings}
          history={history}
          onSave={async (patch) => {
            await updatePromotionSettingsServerFn({
              data: { companyId: '1', settings: patch },
            })
            await load()
          }}
          onResetDefaults={async () => {
            await resetPromotionSettingsServerFn({ data: { companyId: '1' } })
            await load()
          }}
        />
      </div>
    </ScreenGuard>
  )
}

