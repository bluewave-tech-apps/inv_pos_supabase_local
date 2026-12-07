import React from 'react'
import { useTranslation } from 'react-i18next'
import { Gift, Sparkles, Tag, AlertTriangle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export interface DiscountBreakdownCardProps {
  appliedPromotions: Array<{
    promotionId: string
    code: string
    name: string
    discountAmount: string
    uncappedDiscountAmount?: string
    wasCapped?: boolean
    capAmount?: string | null
    couponCode?: string | null
  }>
  giftLines: Array<{
    promotionId: string
    giftInventoryItemId?: string | null
    giftQuantity: string
    stockSufficient: boolean
    giftPolicyApplied: string
  }>
  rejectedPromotions?: Array<{
    promotionId: string
    code: string
    name: string
    reason: string
    couponCode?: string | null
  }>
  appliedCoupons?: string[]
  couponValidationResults?: Array<{
    code: string
    codeNormalized: string
    isValid: boolean
    reason?: string
  }>
  fallbackUsed?: boolean
  currencySymbol?: string
}

export function DiscountBreakdownCard({
  appliedPromotions,
  giftLines,
  rejectedPromotions = [],
  appliedCoupons = [],
  couponValidationResults = [],
  fallbackUsed = false,
  currencySymbol = '$',
}: DiscountBreakdownCardProps) {
  const { t } = useTranslation('promotions')

  const pendingCouponAlerts = React.useMemo(() => {
    const alerts: Array<{ code: string; reason: string }> = []
    const seen = new Set<string>()

    for (const r of rejectedPromotions) {
      if (r.couponCode) {
        const key = r.couponCode.toUpperCase()
        if (!seen.has(key)) {
          seen.add(key)
          alerts.push({ code: key, reason: r.reason })
        }
      }
    }

    for (const cv of couponValidationResults) {
      if (!cv.isValid) {
        const key = cv.codeNormalized.toUpperCase()
        if (!seen.has(key)) {
          seen.add(key)
          alerts.push({
            code: key,
            reason: cv.reason || t('breakdown.pendingDefaultReason'),
          })
        }
      }
    }

    for (const rawCode of appliedCoupons) {
      const key = rawCode.toUpperCase()
      const isApplied = appliedPromotions.some(
        (ap) => ap.couponCode?.toUpperCase() === key && Number(ap.discountAmount) > 0
      )
      if (!isApplied && !seen.has(key)) {
        seen.add(key)
        alerts.push({
          code: key,
          reason: t('breakdown.pendingDefaultReason'),
        })
      }
    }

    return alerts
  }, [rejectedPromotions, couponValidationResults, appliedCoupons, appliedPromotions, t])

  const backgroundRejected = rejectedPromotions.filter((r) => !r.couponCode)

  if (
    !fallbackUsed &&
    appliedPromotions.length === 0 &&
    giftLines.length === 0 &&
    pendingCouponAlerts.length === 0 &&
    backgroundRejected.length === 0
  ) {
    return null
  }

  return (
    <div className="rounded-md border bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 space-y-2 text-xs">
      {fallbackUsed && (
        <div className="flex items-center gap-1.5 text-amber-700 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{t('breakdown.fallbackActive')}</span>
        </div>
      )}

      {appliedPromotions.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('breakdown.appliedTitle')}</span>
          </div>
          {appliedPromotions.map((p) => (
            <div key={p.promotionId} className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 truncate">
                  <Badge variant="outline" className="text-[10px] py-0 px-1">
                    {p.code}
                  </Badge>
                  <span className="truncate text-muted-foreground">{p.name}</span>
                  {p.couponCode && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-primary">
                      <Tag className="w-2.5 h-2.5" />
                      {p.couponCode}
                    </span>
                  )}
                </div>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  -{currencySymbol}{Number(p.discountAmount).toFixed(2)}
                </span>
              </div>
              {p.wasCapped && (
                <div className="text-[10px] text-amber-700 dark:text-amber-300 ps-1">
                  {t('breakdown.cappedNote', {
                    cap: `${currencySymbol}${Number(p.capAmount ?? p.discountAmount).toFixed(2)}`,
                    raw: `${currencySymbol}${Number(p.uncappedDiscountAmount ?? p.discountAmount).toFixed(2)}`,
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {pendingCouponAlerts.length > 0 && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2 space-y-1 text-[11px] text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-1 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{t('breakdown.pendingCouponsTitle')}</span>
          </div>
          <ul className="space-y-0.5 ps-1">
            {pendingCouponAlerts.map((a) => (
              <li key={a.code}>
                <span className="font-mono font-semibold">{a.code}:</span> {a.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {giftLines.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-emerald-200/60">
          <div className="flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400">
            <Gift className="w-3.5 h-3.5" />
            <span>{t('breakdown.giftsTitle')}</span>
          </div>
          {giftLines.map((g, idx) => (
            <div key={`${g.promotionId}-${idx}`} className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {t('breakdown.giftLabel', {
                  id: g.giftInventoryItemId ?? t('breakdown.giftFallback'),
                  qty: Number(g.giftQuantity),
                })}
              </span>
              <Badge variant={g.stockSufficient ? 'default' : 'destructive'} className="text-[10px]">
                {g.stockSufficient
                  ? t('breakdown.inStock')
                  : t(`giftPolicies.${g.giftPolicyApplied}`, { defaultValue: g.giftPolicyApplied })}
              </Badge>
            </div>
          ))}
        </div>
      )}

      {backgroundRejected.length > 0 && (
        <details className="text-[10px] text-muted-foreground pt-1 border-t border-emerald-200/40">
          <summary className="cursor-pointer hover:text-foreground">
            {t('breakdown.nonApplicableCount', { count: backgroundRejected.length })}
          </summary>
          <ul className="mt-1 space-y-0.5 ps-2">
            {backgroundRejected.map((r) => (
              <li key={r.promotionId}>
                <span className="font-medium">{r.code}:</span> {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

