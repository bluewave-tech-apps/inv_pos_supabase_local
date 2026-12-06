import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { PromotionApprovalsQueue } from '@/modules/promotions/components/PromotionApprovalsQueue'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  approvePromotionVersionServerFn,
  listPendingApprovalsServerFn,
  rejectPromotionVersionServerFn,
} from '@/modules/promotions/api/promotions.api'

export const Route = createFileRoute('/promotions/approvals')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.approvalsTitle'),
      description: i18n.t('promotions:meta.approvalsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionApprovalsRoute,
})

function PromotionApprovalsRoute() {
  const { employeeProfile } = useAuth()
  const { profile: authProfile, hasPermission } = useAuthorization()
  const [items, setItems] = useState<any[]>([])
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
      const res = await listPendingApprovalsServerFn({ data: { companyId: '1' } })
      setItems(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <ScreenGuard screenKey="promotions.governance.approvals">
      <div className="p-6 max-w-6xl mx-auto">
        <PromotionApprovalsQueue
          pendingItems={items}
          isLoading={loading}
          currentEmployeeId={currentEmployeeId}
          canBypassSod={canBypassSod}
          onApprove={async (promotionId, versionId) => {
            await approvePromotionVersionServerFn({
              data: { companyId: '1', promotionId, versionId },
            })
            await load()
          }}
          onReject={async (promotionId, versionId, reason) => {
            await rejectPromotionVersionServerFn({
              data: { companyId: '1', promotionId, versionId, reason },
            })
            await load()
          }}
        />
      </div>
    </ScreenGuard>
  )
}

