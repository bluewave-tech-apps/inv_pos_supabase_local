import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  CreditCard,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ArrowLeft,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { formatLocaleDate } from '@/lib/i18n/format'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { getTenantSubscriptionSummaryServerFn } from '@/modules/tenant-context/api/tenant-context.server'

export const Route = createFileRoute('/settings/subscription')({
  beforeLoad: async () => {
    const session = await getCurrentSessionServerFn()
    if (!session.isAuthenticated) {
      throw redirect({
        to: '/auth/login',
        search: { redirect: '/settings/subscription' },
      })
    }
  },
  component: SubscriptionSettingsPage,
})

function SubscriptionSettingsPage() {
  const { t, i18n } = useTranslation('tenant')
  const navigate = useNavigate()

  const summaryQ = useQuery({
    queryKey: ['tenant-subscription-summary'],
    queryFn: () => getTenantSubscriptionSummaryServerFn(),
  })

  if (summaryQ.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary-text" />
      </div>
    )
  }

  const data = summaryQ.data
  if (!data?.authorized) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card className="rounded-[18px] border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-[var(--status-rose-text)]" />
              <span>{t('subscriptionPage.title')}</span>
            </CardTitle>
            <CardDescription>{t('subscriptionPage.notAuthorized')}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const sub = data.subscription

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="apple-display text-2xl font-semibold text-foreground">
            {t('subscriptionPage.title')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.tenantName} ({data.tenantCode}) — {t('subscriptionPage.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigate({ to: '/' })}
            className="gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{t('statusPages.common.backToDashboard')}</span>
          </Button>
          {data.billingPortalUrl && (
            <Button size="sm" asChild className="gap-1.5">
              <a
                href={data.billingPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t('subscriptionPage.openPortal')}</span>
              </a>
            </Button>
          )}
        </div>
      </div>

      <Card className="rounded-[18px] border-border bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4 text-primary-text" />
            <span>{sub ? sub.planName : t('subscriptionPage.plan')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!sub ? (
            <p className="text-sm text-muted-foreground">
              {t('subscriptionPage.noSubscription')}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.status')}</span>
                <p className="mt-1 font-semibold uppercase text-foreground">{sub.status}</p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.interval')}</span>
                <p className="mt-1 font-semibold capitalize text-foreground">
                  {sub.billingIntervalCode}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.startDate')}</span>
                <p className="mt-1 font-medium text-foreground">
                  {formatLocaleDate(sub.periodStart, i18n.language)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.expiryDate')}</span>
                <p className="mt-1 font-medium text-foreground">
                  {formatLocaleDate(sub.periodEnd, i18n.language)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.duration')}</span>
                <p className="mt-1 font-semibold text-foreground">
                  {sub.durationDays} {t('statusPages.common.daysUnit')}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.remainingDays')}</span>
                <p className="mt-1 font-semibold text-foreground">
                  {sub.remainingDays} {t('statusPages.common.daysUnit')}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t('subscriptionPage.cancellation')}</span>
                <p className="mt-1 font-medium text-foreground">
                  {sub.cancelAtPeriodEnd
                    ? t('subscriptionPage.willCancel')
                    : t('subscriptionPage.autoRenews')}
                </p>
              </div>
              {sub.graceUntil && (
                <div>
                  <span className="text-muted-foreground">{t('subscriptionPage.graceUntil')}</span>
                  <p className="mt-1 font-medium text-[var(--status-amber-text)]">
                    {formatLocaleDate(sub.graceUntil, i18n.language)}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-[18px] border-border bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('subscriptionPage.invoicesTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentInvoices.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('subscriptionPage.noInvoices')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t('subscriptionPage.invoiceNumber')}</th>
                    <th className="py-2 text-start font-medium">{t('subscriptionPage.invoiceStatus')}</th>
                    <th className="py-2 text-start font-medium">{t('subscriptionPage.totalAmount')}</th>
                    <th className="py-2 text-start font-medium">{t('subscriptionPage.amountDue')}</th>
                    <th className="py-2 text-start font-medium">{t('subscriptionPage.dueDate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentInvoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-border/50">
                      <td className="py-2 font-mono">{inv.invoiceNumber ?? inv.id.slice(0, 8)}</td>
                      <td className="py-2 uppercase">{inv.status}</td>
                      <td className="py-2 font-mono">
                        {inv.totalAmount} {inv.currencyCode}
                      </td>
                      <td className="py-2 font-mono">
                        {inv.amountDue} {inv.currencyCode}
                      </td>
                      <td className="py-2">
                        {inv.dueAt ? formatLocaleDate(inv.dueAt, i18n.language) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
