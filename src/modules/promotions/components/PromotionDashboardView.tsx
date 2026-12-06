import React from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart3, Clock, Gift, Percent, Sparkles, Ticket } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export interface DashboardKpisProps {
  kpis: {
    activePromotionsCount: number
    pendingApprovalsCount: number
    expiringSoonCount: number
    applicationsCount: number
    redemptionsCount: number
    activeCouponsCount: number
    totalDiscountGranted: string
    totalGiftValue: string
    totalAttributedNetRevenue: string
    channelBreakdown: Array<{ channel: string; discountAmount: string }>
  } | null
  loading?: boolean
}

export function PromotionDashboardView({ kpis, loading }: DashboardKpisProps) {
  const { t } = useTranslation('promotions')
  if (loading && !kpis) {
    return <div className="p-6 text-sm text-muted-foreground">{t('dashboard.loading')}</div>
  }
  if (!kpis) {
    return <div className="p-6 text-sm text-muted-foreground">{t('dashboard.empty')}</div>
  }

  const cards = [
    { label: t('dashboard.kpiActivePromotions'), value: kpis.activePromotionsCount, icon: Sparkles, accent: 'text-emerald-600' },
    { label: t('dashboard.kpiPendingApprovals'), value: kpis.pendingApprovalsCount, icon: Clock, accent: 'text-amber-600' },
    { label: t('dashboard.kpiExpiringSoon'), value: kpis.expiringSoonCount, icon: Clock, accent: 'text-rose-600' },
    { label: t('dashboard.kpiActiveCoupons'), value: kpis.activeCouponsCount, icon: Ticket, accent: 'text-sky-600' },
    { label: t('dashboard.kpiTotalDiscount'), value: `$${kpis.totalDiscountGranted}`, icon: Percent, accent: 'text-indigo-600' },
    { label: t('dashboard.kpiAttributedRevenue'), value: `$${kpis.totalAttributedNetRevenue}`, icon: BarChart3, accent: 'text-emerald-700' },
    { label: t('dashboard.kpiCouponRedemptions'), value: kpis.redemptionsCount, icon: Ticket, accent: 'text-violet-600' },
    { label: t('dashboard.kpiGiftValue'), value: `$${kpis.totalGiftValue}`, icon: Gift, accent: 'text-pink-600' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
              <c.icon className={`w-4 h-4 ${c.accent}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">{t('dashboard.channelBreakdownTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {kpis.channelBreakdown.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('dashboard.noChannelRedemptions')}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {kpis.channelBreakdown.map((ch) => (
                <div key={ch.channel} className="rounded-md border p-3 flex items-center justify-between">
                  <Badge variant="outline">
                    {t(`channels.${ch.channel}`, { defaultValue: ch.channel })}
                  </Badge>
                  <span className="font-mono font-semibold text-sm">${ch.discountAmount}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

