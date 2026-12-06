import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { PromotionDetailsTabs } from '@/modules/promotions/components/PromotionDetailsTabs'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  approvePromotionVersionServerFn,
  archivePromotionServerFn,
  createPromotionVersionServerFn,
  getPromotionDetailServerFn,
  pausePromotionServerFn,
  publishPromotionVersionServerFn,
  rejectPromotionVersionServerFn,
  resumePromotionServerFn,
  submitPromotionVersionServerFn,
} from '@/modules/promotions/api/promotions.api'

export const Route = createFileRoute('/promotions/$promotionId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.detailTitle'),
      description: i18n.t('promotions:meta.detailDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionDetailRoute,
})

function PromotionDetailRoute() {
  const { t } = useTranslation('promotions')
  const { promotionId } = Route.useParams()
  const { employeeProfile } = useAuth()
  const { profile: authProfile, hasPermission } = useAuthorization()
  const [promotion, setPromotion] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const currentEmployeeId =
    employeeProfile?.id != null
      ? String(employeeProfile.id)
      : authProfile?.employeeId
        ? String(authProfile.employeeId)
        : null
  const canBypassSod = hasPermission('promotions.promotion.bypass_sod')

  const load = async () => {
    setLoading(true)
    try {
      const res = await getPromotionDetailServerFn({
        data: { companyId: '1', promotionId },
      })
      setPromotion(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [promotionId])

  return (
    <ScreenGuard screenKey="promotions.catalog.detail">
      <div className="p-6 max-w-7xl mx-auto">
        {loading ? (
          <div className="text-sm text-muted-foreground">{t('details.loading')}</div>
        ) : promotion ? (
          <PromotionDetailsTabs
            promotion={promotion}
            currentEmployeeId={currentEmployeeId}
            canBypassSod={canBypassSod}
            onSubmit={async (versionId) => {
              await submitPromotionVersionServerFn({
                data: { companyId: '1', promotionId, versionId },
              })
              await load()
            }}
            onApprove={async (versionId) => {
              await approvePromotionVersionServerFn({
                data: { companyId: '1', promotionId, versionId },
              })
              await load()
            }}
            onReject={async (versionId, reason) => {
              await rejectPromotionVersionServerFn({
                data: { companyId: '1', promotionId, versionId, reason },
              })
              await load()
            }}
            onPublish={async (versionId) => {
              await publishPromotionVersionServerFn({
                data: { companyId: '1', promotionId, versionId },
              })
              await load()
            }}
            onPause={async () => {
              await pausePromotionServerFn({ data: { companyId: '1', promotionId } })
              await load()
            }}
            onResume={async () => {
              await resumePromotionServerFn({ data: { companyId: '1', promotionId } })
              await load()
            }}
            onArchive={async () => {
              await archivePromotionServerFn({ data: { companyId: '1', promotionId } })
              await load()
            }}
            onForkVersion={async (sourceVersionId) => {
              await createPromotionVersionServerFn({
                data: { companyId: '1', promotionId, sourceVersionId },
              })
              await load()
            }}
          />
        ) : (
          <div className="text-sm text-destructive">{t('details.notFound')}</div>
        )}
      </div>
    </ScreenGuard>
  )
}

