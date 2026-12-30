/**
 * Global Subscription Warning & Platform Support Session Banner
 * @module modules/tenant-context/components/TenantSubscriptionBanner
 */

import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ShieldAlert, LogOut, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatLocaleDate } from '@/lib/i18n/format'
import { endTenantSupportSessionServerFn } from '../api/tenant-context.server'
import { TENANT_CONTEXT_QUERY_KEY } from '../hooks/useTenantContext'
import { useTenantContext } from './TenantContextProvider'

export function TenantSubscriptionBanner() {
  const { t, i18n } = useTranslation('tenant')
  const { tenantContext, refetch } = useTenantContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [exitingSupport, setExitingSupport] = useState(false)

  if (!tenantContext || !tenantContext.access.authenticated) {
    return null
  }

  const supportSession = tenantContext.supportSession
  const sub = tenantContext.subscription
  const isBillingPrivileged =
    tenantContext.userType === 'tenant_owner' ||
    tenantContext.userType === 'tenant_admin' ||
    tenantContext.userType === 'system_admin'

  const showSubscriptionWarning =
    Boolean(sub) &&
    tenantContext.access.canAccessApplication &&
    (sub?.isInGracePeriod ||
      sub?.expiresToday ||
      sub?.isExpiringSoon ||
      sub?.status === 'cancelled')

  if (!supportSession && !showSubscriptionWarning) {
    return null
  }

  const handleExitSupport = async () => {
    setExitingSupport(true)
    try {
      await endTenantSupportSessionServerFn()
      await queryClient.invalidateQueries({ queryKey: TENANT_CONTEXT_QUERY_KEY })
      await refetch()
      void navigate({ to: '/platform/tenants' as never })
    } finally {
      setExitingSupport(false)
    }
  }

  const warningHeading = sub?.isInGracePeriod
    ? t('banner.gracePeriodTitle')
    : sub?.status === 'cancelled'
      ? t('banner.cancelledActiveTitle')
      : sub?.expiresToday
        ? t('banner.expiresTodayTitle')
        : t('banner.expiringSoonTitle')

  const isUrgent = Boolean(sub?.isInGracePeriod || sub?.expiresToday || (sub?.remainingDays ?? 99) <= 3)

  return (
    <div className="space-y-0 print:hidden">
      {supportSession && (
        <div className="border-b border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs text-indigo-700 dark:text-indigo-300">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                {t('banner.supportSessionPrefix')}:{' '}
                <strong>{tenantContext.tenantName || tenantContext.tenantCode}</strong> (
                {supportSession.accessLevel === 'read_only'
                  ? t('banner.supportReadOnly')
                  : t('banner.supportWrite')}
                ) — {supportSession.reason}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={exitingSupport}
              onClick={handleExitSupport}
              className="h-7 gap-1.5 border-indigo-500/40 bg-background/80 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('banner.exitSupport')}</span>
            </Button>
          </div>
        </div>
      )}

      {showSubscriptionWarning && sub && (
        <div
          className={
            isUrgent
              ? 'border-b border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-4 py-2 text-xs text-[var(--status-rose-text)]'
              : 'border-b border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-4 py-2 text-xs text-[var(--status-amber-text)]'
          }
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {warningHeading}
              </span>
              {isBillingPrivileged ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 opacity-95">
                  <span>
                    {t('banner.plan')}: <strong>{sub.planName}</strong>
                  </span>
                  <span>
                    {t('banner.startDate')}:{' '}
                    <strong>{formatLocaleDate(sub.periodStart, i18n.language)}</strong>
                  </span>
                  <span>
                    {t('banner.expiryDate')}:{' '}
                    <strong>{formatLocaleDate(sub.periodEnd, i18n.language)}</strong>
                  </span>
                  <span>
                    {t('banner.remainingDays')}:{' '}
                    <strong>{t('banner.daysValue', { count: sub.remainingDays })}</strong>
                  </span>
                </span>
              ) : (
                <span className="opacity-90">{t('banner.staffNotice')}</span>
              )}
            </div>

            {isBillingPrivileged && (
              <Link
                to={'/settings/subscription' as never}
                className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
              >
                <span>{t('banner.manageLink')}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
